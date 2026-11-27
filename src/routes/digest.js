'use strict';

const express = require('express');

const { requireAuth } = require('../middleware/auth');
const { buildDigest } = require('../services/digest');
const { todayState, WEEKDAY_LONG } = require('../services/schedule');
const { pickDefaultSquad } = require('../services/squads');

const router = express.Router();

router.get('/digest', requireAuth, (req, res) => {
  const squads = req.viewerSquads;
  if (squads.length === 0) {
    return res.render('digest', {
      title: 'Digest',
      noSquads: true,
      squads,
      squad: null,
      digest: null,
      selectedWeekday: 1,
    });
  }

  const requestedId = Number.parseInt(req.query.squadId, 10);
  const squad = squads.find((item) => item.id === requestedId) || pickDefaultSquad(squads);
  const today = todayState(squad);
  const requestedWeekday = Number.parseInt(req.query.weekday, 10);
  const weekday =
    Number.isInteger(requestedWeekday) && requestedWeekday >= 1 && requestedWeekday <= 7
      ? requestedWeekday
      : today.weekday;

  res.locals.activeSquadId = squad.id;
  res.locals.currentSquad = squad;
  res.locals.viewerRole = squad.role;

  const digest = buildDigest(squad, weekday);

  return res.render('digest', {
    title: `Digest · ${squad.name}`,
    noSquads: false,
    squads,
    squad,
    today,
    digest,
    selectedWeekday: weekday,
    selectedWeekdayName: WEEKDAY_LONG[weekday - 1],
  });
});

module.exports = router;
