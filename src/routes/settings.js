'use strict';

const express = require('express');

const { requireAuth, requireSquadMembership } = require('../middleware/auth');
const { requireLead, settingsValuesFrom } = require('../middleware/requireLead');
const { allQuestions } = require('../services/submissions');
const { membersOf } = require('../services/squads');
const {
  isValidTimezone,
  isValidTime,
  parseActiveDays,
  serializeActiveDays,
} = require('../services/schedule');
const { getDb } = require('../db');

const router = express.Router();

function renderSettings(req, res, { status = 200, settingsValues, formError = null, fieldErrors = {}, forbidden = null }) {
  const readOnly = req.membership.role !== 'lead';
  return res.status(status).render('settings', {
    title: `Settings · ${req.squad.name}`,
    squad: req.squad,
    forbidden,
    formError,
    fieldErrors,
    questionError: null,
    settingsValues: settingsValues || settingsValuesFrom(req.squad),
    questions: allQuestions(req.squad.id),
    members: membersOf(req.squad.id),
    readOnly,
  });
}

router.get('/squads/:squadId/settings', requireAuth, requireSquadMembership, (req, res) => {
  renderSettings(req, res, {});
});

router.post('/squads/:squadId/settings', requireAuth, requireSquadMembership, requireLead, (req, res) => {
  const timezone = String(req.body.timezone || '').trim();
  const deadlineTime = String(req.body.deadline_time || '').trim();
  const rawDays = req.body.active_weekdays || [];
  const activeWeekdays = parseActiveDays([].concat(rawDays).join(','));
  const fieldErrors = {};

  if (!isValidTimezone(timezone)) {
    fieldErrors.timezone = 'Use an IANA timezone such as Europe/Berlin or America/New_York.';
  }
  if (!isValidTime(deadlineTime)) {
    fieldErrors.deadline_time = 'Use a 24-hour time between 00:00 and 23:59.';
  }
  if (activeWeekdays.length === 0) {
    fieldErrors.active_weekdays = 'Pick at least one active weekday.';
  }

  const values = {
    timezone,
    deadline_time: deadlineTime,
    active_weekdays: activeWeekdays,
  };

  if (Object.keys(fieldErrors).length > 0) {
    return renderSettings(req, res, {
      status: 422,
      settingsValues: values,
      fieldErrors,
      formError: 'Nothing was saved — check the highlighted fields.',
    });
  }

  getDb()
    .prepare('UPDATE squads SET timezone = ?, deadline_time = ?, active_weekdays = ? WHERE id = ?')
    .run(timezone, deadlineTime, serializeActiveDays(activeWeekdays), req.squad.id);

  req.flash('success', 'Squad schedule updated.');
  return res.redirect(`/squads/${req.squad.id}/settings`);
});

module.exports = router;
