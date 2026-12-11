const Snack = require('../models/Snack');
const Subscriber = require('../models/Subscriber');
const snackData = require('./snacks');
const { buildSubscribers, DEMO_TOKEN } = require('./subscribers');

/** Wipe and refill everything. Used by `npm run seed`. */
async function resetAll() {
  await Promise.all([Snack.deleteMany({}), Subscriber.deleteMany({})]);
  await Snack.insertMany(snackData);
  // insertMany with explicit timestamps keeps the seeded signup dates intact.
  await Subscriber.insertMany(buildSubscribers(snackData), { timestamps: false });
}

/** Fill only what is missing, so a restart never overwrites real subscribers. */
async function seedIfEmpty() {
  if ((await Snack.countDocuments()) === 0) await Snack.insertMany(snackData);
  if ((await Subscriber.countDocuments()) === 0) {
    await Subscriber.insertMany(buildSubscribers(snackData), { timestamps: false });
    return true;
  }
  return false;
}

/** Put the demo account back to a fresh active state (reviewers love pressing Cancel). */
async function resetDemo() {
  const fresh = buildSubscribers(snackData).find((s) => s.manageToken === DEMO_TOKEN);
  await Subscriber.replaceOne({ manageToken: DEMO_TOKEN }, fresh, { upsert: true, timestamps: false });
}

module.exports = { resetAll, seedIfEmpty, resetDemo };
