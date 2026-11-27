'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Minimal .env loader: reads KEY=VALUE lines into process.env without
 * overwriting anything already set. A missing .env is not an error — the app
 * boots with built-in defaults.
 */
function loadEnvFile(file = path.join(__dirname, '..', '..', '.env')) {
  if (!fs.existsSync(file)) return;
  const content = fs.readFileSync(file, 'utf8');
  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

module.exports = { loadEnvFile };
