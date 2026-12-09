import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from "discord.js";
import type { EventRow, Rsvps } from "../db.js";

const MAX_LISTED = 20;

function userList(ids: string[]): string {
  if (ids.length === 0) return "—";
  const shown = ids.slice(0, MAX_LISTED).map((id) => `<@${id}>`).join("\n");
  return ids.length > MAX_LISTED ? `${shown}\n…and ${ids.length - MAX_LISTED} more` : shown;
}

function googleCalendarUrl(e: EventRow): string {
  const fmt = (sec: number) => new Date(sec * 1000).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${fmt(e.starts_at)}/${fmt(e.starts_at + 3600)}`,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

export function messageLink(e: EventRow): string | null {
  return e.message_id ? `https://discord.com/channels/${e.guild_id}/${e.channel_id}/${e.message_id}` : null;
}

/** The embed and buttons for an event post. */
export function renderEvent(e: EventRow, r: Rsvps) {
  const status = e.cancelled ? "cancelled" : e.closed ? "closed" : "open";
  const color = status === "cancelled" ? 0x99aab5 : status === "closed" ? 0x5865f2 : 0x57f287;
  const goingLabel = e.cap !== null ? `✅ Going (${r.going.length}/${e.cap})` : `✅ Going (${r.going.length})`;

  const lines = [`🗓️ <t:${e.starts_at}:F> · <t:${e.starts_at}:R>`, `Hosted by <@${e.creator_id}>`];
  if (e.description) lines.push("", e.description);
  if (status === "cancelled") lines.unshift("**This event was cancelled.**", "");
  if (status === "closed") lines.unshift("**RSVPs are closed. This event has started.**", "");

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(status === "cancelled" ? `~~${e.title}~~` : e.title)
    .setDescription(lines.join("\n"))
    .addFields(
      { name: goingLabel, value: userList(r.going), inline: true },
      { name: `🤔 Maybe (${r.maybe.length})`, value: userList(r.maybe), inline: true },
      { name: `❌ Can't (${r.no.length})`, value: userList(r.no), inline: true },
    )
    .setFooter({ text: `Event #${e.id} · Times show in your own time zone` });
  if (r.waitlist.length > 0) embed.addFields({ name: `⏳ Waitlist (${r.waitlist.length})`, value: userList(r.waitlist) });

  const disabled = status !== "open";
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`rsvp:${e.id}:going`).setLabel("Going").setStyle(ButtonStyle.Success).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`rsvp:${e.id}:maybe`).setLabel("Maybe").setStyle(ButtonStyle.Secondary).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`rsvp:${e.id}:no`).setLabel("Can't make it").setStyle(ButtonStyle.Danger).setDisabled(disabled),
  );
  if (status === "open") {
    row.addComponents(new ButtonBuilder().setLabel("Add to calendar").setStyle(ButtonStyle.Link).setURL(googleCalendarUrl(e)));
  }

  return { embeds: [embed], components: [row] };
}

/** Splits a list of user mentions into message-sized chunks. */
export function mentionChunks(prefix: string, ids: string[], maxLen = 1900): string[] {
  const chunks: string[] = [];
  let cur = prefix;
  for (const id of ids) {
    const m = ` <@${id}>`;
    if (cur.length + m.length > maxLen) {
      chunks.push(cur);
      cur = "";
    }
    cur += m;
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}
