const fs = require("fs");
const path = require("path");

let pokemonData = null;
let pokemonByName = null;
let spawnPicker = null;

// Default-form PokeAPI suffixes so species names like "giratina", "aegislash",
// "mimikyu", "deoxys", "urshifu", and evolution targets like "maushold" resolve.
const FORM_SUFFIXES = [
  "-normal", "-plant", "-altered", "-land", "-red-striped", "-standard",
  "-incarnate", "-ordinary", "-aria", "-male", "-shield", "-average",
  "-50", "-baile", "-midday", "-solo", "-red-meteor", "-disguised",
  "-amped", "-ice", "-full-belly", "-single-strike", "-green-plumage",
  "-zero", "-curly", "-two-segment", "-family-of-four"
];

function stripFormSuffix(name) {
  const n = String(name || "").toLowerCase().trim();
  for (const suffix of FORM_SUFFIXES) {
    if (n.endsWith(suffix)) return n.slice(0, -suffix.length);
  }
  return n;
}

function loadPokemonData() {
  if (pokemonData) return pokemonData;
  const raw = fs.readFileSync(path.join(__dirname, "pokemon.json"), "utf8");
  const list = JSON.parse(raw);
  pokemonData = new Map();
  pokemonByName = new Map();
  for (const p of list) {
    pokemonData.set(p.id, p);
    const nameLower = p.name.toLowerCase();
    // Index canonical name (dashes)
    pokemonByName.set(nameLower, p);
    // Index with spaces instead of dashes
    pokemonByName.set(nameLower.replace(/-/g, " "), p);
    // Index base species name when PokeAPI encodes the default form as a suffix
    const baseAlias = stripFormSuffix(nameLower);
    if (baseAlias !== nameLower && !pokemonByName.has(baseAlias)) {
      pokemonByName.set(baseAlias, p);
      pokemonByName.set(baseAlias.replace(/-/g, " "), p);
    }
    // Index displayName variants if present
    if (p.displayName) {
      const dl = p.displayName.toLowerCase();
      pokemonByName.set(dl, p);
      pokemonByName.set(dl.replace(/-/g, " "), p);
      // Strip parentheses: "holi spirit greninja" from "holi spirit (greninja)"
      const stripped = dl.replace(/[()]/g, "").replace(/\s+/g, " ").trim();
      pokemonByName.set(stripped, p);
    }
  }
  return pokemonData;
}

function getPokemonById(id) {
  if (!pokemonData) loadPokemonData();
  return pokemonData.get(id);
}

function getPokemonByName(name) {
  if (!pokemonByName) loadPokemonData();
  const n = name.toLowerCase().trim();
  // Try direct, then space→dash, then dash→space
  return pokemonByName.get(n)
    || pokemonByName.get(n.replace(/\s+/g, "-"))
    || pokemonByName.get(n.replace(/-/g, " "))
    || undefined;
}

function getRandomPokemon() {
  if (!pokemonData) loadPokemonData();
  if (!spawnPicker) {
    const { getRarity, TIERS, buildWeightedPicker } = require("./rarity");
    // Event-only Pokemon are excluded here; they come from getRandomEventPokemon().
    const candidates = Array.from(pokemonData.values())
      .filter(p => !p.isEventPokemon && p.isCatchable !== false);
    spawnPicker = buildWeightedPicker(candidates, p => TIERS[getRarity(p)].weight);
  }
  return spawnPicker.pick();
}

/** Weighted picker restricted to a single rarity tier — used by admin tooling. */
function getRandomPokemonOfRarity(tier) {
  if (!pokemonData) loadPokemonData();
  const { getRarity } = require("./rarity");
  const pool = Array.from(pokemonData.values())
    .filter(p => !p.isEventPokemon && p.isCatchable !== false && getRarity(p) === tier);
  if (!pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

function getRandomEventPokemon() {
  if (!pokemonData) loadPokemonData();
  const eventPokemon = Array.from(pokemonData.values()).filter(p => p.isEventPokemon && p.isCatchable !== false);
  if (eventPokemon.length === 0) return null;
  return eventPokemon[Math.floor(Math.random() * eventPokemon.length)];
}

function searchPokemon(query) {
  if (!pokemonByName) loadPokemonData();
  const q = query.toLowerCase();
  const seen = new Set();
  const results = [];
  for (const [name, data] of pokemonByName) {
    if (name.includes(q) && !seen.has(data.id)) {
      seen.add(data.id);
      results.push(data);
    }
  }
  return results;
}

function getAllPokemon() {
  if (!pokemonData) loadPokemonData();
  return pokemonData;
}

function getPokemonImage(id, shiny = false) {
  if (!pokemonData) loadPokemonData();
  const p = pokemonData.get(id);
  // Use custom image URL if set (event/form Pokemon)
  if (p) {
    if (shiny && p.imageUrlShiny) return p.imageUrlShiny;
    // Custom-art forms fall back to their normal art rather than the base
    // species' shiny sprite, which would be a different-looking Pokemon.
    if (p.imageUrl) return p.imageUrl;
  }
  const imageId = (p && p.baseForm) ? p.baseForm : id;
  if (shiny) {
    return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${imageId}.png`;
  }
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${imageId}.png`;
}

module.exports = {
  loadPokemonData, getPokemonById, getPokemonByName,
  getRandomPokemon, getRandomPokemonOfRarity, getRandomEventPokemon,
  searchPokemon, getAllPokemon, getPokemonImage,
  FORM_SUFFIXES, stripFormSuffix
};
