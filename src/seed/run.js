const mongoose = require('mongoose');
const config = require('../config');
const { resetAll } = require('./index');

(async () => {
  await mongoose.connect(config.mongoUri);
  await resetAll();
  console.log('Database reset and filled with sample snacks and subscribers.');
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
