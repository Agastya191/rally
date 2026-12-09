import {
  InteractionContextType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import {
  cancelEvent,
  countUpcoming,
  createEvent,
  deleteEvent,
  getEvent,
  getGuildTimezone,
  getRsvps,
  setEventMessage,
  setGuildTimezone,
  upcomingEvents,
  type EventRow,
} from "../db.js";
import { messageLink, renderEvent } from "../events/render.js";
import { refreshEventMessage } from "../events/rsvp.js";
import { sendReminder } from "../scheduler.js";
import { DEFAULT_TIMEZONE, isValidZone, parseWhen, suggestZones } from "../time.js";
import type { Command } from "../types.js";

const MAX_UPCOMING_PER_SERVER = 50;
const MAX_DAYS_AHEAD = 366;

const ephemeral = (content: string) => ({ content, flags: MessageFlags.Ephemeral }) as const;

/** The event's host, or anyone with Manage Events / Manage Server, can manage it. */
function canManage(i: ChatInputCommandInteraction, e: EventRow): boolean {
  return (
    e.creator_id === i.user.id ||
    !!i.memberPermissions?.any([PermissionFlagsBits.ManageEvents, PermissionFlagsBits.ManageGuild])
  );
}

/** Looks up an event option and checks it belongs to this server. */
async function resolveEvent(i: ChatInputCommandInteraction): Promise<EventRow | null> {
  const e = getEvent(i.options.getInteger("event", true));
  if (!e || e.guild_id !== i.guildId) {
    await i.reply(ephemeral("I couldn't find that event in this server. Pick one from the list as you type."));
    return null;
  }
  if (!canManage(i, e)) {
    await i.reply(ephemeral("Only the event's host or members with **Manage Events** can do that."));
    return null;
  }
  return e;
}

async function create(i: ChatInputCommandInteraction<"cached" | "raw">) {
  const title = i.options.getString("title", true).trim();
  const when = i.options.getString("when", true);
  const description = i.options.getString("description")?.trim() || null;
  const cap = i.options.getInteger("cap");
  const remindMinutes = i.options.getInteger("reminder") ?? 30;
  const zone = i.options.getString("timezone") ?? getGuildTimezone(i.guildId) ?? DEFAULT_TIMEZONE;

  if (!isValidZone(zone)) {
    await i.reply(ephemeral(`\`${zone}\` isn't a time zone I know. Pick one from the list as you type, like \`America/New_York\`.`));
    return;
  }
  const startsAt = parseWhen(when, zone);
  if (startsAt === null) {
    await i.reply(ephemeral(`I couldn't read \`${when}\` as a time. Try \`friday 8pm\`, \`tomorrow 18:30\` or \`2026-12-31 21:00\`.`));
    return;
  }
  const now = Date.now() / 1000;
  if (startsAt <= now + 60) {
    await i.reply(ephemeral(`That works out to <t:${startsAt}:F>, which isn't in the future. (Time zone: \`${zone}\`)`));
    return;
  }
  if (startsAt > now + MAX_DAYS_AHEAD * 86400) {
    await i.reply(ephemeral("Events can be scheduled up to a year ahead."));
    return;
  }
  if (countUpcoming(i.guildId) >= MAX_UPCOMING_PER_SERVER) {
    await i.reply(ephemeral(`This server already has ${MAX_UPCOMING_PER_SERVER} upcoming events. Cancel one with \`/event cancel\` first.`));
    return;
  }

  const event = createEvent({
    guildId: i.guildId,
    channelId: i.channelId,
    creatorId: i.user.id,
    title,
    description,
    startsAt,
    timezone: zone,
    cap,
    remindMinutes,
  });

  try {
    const res = await i.reply({ ...renderEvent(event, getRsvps(event.id)), withResponse: true });
    const messageId = res.resource?.message?.id;
    if (messageId) setEventMessage(event.id, messageId);
  } catch (err) {
    deleteEvent(event.id);
    throw err;
  }

  const parsedNote = `Scheduled for <t:${startsAt}:F> (read as \`${zone}\`). If that's wrong, cancel it with \`/event cancel\` and try again with a \`timezone\`.`;
  await i.followUp(ephemeral(parsedNote));
}

async function list(i: ChatInputCommandInteraction<"cached" | "raw">) {
  const events = upcomingEvents(i.guildId, 15);
  if (events.length === 0) {
    await i.reply(ephemeral("No upcoming events. Create one with `/event create`."));
    return;
  }
  const lines = events.map((e) => {
    const going = getRsvps(e.id).going.length;
    const link = messageLink(e);
    const title = link ? `[${e.title}](${link})` : e.title;
    return `**${title}** · <t:${e.starts_at}:f> (<t:${e.starts_at}:R>) · ${going}${e.cap ? `/${e.cap}` : ""} going`;
  });
  await i.reply(ephemeral(`**Upcoming events**\n${lines.join("\n")}`));
}

async function cancel(i: ChatInputCommandInteraction<"cached" | "raw">) {
  const e = await resolveEvent(i);
  if (!e) return;
  if (e.cancelled) {
    await i.reply(ephemeral("That event is already cancelled."));
    return;
  }
  cancelEvent(e.id);
  await refreshEventMessage(i.client, { ...e, cancelled: 1, closed: 1 });
  await i.reply(ephemeral(`Cancelled **${e.title}**. The event post now shows it as cancelled.`));
}

async function remind(i: ChatInputCommandInteraction<"cached" | "raw">) {
  const e = await resolveEvent(i);
  if (!e) return;
  if (e.cancelled || e.starts_at <= Date.now() / 1000) {
    await i.reply(ephemeral("That event has already started or was cancelled."));
    return;
  }
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const ok = await sendReminder(i.client, e, i.options.getString("message") ?? undefined);
  await i.editReply(
    ok
      ? `Reminder sent for **${e.title}** to ${getRsvps(e.id).going.length} going member(s).`
      : "I couldn't post in the event's channel. Check that I have **Send Messages** there.",
  );
}

async function timezone(i: ChatInputCommandInteraction<"cached" | "raw">) {
  if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    await i.reply(ephemeral("You need **Manage Server** to change the server's default time zone."));
    return;
  }
  const zone = i.options.getString("zone", true);
  if (!isValidZone(zone)) {
    await i.reply(ephemeral(`\`${zone}\` isn't a time zone I know. Pick one from the list as you type.`));
    return;
  }
  setGuildTimezone(i.guildId, zone);
  await i.reply(ephemeral(`New events in this server will read times as \`${zone}\` unless a \`timezone\` is given.`));
}

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("event")
    .setDescription("Schedule events with RSVPs, waitlists and reminders.")
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) =>
      s
        .setName("create")
        .setDescription("Post an event people can RSVP to.")
        .addStringOption((o) => o.setName("title").setDescription("What's happening, e.g. Raid night").setRequired(true).setMaxLength(100))
        .addStringOption((o) =>
          o.setName("when").setDescription("When it starts, e.g. friday 8pm, tomorrow 18:30, 2026-12-31 21:00").setRequired(true).setMaxLength(100),
        )
        .addStringOption((o) => o.setName("description").setDescription("Details: where, what to bring, links").setMaxLength(1000))
        .addStringOption((o) =>
          o.setName("timezone").setDescription("Time zone for 'when' (defaults to the server's)").setAutocomplete(true).setMaxLength(64),
        )
        .addIntegerOption((o) => o.setName("cap").setDescription("Max people going. Extra people join a waitlist").setMinValue(1).setMaxValue(1000))
        .addIntegerOption((o) =>
          o
            .setName("reminder")
            .setDescription("When to ping everyone going (default: 30 minutes before)")
            .addChoices(
              { name: "No reminder", value: 0 },
              { name: "15 minutes before", value: 15 },
              { name: "30 minutes before", value: 30 },
              { name: "1 hour before", value: 60 },
              { name: "2 hours before", value: 120 },
              { name: "1 day before", value: 1440 },
            ),
        ),
    )
    .addSubcommand((s) => s.setName("list").setDescription("Show this server's upcoming events."))
    .addSubcommand((s) =>
      s
        .setName("cancel")
        .setDescription("Cancel an event (host or Manage Events).")
        .addIntegerOption((o) => o.setName("event").setDescription("The event to cancel").setRequired(true).setAutocomplete(true)),
    )
    .addSubcommand((s) =>
      s
        .setName("remind")
        .setDescription("Ping everyone going to an event now (host or Manage Events).")
        .addIntegerOption((o) => o.setName("event").setDescription("The event").setRequired(true).setAutocomplete(true))
        .addStringOption((o) => o.setName("message").setDescription("Optional note to include").setMaxLength(300)),
    )
    .addSubcommand((s) =>
      s
        .setName("timezone")
        .setDescription("Set the server's default time zone for new events (Manage Server).")
        .addStringOption((o) => o.setName("zone").setDescription("e.g. America/New_York").setRequired(true).setAutocomplete(true).setMaxLength(64)),
    ),

  async execute(i) {
    if (!i.inGuild()) {
      await i.reply(ephemeral("Events only work inside a server."));
      return;
    }
    switch (i.options.getSubcommand()) {
      case "create":
        return create(i);
      case "list":
        return list(i);
      case "cancel":
        return cancel(i);
      case "remind":
        return remind(i);
      case "timezone":
        return timezone(i);
    }
  },

  async autocomplete(i) {
    const focused = i.options.getFocused(true);
    if (focused.name === "timezone" || focused.name === "zone") {
      await i.respond(suggestZones(String(focused.value)).map((z) => ({ name: z, value: z })));
      return;
    }
    if (focused.name === "event" && i.guildId) {
      const q = String(focused.value).toLowerCase();
      const choices = upcomingEvents(i.guildId, 100)
        .filter((e) => e.title.toLowerCase().includes(q) || String(e.id) === q)
        .slice(0, 25)
        .map((e) => {
          const date = new Date(e.starts_at * 1000).toISOString().slice(0, 16).replace("T", " ");
          return { name: `#${e.id} ${e.title} (${date} UTC)`.slice(0, 100), value: e.id };
        });
      await i.respond(choices);
    }
  },
};

export default command;
