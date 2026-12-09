import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const dataDir = resolve(process.env.DATA_DIR || "data");
mkdirSync(dataDir, { recursive: true });

const db = new Database(join(dataDir, "rally.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS events (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id       TEXT    NOT NULL,
    channel_id     TEXT    NOT NULL,
    message_id     TEXT,
    creator_id     TEXT    NOT NULL,
    title          TEXT    NOT NULL,
    description    TEXT,
    starts_at      INTEGER NOT NULL, -- unix seconds
    timezone       TEXT    NOT NULL,
    cap            INTEGER,
    remind_minutes INTEGER NOT NULL DEFAULT 30,
    reminded       INTEGER NOT NULL DEFAULT 0,
    closed         INTEGER NOT NULL DEFAULT 0,
    cancelled      INTEGER NOT NULL DEFAULT 0,
    created_at     INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS events_guild ON events(guild_id, starts_at);
  CREATE INDEX IF NOT EXISTS events_open  ON events(closed, starts_at);

  CREATE TABLE IF NOT EXISTS rsvps (
    event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id    TEXT    NOT NULL,
    status     TEXT    NOT NULL CHECK (status IN ('going', 'maybe', 'no', 'waitlist')),
    updated_at INTEGER NOT NULL, -- unix ms, orders the waitlist
    PRIMARY KEY (event_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS guild_settings (
    guild_id TEXT PRIMARY KEY,
    timezone TEXT NOT NULL
  );
`);

export type RsvpStatus = "going" | "maybe" | "no" | "waitlist";
export type RsvpChoice = "going" | "maybe" | "no";

export interface EventRow {
  id: number;
  guild_id: string;
  channel_id: string;
  message_id: string | null;
  creator_id: string;
  title: string;
  description: string | null;
  starts_at: number;
  timezone: string;
  cap: number | null;
  remind_minutes: number;
  reminded: number;
  closed: number;
  cancelled: number;
  created_at: number;
}

export interface Rsvps {
  going: string[];
  maybe: string[];
  no: string[];
  waitlist: string[];
}

const nowSec = () => Math.floor(Date.now() / 1000);

// ---------- events ----------

export function createEvent(e: {
  guildId: string;
  channelId: string;
  creatorId: string;
  title: string;
  description: string | null;
  startsAt: number;
  timezone: string;
  cap: number | null;
  remindMinutes: number;
}): EventRow {
  // Skip the reminder if its time has already passed.
  const reminded = e.remindMinutes === 0 || e.startsAt - e.remindMinutes * 60 <= nowSec() ? 1 : 0;
  const info = db
    .prepare(
      `INSERT INTO events (guild_id, channel_id, creator_id, title, description, starts_at, timezone, cap, remind_minutes, reminded, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(e.guildId, e.channelId, e.creatorId, e.title, e.description, e.startsAt, e.timezone, e.cap, e.remindMinutes, reminded, nowSec());
  return getEvent(Number(info.lastInsertRowid))!;
}

export function getEvent(id: number): EventRow | undefined {
  return db.prepare(`SELECT * FROM events WHERE id = ?`).get(id) as EventRow | undefined;
}

export function setEventMessage(id: number, messageId: string): void {
  db.prepare(`UPDATE events SET message_id = ? WHERE id = ?`).run(messageId, id);
}

export function deleteEvent(id: number): void {
  db.prepare(`DELETE FROM events WHERE id = ?`).run(id);
}

export function cancelEvent(id: number): void {
  db.prepare(`UPDATE events SET cancelled = 1, closed = 1 WHERE id = ?`).run(id);
}

/** Upcoming, not cancelled events in a guild, soonest first. */
export function upcomingEvents(guildId: string, limit = 25): EventRow[] {
  return db
    .prepare(
      `SELECT * FROM events WHERE guild_id = ? AND cancelled = 0 AND starts_at > ? ORDER BY starts_at LIMIT ?`,
    )
    .all(guildId, nowSec(), limit) as EventRow[];
}

export function countUpcoming(guildId: string): number {
  const row = db
    .prepare(`SELECT COUNT(*) AS n FROM events WHERE guild_id = ? AND cancelled = 0 AND starts_at > ?`)
    .get(guildId, nowSec()) as { n: number };
  return row.n;
}

/** Events whose reminder time has arrived. Marks them reminded so each fires once. */
export const takeDueReminders = db.transaction((): EventRow[] => {
  const rows = db
    .prepare(
      `SELECT * FROM events WHERE reminded = 0 AND cancelled = 0 AND starts_at - remind_minutes * 60 <= ?`,
    )
    .all(nowSec()) as EventRow[];
  const mark = db.prepare(`UPDATE events SET reminded = 1 WHERE id = ?`);
  for (const r of rows) mark.run(r.id);
  return rows;
});

/** Events that have started and are still open. Marks them closed. */
export const takeStartedEvents = db.transaction((): EventRow[] => {
  const rows = db
    .prepare(`SELECT * FROM events WHERE closed = 0 AND starts_at <= ?`)
    .all(nowSec()) as EventRow[];
  const mark = db.prepare(`UPDATE events SET closed = 1 WHERE id = ?`);
  for (const r of rows) mark.run(r.id);
  return rows;
});

// ---------- RSVPs ----------

export function getRsvps(eventId: number): Rsvps {
  const rows = db
    .prepare(`SELECT user_id, status FROM rsvps WHERE event_id = ? ORDER BY updated_at`)
    .all(eventId) as { user_id: string; status: RsvpStatus }[];
  const out: Rsvps = { going: [], maybe: [], no: [], waitlist: [] };
  for (const r of rows) out[r.status].push(r.user_id);
  return out;
}

export interface RsvpResult {
  status: RsvpStatus;
  changed: boolean;
  /** A user moved from the waitlist to going because a spot opened up. */
  promoted?: string;
}

export const setRsvp = db.transaction((event: EventRow, userId: string, choice: RsvpChoice): RsvpResult => {
  const current = (
    db.prepare(`SELECT status FROM rsvps WHERE event_id = ? AND user_id = ?`).get(event.id, userId) as
      | { status: RsvpStatus }
      | undefined
  )?.status;

  let next: RsvpStatus = choice;
  if (choice === "going") {
    if (current === "going" || current === "waitlist") return { status: current, changed: false };
    if (event.cap !== null) {
      const { n } = db
        .prepare(`SELECT COUNT(*) AS n FROM rsvps WHERE event_id = ? AND status = 'going'`)
        .get(event.id) as { n: number };
      if (n >= event.cap) next = "waitlist";
    }
  } else if (current === choice) {
    return { status: current, changed: false };
  }

  db.prepare(
    `INSERT INTO rsvps (event_id, user_id, status, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (event_id, user_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`,
  ).run(event.id, userId, next, Date.now());

  let promoted: string | undefined;
  if (current === "going" && event.cap !== null) {
    const first = db
      .prepare(`SELECT user_id FROM rsvps WHERE event_id = ? AND status = 'waitlist' ORDER BY updated_at LIMIT 1`)
      .get(event.id) as { user_id: string } | undefined;
    if (first) {
      db.prepare(`UPDATE rsvps SET status = 'going' WHERE event_id = ? AND user_id = ?`).run(event.id, first.user_id);
      promoted = first.user_id;
    }
  }
  return { status: next, changed: true, promoted };
});

// ---------- guild settings ----------

export function getGuildTimezone(guildId: string): string | undefined {
  return (db.prepare(`SELECT timezone FROM guild_settings WHERE guild_id = ?`).get(guildId) as { timezone: string } | undefined)
    ?.timezone;
}

export function setGuildTimezone(guildId: string, timezone: string): void {
  db.prepare(
    `INSERT INTO guild_settings (guild_id, timezone) VALUES (?, ?)
     ON CONFLICT (guild_id) DO UPDATE SET timezone = excluded.timezone`,
  ).run(guildId, timezone);
}

/** Every server ID that has events or settings stored. */
export function storedGuildIds(): string[] {
  const rows = db
    .prepare(`SELECT guild_id FROM events UNION SELECT guild_id FROM guild_settings`)
    .all() as { guild_id: string }[];
  return rows.map((r) => r.guild_id);
}

/** Removes everything stored for a guild (used when the bot is removed from a server). */
export const deleteGuildData = db.transaction((guildId: string) => {
  db.prepare(`DELETE FROM events WHERE guild_id = ?`).run(guildId); // rsvps cascade
  db.prepare(`DELETE FROM guild_settings WHERE guild_id = ?`).run(guildId);
});
