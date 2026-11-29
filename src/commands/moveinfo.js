const { EmbedBuilder } = require("discord.js");
const { capitalize, getTypeEmoji } = require("../utils/helpers");
const { getMoveByName } = require("../data/moves");

const MOVE_DESCRIPTIONS = {
  "Tackle": "A physical attack in which the user charges and slams into the target with its whole body.",
  "Quick Attack": "The user lunges at the target at a speed that makes it almost invisible. This move always goes first.",
  "Slam": "The target is slammed with a long tail, vines, or the like to inflict damage.",
  "Hyper Beam": "The target is attacked with a powerful beam. The user can't move on the next turn.",
  "Body Slam": "The user drops onto the target with its full body weight. This may also leave the target with paralysis.",
  "Take Down": "A reckless, full-body charge attack for slamming into the target. This also damages the user a little.",
  "Swift": "Star-shaped rays are shot at opposing Pokémon. This attack never misses.",
  "Giga Impact": "The user charges at the target using every bit of its power. The user can't move on the next turn.",
  "Swords Dance": "A frenetic dance to uplift the fighting spirit. This sharply raises the user's Attack stat.",
  "Agility": "The user relaxes and lightens its body to move faster. This sharply raises the user's Speed stat.",
  "Recover": "Restoring its own cells, the user restores its own HP by half of its max HP.",
  "Ember": "The target is attacked with small flames. This may also leave the target with a burn.",
  "Flamethrower": "The target is scorched with an intense blast of fire. This may also leave the target with a burn.",
  "Fire Blast": "The target is attacked with an intense blast of all-consuming fire. This may also leave the target with a burn.",
  "Fire Punch": "The target is punched with a fiery fist. This may also leave the target with a burn.",
  "Heat Wave": "The user attacks by exhaling hot breath on opposing Pokémon. This may also leave those Pokémon with a burn.",
  "Overheat": "The user attacks the target at full power. The attack's recoil harshly lowers the user's Sp. Atk stat.",
  "Flame Charge": "Cloaking itself in flame, the user attacks the target. This also raises the user's Speed stat.",
  "Will-O-Wisp": "The user shoots a sinister flame at the target to inflict a burn.",
  "Water Gun": "The target is blasted with a forceful shot of water.",
  "Surf": "The user attacks everything around it by swamping its surroundings with a giant wave.",
  "Hydro Pump": "The target is blasted by a huge volume of water launched under great pressure.",
  "Aqua Tail": "The user attacks by swinging its tail as if it were a vicious wave in a raging storm.",
  "Waterfall": "The user charges at the target and may make it flinch.",
  "Scald": "The user shoots boiling hot water at its target. This may also leave the target with a burn.",
  "Aqua Ring": "The user envelops itself in a veil made of water, restoring HP.",
  "Vine Whip": "The target is struck with slender, whiplike vines to inflict damage.",
  "Razor Leaf": "Sharp-edged leaves are launched to slash at opposing Pokémon. Critical hits land more easily.",
  "Solar Beam": "In this two-turn attack, the user gathers light, then blasts a bundled beam on the next turn.",
  "Leaf Blade": "The user handles a sharp leaf like a sword and attacks by cutting its target. Critical hits land more easily.",
  "Energy Ball": "The user draws power from nature and fires it at the target. This may also lower the target's Sp. Def stat.",
  "Giga Drain": "A nutrient-draining attack. The user's HP is restored by half the damage taken by the target.",
  "Synthesis": "The user restores its own HP using energy gathered from sunlight.",
  "Thunder Shock": "A jolt of electricity crashes down on the target to inflict damage. This may also leave the target with paralysis.",
  "Discharge": "The user strikes everything around it by letting loose a flare of electricity. May also cause paralysis.",
  "Thunderbolt": "A strong electric blast crashes down on the target. This may also leave the target with paralysis.",
  "Thunder": "A wicked thunderbolt is dropped on the target to inflict damage. This may also leave the target with paralysis.",
  "Volt Tackle": "The user electrifies itself and charges the target. This also damages the user quite a lot and may leave the target with paralysis.",
  "Wild Charge": "The user shrouds itself in electricity and smashes into the target. This also damages the user a little.",
  "Thunder Wave": "A weak electric charge is launched at the target. It causes paralysis if it hits.",
  "Ice Shard": "The user flash-freezes chunks of ice and hurls them at the target. This move always goes first.",
  "Icy Wind": "The user attacks with a gust of chilled air. It also lowers the target's Speed stat.",
  "Ice Beam": "The target is struck with an icy-cold beam of energy. This may also leave the target frozen.",
  "Blizzard": "A howling blizzard is summoned to strike opposing Pokémon. This may also leave them frozen.",
  "Ice Punch": "The target is punched with an icy fist. This may also leave the target frozen.",
  "Avalanche": "An attack move that strikes last with priority -4.",
  "Karate Chop": "The target is attacked with a sharp chop. Critical hits land more easily.",
  "Close Combat": "The user fights the target up close without guarding itself. This also lowers the user's Defense and Sp. Def stats.",
  "Brick Break": "The user attacks with a swift chop.",
  "Aura Sphere": "The user lets loose a blast of aura power from deep within its body at the target. This attack never misses.",
  "Dynamic Punch": "The user punches the target with full, concentrated power. This confuses the target if it hits.",
  "Focus Blast": "The user heightens its mental focus and unleashes its power. May lower the target's Sp. Def stat.",
  "Bulk Up": "The user tenses its muscles to bulk up its body, raising both its Attack and Defense stats.",
  "Poison Sting": "The user stabs the target with a poisonous stinger. This may also poison the target.",
  "Sludge Bomb": "Unsanitary sludge is hurled at the target. This may also poison the target.",
  "Poison Jab": "The target is stabbed with a tentacle, arm, or the like steeped in poison. This may also poison the target.",
  "Gunk Shot": "The user shoots filthy garbage at the target to attack. This may also poison the target.",
  "Venoshock": "A special attack that does double damage to a poisoned target.",
  "Toxic": "A move that leaves the target badly poisoned. Its poison damage worsens every turn.",
  "Mud Slap": "The user hurls mud in the target's face to inflict damage and lower its accuracy.",
  "Earthquake": "The user sets off an earthquake that strikes every Pokémon around it.",
  "Earth Power": "The user makes the ground under the target erupt with power. This may also lower the target's Sp. Def stat.",
  "Drill Run": "The user crashes into the target while rotating its body like a drill. Critical hits land more easily.",
  "Bulldoze": "The user strikes everything around it by stomping down on the ground. This lowers the Speed stat of those hit.",
  "Gust": "A gust of wind is whipped up by wings and launched at the target to inflict damage.",
  "Air Slash": "The user attacks with a blade of air that slices even the sky. This may also make the target flinch.",
  "Brave Bird": "The user tucks in its wings and charges from a low altitude. This also damages the user quite a lot.",
  "Hurricane": "The user attacks by wrapping its opponent in a fierce wind. This may also confuse the target.",
  "Aerial Ace": "The user confounds the target with speed, then slashes. This attack never misses regardless of accuracy or evasion changes.",
  "Dragon Ascent": "The user soars and then strikes its target by dropping out of the sky at high speed. This also lowers the user's Defense and Sp. Def stats.",
  "Roost": "The user lands and rests its body, restoring its HP by half of its max HP.",
  "Confusion": "The target is hit by a weak telekinetic force. This may also confuse the target.",
  "Psychic": "The target is hit by a strong telekinetic force. This may also lower the target's Sp. Def stat.",
  "Psyshock": "The user materializes an odd psychic wave to attack the target. This attack does physical damage.",
  "Zen Headbutt": "The user focuses its willpower to its head and attacks the target. This may also make the target flinch.",
  "Chromatic Burst": "The user fires a dazzling burst of prismatic psychic energy.",
  "Future Sight": "The user foresees an attack and blasts the target with concentrated psychic force.",
  "Calm Mind": "The user quietly focuses its mind and calms its spirit to raise its Sp. Atk and Sp. Def stats.",
  "Amnesia": "The user temporarily empties its mind to forget its concerns, sharply raising its Sp. Def stat.",
  "Bug Bite": "The user bites the target with sharp pincers.",
  "Bug Buzz": "The user generates a damaging sound wave by vibration. This may also lower the target's Sp. Def stat.",
  "X-Scissor": "The user slashes at the target by crossing its scythes or claws as if they were a pair of scissors.",
  "Signal Beam": "The user attacks with a sinister beam of light. This may also confuse the target.",
  "Megahorn": "Using its tough and impressive horn, the user rams into the target with no letup.",
  "Quiver Dance": "The user lightly performs a mystic dance that raises its Sp. Atk, Sp. Def, and Speed stats.",
  "Rock Throw": "The user picks up and throws a small rock at the target to attack.",
  "Stone Edge": "The user stabs the target from below with sharpened stones. Critical hits land more easily.",
  "Rock Slide": "Large boulders are hurled at opposing Pokémon to inflict damage. This may also make the target flinch.",
  "Power Gem": "The user attacks with a ray of light that sparkles as if it were made of gemstones.",
  "Head Smash": "The user attacks the target with a hazardous, full-power headbutt. This also damages the user terribly.",
  "Rock Polish": "The user polishes its body to reduce drag. This sharply raises the Speed stat.",
  "Lick": "The target is licked with a long tongue, causing damage. This may also leave the target with paralysis.",
  "Shadow Ball": "The user hurls a shadowy blob at the target. This may also lower the target's Sp. Def stat.",
  "Shadow Claw": "The user slashes with a sharp claw made from shadows. Critical hits land more easily.",
  "Phantom Force": "The user vanishes somewhere, then strikes the target with shadowy force.",
  "Hex": "This relentless attack does massive damage to a target affected by status conditions.",
  "Confuse Ray": "The target is exposed to a sinister ray that triggers confusion.",
  "Dragon Claw": "The user slashes the target with huge sharp claws.",
  "Draco Meteor": "Comets are summoned down from the sky onto the target. The user's Sp. Atk stat harshly falls.",
  "Dragon Pulse": "The target is attacked with a shock wave generated by the user's gaping mouth.",
  "Outrage": "The user rampages and attacks with overwhelming power, becoming confused afterward.",
  "Dragon Breath": "The user exhales a mighty gust that inflicts damage. This may also leave the target with paralysis.",
  "Dragon Dance": "The user vigorously performs a mystic, powerful dance that boosts its Attack and Speed stats.",
  "Eternabeam": "⚡ Eternatus fires a massive beam of energy that destroys everything in its path. The user must recharge on the next turn.",
  "Bite": "The target is bitten with viciously sharp fangs.",
  "Dark Pulse": "The user releases a horrible aura imbued with dark thoughts. May confuse the target.",
  "Crunch": "The user crunches up the target with sharp fangs. This may also lower the target's Defense stat.",
  "Night Slash": "The user slashes the target the instant an opportunity arises. Critical hits land more easily.",
  "Foul Play": "The user turns the target's power against it. The higher the target's Attack stat, the greater the damage.",
  "Nasty Plot": "The user stimulates its brain by thinking bad thoughts, sharply raising its Sp. Atk stat.",
  "Metal Claw": "The target is raked with steel claws. This may also raise the user's Attack stat.",
  "Iron Head": "The user slams the target with its steel-hard head. This may also make the target flinch.",
  "Flash Cannon": "The user gathers all its light energy and releases it all at once. This may also lower the target's Sp. Def stat.",
  "Meteor Mash": "The target is hit with a hard punch fired like a meteor. This may also raise the user's Attack stat.",
  "Iron Tail": "The target is slammed with a steel-hard tail. This may also lower the target's Defense stat.",
  "Iron Defense": "The user hardens its body's surface like iron, sharply raising its Defense stat.",
  "Moonblast": "Borrowing the power of the moon, the user attacks the target. This may also lower the target's Sp. Atk stat.",
  "Dazzling Gleam": "The user damages opposing Pokémon by emitting a powerful flash.",
  "Play Rough": "The user plays rough with the target and attacks it. This may also lower the target's Attack stat.",
  "Draining Kiss": "The user steals the target's HP with a kiss. Restores 75% of the damage dealt.",
  "Fairy Wind": "The user stirs up a fairy wind and strikes the target with it.",
  "Moonlight": "The user restores its own HP by half of its max HP.",
  "Coloursplash": "🎨 Holi Spirit Greninja hurls a burst of prismatic festival powder at the target. Exclusive to Holi Spirit (Greninja).",
  "Powder Bomb": "💣 Holi Spirit Greninja detonates a dense cloud of compressed color powder that may poison the target.",
  "Vibrant Wave": "🌊 Holi Spirit Greninja releases a cascading wave of vibrant colors that may confuse the target.",
  "Prismatic Shield": "🛡️ Holi Spirit Greninja wraps itself in a shimmering barrier of color powder, blocking all damage for one turn."
};

function summarizeEffect(move) {
  const eff = move.effect;
  const notes = [];
  if (move.neverMiss) notes.push("🎯 Never misses (bypasses accuracy & evasion)");
  if (move.isProtect || eff?.isProtect) notes.push("🛡️ Blocks attacks for one turn (consecutive uses less likely)");
  if (!eff) return notes;

  const ch = eff.chance !== undefined && eff.chance < 100 ? `${eff.chance}% chance` : null;
  if (eff.flinch) notes.push(`😨 May make target flinch${ch ? ` (${ch})` : ""}`);
  if (eff.status) notes.push(`💫 ${eff.target === "self" ? "Inflicts" : "May inflict"} **${capitalize(eff.status)}** on ${eff.target === "self" ? "user" : "target"}${ch ? ` (${ch})` : ""}`);
  if (eff.boost) {
    const parts = Object.entries(eff.boost).map(([k, v]) => `${k.toUpperCase()} ${v > 0 ? "+" : ""}${v}`).join(", ");
    notes.push(`📊 ${eff.target === "foe" ? "Target" : "User"} stats: **${parts}**${ch ? ` (${ch})` : ""}`);
  }
  if (eff.heal) notes.push(`💚 Restores **${Math.round(eff.heal * 100)}%** max HP`);
  if (eff.drain) notes.push(`🩸 Restores **${Math.round(eff.drain * 100)}%** of damage dealt`);
  if (eff.recoil) notes.push(`💢 User takes **${Math.round(eff.recoil * 100)}%** recoil damage`);
  if (eff.highCrit) notes.push("🎯 Increased critical hit ratio");
  if (eff.recharge) notes.push("⚡ User must recharge on the following turn");
  if (eff.charge) notes.push("✨ Two-turn attack (charges on turn 1, strikes turn 2)");
  if (eff.defensiveStat === "def") notes.push("⚔️ Calculates damage using target's physical Defense");
  if (eff.useTargetAttack) notes.push("⚔️ Uses target's Attack stat");
  if (eff.doubleIf) notes.push(`💥 Double power if target has ${eff.doubleIf === "poisoned" ? "Poison/Toxic" : "a status condition"}`);
  return notes;
}

async function execute(message, args, spawns, prefix) {
  if (args.length === 0) {
    return message.reply(`Usage: \`${prefix}moveinfo <move name>\`\nExample: \`${prefix}moveinfo Flamethrower\``);
  }

  const moveName = args.join(" ");
  const move = getMoveByName(moveName);

  if (!move) {
    return message.reply(`Move **${moveName}** not found! Check the spelling and try again.`);
  }

  const desc = MOVE_DESCRIPTIONS[move.name] || "A battle move used by Pokémon.";
  const priority = move.isProtect || move.effect?.isProtect ? 4 : (move.priority || 0);
  const category = move.category || (move.power > 0 ? "physical" : "status");
  const emoji = getTypeEmoji(move.type);
  const isEventMove = ["Coloursplash", "Powder Bomb", "Vibrant Wave", "Prismatic Shield"].includes(move.name);
  const isProtect = move.isProtect || move.effect?.isProtect;
  const isEternabeam = move.name === "Eternabeam";
  const notes = summarizeEffect(move);

  const catLabel = isProtect ? "🛡️ Status"
    : category === "physical" ? "💪 Physical"
    : category === "special" ? "🔮 Special"
    : "📊 Status";

  const prioLabel = priority > 0 ? `+${priority} (moves first)`
    : priority < 0 ? `${priority} (moves last)`
    : "0 (normal)";

  const embed = new EmbedBuilder()
    .setTitle(`${emoji} ${move.name}${isEventMove ? "  🎊" : ""}`)
    .setDescription(desc + (isEventMove ? "\n\n*🎨 Event Exclusive — Holi Spirit (Greninja) only*" : ""))
    .addFields(
      { name: "Type", value: `${emoji} ${capitalize(move.type)}`, inline: true },
      { name: "Category", value: catLabel, inline: true },
      { name: "PP", value: `${move.pp || 20}`, inline: true },
      { name: "Power", value: isProtect || !move.power ? "—" : `${move.power}`, inline: true },
      { name: "Accuracy", value: move.neverMiss ? "✨ Never Misses" : `${move.accuracy || 100}%`, inline: true },
      { name: "Priority", value: prioLabel, inline: true },
      ...(notes.length ? [{ name: "Effects", value: notes.join("\n"), inline: false }] : []),
      ...(isEternabeam ? [{ name: "Exclusive To", value: "👾 Eternatus / Eternamax Eternatus", inline: false }] : []),
      ...(isEventMove ? [{ name: "Exclusive To", value: "🎨 Holi Spirit (Greninja) — Holi 2025 Event", inline: false }] : [])
    )
    .setColor(isEventMove ? 0xf72585 : getTypeColor(move.type))
    .setFooter({ text: isEventMove ? "🎊 Holi Event 2025 Signature Move" : `Use ${prefix}moves to view and equip moves for your Pokémon` });

  return message.channel.send({ embeds: [embed] });
}

function getTypeColor(type) {
  const colors = {
    normal: 0xa8a878, fire: 0xf08030, water: 0x6890f0, grass: 0x78c850,
    electric: 0xf8d030, ice: 0x98d8d8, fighting: 0xc03028, poison: 0xa040a0,
    ground: 0xe0c068, flying: 0xa890f0, psychic: 0xf85888, bug: 0xa8b820,
    rock: 0xb8a038, ghost: 0x705898, dragon: 0x7038f8, dark: 0x705848,
    steel: 0xb8b8d0, fairy: 0xee99ac
  };
  return colors[type] || 0x68a090;
}

module.exports = { name: "moveinfo", aliases: ["mi"], description: "View detailed move information", execute };
