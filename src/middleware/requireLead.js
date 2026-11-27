'use strict';

const { allQuestions } = require('../services/submissions');
const { membersOf } = require('../services/squads');
const { parseActiveDays } = require('../services/schedule');

function settingsValuesFrom(squad) {
  return {
    timezone: squad.timezone,
    deadline_time: squad.deadline_time,
    active_weekdays: parseActiveDays(squad.active_weekdays),
  };
}

/**
 * Function-level gate for squad configuration. Must run after
 * requireSquadMembership, which puts the viewer's membership on the request.
 *
 * A member who posts to a lead-only route gets a 403 with an inline message and
 * nothing is written — the rule lives here, not in the view.
 */
function requireLead(req, res, next) {
  if (req.membership?.role === 'lead') return next();

  return res.status(403).render('settings', {
    title: 'Squad settings',
    squad: req.squad,
    forbidden: 'Only squad leads can change these settings.',
    formError: null,
    fieldErrors: {},
    questionError: null,
    settingsValues: settingsValuesFrom(req.squad),
    questions: allQuestions(req.squad.id),
    members: membersOf(req.squad.id),
    readOnly: true,
  });
}

module.exports = { requireLead, settingsValuesFrom };
