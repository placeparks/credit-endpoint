// discord/credits-balance.js
// Discord.js v14 example: check user credits balance.
import { SlashCommandBuilder } from "discord.js";

export const data = new SlashCommandBuilder()
  .setName("credits")
  .setDescription("Show your credits balance");

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const res = await fetch("https://credit-endpoint.vercel.app/api/credits/balance?platform=discord&external_user_id=" + interaction.user.id);
  const json = await res.json();

  if (!res.ok) {
    return interaction.editReply({ content: `Balance error: ${json?.error || "unknown"}` });
  }

  return interaction.editReply({
    content: `Credits: ${Number(json?.credits ?? 0).toLocaleString()}`
  });
}
