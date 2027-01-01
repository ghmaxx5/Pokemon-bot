const { pool } = require("../database");

async function getPokemonIdByPosition(userId, position) {
  const pos = parseInt(position, 10);
  if (!Number.isSafeInteger(pos) || pos < 1) return null;

  const result = await pool.query(
    "SELECT id FROM pokemon WHERE user_id = $1 ORDER BY id ASC LIMIT 1 OFFSET $2",
    [userId, pos - 1]
  );
  return result.rows[0]?.id ?? null;
}

module.exports = { getPokemonIdByPosition };
