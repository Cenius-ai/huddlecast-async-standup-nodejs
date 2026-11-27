'use strict';

const express = require('express');

const { requireAuth } = require('../middleware/auth');
const { findSquad, findMembership } = require('../services/squads');
const { participationSeries } = require('../services/participation');

const router = express.Router();

/**
 * Same-origin JSON that feeds the participation chart. The viewer must belong to
 * the squad — a non-member gets the same 404 as a missing squad.
 */
router.get('/api/squads/:squadId/participation', requireAuth, (req, res) => {
  const squadId = Number.parseInt(req.params.squadId, 10);
  const squad = Number.isInteger(squadId) ? findSquad(squadId) : null;
  const membership = squad ? findMembership(req.viewer.id, squad.id) : undefined;

  if (!squad || !membership) {
    return res.status(404).json({ error: 'Squad not found' });
  }

  const series = participationSeries(squad);
  return res.json({
    squadId: squad.id,
    timezone: series.timezone,
    activeMembers: series.activeMembers,
    activeDays: series.activeDays,
    hasData: series.hasData,
    totalSubmissions: series.totalSubmissions,
    weeks: series.weeks.map((week) => ({
      weekStart: week.weekStart,
      label: week.label,
      shortLabel: week.shortLabel,
      rate: week.rate,
      submissions: week.submissions,
      submitters: week.submitters,
      activeMembers: week.activeMembers,
      opportunities: week.opportunities,
      activeDays: week.activeDays,
    })),
  });
});

module.exports = router;
