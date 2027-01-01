/**
 * Who owns this bot.
 *
 * `c!admin` mints coins and Pokemon in the one global economy every server
 * shares, so "administrator of the server the message came from" is not enough:
 * anyone can create a server and be its administrator.
 *
 * An owner is either
 *   - listed in BOT_OWNER_ID (one Discord user ID, or several separated by commas), or
 *   - the owner / team member of the Discord application itself, so it works
 *     without any configuration.
 */

const configuredOwners = new Set(
  (process.env.BOT_OWNER_ID || "").split(/[\s,]+/).filter(Boolean)
);

let applicationOwners = null;

async function loadApplicationOwners(client) {
  if (applicationOwners) return applicationOwners;

  const app = await client.application.fetch();
  const ids = new Set();
  if (app.owner?.members) {
    for (const id of app.owner.members.keys()) ids.add(id);
  } else if (app.owner) {
    ids.add(app.owner.id);
  }
  applicationOwners = ids;
  return ids;
}

async function isBotOwner(client, userId) {
  if (configuredOwners.has(userId)) return true;
  try {
    return (await loadApplicationOwners(client)).has(userId);
  } catch (err) {
    // Fail closed: an unreachable API must never widen who is an admin.
    console.error("Could not look up the application owner:", err.message);
    return false;
  }
}

module.exports = { isBotOwner };
