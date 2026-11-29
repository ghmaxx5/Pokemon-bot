const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { pool } = require("../database");
const { getPokemonById, getPokemonByName, getPokemonImage, getAllPokemon, searchPokemon } = require("../data/pokemonLoader");
const { canMegaEvolve, canMegaEvolveY, canGmax, getMegaData, getMegaYData, getGmaxData } = require("../data/mega");
const { capitalize, speciesName, getRegion, getTypeEmoji } = require("../utils/helpers");
const { getRarityInfo } = require("../data/rarity");
const { MEGA_ART, GMAX_ART, artworkUrl } = require("../utils/formSprite");

let cachedEvoFrom = null;
function buildEvoFromMap() {
  if (cachedEvoFrom) return cachedEvoFrom;
  const allPokemon = getAllPokemon();
  const evoFrom = {};
  for (const [, p] of allPokemon) {
    if (p.evolutionTo && p.evolutionTo.length > 0) {
      for (const e of p.evolutionTo) {
        const target = getPokemonByName(e.to);
        if (target) {
          evoFrom[target.id] = { fromName: p.name, fromId: p.id, method: e };
        }
      }
    }
  }
  cachedEvoFrom = evoFrom;
  return cachedEvoFrom;
}

function getFullEvoChain(pokemonId) {
  const evoFrom = buildEvoFromMap();

  let baseId = pokemonId;
  const walked = new Set();
  while (evoFrom[baseId] && !walked.has(baseId)) {
    walked.add(baseId);
    baseId = evoFrom[baseId].fromId;
  }

  const chain = [];
  const visited = new Set();
  function traverse(id) {
    if (visited.has(id)) return;
    visited.add(id);
    const p = getPokemonById(id);
    if (!p) return;
    chain.push(p);
    if (p.evolutionTo) {
      for (const e of p.evolutionTo) {
        const target = getPokemonByName(e.to);
        if (target) traverse(target.id);
      }
    }
  }
  traverse(baseId);
  return chain;
}

function formatEvoMethod(evo) {
  if (evo.level) return `Lv.${evo.level}`;
  if (evo.item) return capitalize(evo.item.replace(/-/g, " "));
  return "Special";
}

function buildMainEmbed(data, userId, caught) {
  const typeStr = data.types.map(t => `${getTypeEmoji(t)} ${capitalize(t)}`).join(" / ");
  const region = data.region || getRegion(data.baseForm || data.id).name;
  const displayName = speciesName(data, data.id);
  const rarity = getRarityInfo(data);

  // Catchable status
  let catchableStr;
  if (data.isEventPokemon) {
    catchableStr = `🎉 Event Only`;
  } else if (data.isCatchable === false) {
    catchableStr = "❌ Not Catchable";
  } else {
    catchableStr = "✅ Catchable";
  }

  const embed = new EmbedBuilder()
    .setTitle(`#${data.id} — ${displayName}`)
    .setDescription(`${data.genus || "Pokémon"}\n**Type:** ${typeStr}\n**Region:** ${region}`)
    .addFields(
      { name: "Base Stats", value: `HP: ${data.baseStats.hp} | ATK: ${data.baseStats.atk} | DEF: ${data.baseStats.def}\nSpA: ${data.baseStats.spatk} | SpD: ${data.baseStats.spdef} | SPD: ${data.baseStats.spd}`, inline: false },
      { name: "Height", value: `${(data.height / 10).toFixed(1)}m`, inline: true },
      { name: "Weight", value: `${(data.weight / 10).toFixed(1)}kg`, inline: true },
      { name: "Caught", value: caught ? "Yes ✅" : "No ❌", inline: true },
      { name: "Catchable", value: catchableStr, inline: true },
      { name: "Rarity", value: `${rarity.emoji} ${rarity.label}`, inline: true }
    )
    .setImage(getPokemonImage(data.id))
    .setColor(data.isEventPokemon ? 0xf72585 : rarity.color || 0xe74c3c);

  if (data.isEventPokemon) {
    embed.addFields({ name: "🎊 Event", value: data.eventName || "Special Event", inline: true });
  }
  if (data.description) embed.addFields({ name: "Description", value: data.description.substring(0, 1024), inline: false });

  return embed;
}

function buildShinyEmbed(data, caught) {
  const typeStr = data.types.map(t => `${getTypeEmoji(t)} ${capitalize(t)}`).join(" / ");
  const region = data.region || getRegion(data.baseForm || data.id).name;
  const displayName = speciesName(data, data.id);

  let catchableStr;
  if (data.isEventPokemon) catchableStr = "🎉 Event Only";
  else if (data.isCatchable === false) catchableStr = "❌ Not Catchable";
  else catchableStr = "✅ Catchable";

  const embed = new EmbedBuilder()
    .setTitle(`#${data.id} — ✨ Shiny ${displayName}`)
    .setDescription(`${data.genus || "Pokémon"}\n**Type:** ${typeStr}\n**Region:** ${region}`)
    .addFields(
      { name: "Base Stats", value: `HP: ${data.baseStats.hp} | ATK: ${data.baseStats.atk} | DEF: ${data.baseStats.def}\nSpA: ${data.baseStats.spatk} | SpD: ${data.baseStats.spdef} | SPD: ${data.baseStats.spd}`, inline: false },
      { name: "Shiny Rate", value: "1/4096 (1/2048 with Shiny Charm)", inline: true },
      { name: "Caught", value: caught ? "Yes ✅" : "No ❌", inline: true },
      { name: "Catchable", value: catchableStr, inline: true }
    )
    .setImage(getPokemonImage(data.id, true))
    .setColor(data.isEventPokemon ? 0xffd700 : 0xf1c40f)
    .setFooter({ text: "✨ Shiny Form" });

  return embed;
}

function getFormName(name) {
  return name.toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/\s+/g, "-");
}

function buildMegaEmbed(data, megaData) {
  const typeStr = megaData.types.map(t => `${getTypeEmoji(t)} ${capitalize(t)}`).join(" / ");

  const boostStr = Object.entries(megaData.statBoost)
    .filter(([, v]) => v !== 0)
    .map(([k, v]) => `${k.toUpperCase()}: ${v > 0 ? "+" : ""}${v}`)
    .join(" | ");

  const label = megaData.isPrimal ? "Primal Reversion" : "Mega Evolution";
  const megaImage = megaData.imageUrl
    || (megaData.artId ? artworkUrl(megaData.artId) : null)
    || (MEGA_ART[data.id] ? artworkUrl(MEGA_ART[data.id]) : null)
    || getPokemonImage(data.id);

  const embed = new EmbedBuilder()
    .setTitle(`#${data.id} — ${megaData.name}`)
    .setDescription(`${label}\n**Type:** ${typeStr}`)
    .addFields(
      { name: "Base Stats", value: `HP: ${data.baseStats.hp} | ATK: ${data.baseStats.atk} | DEF: ${data.baseStats.def}\nSpA: ${data.baseStats.spatk} | SpD: ${data.baseStats.spdef} | SPD: ${data.baseStats.spd}`, inline: false },
      { name: "Stat Boosts", value: boostStr || "None", inline: false },
      { name: "Requires", value: "Mega Stone (held item)", inline: true }
    )
    .setImage(megaImage)
    .setColor(0x9b59b6)
    .setFooter({ text: `🔮 ${label}` });

  return embed;
}

function buildGmaxEmbed(data, gmaxData) {
  const movesStr = gmaxData.gmaxMoves
    .map(m => `${getTypeEmoji(m.type)} **${m.name}** — Power: ${m.power || "—"} | Acc: ${m.accuracy}%`)
    .join("\n");

  const gmaxImage = gmaxData.gmaxImageUrl
    || (GMAX_ART[data.id] ? artworkUrl(GMAX_ART[data.id]) : null)
    || getPokemonImage(data.id);

  const embed = new EmbedBuilder()
    .setTitle(`#${data.id} — ${gmaxData.name}`)
    .setDescription(`Gigantamax Form\n**Duration:** 3 turns | **HP:** 1.5x`)
    .addFields(
      { name: "G-Max Moves", value: movesStr, inline: false },
      { name: "Requires", value: "G-Max Ring (held item)", inline: true }
    )
    .setImage(gmaxImage)
    .setColor(0xe91e63)
    .setFooter({ text: "💥 Gigantamax Form" });

  return embed;
}

function buildEvolutionEmbed(data) {
  const chain = getFullEvoChain(data.id);

  let evoStr = "";
  const seen = new Set();

  function buildChainStr(id, depth = 0) {
    const p = getPokemonById(id);
    if (!p || seen.has(id)) return;
    seen.add(id);

    const indent = depth > 0 ? "　".repeat(depth) + "↳ " : "";
    const highlight = id === data.id ? "**" : "";
    evoStr += `${indent}${highlight}#${p.id} ${speciesName(p, p.id)}${highlight}\n`;

    if (p.evolutionTo) {
      for (const e of p.evolutionTo) {
        const target = getPokemonByName(e.to);
        if (target) {
          const method = formatEvoMethod(e);
          evoStr += `${"　".repeat(depth + 1)}*(${method})*\n`;
          buildChainStr(target.id, depth + 1);
        }
      }
    }
  }

  let baseId = data.id;
  const evoFrom = buildEvoFromMap();
  const walked = new Set();
  while (evoFrom[baseId] && !walked.has(baseId)) {
    walked.add(baseId);
    baseId = evoFrom[baseId].fromId;
  }
  buildChainStr(baseId);

  if (!evoStr || chain.length <= 1) {
    evoStr = `#${data.id} ${speciesName(data, data.id)} does not evolve.`;
  }

  const embed = new EmbedBuilder()
    .setTitle(`#${data.id} — ${speciesName(data, data.id)} — Evolution Chain`)
    .setDescription(evoStr.substring(0, 4000))
    .setThumbnail(getPokemonImage(data.id))
    .setColor(0x2ecc71)
    .setFooter({ text: "🔄 Evolution Chain" });

  return embed;
}

function buildButtons(data, activeView) {
  const megaData = canMegaEvolve(data.id);
  const megaYData = canMegaEvolveY(data.id);
  const gmaxData = canGmax(data.id);

  const buttons = [
    new ButtonBuilder()
      .setCustomId(`dex_normal_${data.id}`)
      .setLabel("Normal")
      .setEmoji("📋")
      .setStyle(activeView === "normal" ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(activeView === "normal"),
    new ButtonBuilder()
      .setCustomId(`dex_shiny_${data.id}`)
      .setLabel("Shiny")
      .setEmoji("✨")
      .setStyle(activeView === "shiny" ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(activeView === "shiny"),
    new ButtonBuilder()
      .setCustomId(`dex_evolution_${data.id}`)
      .setLabel("Evolution")
      .setEmoji("🔄")
      .setStyle(activeView === "evolution" ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(activeView === "evolution")
  ];

  if (megaData) {
    const label = megaData.isPrimal ? "Primal" : (megaYData ? "Mega X" : "Mega");
    buttons.push(
      new ButtonBuilder()
        .setCustomId(`dex_mega_${data.id}`)
        .setLabel(label)
        .setEmoji("🔮")
        .setStyle(activeView === "mega" ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setDisabled(activeView === "mega")
    );
  }

  if (megaYData) {
    buttons.push(
      new ButtonBuilder()
        .setCustomId(`dex_megay_${data.id}`)
        .setLabel("Mega Y")
        .setEmoji("🔮")
        .setStyle(activeView === "megay" ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setDisabled(activeView === "megay")
    );
  }

  if (gmaxData) {
    buttons.push(
      new ButtonBuilder()
        .setCustomId(`dex_gmax_${data.id}`)
        .setLabel("G-Max")
        .setEmoji("💥")
        .setStyle(activeView === "gmax" ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setDisabled(activeView === "gmax")
    );
  }

  const rows = [];
  for (let i = 0; i < buttons.length; i += 5) {
    rows.push(new ActionRowBuilder().addComponents(buttons.slice(i, i + 5)));
  }
  return rows;
}

/** Resolves direct form queries like "charizard y", "mega charizard y", "gmax pikachu", "shiny eevee". */
function parseFormQuery(rawQuery) {
  const q = rawQuery.replace(/-/g, " ").replace(/\s+/g, " ").trim();
  const candidates = [];

  // e.g. "mega charizard y", "charizard mega y", "charizard y", "mega y charizard"
  let m;
  if ((m = q.match(/^(?:mega\s+)?(.+?)\s+(?:mega\s+)?([xy])$/))) {
    candidates.push({ name: m[1].trim(), view: m[2] === "y" ? "megay" : "mega" });
  }
  if ((m = q.match(/^mega\s+([xy])\s+(.+)$/))) {
    candidates.push({ name: m[2].trim(), view: m[1] === "y" ? "megay" : "mega" });
  }
  if ((m = q.match(/^(?:mega|primal)\s+(.+)$/)) || (m = q.match(/^(.+?)\s+(?:mega|primal)$/))) {
    candidates.push({ name: m[1].trim(), view: "mega" });
  }
  if ((m = q.match(/^(?:gmax|gigantamax)\s+(.+)$/)) || (m = q.match(/^(.+?)\s+(?:gmax|gigantamax)$/))) {
    candidates.push({ name: m[1].trim(), view: "gmax" });
  }
  if ((m = q.match(/^shiny\s+(.+)$/)) || (m = q.match(/^(.+?)\s+shiny$/))) {
    candidates.push({ name: m[1].trim(), view: "shiny" });
  }

  for (const cand of candidates) {
    const found = getPokemonByName(cand.name);
    if (!found) continue;
    if (cand.view === "megay" && canMegaEvolveY(found.id)) return { data: found, view: "megay" };
    if (cand.view === "mega" && canMegaEvolve(found.id)) return { data: found, view: "mega" };
    if (cand.view === "gmax" && canGmax(found.id)) return { data: found, view: "gmax" };
    if (cand.view === "shiny") return { data: found, view: "shiny" };
  }
  return null;
}

async function execute(message, args, spawns, prefix) {
  const userId = message.author.id;

  if (args.length === 0) {
    const dexResult = await pool.query("SELECT COUNT(DISTINCT pokemon_id) as count FROM pokedex WHERE user_id = $1", [userId]);
    const totalCaught = parseInt(dexResult.rows[0].count);
    const totalPokemon = getAllPokemon().size;

    const embed = new EmbedBuilder()
      .setTitle(`${message.author.username}'s Pokédex`)
      .setDescription(
        `You've registered **${totalCaught}/${totalPokemon}** Pokémon in your Pokédex!\n\n` +
        `Completion: **${((totalCaught / totalPokemon) * 100).toFixed(1)}%**\n\n` +
        `Use \`${prefix}dex <name>\` to view a Pokémon entry.\nExample: \`${prefix}dex charizard\``
      )
      .setColor(0xe74c3c);

    return message.channel.send({ embeds: [embed] });
  }

  const query = args.join(" ").toLowerCase().trim();

  let data = null;
  let initialView = "normal";
  if (/^\d+$/.test(query)) {
    const idNum = parseInt(query, 10);
    if (idNum <= 2147483647) data = getPokemonById(idNum);
  }
  if (!data) {
    data = getPokemonByName(query);
  }
  if (!data) {
    const formMatch = parseFormQuery(query);
    if (formMatch) {
      data = formMatch.data;
      initialView = formMatch.view;
    }
  }
  if (!data) {
    const results = searchPokemon(query);
    if (results.length === 1) {
      data = results[0];
    } else if (results.length > 1) {
      const list = results.slice(0, 10).map(p => `#${p.id} ${speciesName(p, p.id)}`).join("\n");
      const embed = new EmbedBuilder()
        .setTitle("Multiple Pokémon Found")
        .setDescription(`Did you mean one of these?\n\n${list}\n\nUse \`${prefix}dex <exact name>\` to view one.`)
        .setColor(0xf39c12);
      return message.channel.send({ embeds: [embed] });
    }
  }

  if (!data) return message.reply(`That Pokémon doesn't exist! Use \`${prefix}dex <name>\` (e.g. \`${prefix}dex pikachu\`).`);

  const caught = await pool.query("SELECT 1 FROM pokedex WHERE user_id = $1 AND pokemon_id = $2", [userId, data.id]);
  const hasCaught = caught.rows.length > 0;

  function renderViewEmbed(pData, view) {
    if (view === "shiny") return buildShinyEmbed(pData, hasCaught);
    if (view === "mega") {
      const megaInfo = getMegaData(pData.id);
      return megaInfo ? buildMegaEmbed(pData, megaInfo) : buildMainEmbed(pData, userId, hasCaught);
    }
    if (view === "megay") {
      const megaYInfo = getMegaYData(pData.id);
      return megaYInfo ? buildMegaEmbed(pData, megaYInfo) : buildMainEmbed(pData, userId, hasCaught);
    }
    if (view === "gmax") {
      const gmaxInfo = getGmaxData(pData.id);
      return gmaxInfo ? buildGmaxEmbed(pData, gmaxInfo) : buildMainEmbed(pData, userId, hasCaught);
    }
    if (view === "evolution") return buildEvolutionEmbed(pData);
    return buildMainEmbed(pData, userId, hasCaught);
  }

  const embed = renderViewEmbed(data, initialView);
  const rows = buildButtons(data, initialView);

  const msg = await message.channel.send({ embeds: [embed], components: rows });

  const collector = msg.createMessageComponentCollector({
    filter: (i) => i.user.id === userId,
    time: 120000
  });

  collector.on("collect", async (interaction) => {
    const [, view, idStr] = interaction.customId.split("_");
    const pokemonId = parseInt(idStr);
    const pData = getPokemonById(pokemonId);
    if (!pData) return;

    const newEmbed = renderViewEmbed(pData, view);
    const newRows = buildButtons(pData, view);
    await interaction.update({ embeds: [newEmbed], components: newRows }).catch(() => {});
  });

  collector.on("end", async () => {
    try {
      const disabledRows = buildButtons(data, "none");
      disabledRows.forEach(r => r.components.forEach(btn => btn.setDisabled(true)));
      await msg.edit({ components: disabledRows });
    } catch (e) {}
  });
}

module.exports = { name: "dex", aliases: ["pokedex", "d"], description: "View Pokédex entry by name", execute };
