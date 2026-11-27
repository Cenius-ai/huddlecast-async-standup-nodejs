'use strict';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseIso(value) {
  if (!value || typeof value !== 'string') return null;
  const date = new Date(value.endsWith('Z') || value.includes('+') ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "13 May 2026" — absolute, never a bare ISO string on screen. */
function formatDate(value) {
  const date = parseIso(value);
  if (!date) return '—';
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** "13 May · 07:12" for submission timestamps. */
function formatStamp(value) {
  const date = parseIso(value);
  if (!date) return '—';
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} · ${hh}:${mm}`;
}

/** Locale-free relative time, clamped so it can never say "-1 days ago". */
function timeAgo(value, now = new Date()) {
  const date = parseIso(value);
  if (!date) return '—';
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 60 * 1000) return 'just now';
  const minutes = Math.floor(diffMs / (60 * 1000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return formatDate(value);
}

module.exports = { formatDate, formatStamp, timeAgo };
