// Entry point — same require -> middleware -> routers pattern as Lab 11.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const express = require('express');
const { database } = require('./db');
const { loadConfig } = require('./config');
const { setupMiddleware } = require('./middleware/setup');
const { notFound, errorHandler } = require('./middleware/errors');
const authRouter = require('./routes/auth');
const petsRouter = require('./routes/pets');
const applicationsRouter = require('./routes/applications');
const staffRouter = require('./routes/staff');
const sheltersRouter = require('./routes/shelters');
const medicalRouter = require('./routes/medical');
const developerRouter = require('./routes/developer');

// A factory lets each test create an isolated app and database.
function createApp(overrides = {}) {
  const config = loadConfig(overrides);
  const app = express();
  const db = database(config);
  app.locals.config = config;
  app.locals.db = db;
  setupMiddleware(app, config, db);

  app.use('/', authRouter);
  app.use('/pets', petsRouter);
  app.use('/applications', applicationsRouter);
  app.use('/staff', staffRouter);
  app.use('/', sheltersRouter);
  app.use('/', medicalRouter);
  app.use('/', developerRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

// Requiring this file in tests does not automatically start a server.
if (require.main === module) {
  const app = createApp();
  const port = Number(process.env.PORT || 5050);
  const server = app.listen(port, '127.0.0.1', () => {
    console.log(`FurEverHome JavaScript: http://127.0.0.1:${port} (${app.locals.config.backend})`);
  });
  server.on('error', (error) => {
    console.error(
      error.code === 'EADDRINUSE'
        ? `Port ${port} is busy. Stop the older server, or use PORT=5051 npm run dev.`
        : 'Could not start the server.',
    );
    process.exitCode = 1;
  });
  const stop = () =>
    server.close(async () => {
      await app.locals.db.shutdown();
      process.exit(0);
    });
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
module.exports = { createApp, root: __dirname };
