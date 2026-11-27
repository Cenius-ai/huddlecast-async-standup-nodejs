'use strict';

const { getDb } = require('../db');
const { todayState } = require('./schedule');

const SQUAD_COLUMNS = 'id, name, timezone, deadline_time, active_weekdays';

/** Squads the user belongs to, with the user's role attached. */
function squadsForUser(userId) {
  return getDb()
    .prepare(
      `SELECT s.id, s.name, s.timezone, s.deadline_time, s.active_weekdays, m.role AS role
         FROM memberships m
         JOIN squads s ON s.id = m.squad_id
        WHERE m.user_id = ?
        ORDER BY s.name`
    )
    .all(userId);
}

function findSquad(squadId) {
  return getDb().prepare(`SELECT ${SQUAD_COLUMNS} FROM squads WHERE id = ?`).get(squadId);
}

/** The membership row joining a user to a squad, or undefined. */
function findMembership(userId, squadId) {
  return getDb()
    .prepare('SELECT id, role FROM memberships WHERE user_id = ? AND squad_id = ?')
    .get(userId, squadId);
}

function membersOf(squadId) {
  return getDb()
    .prepare(
      `SELECT u.id, u.name, u.email, m.role
         FROM memberships m
         JOIN users u ON u.id = m.user_id
        WHERE m.squad_id = ?
        ORDER BY CASE m.role WHEN 'lead' THEN 0 ELSE 1 END, u.name`
    )
    .all(squadId);
}

/**
 * Which squad `/`, `/digest` and `/blockers` open by default.
 *
 * Prefer a squad where the viewer is a lead *and* today runs a standup, then any
 * squad that runs today, then the lead squad — so the first screen a signed-in
 * member sees is the populated dashboard rather than an inactive-day notice.
 */
function pickDefaultSquad(squads) {
  if (!squads || squads.length === 0) return null;
  const withState = squads.map((squad) => ({ squad, today: todayState(squad) }));
  const activeLead = withState.find((item) => item.today.isActiveDay && item.squad.role === 'lead');
  if (activeLead) return activeLead.squad;
  const active = withState.find((item) => item.today.isActiveDay);
  if (active) return active.squad;
  const lead = withState.find((item) => item.squad.role === 'lead');
  return (lead || withState[0]).squad;
}

function findUserById(userId) {
  return getDb().prepare('SELECT id, name, email FROM users WHERE id = ?').get(userId);
}

module.exports = {
  squadsForUser,
  findSquad,
  findMembership,
  membersOf,
  findUserById,
  pickDefaultSquad,
};
