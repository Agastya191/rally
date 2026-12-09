import { EmbedBuilder, MessageFlags, SlashCommandBuilder } from "discord.js";
import type { Command } from "../types.js";

const command: Command = {
  data: new SlashCommandBuilder().setName("help").setDescription("How to use Rally to schedule events and RSVPs."),
  async execute(interaction) {
    const embed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle("Rally: events, RSVPs and reminders")
      .setDescription(
        [
          "**`/event create`** posts an event with Going / Maybe / Can't buttons.",
          "• `when` understands things like `friday 8pm`, `tomorrow 18:30`, `in 2 hours`, `2026-12-31 21:00`.",
          "• Everyone sees the time in their **own** time zone.",
          "• Set a `cap` and extra people go on a waitlist that moves up automatically.",
          "• Everyone going gets pinged before it starts (30 minutes by default).",
          "",
          "**`/event list`** shows upcoming events.",
          "**`/event cancel`** and **`/event remind`** are for the host or anyone with Manage Events.",
          "**`/event timezone`** sets the server's default time zone (Manage Server).",
          "",
          "Server admins can limit who can create events under Server Settings → Integrations → Rally.",
        ].join("\n"),
      );
    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};

export default command;
