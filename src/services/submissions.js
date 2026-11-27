'use strict';

const { getDb } = require('../db');

const MAX_ANSWER_LENGTH = 2000;
const MAX_BLOCKER_LINE = 280;

/** Questions the standup form asks today, in squad-defined order. */
function activeQuestions(squadId) {
  return getDb()
    .prepare('SELECT id, prompt, position FROM questions WHERE squad_id = ? AND active = 1 ORDER BY position, id')
    .all(squadId);
}

function allQuestions(squadId) {
  return getDb()
    .prepare('SELECT id, prompt, position, active FROM questions WHERE squad_id = ? ORDER BY position, id')
    .all(squadId);
}

function findSubmission(squadId, userId, localDate) {
  return getDb()
    .prepare('SELECT * FROM submissions WHERE squad_id = ? AND user_id = ? AND local_date = ?')
    .get(squadId, userId, localDate);
}

/** Today's answers keyed by question id. */
function answersFor(submissionId) {
  const rows = getDb().prepare('SELECT question_id, body FROM answers WHERE submission_id = ?').all(submissionId);
  const map = new Map();
  for (const row of rows) map.set(row.question_id, row.body);
  return map;
}

function blockersForSubmission(submissionId) {
  return getDb()
    .prepare('SELECT * FROM blockers WHERE submission_id = ? ORDER BY id')
    .all(submissionId);
}

/** Split the blockers textarea into cleaned, de-duplicated lines. */
function parseBlockerLines(raw) {
  if (typeof raw !== 'string') return [];
  const seen = new Set();
  const lines = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim().replace(/\s+/g, ' ');
    if (!trimmed) continue;
    if (seen.has(trimmed.toLowerCase())) continue;
    seen.add(trimmed.toLowerCase());
    lines.push(trimmed);
  }
  return lines;
}

/** True when the submission landed after the squad's deadline on its own date. */
function isLate(submission, squad) {
  if (!submission) return false;
  const submittedAt = submission.created_at || '';
  const time = submittedAt.includes('T') ? submittedAt.slice(11, 16) : '';
  if (!/^\d{2}:\d{2}$/.test(time)) return false;
  return time > squad.deadline_time;
}

/** Per-member status for one squad-local date. */
function statusForDate(squad, localDate) {
  const rows = getDb()
    .prepare(
      `SELECT u.id AS user_id, u.name, u.email, m.role, s.id AS submission_id, s.created_at, s.updated_at
         FROM memberships m
         JOIN users u ON u.id = m.user_id
         LEFT JOIN submissions s
                ON s.user_id = u.id AND s.squad_id = m.squad_id AND s.local_date = ?
        WHERE m.squad_id = ?
        ORDER BY CASE m.role WHEN 'lead' THEN 0 ELSE 1 END, u.name`
    )
    .all(localDate, squad.id);

  return rows.map((row) => ({
    userId: row.user_id,
    name: row.name,
    email: row.email,
    role: row.role,
    submitted: Boolean(row.submission_id),
    submittedAt: row.updated_at || row.created_at || null,
    late: row.created_at ? isLate({ created_at: row.created_at }, squad) : false,
  }));
}

module.exports = {
  MAX_ANSWER_LENGTH,
  MAX_BLOCKER_LINE,
  activeQuestions,
  allQuestions,
  findSubmission,
  answersFor,
  blockersForSubmission,
  parseBlockerLines,
  isLate,
  statusForDate,
};
