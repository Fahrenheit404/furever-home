const path = require('node:path');
const { randomBytes } = require('node:crypto');
const express = require('express');
const session = require('express-session');
const { configureViews } = require('../utils/views');
const { isPetUpload, verifyCsrf, photoUploads } = require('./uploads');

function setupMiddleware(app, config, db) {
  app.disable('x-powered-by');
  app.locals.uploads = photoUploads(config.uploadDir);
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' https: blob:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'self'",
    });
    next();
  });
  // Lab 11's public/ folder: CSS, browser JavaScript and placeholder image.
  app.use('/static', express.static(path.join(config.root, 'public')));
  app.use(
    '/uploads/pets',
    express.static(config.uploadDir, {
      dotfiles: 'deny',
      index: false,
      maxAge: '1y',
      immutable: true,
    }),
  );
  app.use(express.json({ limit: '32kb' }));
  app.use(express.urlencoded({ extended: false, limit: '32kb' }));
  app.use(
    session({
      name: 'fureverhome.node.sid',
      secret: config.secret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.COOKIE_SECURE === 'true',
        maxAge: 4 * 60 * 60 * 1000,
      },
    }),
  );
  app.use(db.middleware);
  app.use(configureViews(app, config.root));
  app.use(async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      req.user = null;
      req.site_notice = 'A home for every paw.';
      req.body ||= {};
      req.session.csrf ||= randomBytes(32).toString('hex');
      // Multipart CSRF is checked by the photo parser on protected staff routes.
      if (req.method === 'POST' && !isPetUpload(req)) verifyCsrf(req);
      if (req.session.username) {
        req.user = await db.one(
          'SELECT username,email,phone,dob,address,role FROM users WHERE username=?',
          [req.session.username],
        );
        if (!req.user) delete req.session.username;
      }
      const notice = await db.one(
        "SELECT config_value FROM system_config WHERE config_key='site_notice'",
      );
      if (notice) req.site_notice = notice.config_value;
      next();
    } catch (error) {
      next(error);
    }
  });
}
module.exports = { setupMiddleware };
