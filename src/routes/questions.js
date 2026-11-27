'use strict';

const express = require('express');

const { requireAuth, requireSquadMembership } = require('../middleware/auth');
const { requireLead, settingsValuesFrom } = require('../middleware/requireLead');
const { allQuestions } = require('../services/submissions');
const { membersOf } = require('../services/squads');
const { getDb } = require('../db');

const router = express.Router();

const MAX_PROMPT_LENGTH = 160;

function renderSettings(req, res, { status = 200, formError = null, fieldErrors = {}, questionError = null }) {
  return res.status(status).render('settings', {
    title: `Settings · ${req.squad.name}`,
    squad: req.squad,
    forbidden: null,
    formError,
    fieldErrors,
    questionError,
    settingsValues: settingsValuesFrom(req.squad),
    questions: allQuestions(req.squad.id),
    members: membersOf(req.squad.id),
    readOnly: false,
  });
}

/** A question row only ever resolves inside the squad in the URL. */
function findQuestion(squadId, questionId) {
  const id = Number.parseInt(questionId, 10);
  if (!Number.isInteger(id)) return undefined;
  return getDb().prepare('SELECT * FROM questions WHERE id = ? AND squad_id = ?').get(id, squadId);
}

function nextPosition(squadId) {
  const row = getDb()
    .prepare('SELECT COALESCE(MAX(position), 0) AS maxPosition FROM questions WHERE squad_id = ?')
    .get(squadId);
  return Number(row.maxPosition) + 1;
}

function parsePosition(raw, fallback) {
  const value = Number.parseInt(raw, 10);
  if (!Number.isInteger(value) || value < 1 || value > 99) return fallback;
  return value;
}

router.post('/squads/:squadId/questions', requireAuth, requireSquadMembership, requireLead, (req, res) => {
  const prompt = String(req.body.prompt || '').trim().replace(/\s+/g, ' ');

  if (!prompt) {
    return renderSettings(req, res, { status: 422, questionError: 'Enter a prompt for the new question.' });
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return renderSettings(req, res, {
      status: 422,
      questionError: `Keep prompts under ${MAX_PROMPT_LENGTH} characters.`,
    });
  }

  getDb()
    .prepare('INSERT INTO questions (squad_id, prompt, position, active, created_at) VALUES (?, ?, ?, 1, ?)')
    .run(req.squad.id, prompt, parsePosition(req.body.position, nextPosition(req.squad.id)), new Date().toISOString());

  req.flash('success', `Added “${prompt}” to the question set.`);
  return res.redirect(`/squads/${req.squad.id}/settings`);
});

router.post(
  '/squads/:squadId/questions/:questionId',
  requireAuth,
  requireSquadMembership,
  requireLead,
  (req, res) => {
    const question = findQuestion(req.squad.id, req.params.questionId);
    if (!question) {
      return res.status(404).render('404', {
        title: 'Question not found',
        message: 'That question does not exist in this squad.',
      });
    }

    const prompt = String(req.body.prompt || '').trim().replace(/\s+/g, ' ');
    if (!prompt) {
      return renderSettings(req, res, { status: 422, questionError: 'A question needs a prompt.' });
    }
    if (prompt.length > MAX_PROMPT_LENGTH) {
      return renderSettings(req, res, {
        status: 422,
        questionError: `Keep prompts under ${MAX_PROMPT_LENGTH} characters.`,
      });
    }

    getDb()
      .prepare('UPDATE questions SET prompt = ?, position = ? WHERE id = ? AND squad_id = ?')
      .run(prompt, parsePosition(req.body.position, question.position), question.id, req.squad.id);

    req.flash('success', 'Question updated. Past answers keep their original prompt history.');
    return res.redirect(`/squads/${req.squad.id}/settings`);
  }
);

router.post(
  '/squads/:squadId/questions/:questionId/deactivate',
  requireAuth,
  requireSquadMembership,
  requireLead,
  (req, res) => {
    const question = findQuestion(req.squad.id, req.params.questionId);
    if (!question) {
      return res.status(404).render('404', {
        title: 'Question not found',
        message: 'That question does not exist in this squad.',
      });
    }

    const activeCount = getDb()
      .prepare('SELECT COUNT(*) AS n FROM questions WHERE squad_id = ? AND active = 1')
      .get(req.squad.id).n;
    if (activeCount <= 1) {
      return renderSettings(req, res, {
        status: 422,
        questionError: 'A standup needs at least one active question — add another before deactivating this one.',
      });
    }

    getDb().prepare('UPDATE questions SET active = 0 WHERE id = ? AND squad_id = ?').run(question.id, req.squad.id);
    req.flash('success', 'Question deactivated. Its past answers stay in the digest.');
    return res.redirect(`/squads/${req.squad.id}/settings`);
  }
);

module.exports = router;
