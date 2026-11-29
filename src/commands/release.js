const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { pool } = require("../database");
const { getPokemonById } = require("../data/pokemonLoader");
const { speciesName } = require("../utils/helpers");
const { getPokemonIdByPosition } = require("../utils/positionHelper");
const { getPokemonLock } = require("../utils/lockHelper");
const { SHOP_ITEMS } = require("../data/shopItems");

async function execute(message, args, spawns, prefix) {
  const userId = message.author.id;

  const user = await pool.query("SELECT selected_pokemon_id FROM users WHERE user_id = $1 AND started = TRUE", [userId]);
  if (user.rows.length === 0) {
    return message.reply(`You haven't started yet! Use \`${prefix}start\` to begin.`);
  }

  if (!args.length || !/^\d+$/.test(args[0])) {
    return message.reply(`Usage: \`${prefix}release <pokemon id>\``);
  }

  const position = parseInt(args[0], 10);
  const pokemonDbId = await getPokemonIdByPosition(userId, position);
  if (!pokemonDbId) {
    return message.reply("That Pokemon was not found in your collection.");
  }

  const result = await pool.query("SELECT * FROM pokemon WHERE id = $1 AND user_id = $2", [pokemonDbId, userId]);
  if (result.rows.length === 0) {
    return message.reply("That Pokemon was not found in your collection.");
  }

  if (result.rows[0].favorite) {
    return message.reply("You cannot release a favorited Pokemon! Unfavorite it first.");
  }

  const lock = await getPokemonLock(pokemonDbId);
  if (lock) {
    return message.reply(`You cannot release a Pokemon that is ${lock.label}! Remove it from there first.`);
  }

  if (user.rows[0].selected_pokemon_id === pokemonDbId) {
    return message.reply("You cannot release your selected Pokemon! Select a different one first.");
  }

  const p = result.rows[0];
  const data = getPokemonById(p.pokemon_id);
  const name = p.nickname || speciesName(data, p.pokemon_id);
  const heldItem = p.held_item && p.held_item !== "hand_held_color_pouch" ? SHOP_ITEMS[p.held_item] : null;
  const heldNote = heldItem ? `\n🎒 Its held **${heldItem.name}** will be returned to your inventory.` : "";

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("release_confirm").setLabel("Confirm Release").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("release_cancel").setLabel("Cancel").setStyle(ButtonStyle.Secondary)
  );

  const embed = new EmbedBuilder()
    .setTitle("Release Pokemon?")
    .setDescription(`Are you sure you want to release **${name}** (Level ${p.level})?\nThis action cannot be undone!${heldNote}`)
    .setColor(0xff0000);

  const reply = await message.reply({ embeds: [embed], components: [row] });

  const collector = reply.createMessageComponentCollector({
    filter: (i) => i.user.id === userId,
    time: 30000,
    max: 1
  });

  collector.on("collect", async (interaction) => {
    if (interaction.customId !== "release_confirm") {
      return interaction.update({
        embeds: [new EmbedBuilder().setDescription("Release cancelled.").setColor(0x00ff00)],
        components: []
      }).catch(() => {});
    }

    const lateLock = await getPokemonLock(pokemonDbId);
    if (lateLock) {
      return interaction.update({
        embeds: [new EmbedBuilder().setDescription(`Release blocked — this Pokémon is now ${lateLock.label}.`).setColor(0xe67e22)],
        components: []
      }).catch(() => {});
    }

    const client = await pool.connect();
    let returnedItem = null;
    try {
      await client.query("BEGIN");
      const fresh = await client.query("SELECT * FROM pokemon WHERE id = $1 AND user_id = $2 FOR UPDATE", [pokemonDbId, userId]);
      if (fresh.rows.length === 0) {
        await client.query("ROLLBACK");
        return interaction.update({
          embeds: [new EmbedBuilder().setDescription("That Pokémon is no longer in your collection.").setColor(0xe67e22)],
          components: []
        }).catch(() => {});
      }
      if (fresh.rows[0].favorite) {
        await client.query("ROLLBACK");
        return interaction.update({
          embeds: [new EmbedBuilder().setDescription("That Pokémon was favorited and cannot be released.").setColor(0xe67e22)],
          components: []
        }).catch(() => {});
      }
      const listed = await client.query("SELECT 1 FROM market_listings WHERE pokemon_db_id = $1 LIMIT 1", [pokemonDbId]);
      const selCheck = await client.query("SELECT selected_pokemon_id FROM users WHERE user_id = $1 FOR UPDATE", [userId]);
      if (listed.rows.length > 0 || selCheck.rows[0]?.selected_pokemon_id === pokemonDbId) {
        await client.query("ROLLBACK");
        return interaction.update({
          embeds: [new EmbedBuilder().setDescription("That Pokémon can no longer be released (it is selected or listed).").setColor(0xe67e22)],
          components: []
        }).catch(() => {});
      }

      const item = fresh.rows[0].held_item;
      if (item && item !== "hand_held_color_pouch") {
        await client.query(
          `INSERT INTO user_inventory (user_id, item_id, quantity) VALUES ($1, $2, 1)
           ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = user_inventory.quantity + 1`,
          [userId, item]
        );
        returnedItem = SHOP_ITEMS[item]?.name || item;
      }

      await client.query("DELETE FROM pokemon WHERE id = $1 AND user_id = $2", [pokemonDbId, userId]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      console.error("Release failed:", err);
      return interaction.update({
        embeds: [new EmbedBuilder().setDescription("Failed to release Pokémon. Please try again.").setColor(0xe74c3c)],
        components: []
      }).catch(() => {});
    } finally {
      client.release();
    }

    const retText = returnedItem ? `\n🎒 Returned **${returnedItem}** to your inventory.` : "";
    await interaction.update({
      embeds: [new EmbedBuilder().setDescription(`**${name}** has been released. Goodbye! 👋${retText}`).setColor(0xff0000)],
      components: []
    }).catch(() => {});
  });

  collector.on("end", (collected) => {
    if (collected.size === 0) {
      reply.edit({
        embeds: [new EmbedBuilder().setDescription("⏰ Release prompt timed out.").setColor(0x95a5a6)],
        components: []
      }).catch(() => {});
    }
  });
}

module.exports = { name: "release", aliases: ["rel"], description: "Release a Pokemon", execute };
