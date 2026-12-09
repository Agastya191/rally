import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check that the bot is online and see its latency."),
  async execute(interaction) {
    const sent = await interaction.reply({ content: "Pinging...", withResponse: true });
    const roundTrip = (sent.resource?.message?.createdTimestamp ?? Date.now()) - interaction.createdTimestamp;
    await interaction.editReply(
      `Pong! Round trip: ${roundTrip}ms · Gateway: ${Math.round(interaction.client.ws.ping)}ms`,
    );
  },
};

export default command;
