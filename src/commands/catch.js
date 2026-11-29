const { EmbedBuilder } = require("discord.js");
const { pool } = require("../database");
const { getPokemonById, getPokemonImage, stripFormSuffix } = require("../data/pokemonLoader");
const { generateIVs, randomNature, totalIV, speciesName } = require("../utils/helpers");
const { getRarityInfo } = require("../data/rarity");
const { formatNature } = require("../data/natures");

const BASE_SHINY_RATE = 1 / 4096;
const BOOSTED_SHINY_RATE = 1 / 2048;

async function execute(message, args, spawns, prefix) {
  const userId = message.author.id;
  const channelId = message.channel.id;

  const user = await pool.query("SELECT * FROM users WHERE user_id = $1 AND started = TRUE", [userId]);
  if (user.rows.length === 0) {
    return message.reply(`You haven't started yet! Use \`${prefix}start\` to begin your journey.`);
  }

  if (!args.length) {
    return message.reply(`Please specify the Pokemon name! Usage: \`${prefix}catch <name>\``);
  }

  const spawn = spawns.get(channelId);
  if (!spawn) {
    return message.reply("There is no wild Pokemon here right now!");
  }

  const guess = args.join(" ").toLowerCase().trim();
  const pokemonInfo = getPokemonById(spawn.pokemonId);
  if (!pokemonInfo) return;

  // Build accepted name variants — spaces, dashes, base species form, displayName all accepted
  const addVariants = (set, name) => {
    const n = String(name || "").toLowerCase().trim();
    if (!n) return;
    set.add(n);
    set.add(n.replace(/-/g, " "));
    set.add(n.replace(/\s+/g, "-"));
    const strippedForm = stripFormSuffix(n);
    if (strippedForm !== n) {
      set.add(strippedForm);
      set.add(strippedForm.replace(/-/g, " "));
      set.add(strippedForm.replace(/\s+/g, "-"));
    }
  };
  const acceptedSet = new Set();
  addVariants(acceptedSet, pokemonInfo.name);
  if (pokemonInfo.baseForm) {
    const baseData = getPokemonById(pokemonInfo.baseForm);
    if (baseData) addVariants(acceptedSet, baseData.name);
  }
  if (pokemonInfo.displayName) {
    addVariants(acceptedSet, pokemonInfo.displayName);
    // Also strip parentheses: "holi spirit greninja" from "holi spirit (greninja)"
    const stripped = pokemonInfo.displayName.toLowerCase().replace(/[()]/g, "").replace(/\s+/g, " ").trim();
    addVariants(acceptedSet, stripped);
  }

  const usingMasterBall = guess === "master ball" || guess === "masterball";
  if (!usingMasterBall && !acceptedSet.has(guess)) {
    return message.reply("That is not the right Pokemon!");
  }

  if (usingMasterBall) {
    const masterBall = await pool.query(
      "SELECT quantity FROM user_inventory WHERE user_id = $1 AND item_id = 'master_ball' AND quantity > 0",
      [userId]
    );
    if (masterBall.rows.length === 0 || masterBall.rows[0].quantity <= 0) {
      return message.reply(`You don't have a Master Ball! Buy one from the shop with \`${prefix}shop buy master ball\`.`);
    }
  }

  // Re-check spawn ownership synchronously after any awaits to prevent double-catches
  if (spawns.get(channelId) !== spawn) {
    return message.reply("Too late — someone else just caught that Pokémon!");
  }
  spawns.delete(channelId);

  const ivs = spawn.ivs || generateIVs();
  const nature = randomNature();
  // Event Pokemon are always caught at level 100
  const level = pokemonInfo.isEventPokemon ? 100 : Math.floor(Math.random() * 30) + 1;

  // For event Pokemon auto-equip their signature moves
  let move1 = null, move2 = null, move3 = null, move4 = null;
  let heldItem = null;
  if (pokemonInfo.isEventPokemon) {
    const { getAvailableMoves } = require("../data/learnsets");
    const eventMoves = getAvailableMoves(pokemonInfo.types, 100, pokemonInfo.id);
    move1 = eventMoves[0]?.name || null;
    move2 = eventMoves[1]?.name || null;
    move3 = eventMoves[2]?.name || null;
    move4 = eventMoves[3]?.name || null;
    heldItem = "hand_held_color_pouch";
  }

  let shiny = false;
  let usedCharm = false;
  let charmUsesRemaining = 0;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (usingMasterBall) {
      const mb = await client.query(
        "SELECT quantity FROM user_inventory WHERE user_id = $1 AND item_id = 'master_ball' FOR UPDATE",
        [userId]
      );
      if (mb.rows.length === 0 || mb.rows[0].quantity < 1) {
        await client.query("ROLLBACK");
        if (!spawns.has(channelId)) spawns.set(channelId, spawn);
        return message.reply(`You don't have a Master Ball! Buy one from the shop with \`${prefix}shop buy master ball\`.`);
      }
      await client.query("UPDATE user_inventory SET quantity = quantity - 1 WHERE user_id = $1 AND item_id = 'master_ball'", [userId]);
      await client.query("DELETE FROM user_inventory WHERE user_id = $1 AND item_id = 'master_ball' AND quantity <= 0", [userId]);
    }

    const shinyCharm = await client.query(
      "SELECT id, uses_left FROM user_boosts WHERE user_id = $1 AND boost_type = 'shiny_charm' AND uses_left > 0 ORDER BY id LIMIT 1 FOR UPDATE",
      [userId]
    );
    let shinyRate = BASE_SHINY_RATE;
    if (shinyCharm.rows.length > 0) {
      shinyRate = BOOSTED_SHINY_RATE;
      usedCharm = true;
      charmUsesRemaining = shinyCharm.rows[0].uses_left - 1;
      if (charmUsesRemaining <= 0) {
        await client.query("DELETE FROM user_boosts WHERE id = $1", [shinyCharm.rows[0].id]);
      } else {
        await client.query("UPDATE user_boosts SET uses_left = $1 WHERE id = $2", [charmUsesRemaining, shinyCharm.rows[0].id]);
      }
    }

    shiny = spawn.forceShiny ? true : Math.random() < shinyRate;

    await client.query(
      `INSERT INTO pokemon (user_id, pokemon_id, level, xp, shiny, iv_hp, iv_atk, iv_def, iv_spatk, iv_spdef, iv_spd, nature, original_owner, move1, move2, move3, move4, held_item)
       VALUES ($1, $2, $3, 0, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING id`,
      [userId, spawn.pokemonId, level, shiny, ivs.hp, ivs.atk, ivs.def, ivs.spatk, ivs.spdef, ivs.spd, nature, userId, move1, move2, move3, move4, heldItem]
    );

    await client.query(
      "INSERT INTO pokedex (user_id, pokemon_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [userId, spawn.pokemonId]
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    if (!spawns.has(channelId)) spawns.set(channelId, spawn);
    console.error("Catch transaction failed:", err);
    return message.reply("Something went wrong while catching — please try again!");
  } finally {
    client.release();
  }

  const iv = totalIV(ivs);
  const shinyText = shiny ? "✨ ***SHINY*** ✨ " : "";
  const pokeName = speciesName(pokemonInfo, spawn.pokemonId);
  const rarity = getRarityInfo(pokemonInfo);
  const natureStr = formatNature(nature);

  let desc = `${message.author} caught a ${shinyText}**Level ${level} ${pokeName}**!\n\n` +
    `**IV:** ${iv}%\n**Nature:** ${natureStr}\n**Rarity:** ${rarity.emoji} ${rarity.label}`;
  if (pokemonInfo.isEventPokemon) {
    desc += `\n🎨 **Held Item:** Hand-held Color Pouch auto-equipped!`;
    desc += `\n✦ **Moves:** ${[move1, move2, move3, move4].filter(Boolean).join(" | ")}`;
  }
  if (usingMasterBall) desc = `🟣 **Master Ball used!**\n\n` + desc;
  if (usedCharm) desc += `\n✨ *Shiny Charm active (${charmUsesRemaining} uses left)*`;

  const embed = new EmbedBuilder()
    .setTitle(`${shinyText}${usingMasterBall ? "🟣 " : ""}Congratulations!`)
    .setDescription(desc)
    .setThumbnail(getPokemonImage(spawn.pokemonId, shiny))
    .setColor(shiny ? 0xffd700 : usingMasterBall ? 0x9b59b6 : 0x2ecc71);

  message.channel.send({ embeds: [embed] });
}

module.exports = { name: "catch", aliases: ["c"], description: "Catch a wild Pokemon", execute };
