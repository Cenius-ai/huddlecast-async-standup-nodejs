'use strict';

const express = require('express');

const { requireAuth } = require('../middleware/auth');
const { pickDefaultSquad } = require('../services/squads');
const { todayState, formatActiveDays } = require('../services/schedule');
const { statusForDate } = require('../services/submissions');
const { queueForSquad } = require('../services/blockers');
const { participationSeries } = require('../services/participation');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const requestedId = Number.parseInt(req.query.squadId, 10);
  const squad =
    req.viewerSquads.find((item) => item.id === requestedId) || pickDefaultSquad(req.viewerSquads);
  if (!squad) {
    return res.render('dashboard', {
      title: 'Today',
      squad: null,
      today: null,
      members: [],
      queue: [],
      summary: null,
      viewerStatus: null,
      noSquads: true,
    });
  }

  res.locals.activeSquadId = squad.id;
  res.locals.currentSquad = squad;
  res.locals.viewerRole = squad.role;

  const today = todayState(squad);
  const members = today.isActiveDay ? statusForDate(squad, today.localDate) : [];
  const queue = queueForSquad(squad.id);
  const participation = participationSeries(squad);
  const viewerStatus = members.find((member) => member.userId === req.viewer.id) || null;
  const currentWeek = participation.weeks[participation.weeks.length - 1];

  return res.render('dashboard', {
    title: 'Today',
    noSquads: false,
    squad,
    today,
    members,
    queue,
    participation,
    summary: {
      submitted: members.filter((member) => member.submitted).length,
      pending: members.filter((member) => !member.submitted).length,
      memberCount: members.length,
      weekRate: currentWeek ? currentWeek.rate : 0,
      weekSubmissions: currentWeek ? currentWeek.submissions : 0,
      weekOpportunities: currentWeek ? currentWeek.opportunities : 0,
      openBlockers: queue.length,
      activeDayLabel: formatActiveDays(squad.active_weekdays),
    },
    viewerStatus,
  });
});

module.exports = router;
