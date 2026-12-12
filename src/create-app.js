const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const config = require('./config');
const { errorHandler } = require('./lib/http');

function createApp({ app = express(), beforeRequests, models = {} } = {}) {
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: config.isProd ? [] : null,
        },
      },
    })
  );
  app.use(express.json({ limit: '20kb' }));

  if (beforeRequests) {
    app.use((_req, _res, next) => {
      Promise.resolve().then(beforeRequests).then(() => next(), next);
    });
  }

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', require('./routes/public')(models));
  app.use('/api/ai', require('./routes/ai'));
  app.use('/api/manage', require('./routes/manage')(models));
  app.use('/api/admin', require('./routes/admin'));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  const root = path.join(__dirname, '..');
  app.use('/shared', express.static(path.join(root, 'public', 'shared'), { maxAge: '1h' }));
  app.use(express.static(path.join(root, 'public'), { extensions: ['html'], maxAge: config.isProd ? '1h' : 0 }));

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
