const { EmbedBuilder } = require("discord.js");
const { pool } = require("../database");
const { SHOP_ITEMS } = require("../data/shopItems");
const { getPokemonById } = require("../data/pokemonLoader");
const { speciesName } = require("../utils/helpers");

function addChunkedField(embed, title, lines, emptyFallback) {
  if (!lines.length) {
    embed.addFields({ name: title, value: emptyFallback, inline: false });
    return;
  }
  let buf = "";
  let part = 1;
  for (const line of lines) {
    if (buf.length + line.length + 1 > 1000) {
      embed.addFields({ name: part === 1 ? title : `${title} (${part})`, value: buf, inline: false });
      buf = line;
      part++;
    } else {
      buf = buf ? `${buf}\n${line}` : line;
    }
  }
  if (buf) {
    embed.addFields({ name: part === 1 ? title : `${title} (${part})`, value: buf, inline: false });
  }
}

async function execute(message, args, spawns, prefix) {
  const userId = message.author.id;

  const user = await pool.query("SELECT * FROM users WHERE user_id = $1 AND started = TRUE", [userId]);
  if (user.rows.length === 0) return message.reply(`You haven't started yet! Use \`${prefix}start\` to begin.`);

  const [inv, allPokemon] = await Promise.all([
    pool.query("SELECT * FROM user_inventory WHERE user_id = $1 AND quantity > 0 ORDER BY item_id", [userId]),
    pool.query("SELECT id, pokemon_id, nickname, held_item FROM pokemon WHERE user_id = $1 ORDER BY id ASC", [userId])
  ]);

  const embed = new EmbedBuilder()
    .setTitle(`🎒 ${message.author.username}'s Backpack`)
    .setColor(0x9b59b6);

  const bagLines = [];
  for (const row of inv.rows) {
    const item = SHOP_ITEMS[row.item_id];
    if (item) bagLines.push(`${item.emoji} **${item.name}** x${row.quantity}`);
  }
  addChunkedField(embed, "📦 Items", bagLines, "Your backpack is empty!");

  const heldLines = [];
  allPokemon.rows.forEach((p, idx) => {
    if (!p.held_item) return;
    const pos = idx + 1;
    const data = getPokemonById(p.pokemon_id);
    const name = p.nickname || speciesName(data, p.pokemon_id);
    const item = SHOP_ITEMS[p.held_item];
    const itemDisplay = item ? `${item.emoji} ${item.name}` : p.held_item;
    heldLines.push(`\`#${pos}\` **${name}** → ${itemDisplay}`);
  });
  if (heldLines.length > 0) {
    addChunkedField(embed, "🔗 Held by Pokémon", heldLines, "None");
  }

  embed.setFooter({ text: `Use ${prefix}shop hold <item> <number> | ${prefix}shop unhold <number>` });

  return message.channel.send({ embeds: [embed] });
}

module.exports = { name: "inventory", aliases: ["inv", "bag", "backpack"], description: "View your item backpack", execute };
