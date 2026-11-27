'use strict';

const { getDb } = require('../db');
const {
  activeQuestions,
  findSubmission,
  MAX_ANSWER_LENGTH,
  MAX_BLOCKER_LINE,
  parseBlockerLines,
} = require('./submissions');
const { reconcileBlockers } = require('./blockers');

/**
 * Validate and persist today's standup.
 *
 * Returns `{ errors }` when anything fails — nothing is written in that case, so
 * the caller can re-render the form with the user's text intact.
 */
function saveStandup({ squadId, userId, localDate, answers, blockerText, now = new Date().toISOString() }) {
  const questions = activeQuestions(squadId);
  const errors = {};
  const cleaned = new Map();

  for (const question of questions) {
    const raw = typeof answers?.[question.id] === 'string' ? answers[question.id] : '';
    const body = raw.replace(/\r\n/g, '\n').trim();
    if (!body) {
      errors[`answer-${question.id}`] = 'Answer this question before saving.';
      continue;
    }
    if (body.length > MAX_ANSWER_LENGTH) {
      errors[`answer-${question.id}`] = `Keep answers under ${MAX_ANSWER_LENGTH} characters.`;
      continue;
    }
    cleaned.set(question.id, body);
  }

  const lines = parseBlockerLines(blockerText);
  const tooLong = lines.find((line) => line.length > MAX_BLOCKER_LINE);
  if (tooLong) {
    errors.blockers = `Keep each blocker line under ${MAX_BLOCKER_LINE} characters.`;
  }

  if (Object.keys(errors).length > 0) return { errors, submissionId: null };

  const db = getDb();
  const save = db.transaction(() => {
    const existing = findSubmission(squadId, userId, localDate);
    let submissionId;
    if (existing) {
      db.prepare('UPDATE submissions SET updated_at = ? WHERE id = ?').run(now, existing.id);
      submissionId = existing.id;
    } else {
      const info = db
        .prepare(
          'INSERT INTO submissions (squad_id, user_id, local_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
        )
        .run(squadId, userId, localDate, now, now);
      submissionId = Number(info.lastInsertRowid);
    }

    const upsertAnswer = db.prepare(
      `INSERT INTO answers (submission_id, question_id, body) VALUES (?, ?, ?)
       ON CONFLICT (submission_id, question_id) DO UPDATE SET body = excluded.body`
    );
    for (const [questionId, body] of cleaned) {
      upsertAnswer.run(submissionId, questionId, body);
    }

    const reconciler = reconcileBlockers({
      submissionId,
      squadId,
      userId,
      lines,
      now,
    });

    return { submissionId, reconciler };
  });

  const result = save();
  return { errors: null, ...result };
}

module.exports = { saveStandup };
