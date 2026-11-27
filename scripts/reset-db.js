'use strict';

/** Rebuild data/huddlecast.db from scratch and load the demo data. */

const fs = require('node:fs');
const path = require('node:path');

const { DB_FILE } = require('../src/db');
const { seed } = require('../src/db/seed');

for (const suffix of ['', '-wal', '-shm']) {
  const file = `${DB_FILE}${suffix}`;
  if (fs.existsSync(file)) fs.rmSync(file);
}

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
const stats = seed();
console.log(`[huddlecast] database reset at ${DB_FILE}`);
console.log(`[huddlecast] seeded: ${stats.submissions} new submissions, ${stats.questions} questions, ${stats.squads} squads`);
console.log('[huddlecast] demo login: cenius@cenius.ai / cenius');
