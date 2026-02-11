// discord/bot.js
import "dotenv/config";
import { Client, Collection, GatewayIntentBits } from "discord.js";
import { data as buyCreditsCommand, execute as buyCreditsExecute } from "./discord-snippet.js";
import { data as creditsCommand, execute as creditsExecute } from "./credits-balance.js";

const token = process.env.DISCORD_TOKEN;
if (!token) {
  throw new Error("Missing DISCORD_TOKEN in .env");
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

client.commands = new Collection();
client.commands.set(buyCreditsCommand.name, {
  data: buyCreditsCommand,
  execute: buyCreditsExecute
});
client.commands.set(creditsCommand.name, {
  data: creditsCommand,
  execute: creditsExecute
});

client.once("clientReady", () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const command = client.commands.get(interaction.commandName);
  if (!command) return;
  try {
    await command.execute(interaction);
  } catch (err) {
    console.error("Command error:", err);
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ content: "Command failed.", ephemeral: true });
    } else {
      await interaction.reply({ content: "Command failed.", ephemeral: true });
    }
  }
});

client.login(token);
