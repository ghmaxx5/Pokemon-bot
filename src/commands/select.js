const { pool } = require("../database");
const { getPokemonById } = require("../data/pokemonLoader");
const { speciesName } = require("../utils/helpers");
const { getPokemonIdByPosition } = require("../utils/positionHelper");
const { getPokemonLock } = require("../utils/lockHelper");

async function execute(message, args, spawns, prefix) {
  const userId = message.author.id;

  const user = await pool.query("SELECT 1 FROM users WHERE user_id = $1 AND started = TRUE", [userId]);
  if (user.rows.length === 0) {
    return message.reply(`You haven't started yet! Use \`${prefix}start\` to begin.`);
  }

  if (!args.length || !/^\d+$/.test(args[0])) {
    return message.reply(`Usage: \`${prefix}select <pokemon number>\``);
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

  const lock = await getPokemonLock(pokemonDbId);
  if (lock) {
    return message.reply(`You can't select a Pokemon that is ${lock.label}! Remove it from there first.`);
  }

  await pool.query("UPDATE users SET selected_pokemon_id = $1 WHERE user_id = $2", [pokemonDbId, userId]);

  const p = result.rows[0];
  const data = getPokemonById(p.pokemon_id);
  const name = p.nickname || speciesName(data, p.pokemon_id);
  const shiny = p.shiny ? "✨ " : "";

  message.reply(`Selected ${shiny}**${name}** (Level ${p.level}) as your active Pokemon!`);
}

module.exports = { name: "select", aliases: ["s"], description: "Select your active Pokemon", execute };
