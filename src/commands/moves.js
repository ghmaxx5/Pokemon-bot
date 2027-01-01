const { EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { pool } = require("../database");
const { getPokemonById } = require("../data/pokemonLoader");
const { capitalize, speciesName, getTypeEmoji } = require("../utils/helpers");
const { getAvailableMoves } = require("../data/learnsets");
const { getPokemonLock } = require("../utils/lockHelper");
const { getPokemonIdByPosition } = require("../utils/positionHelper");
const { getMoveByName } = require("../data/moves");

function buildSelectRows(availableMoves) {
  const rows = [];
  for (let offset = 0; offset < availableMoves.length && rows.length < 4; offset += 25) {
    const chunk = availableMoves.slice(offset, offset + 25);
    const start = offset + 1;
    const end = offset + chunk.length;
    const placeholder = availableMoves.length > 25
      ? `Quick equip moves (${start}–${end})...`
      : "Quick equip a move to next open slot...";

    rows.push(
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`move_equip_select_${rows.length + 1}`)
          .setPlaceholder(placeholder)
          .addOptions(chunk.map(m => ({
            label: m.name,
            description: `${capitalize(m.type)} | Pow: ${m.power} | Acc: ${m.accuracy}% | Lv.${m.learnLevel}`.slice(0, 100),
            value: `equip_${m.name}`,
            emoji: getTypeEmoji(m.type)
          })))
      )
    );
  }
  return rows;
}

async function execute(message, args, spawns, prefix) {
  const userId = message.author.id;

  const user = await pool.query("SELECT * FROM users WHERE user_id = $1 AND started = TRUE", [userId]);
  if (user.rows.length === 0) return message.reply(`You haven't started yet! Use \`${prefix}start\` to begin.`);

  let pokemonDbId;
  let cmdArgs = args;
  if (args.length > 0 && /^\d+$/.test(args[0])) {
    const position = parseInt(args[0], 10);
    pokemonDbId = await getPokemonIdByPosition(userId, position);
    if (!pokemonDbId) return message.reply("That Pokemon was not found in your collection.");
    cmdArgs = args.slice(1);
  } else {
    pokemonDbId = user.rows[0].selected_pokemon_id;
  }

  if (!pokemonDbId) return message.reply(`Select a Pokemon first or specify a position! Use \`${prefix}select <number>\`.`);

  const result = await pool.query("SELECT * FROM pokemon WHERE id = $1 AND user_id = $2", [pokemonDbId, userId]);
  if (result.rows.length === 0) return message.reply("That Pokemon was not found in your collection.");

  const p = result.rows[0];
  const data = getPokemonById(p.pokemon_id);
  if (!data) return message.reply("Pokemon data not found.");

  const pokeName = p.nickname || speciesName(data, p.pokemon_id);
  const sub = (cmdArgs[0] || "").toLowerCase();

  if (sub === "set" || sub === "equip") {
    return handleEquipMove(message, cmdArgs, p, data, pokeName, userId, prefix);
  }

  const rawMoves = getAvailableMoves(data.types, p.level, p.pokemon_id);
  const seenMoves = new Set();
  const availableMoves = rawMoves.filter(m => {
    if (seenMoves.has(m.name)) return false;
    seenMoves.add(m.name);
    return true;
  });
  const equippedMoves = [p.move1, p.move2, p.move3, p.move4].filter(Boolean);

  let moveList = "";
  for (let i = 0; i < availableMoves.length; i++) {
    const m = availableMoves[i];
    const equipped = equippedMoves.includes(m.name);
    const emoji = getTypeEmoji(m.type);
    const eqMark = equipped ? " **[EQUIPPED]**" : "";
    moveList += `${emoji} **${m.name}** — ${capitalize(m.type)} | Power: ${m.power} | Acc: ${m.accuracy}% | Lv.${m.learnLevel}${eqMark}\n`;
  }

  if (moveList.length > 3500) {
    moveList = moveList.substring(0, 3400) + "\n... and more!";
  }

  const buildMainDesc = (slots) =>
    `**Level:** ${p.level} | **Available Moves:** ${availableMoves.length}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `**Equipped Moves:**\n` +
    formatEquippedMoves(slots, availableMoves, data.types, prefix) + "\n\n" +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `**All Available Moves:**\n${moveList}`;

  const embed = new EmbedBuilder()
    .setTitle(`${p.shiny ? "✨ " : ""}${pokeName}'s Moves`)
    .setDescription(buildMainDesc([p.move1, p.move2, p.move3, p.move4]))
    .setColor(0x3498db)
    .setFooter({ text: `Use ${prefix}moves set <slot 1-4> <move name> to equip a move` });

  if (availableMoves.length > 4) {
    const selectRows = buildSelectRows(availableMoves);
    const reply = await message.channel.send({ embeds: [embed], components: selectRows });

    // This menu stays open for 90 seconds, long enough to trade or sell the Pokemon.
    const noLongerYours = { content: "That Pokémon is no longer in your collection.", embeds: [], components: [] };

    const collector = reply.createMessageComponentCollector({
      filter: (i) => i.user.id === userId,
      time: 90000,
      max: 12
    });

    collector.on("collect", async (interaction) => {
      try {
        if (interaction.customId.startsWith("move_equip_select")) {
          const moveName = interaction.values[0].replace("equip_", "");

          const lock = await getPokemonLock(p.id);
          if (lock) {
            return interaction.reply({ content: `You cannot change moves on this Pokémon — it's ${lock.label}.`, ephemeral: true }).catch(() => {});
          }

          const current = await pool.query("SELECT move1, move2, move3, move4 FROM pokemon WHERE id = $1 AND user_id = $2", [p.id, userId]);
          const row = current.rows[0];
          if (!row) return interaction.update(noLongerYours).catch(() => {});
          const slots = [row.move1, row.move2, row.move3, row.move4];

          if (slots.includes(moveName)) {
            return interaction.reply({ content: `**${moveName}** is already equipped!`, ephemeral: true }).catch(() => {});
          }

          const slotIdx = slots.findIndex(s => !s);
          if (slotIdx === -1) {
            const replaceRow = new ActionRowBuilder();
            for (let i = 0; i < 4; i++) {
              replaceRow.addComponents(
                new ButtonBuilder()
                  .setCustomId(`replace_${i}_${moveName}`)
                  .setLabel(`Slot ${i + 1}: ${slots[i] || "Empty"}`.substring(0, 80))
                  .setStyle(ButtonStyle.Secondary)
              );
            }
            replaceRow.addComponents(
              new ButtonBuilder()
                .setCustomId("replace_cancel")
                .setLabel("Cancel")
                .setStyle(ButtonStyle.Danger)
            );
            const promptEmbed = EmbedBuilder.from(embed)
              .setDescription(`All 4 slots are full! Pick which slot to replace with **${moveName}**:\n\n` + formatEquippedMoves(slots, availableMoves, data.types, prefix));
            return interaction.update({ embeds: [promptEmbed], components: [replaceRow] }).catch(() => {});
          }

          const slotCol = `move${slotIdx + 1}`;
          await pool.query(`UPDATE pokemon SET ${slotCol} = $1 WHERE id = $2 AND user_id = $3`, [moveName, p.id, userId]);

          const moveEmoji = getTypeEmoji(availableMoves.find(m => m.name === moveName)?.type || "normal");
          const updatedSlots = [...slots];
          updatedSlots[slotIdx] = moveName;
          embed.setDescription(buildMainDesc(updatedSlots));

          await interaction.update({ embeds: [embed], components: selectRows }).catch(() => {});
          await interaction.followUp({
            content: `${moveEmoji} **${pokeName}** equipped **${moveName}** in slot ${slotIdx + 1}!`,
            ephemeral: true
          }).catch(() => {});
        } else if (interaction.customId === "replace_cancel") {
          const current = await pool.query("SELECT move1, move2, move3, move4 FROM pokemon WHERE id = $1 AND user_id = $2", [p.id, userId]);
          const row = current.rows[0];
          if (!row) return interaction.update(noLongerYours).catch(() => {});
          embed.setDescription(buildMainDesc([row.move1, row.move2, row.move3, row.move4]));
          await interaction.update({ embeds: [embed], components: selectRows }).catch(() => {});
        } else if (interaction.customId.startsWith("replace_")) {
          const lock = await getPokemonLock(p.id);
          if (lock) {
            return interaction.reply({ content: `You cannot change moves on this Pokémon — it's ${lock.label}.`, ephemeral: true }).catch(() => {});
          }

          const parts = interaction.customId.split("_");
          const slotIdx = parseInt(parts[1], 10);
          const moveName = parts.slice(2).join("_");

          const current = await pool.query("SELECT move1, move2, move3, move4 FROM pokemon WHERE id = $1 AND user_id = $2", [p.id, userId]);
          const row = current.rows[0];
          if (!row) return interaction.update(noLongerYours).catch(() => {});
          const slots = [row.move1, row.move2, row.move3, row.move4];
          if (slots.includes(moveName)) {
            embed.setDescription(buildMainDesc(slots));
            await interaction.update({ embeds: [embed], components: selectRows }).catch(() => {});
            return interaction.followUp({ content: `**${moveName}** is already equipped!`, ephemeral: true }).catch(() => {});
          }

          const oldMove = slots[slotIdx];
          const slotCol = `move${slotIdx + 1}`;
          await pool.query(`UPDATE pokemon SET ${slotCol} = $1 WHERE id = $2 AND user_id = $3`, [moveName, p.id, userId]);

          const moveEmoji = getTypeEmoji(availableMoves.find(m => m.name === moveName)?.type || "normal");
          slots[slotIdx] = moveName;
          embed.setDescription(buildMainDesc(slots));

          await interaction.update({ embeds: [embed], components: selectRows }).catch(() => {});
          await interaction.followUp({
            content: `${moveEmoji} **${pokeName}** replaced **${oldMove || "empty"}** with **${moveName}** in slot ${slotIdx + 1}!`,
            ephemeral: true
          }).catch(() => {});
        }
      } catch (err) {
        console.error("Moves interaction error:", err);
      }
    });

    collector.on("end", () => {
      reply.edit({ components: [] }).catch(() => {});
    });
  } else {
    message.channel.send({ embeds: [embed] });
  }
}

async function handleEquipMove(message, args, p, data, pokeName, userId, prefix) {
  if (args.length < 3) {
    return message.reply(`Usage: \`${prefix}moves set <slot 1-4> <move name>\`\nExample: \`${prefix}moves set 1 Flamethrower\``);
  }

  const lock = await getPokemonLock(p.id);
  if (lock) return message.reply(`You cannot change moves on this Pokémon — it's ${lock.label}.`);

  let slot = null;
  let moveTokens = [];

  if (/^[1-4]$/.test(args[1])) {
    slot = parseInt(args[1], 10);
    moveTokens = args.slice(2);
  } else if (/^[1-4]$/.test(args[args.length - 1])) {
    slot = parseInt(args[args.length - 1], 10);
    moveTokens = args.slice(1, -1);
  }

  if (!slot) {
    return message.reply(`Slot must be between 1 and 4! Example: \`${prefix}moves set 1 Flamethrower\``);
  }

  const moveName = moveTokens.join(" ");
  const rawMoves = getAvailableMoves(data.types, p.level, p.pokemon_id);
  const move = rawMoves.find(m => m.name.toLowerCase() === moveName.toLowerCase());

  if (!move) {
    return message.reply(`**${moveName}** is not available for this Pokemon at level ${p.level}! Use \`${prefix}moves\` to see available moves.`);
  }

  const currentSlots = [p.move1, p.move2, p.move3, p.move4];
  const existingIdx = currentSlots.findIndex(s => s && s.toLowerCase() === move.name.toLowerCase());
  if (existingIdx !== -1) {
    if (existingIdx === slot - 1) {
      return message.reply(`**${move.name}** is already equipped in slot ${slot}!`);
    }
    return message.reply(`**${move.name}** is already equipped in **slot ${existingIdx + 1}**! Pick a different move or overwrite slot ${existingIdx + 1}.`);
  }

  const slotCol = `move${slot}`;
  await pool.query(`UPDATE pokemon SET ${slotCol} = $1 WHERE id = $2 AND user_id = $3`, [move.name, p.id, userId]);

  const emoji = getTypeEmoji(move.type);
  return message.reply(`${emoji} **${pokeName}** learned **${move.name}** in slot ${slot}! (${capitalize(move.type)} | Power: ${move.power} | Acc: ${move.accuracy}%)`);
}

function formatEquippedMoves(slots, availableMoves, types, prefix) {
  const hasMoves = slots.some(Boolean);
  if (!hasMoves) return `No moves equipped yet! Use \`${prefix}moves set <slot> <move>\` to equip moves.`;

  let text = "";
  for (let i = 0; i < 4; i++) {
    const name = slots[i];
    if (name) {
      const moveData = availableMoves.find(m => m.name === name) || getMoveByName(name);
      const emoji = getTypeEmoji(moveData?.type || types[0] || "normal");
      text += `**Slot ${i + 1}:** ${emoji} ${name} (${capitalize(moveData?.type || "normal")} | Pow: ${moveData?.power ?? "?"} | Acc: ${moveData?.accuracy ?? "?"}%)\n`;
    } else {
      text += `**Slot ${i + 1}:** _Empty_\n`;
    }
  }
  return text;
}

module.exports = { name: "moves", aliases: ["moveset", "ms"], description: "View and equip moves for your Pokemon", execute };
