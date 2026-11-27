'use strict';

const { getDb } = require('../db');
const { localParts, parseActiveDays, mondayOf, addDays, weekdayOf, humanDate } = require('./schedule');

function countMembers(squadId) {
  return getDb().prepare('SELECT COUNT(*) AS n FROM memberships WHERE squad_id = ?').get(squadId).n;
}

/**
 * Four-week participation series for one squad.
 *
 * A day only counts when it is an active weekday for the squad and has already
 * happened in the squad's own timezone, so a Friday-off squad is never punished
 * for Fridays and the current week is not counted against the future.
 */
function participationSeries(squad, now = new Date(), weekCount = 4) {
  const db = getDb();
  const today = localParts(squad.timezone, now).date;
  const active = parseActiveDays(squad.active_weekdays);
  const activeMembers = countMembers(squad.id);
  const currentMonday = mondayOf(today);

  const submissionByDate = db.prepare(
    'SELECT user_id FROM submissions WHERE squad_id = ? AND local_date = ?'
  );

  const weeks = [];
  for (let offset = weekCount - 1; offset >= 0; offset -= 1) {
    const monday = addDays(currentMonday, -7 * offset);
    const elapsedDates = [];
    for (let index = 0; index < 7; index += 1) {
      const date = addDays(monday, index);
      if (!active.includes(weekdayOf(date))) continue;
      if (date > today) continue;
      elapsedDates.push(date);
    }

    const submitters = new Set();
    let submissions = 0;
    for (const date of elapsedDates) {
      for (const row of submissionByDate.all(squad.id, date)) {
        submitters.add(row.user_id);
        submissions += 1;
      }
    }

    const opportunities = activeMembers * elapsedDates.length;
    const rate = opportunities > 0 ? Math.min(100, Math.round((submissions / opportunities) * 100)) : 0;

    weeks.push({
      weekStart: monday,
      label: `Week of ${humanDate(monday)}`,
      shortLabel: humanDate(monday),
      submitters: submitters.size,
      submissions,
      opportunities,
      activeMembers,
      activeDays: elapsedDates.length,
      rate,
    });
  }

  return {
    timezone: squad.timezone,
    activeDays: active.map((day) => day),
    activeMembers,
    weeks,
    hasData: weeks.some((week) => week.submissions > 0),
    totalSubmissions: weeks.reduce((sum, week) => sum + week.submissions, 0),
  };
}

module.exports = { participationSeries };
