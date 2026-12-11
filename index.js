const express = require('express');
const mongoose = require('mongoose');
const config = require('./src/config');
const { createApp } = require('./src/create-app');
const { seedIfEmpty } = require('./src/seed');

let initialized = false;
let initialization;

async function initializeDatabase() {
  if (initialized && mongoose.connection.readyState === 1) return;
  if (initialization) return initialization;

  initialization = (async () => {
    if (mongoose.connection.readyState !== 1) await mongoose.connect(config.mongoUri);
    if (config.autoSeed && (await seedIfEmpty())) {
      console.log('[seed] empty database filled with sample data');
    }
    initialized = true;
  })();

  try {
    await initialization;
  } catch (error) {
    initialized = false;
    throw error;
  } finally {
    initialization = null;
  }
}

module.exports = createApp({
  app: express(),
  beforeRequests: initializeDatabase,
});
