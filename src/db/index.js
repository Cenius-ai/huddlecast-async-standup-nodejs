'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const DB_FILE = process.env.DATABASE_FILE
  ? path.resolve(PROJECT_ROOT, process.env.DATABASE_FILE)
  : path.join(PROJECT_ROOT, 'data', 'huddlecast.db');

let connection = null;

/**
 * Open (once) the SQLite connection used by the whole process.
 * The data directory is created on demand so a bare `npm start` on a fresh
 * clone works without any manual setup step.
 */
function getDb() {
  if (connection) return connection;

  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  connection = new Database(DB_FILE);
  connection.pragma('journal_mode = WAL');
  connection.pragma('foreign_keys = ON');
  return connection;
}

/** Create every table/index that does not exist yet. Safe to call repeatedly. */
function initSchema() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  getDb().exec(sql);
}

module.exports = { getDb, initSchema, DB_FILE, PROJECT_ROOT };
