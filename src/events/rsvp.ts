import { MessageFlags, type ButtonInteraction, type Client } from "discord.js";
import { getEvent, getRsvps, setRsvp, type EventRow, type RsvpChoice } from "../db.js";
import { renderEvent } from "./render.js";

const CHOICES: RsvpChoice[] = ["going", "maybe", "no"];

/** Re-renders an event's post. Fails quietly if the message or channel is gone. */
export async function refreshEventMessage(client: Client, e: EventRow): Promise<void> {
  if (!e.message_id) return;
  try {
    const channel = await client.channels.fetch(e.channel_id);
    if (channel?.isTextBased()) await channel.messages.edit(e.message_id, renderEvent(e, getRsvps(e.id)));
  } catch (err) {
    console.warn(`[event ${e.id}] could not update post:`, (err as Error).message);
  }
}

/** Handles the Going / Maybe / Can't buttons. customId: rsvp:<eventId>:<choice> */
export async function handleRsvpButton(i: ButtonInteraction): Promise<void> {
  const [, idStr, choice] = i.customId.split(":");
  const event = getEvent(Number(idStr));
  if (!event || event.guild_id !== i.guildId) {
    await i.reply({ content: "This event no longer exists.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (!CHOICES.includes(choice as RsvpChoice)) return;
  if (event.cancelled || event.closed || event.starts_at <= Date.now() / 1000) {
    await i.reply({ content: "RSVPs are closed for this event.", flags: MessageFlags.Ephemeral });
    return;
  }

  const result = setRsvp(event, i.user.id, choice as RsvpChoice);
  await i.update(renderEvent(event, getRsvps(event.id)));

  const confirm = !result.changed
    ? result.status === "waitlist"
      ? "You're already on the waitlist."
      : `You're already marked as **${label(result.status)}**.`
    : result.status === "waitlist"
      ? "The event is full, so you're on the **waitlist**. You'll move up automatically if a spot opens."
      : `You're marked as **${label(result.status)}** for **${event.title}**.`;
  await i.followUp({ content: confirm, flags: MessageFlags.Ephemeral });

  if (result.promoted) {
    await i.followUp({
      content: `<@${result.promoted}> a spot opened up for **${event.title}**. You're now going!`,
      allowedMentions: { users: [result.promoted] },
    });
  }
}

function label(status: string): string {
  return status === "going" ? "going" : status === "maybe" ? "maybe" : "can't make it";
}
