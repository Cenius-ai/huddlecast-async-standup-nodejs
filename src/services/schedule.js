'use strict';

/**
 * One place that turns a squad's timezone / deadline / active weekdays into
 * concrete dates, weekday numbers and open-closed state. Every screen reads
 * local time from here so an inactive weekday is never treated as a missed
 * standup.
 */

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_LONG = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const SHORT_TO_ISO = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** True when `timezone` is an IANA zone the runtime understands. */
function isValidTimezone(timezone) {
  if (typeof timezone !== 'string' || timezone.trim() === '') return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

/** True when `value` is a 24h HH:MM string that exists on a clock. */
function isValidTime(value) {
  return typeof value === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
}

function parseActiveDays(csv) {
  if (typeof csv !== 'string') return [];
  const seen = new Set();
  for (const token of csv.split(',')) {
    const day = Number.parseInt(token.trim(), 10);
    if (Number.isInteger(day) && day >= 1 && day <= 7) seen.add(day);
  }
  return [...seen].sort((a, b) => a - b);
}

function serializeActiveDays(days) {
  return parseActiveDays((Array.isArray(days) ? days : []).join(',')).join(',');
}

function formatActiveDays(csv) {
  const days = parseActiveDays(csv);
  if (days.length === 0) return 'no active days';
  if (days.length === 7) return 'every day';
  return days.map((d) => WEEKDAY_NAMES[d - 1]).join(', ');
}

/** Calendar pieces for `now` rendered in the squad's own timezone. */
function localParts(timezone, now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = {};
  for (const { type, value } of formatter.formatToParts(now)) {
    if (type !== 'literal') parts[type] = value;
  }
  // Intl renders midnight as "24" in some zones/locales; normalise it.
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${hour}:${parts.minute}`,
    weekday: SHORT_TO_ISO[parts.weekday] || 1,
  };
}

/** Date arithmetic on YYYY-MM-DD strings, staying in UTC to avoid DST drift. */
function addDays(dateString, days) {
  const [y, m, d] = dateString.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function weekdayOf(dateString) {
  const [y, m, d] = dateString.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 ? 7 : day;
}

/** Monday of the week containing `dateString`. */
function mondayOf(dateString) {
  return addDays(dateString, -(weekdayOf(dateString) - 1));
}

function humanDate(dateString) {
  const [y, m, d] = dateString.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** The squad's next active weekday strictly after `weekday` (wraps around). */
function nextActiveDay(squad, weekday) {
  const active = parseActiveDays(squad.active_weekdays);
  if (active.length === 0) return null;
  for (let offset = 1; offset <= 7; offset += 1) {
    const candidate = ((weekday - 1 + offset) % 7) + 1;
    if (active.includes(candidate)) {
      return { weekday: candidate, name: WEEKDAY_LONG[candidate - 1] };
    }
  }
  return null;
}

/**
 * Everything a screen needs to talk about "today" for one squad:
 * local date, local time, whether today runs a standup and whether the
 * deadline has passed.
 */
function todayState(squad, now = new Date()) {
  const parts = localParts(squad.timezone, now);
  const active = parseActiveDays(squad.active_weekdays);
  const isActiveDay = active.includes(parts.weekday);
  const passed = parts.time > squad.deadline_time;
  const next = isActiveDay ? null : nextActiveDay(squad, parts.weekday);

  return {
    localDate: parts.date,
    localTime: parts.time,
    weekday: parts.weekday,
    weekdayName: WEEKDAY_LONG[parts.weekday - 1],
    isActiveDay,
    deadlinePassed: passed,
    isOpen: isActiveDay && !passed,
    deadlineTime: squad.deadline_time,
    timezone: squad.timezone,
    deadlineLabel: `Deadline ${squad.deadline_time} (${squad.timezone})`,
    activeDayLabel: formatActiveDays(squad.active_weekdays),
    stateLabel: isActiveDay
      ? passed
        ? `Closed at ${squad.deadline_time} (${squad.timezone})`
        : `Open until ${squad.deadline_time} (${squad.timezone})`
      : 'No standup today',
    nextActiveDay: next,
    nextActiveDate: next
      ? addDays(parts.date, ((next.weekday - parts.weekday + 7) % 7) || 7)
      : null,
  };
}

/** The seven days of the current squad-local week (Mon → Sun). */
function currentWeek(squad, now = new Date()) {
  const today = todayState(squad, now);
  const active = parseActiveDays(squad.active_weekdays);
  const monday = mondayOf(today.localDate);
  return Array.from({ length: 7 }, (_, index) => {
    const weekday = index + 1;
    const date = addDays(monday, index);
    return {
      weekday,
      name: WEEKDAY_NAMES[index],
      longName: WEEKDAY_LONG[index],
      date,
      shortDate: humanDate(date),
      isActive: active.includes(weekday),
      isToday: date === today.localDate,
      isFuture: date > today.localDate,
    };
  });
}

module.exports = {
  WEEKDAY_NAMES,
  WEEKDAY_LONG,
  isValidTimezone,
  isValidTime,
  parseActiveDays,
  serializeActiveDays,
  formatActiveDays,
  localParts,
  addDays,
  weekdayOf,
  mondayOf,
  humanDate,
  nextActiveDay,
  todayState,
  currentWeek,
};
