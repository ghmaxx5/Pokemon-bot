const { pool } = require("../database");

const DEFAULT_PREFIX = "c!";
const CONFIG_TTL = 5 * 60 * 1000;
const BAN_TTL = 60 * 1000;
const MAX_CACHE_SIZE = 5000;

const prefixCache = new Map();       // guildId -> { value, at }
const spawnChannelCache = new Map(); // guildId -> { value, at }
const banCache = new Map();          // userId  -> { banned, banReason, at }

function setBounded(map, key, entry) {
  if (map.has(key)) map.delete(key);
  map.set(key, entry);
  if (map.size > MAX_CACHE_SIZE) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
}

async function getPrefix(guildId) {
  if (!guildId) return DEFAULT_PREFIX;
  const cached = prefixCache.get(guildId);
  if (cached && Date.now() - cached.at < CONFIG_TTL) return cached.value;

  let value = DEFAULT_PREFIX;
  try {
    const result = await pool.query("SELECT prefix FROM server_config WHERE guild_id = $1", [guildId]);
    if (result.rows.length > 0 && result.rows[0].prefix) value = result.rows[0].prefix;
  } catch {
    return DEFAULT_PREFIX;
  }
  setBounded(prefixCache, guildId, { value, at: Date.now() });
  return value;
}

function invalidatePrefix(guildId) {
  if (guildId) prefixCache.delete(guildId);
}

async function getSpawnChannels(guildId) {
  if (!guildId) return [];
  const cached = spawnChannelCache.get(guildId);
  if (cached && Date.now() - cached.at < CONFIG_TTL) return cached.value;

  let value = [];
  try {
    const multi = await pool.query("SELECT channel_id FROM spawn_channels WHERE guild_id = $1", [guildId]);
    if (multi.rows.length > 0) {
      value = multi.rows.map(r => r.channel_id);
    } else {
      const legacy = await pool.query("SELECT spawn_channel_id FROM server_config WHERE guild_id = $1", [guildId]);
      if (legacy.rows.length > 0 && legacy.rows[0].spawn_channel_id) {
        value = [legacy.rows[0].spawn_channel_id];
      }
    }
  } catch {
    return [];
  }
  setBounded(spawnChannelCache, guildId, { value, at: Date.now() });
  return value;
}

function invalidateSpawnChannels(guildId) {
  if (guildId) spawnChannelCache.delete(guildId);
}

async function getBanStatus(userId) {
  if (!userId) return { banned: false, banReason: null };
  const cached = banCache.get(userId);
  if (cached && Date.now() - cached.at < BAN_TTL) {
    return { banned: cached.banned, banReason: cached.banReason };
  }

  try {
    const res = await pool.query("SELECT banned, ban_reason FROM users WHERE user_id = $1", [userId]);
    const banned = !!(res.rows.length > 0 && res.rows[0].banned);
    const banReason = banned ? (res.rows[0].ban_reason || null) : null;
    setBounded(banCache, userId, { banned, banReason, at: Date.now() });
    return { banned, banReason };
  } catch {
    return { banned: false, banReason: null };
  }
}

function invalidateBan(userId) {
  if (userId) banCache.delete(userId);
}

module.exports = {
  DEFAULT_PREFIX,
  getPrefix, invalidatePrefix,
  getSpawnChannels, invalidateSpawnChannels,
  getBanStatus, invalidateBan
};
