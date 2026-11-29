const { pool } = require("../database");
const { getPokemonById } = require("../data/pokemonLoader");
const { speciesName } = require("../utils/helpers");
const { getPokemonIdByPosition } = require("../utils/positionHelper");
const { getPokemonLock } = require("../utils/lockHelper");

async function execute(message, args, spawns, prefix) {
  const userId = message.author.id;

  if (args.length < 1) {
    return message.reply(`Usage: \`${prefix}nickname <pokemon number> [new name]\` or \`${prefix}nickname <pokemon number> reset\``);
  }

  if (!/^\d+$/.test(args[0])) return message.reply("Please provide a valid Pokemon position number.");
  const position = parseInt(args[0], 10);

  const pokemonDbId = await getPokemonIdByPosition(userId, position);
  if (!pokemonDbId) {
    return message.reply("That Pokemon was not found in your collection.");
  }

  const lock = await getPokemonLock(pokemonDbId);
  if (lock) {
    return message.reply(`You cannot rename a Pokemon that is ${lock.label}. Remove it from there first.`);
  }

  const result = await pool.query("SELECT * FROM pokemon WHERE id = $1 AND user_id = $2", [pokemonDbId, userId]);
  if (result.rows.length === 0) {
    return message.reply("That Pokemon was not found in your collection.");
  }

  const data = getPokemonById(result.rows[0].pokemon_id);
  const originalName = speciesName(data, result.rows[0].pokemon_id);

  if (args.length === 1 || args[1].toLowerCase() === "reset") {
    await pool.query("UPDATE pokemon SET nickname = NULL WHERE id = $1 AND user_id = $2", [pokemonDbId, userId]);
    return message.reply(`Nickname for **${originalName}** has been reset.`);
  }

  const nickname = args.slice(1).join(" ").replace(/[\r\n]+/g, " ").trim().substring(0, 30);
  if (!nickname) {
    return message.reply("Nickname cannot be empty!");
  }
  await pool.query("UPDATE pokemon SET nickname = $1 WHERE id = $2 AND user_id = $3", [nickname, pokemonDbId, userId]);
  message.reply(`**${originalName}** is now nicknamed **${nickname}**!`);
}

module.exports = { name: "nickname", aliases: ["nick", "nn"], description: "Set a nickname for your Pokemon", execute };
