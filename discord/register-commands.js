// discord/register-commands.js
import "dotenv/config";
import { REST, Routes } from "discord.js";
import { data as buyCreditsCommand } from "./discord-snippet.js";
import { data as creditsCommand } from "./credits-balance.js";

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID;
const guildId = process.env.DISCORD_GUILD_ID;

if (!token || !clientId || !guildId) {
  throw new Error("Missing DISCORD_TOKEN, DISCORD_CLIENT_ID, or DISCORD_GUILD_ID in .env");
}

const commands = [buyCreditsCommand.toJSON(), creditsCommand.toJSON()];

const rest = new REST({ version: "10" }).setToken(token);

try {
  console.log("Registering guild commands...");
  await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commands });
  console.log("Commands registered.");
} catch (err) {
  console.error("Register failed:", err);
}
