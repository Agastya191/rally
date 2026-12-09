import type { Client } from "discord.js";
import { getRsvps, takeDueReminders, takeStartedEvents, type EventRow } from "./db.js";
import { mentionChunks, messageLink } from "./events/render.js";
import { refreshEventMessage } from "./events/rsvp.js";

const TICK_MS = 30_000;

/** Posts a reminder that pings everyone marked Going. */
export async function sendReminder(client: Client, e: EventRow, note?: string): Promise<boolean> {
  const going = getRsvps(e.id).going;
  const link = messageLink(e);
  const head = `⏰ **${e.title}** starts <t:${e.starts_at}:R>${link ? ` · [event post](${link})` : ""}${note ? `\n> ${note}` : ""}\n`;
  try {
    const channel = await client.channels.fetch(e.channel_id);
    if (!channel?.isSendable()) return false;
    const chunks = going.length ? mentionChunks(head, going) : [head];
    for (const content of chunks) {
      await channel.send({ content, allowedMentions: { users: going } });
    }
    return true;
  } catch (err) {
    console.warn(`[event ${e.id}] reminder failed:`, (err as Error).message);
    return false;
  }
}

async function tick(client: Client): Promise<void> {
  for (const e of takeDueReminders()) await sendReminder(client, e);
  for (const e of takeStartedEvents()) await refreshEventMessage(client, { ...e, closed: 1 });
}

export function startScheduler(client: Client): void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await tick(client);
    } catch (err) {
      console.error("[scheduler]", err);
    } finally {
      running = false;
    }
  };
  void run();
  setInterval(run, TICK_MS).unref();
}
