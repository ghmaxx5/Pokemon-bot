const { EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder } = require("discord.js");
const { pool } = require("../database");
const { STARTER_REGIONS } = require("../data/starters");
const { getPokemonById, getPokemonImage } = require("../data/pokemonLoader");
const { generateIVs, randomNature, totalIV, speciesName } = require("../utils/helpers");

async function execute(message, args, spawns, prefix) {
  const userId = message.author.id;

  const existing = await pool.query("SELECT * FROM users WHERE user_id = $1", [userId]);
  if (existing.rows.length > 0 && existing.rows[0].started) {
    return message.reply(`You have already started your journey! Use \`${prefix}pokemon\` to view your collection.`);
  }

  const embed = new EmbedBuilder()
    .setTitle("Welcome to the world of Pokemon!")
    .setDescription(
      "First, choose your region!\n\n" +
      Object.entries(STARTER_REGIONS).map(([key, region]) =>
        `**${region.name}**: ${region.starters.map(s => s.name).join(", ")}`
      ).join("\n")
    )
    .setColor(0xe74c3c)
    .setFooter({ text: "Step 1: Select a region" });

  const regionOptions = Object.entries(STARTER_REGIONS).map(([key, region]) => ({
    label: region.name,
    description: `Starters: ${region.starters.map(s => s.name).join(", ")}`,
    value: `region_${key}`
  }));

  const regionRow = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("region_select")
      .setPlaceholder("Choose your region!")
      .addOptions(regionOptions)
  );

  const reply = await message.reply({ embeds: [embed], components: [regionRow] });

  const regionCollector = reply.createMessageComponentCollector({
    filter: (i) => i.user.id === userId && i.customId === "region_select",
    time: 60000,
    max: 1
  });

  regionCollector.on("collect", async (regionInteraction) => {
    const regionKey = regionInteraction.values[0].replace("region_", "");
    const region = STARTER_REGIONS[regionKey];

    const starterEmbed = new EmbedBuilder()
      .setTitle(`${region.name} Region Starters`)
      .setDescription(`Choose your starter Pokemon from **${region.name}**!`)
      .setColor(0x3498db)
      .setFooter({ text: "Step 2: Select your starter" });

    const starterOptions = region.starters.map(s => ({
      label: s.name,
      description: `${region.name} starter - Pokemon #${s.id}`,
      value: `starter_${s.id}`
    }));

    const starterRow = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId("starter_select")
        .setPlaceholder("Choose your starter!")
        .addOptions(starterOptions)
    );

    await regionInteraction.update({ embeds: [starterEmbed], components: [starterRow] }).catch(() => {});

    const starterCollector = reply.createMessageComponentCollector({
      filter: (i) => i.user.id === userId && i.customId === "starter_select",
      time: 60000,
      max: 1
    });

    starterCollector.on("collect", async (interaction) => {
      const pokemonId = parseInt(interaction.values[0].replace("starter_", ""), 10);
      const ivs = generateIVs();
      const nature = randomNature();

      const client = await pool.connect();
      let alreadyStarted = false;
      try {
        await client.query("BEGIN");
        await client.query(
          `INSERT INTO users (user_id, username, started, balance) VALUES ($1, $2, FALSE, 0) ON CONFLICT (user_id) DO NOTHING`,
          [userId, message.author.username]
        );
        const claim = await client.query(
          `UPDATE users SET username = $2, started = TRUE, balance = 1000 WHERE user_id = $1 AND started = FALSE RETURNING user_id`,
          [userId, message.author.username]
        );
        if (claim.rows.length === 0) {
          alreadyStarted = true;
          await client.query("ROLLBACK");
        } else {
          const result = await client.query(
            `INSERT INTO pokemon (user_id, pokemon_id, level, xp, shiny, iv_hp, iv_atk, iv_def, iv_spatk, iv_spdef, iv_spd, nature, original_owner)
             VALUES ($1, $2, 5, 0, FALSE, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
            [userId, pokemonId, ivs.hp, ivs.atk, ivs.def, ivs.spatk, ivs.spdef, ivs.spd, nature, userId]
          );

          await client.query("UPDATE users SET selected_pokemon_id = $1 WHERE user_id = $2", [result.rows[0].id, userId]);
          await client.query("INSERT INTO pokedex (user_id, pokemon_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [userId, pokemonId]);
          await client.query("COMMIT");
        }
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        console.error("Starter selection failed:", err);
        return interaction.update({ content: "Something went wrong while starting your journey — please try again.", embeds: [], components: [] }).catch(() => {});
      } finally {
        client.release();
      }

      if (alreadyStarted) {
        return interaction.update({
          content: `You have already started your journey! Use \`${prefix}pokemon\` to view your collection.`,
          embeds: [],
          components: []
        }).catch(() => {});
      }

      const pokemonInfo = getPokemonById(pokemonId);
      const iv = totalIV(ivs);

      const confirmEmbed = new EmbedBuilder()
        .setTitle("Congratulations, Trainer!")
        .setDescription(
          `You chose **${speciesName(pokemonInfo, pokemonId)}** as your starter!\n\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
          `**Level:** 5\n**IV:** ${iv}%\n**Nature:** ${nature}\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
          `You also received **1,000** Cybercoins to start with!\n\n` +
          `Use \`${prefix}pokemon\` to view your collection.\nUse \`${prefix}profile\` to see your trainer card.\nUse \`${prefix}help\` to see all available commands.`
        )
        .setThumbnail(getPokemonImage(pokemonId))
        .setColor(0x2ecc71);

      await interaction.update({ embeds: [confirmEmbed], components: [] }).catch(() => {});
    });

    starterCollector.on("end", (collected) => {
      if (collected.size === 0) {
        reply.edit({ components: [], content: `Starter selection timed out. Use \`${prefix}start\` again.` }).catch(() => {});
      }
    });
  });

  regionCollector.on("end", (collected) => {
    if (collected.size === 0) {
      reply.edit({ components: [], content: `Starter selection timed out. Use \`${prefix}start\` again.` }).catch(() => {});
    }
  });
}

module.exports = { name: "start", description: "Start your Pokemon journey", execute };
