'use strict';

const { getDb } = require('../db');
const { currentWeek, formatActiveDays } = require('./schedule');
const { membersOf } = require('./squads');

/**
 * Build the digest for one squad-local day of the current week.
 *
 * An inactive weekday returns `isActive: false` and no member list at all — the
 * view renders an explicit notice instead of a wall of "no answers" rows.
 */
function buildDigest(squad, weekday, now = new Date()) {
  const week = currentWeek(squad, now);
  const requested = week.find((day) => day.weekday === weekday);
  const day = requested || week[0];
  const members = membersOf(squad.id);
  const db = getDb();

  const result = {
    week,
    day,
    dayIsActive: day.isActive,
    activeDayLabel: formatActiveDays(squad.active_weekdays),
    memberCount: members.length,
    submitterCount: 0,
    entries: [],
    pendingMembers: [],
  };

  if (!day.isActive) return result;

  const submissions = db
    .prepare(
      `SELECT s.id, s.user_id, s.created_at, s.updated_at, u.name
         FROM submissions s
         JOIN users u ON u.id = s.user_id
        WHERE s.squad_id = ? AND s.local_date = ?
        ORDER BY u.name`
    )
    .all(squad.id, day.date);

  const answered = db.prepare(
    `SELECT a.question_id, a.body, q.prompt, q.active, q.position
       FROM answers a
       JOIN questions q ON q.id = a.question_id
      WHERE a.submission_id = ?
      ORDER BY q.position, q.id`
  );

  const submittedUserIds = new Set();
  for (const submission of submissions) {
    submittedUserIds.add(submission.user_id);
    result.entries.push({
      userId: submission.user_id,
      name: submission.name,
      submittedAt: submission.updated_at || submission.created_at,
      answers: answered.all(submission.id),
    });
  }

  result.submitterCount = result.entries.length;
  result.pendingMembers = members.filter((member) => !submittedUserIds.has(member.id));
  return result;
}

module.exports = { buildDigest };
