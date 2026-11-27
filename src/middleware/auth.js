'use strict';

const {
  findSquad,
  findMembership,
  squadsForUser,
  findUserById,
  pickDefaultSquad,
} = require('../services/squads');
const { openCountForSquads } = require('../services/blockers');

/** Gate the app: everything except /login and /css, /js, /fonts goes through here. */
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  const target = req.originalUrl && req.originalUrl !== '/' ? req.originalUrl : '/';
  return res.redirect(`/login?next=${encodeURIComponent(target)}`);
}

/** Attach the signed-in user plus their squads to the request and the view. */
function attachViewer(req, res, next) {
  const user = req.session?.userId ? findUserById(req.session.userId) : null;
  if (req.session?.userId && !user) {
    // Session points at a user that no longer exists — fail closed.
    return req.session.destroy(() => res.redirect('/login'));
  }
  req.viewer = user;
  req.viewerSquads = user ? squadsForUser(user.id) : [];
  res.locals.viewer = user;
  res.locals.viewerSquads = req.viewerSquads;
  res.locals.activeSquadId = null;
  res.locals.openBlockerCount = user
    ? openCountForSquads(req.viewerSquads.map((squad) => squad.id))
    : 0;
  const defaultSquad = pickDefaultSquad(req.viewerSquads);
  req.defaultSquad = defaultSquad;
  res.locals.defaultSquadId = defaultSquad ? defaultSquad.id : null;
  return next();
}

/**
 * Resolve the squad in the URL and prove the viewer is a member of it.
 * A non-member gets 404 — identical to a squad that does not exist, so squad ids
 * cannot be probed.
 */
function requireSquadMembership(req, res, next) {
  const squadId = Number.parseInt(req.params.squadId, 10);
  if (!Number.isInteger(squadId)) return next();

  const squad = findSquad(squadId);
  const membership = squad ? findMembership(req.viewer.id, squadId) : undefined;
  if (!squad || !membership) {
    return res.status(404).render('404', {
      title: 'Squad not found',
      message: 'That squad does not exist, or you are not a member of it.',
    });
  }

  req.squad = squad;
  req.membership = membership;
  res.locals.activeSquadId = squad.id;
  res.locals.currentSquad = squad;
  res.locals.viewerRole = membership.role;
  return next();
}

module.exports = { requireAuth, attachViewer, requireSquadMembership };
