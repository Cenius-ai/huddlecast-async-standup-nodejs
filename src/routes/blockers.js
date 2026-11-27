'use strict';

const express = require('express');

const { requireAuth } = require('../middleware/auth');
const { findSquad, findMembership, pickDefaultSquad } = require('../services/squads');
const { queueForSquad, recentlyResolved, findBlocker, claim, resolve } = require('../services/blockers');
const { todayState } = require('../services/schedule');

const router = express.Router();

function renderQueue(req, res, { squad, status = 200, rowError = null }) {
  res.locals.activeSquadId = squad.id;
  res.locals.currentSquad = squad;
  return res.status(status).render('blockers', {
    title: `Blockers · ${squad.name}`,
    squad,
    today: todayState(squad),
    queue: queueForSquad(squad.id),
    resolved: recentlyResolved(squad.id),
    rowError,
  });
}

router.get('/blockers', requireAuth, (req, res) => {
  const requestedId = Number.parseInt(req.query.squadId, 10);
  const squad =
    req.viewerSquads.find((item) => item.id === requestedId) || pickDefaultSquad(req.viewerSquads);
  if (!squad) {
    return res.render('blockers', { title: 'Blockers', squad: null, queue: [], resolved: [], rowError: null });
  }
  return renderQueue(req, res, { squad });
});

/**
 * Load a blocker the viewer is allowed to see: it must live in a squad the
 * viewer belongs to. Anything else 404s so ids cannot be probed.
 */
function loadBlockerForViewer(req, res) {
  const blockerId = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(blockerId)) {
    res.status(404).render('404', { title: 'Blocker not found', message: 'That blocker does not exist.' });
    return null;
  }
  const blocker = findBlocker(blockerId);
  const squad = blocker ? findSquad(blocker.squad_id) : null;
  const membership = squad ? findMembership(req.viewer.id, squad.id) : undefined;
  if (!blocker || !squad || !membership) {
    res.status(404).render('404', { title: 'Blocker not found', message: 'That blocker does not exist.' });
    return null;
  }
  return { blocker, squad, membership };
}

router.post('/blockers/:id/claim', requireAuth, (req, res) => {
  const loaded = loadBlockerForViewer(req, res);
  if (!loaded) return undefined;

  const result = claim(loaded.blocker.id, req.viewer.id);
  if (result.ok) {
    req.flash('success', 'Blocker claimed. Resolve it when the way is clear.');
  } else {
    req.flash('error', 'Someone else picked that blocker up first.');
  }
  return res.redirect(`/blockers?squadId=${loaded.squad.id}`);
});

router.post('/blockers/:id/resolve', requireAuth, (req, res) => {
  const loaded = loadBlockerForViewer(req, res);
  if (!loaded) return undefined;

  const result = resolve(loaded.blocker.id, req.viewer.id);
  if (result.ok) {
    req.flash('success', 'Blocker resolved and removed from the queue.');
    return res.redirect(`/blockers?squadId=${loaded.squad.id}`);
  }

  if (result.reason === 'not-claimer') {
    return renderQueue(req, res, {
      squad: loaded.squad,
      status: 403,
      rowError: {
        id: loaded.blocker.id,
        message: 'Only the person who claimed this can resolve it.',
      },
    });
  }

  if (result.reason === 'not-claimed') {
    return renderQueue(req, res, {
      squad: loaded.squad,
      status: 409,
      rowError: { id: loaded.blocker.id, message: 'Claim this blocker before resolving it.' },
    });
  }

  return res.status(404).render('404', { title: 'Blocker not found', message: 'That blocker does not exist.' });
});

module.exports = router;
