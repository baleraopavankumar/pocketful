const mongoose = require('mongoose');
const config = require('./config');
const { createApp } = require('./create-app');
const { seedIfEmpty } = require('./seed');

async function main() {
  await mongoose.connect(config.mongoUri);
  console.log('[db] connected');

  if (config.autoSeed && (await seedIfEmpty())) console.log('[seed] empty database filled with sample data');

  const server = createApp().listen(config.port, () => console.log(`[http] Pocketful running on :${config.port}`));

  const shutdown = () => server.close(() => mongoose.disconnect().then(() => process.exit(0)));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
