'use strict';

const { loadEnvFile } = require('./src/lib/env');
loadEnvFile();

const { createApp } = require('./src/app');
const { getDb, initSchema, DB_FILE } = require('./src/db');
const { seed } = require('./src/db/seed');

const PORT = Number.parseInt(process.env.PORT, 10) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

/**
 * Boot path: create the schema and seed the demo data when the database is
 * empty, so a fresh clone with no install step still lands on a populated app.
 * `npm run db:reset` uses the same functions to rebuild from scratch.
 */
function prepareDatabase() {
  initSchema();
  const userCount = getDb().prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount === 0) {
    const stats = seed();
    console.log(`[huddlecast] seeded ${stats.submissions} submissions for the demo squads`);
  }
}

prepareDatabase();

const app = createApp();
const server = app.listen(PORT, HOST, () => {
  console.log(`[huddlecast] listening on http://${HOST}:${PORT}`);
  console.log(`[huddlecast] database: ${DB_FILE}`);
  console.log('[huddlecast] demo login: cenius@cenius.ai / cenius');
});

function shutdown(signal) {
  console.log(`[huddlecast] ${signal} received — closing server`);
  server.close(() => process.exit(0));
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = server;
