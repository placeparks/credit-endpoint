// discord-snippet.js
// Discord.js v14 example: creates a Checkout link and returns a Discord button.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } from "discord.js";

export const data = new SlashCommandBuilder()
  .setName("buycredits")
  .setDescription("Buy credits")
  .addIntegerOption(opt =>
    opt.setName("usd")
      .setDescription("Amount in USD (min 10)")
      .setRequired(true)
  );

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });
  const usd = interaction.options.getInteger("usd");
  if (usd < 10) {
    return interaction.editReply({ content: "Minimum purchase is $10." });
  }

  const res = await fetch("https://credit-endpoint.vercel.app/api/credits/checkout", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      platform: "discord",
      external_user_id: interaction.user.id,
      external_guild_id: interaction.guildId ?? null,
      usd
    })
  });

  const json = await res.json();
  if (!res.ok || !json?.url) {
    return interaction.editReply({ content: `Checkout error: ${json?.error || "unknown"}` });
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setLabel(`Pay $${usd}`)
      .setStyle(ButtonStyle.Link)
      .setURL(json.url)
  );

  return interaction.editReply({
    content: "Click to pay inside Discord:",
    components: [row],
  });
}
