const crypto = require('node:crypto');
require('dotenv').config();

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function required(name, devFallback) {
  const value = env[name];
  if (value) return value;
  if (isProd) throw new Error(`Missing required environment variable: ${name}`);
  console.warn(`[config] ${name} is not set - using a development default.`);
  return devFallback;
}

const adminPassword = required('ADMIN_PASSWORD', 'admin123');

module.exports = {
  isProd,
  port: Number(env.PORT) || 3000,
  mongoUri: required('MONGODB_URI', 'mongodb://127.0.0.1:27017/pocketful'),
  adminPassword,
  // Signs the admin cookie. Falls back to a key derived from the password so setup stays one step.
  sessionSecret:
    env.SESSION_SECRET || crypto.createHash('sha256').update(`pocketful:${adminPassword}`).digest('hex'),
  anthropicKey: env.ANTHROPIC_API_KEY || '',
  anthropicModel: env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
  // Fill an empty database with sample data on first boot, so the live site is never blank.
  autoSeed: env.AUTO_SEED !== 'false',
};
