'use strict';

/** Create any missing tables/indexes without touching existing data. */

const { initSchema, DB_FILE } = require('../src/db');

initSchema();
console.log(`[huddlecast] schema up to date at ${DB_FILE}`);
