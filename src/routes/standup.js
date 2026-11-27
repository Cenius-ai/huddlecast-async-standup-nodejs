'use strict';

const express = require('express');

const { requireAuth, requireSquadMembership } = require('../middleware/auth');
const { todayState } = require('../services/schedule');
const { activeQuestions, findSubmission, answersFor, blockersForSubmission } = require('../services/submissions');
const { saveStandup } = require('../services/standup');

const router = express.Router();

function loadFormState(squad, viewerId) {
  const questions = activeQuestions(squad.id);
  const today = todayState(squad);
  const submission = today.isActiveDay ? findSubmission(squad.id, viewerId, today.localDate) : null;
  const answers = submission ? answersFor(submission.id) : new Map();
  const existingBlockers = submission ? blockersForSubmission(submission.id) : [];

  return {
    today,
    questions,
    submission,
    values: {
      answers: Object.fromEntries(questions.map((question) => [question.id, answers.get(question.id) || ''])),
      blockers: existingBlockers
        .filter((blocker) => blocker.status !== 'resolved')
        .map((blocker) => blocker.line_text)
        .join('\n'),
    },
    lockedBlockers: existingBlockers.filter((blocker) => blocker.status !== 'open'),
  };
}

router.get('/squads/:squadId/standup', requireAuth, requireSquadMembership, (req, res) => {
  const state = loadFormState(req.squad, req.viewer.id);
  return res.render('standup', {
    title: `Standup · ${req.squad.name}`,
    squad: req.squad,
    ...state,
    errors: {},
    formError: null,
  });
});

router.post('/squads/:squadId/standup', requireAuth, requireSquadMembership, (req, res) => {
  const today = todayState(req.squad);
  if (!today.isActiveDay) {
    req.flash('error', `${req.squad.name} does not run a standup today.`);
    return res.redirect('/');
  }

  const questions = activeQuestions(req.squad.id);
  const answers = {};
  for (const question of questions) {
    answers[question.id] = String(req.body[`answer_${question.id}`] || '');
  }
  const blockerText = String(req.body.blockers || '');

  const outcome = saveStandup({
    squadId: req.squad.id,
    userId: req.viewer.id,
    localDate: today.localDate,
    answers,
    blockerText,
  });

  if (outcome.errors) {
    return res.status(422).render('standup', {
      title: `Standup · ${req.squad.name}`,
      squad: req.squad,
      today,
      questions,
      submission: null,
      values: { answers, blockers: blockerText },
      lockedBlockers: [],
      errors: outcome.errors,
      formError: 'Nothing was saved — fix the highlighted fields and save again.',
    });
  }

  req.flash(
    'success',
    today.deadlinePassed
      ? 'Standup saved. It is past the deadline, so it will show a late badge.'
      : 'Standup saved. You can edit it until the day is over.'
  );
  return res.redirect('/');
});

module.exports = router;
