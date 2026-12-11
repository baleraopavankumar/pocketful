const crypto = require('node:crypto');
const config = require('../config');

const COOKIE = 'pf_admin';
const SESSION_HOURS = 8;

const sign = (payload) => crypto.createHmac('sha256', config.sessionSecret).update(payload).digest('base64url');

/** Constant-time string comparison that is safe for strings of different lengths. */
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

const checkPassword = (attempt) => safeEqual(attempt, config.adminPassword);

function createToken() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + SESSION_HOURS * 3600 * 1000 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token = '') {
  const [payload, signature] = token.split('.');
  if (!payload || !signature || !safeEqual(signature, sign(payload))) return false;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now();
  } catch {
    return false;
  }
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: config.isProd,
  maxAge: SESSION_HOURS * 3600 * 1000,
  path: '/',
});

const isAdmin = (req) => verifyToken(readCookie(req, COOKIE));

function requireAdmin(req, res, next) {
  if (isAdmin(req)) return next();
  res.status(401).json({ error: 'Please sign in.' });
}

module.exports = { COOKIE, checkPassword, createToken, cookieOptions, requireAdmin, isAdmin };
