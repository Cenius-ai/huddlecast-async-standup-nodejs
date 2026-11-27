'use strict';

/**
 * Idempotent demo seed.
 *
 * Running this twice never duplicates rows: every insert checks its natural key
 * first. It is safe to call from `npm run seed`, `npm run db:reset` and from the
 * server boot path (which seeds only when the users table is empty).
 */

const bcrypt = require('bcryptjs');
const { getDb, initSchema } = require('./index');
const { addDays, weekdayOf, parseActiveDays, localParts } = require('../services/schedule');

const DEMO = {
  name: 'Cenius Demo',
  email: 'cenius@cenius.ai',
  password: 'cenius',
};

const BCRYPT_ROUNDS = 10;
const SPAN_DAYS = 28;

const USERS = [
  { name: DEMO.name, email: DEMO.email, password: DEMO.password },
  { name: 'Maya Ferreira', email: 'maya@huddlecast.dev', password: 'cenius' },
  { name: 'Priya Raghunathan', email: 'priya@huddlecast.dev', password: 'cenius' },
  { name: 'Tobias Lindqvist', email: 'tobias@huddlecast.dev', password: 'cenius' },
  { name: 'Inês Okafor', email: 'ines@huddlecast.dev', password: 'cenius' },
];

const SQUADS = [
  {
    name: 'Platform Crew',
    timezone: 'Europe/Berlin',
    deadline: '09:30',
    activeWeekdays: '1,2,3,4,5,6,7',
    questions: [
      'What did you ship since the last standup?',
      'What are you working on today?',
      'Anything blocked or at risk?',
      'One thing worth sharing with the squad?',
    ],
    members: [
      { email: DEMO.email, role: 'lead' },
      { email: 'maya@huddlecast.dev', role: 'member' },
      { email: 'priya@huddlecast.dev', role: 'member' },
      { email: 'tobias@huddlecast.dev', role: 'member' },
    ],
  },
  {
    name: 'Growth Guild',
    timezone: 'America/New_York',
    deadline: '10:00',
    activeWeekdays: '1,2,3,4',
    questions: [
      'What moved the growth metric yesterday?',
      'What are you testing this week?',
      'Where do you need a second pair of eyes?',
    ],
    members: [
      { email: 'ines@huddlecast.dev', role: 'lead' },
      { email: DEMO.email, role: 'member' },
      { email: 'maya@huddlecast.dev', role: 'member' },
    ],
  },
];

// Answer pools: one array per member, one string per question, rotated by day so
// the digest never shows the same paragraph twice in a row.
const ANSWER_SETS = {
  'cenius@cenius.ai': [
    [
      'Landed the standup digest query changes and shipped the CSV-free diff view to staging.',
      'Pairing with Maya on the session middleware; then I want to close out the flaky login test.',
      'Nothing blocking right now — the migration window is confirmed for Thursday.',
      'The new schedule helper is down to one code path per timezone, which made the deadline badge readable again.',
    ],
    [
      'Reviewed three PRs on the scheduling service and fixed the DST edge case in the week helper.',
      'Writing the acceptance tests for same-day resubmission, then tightening the settings validation.',
      'Waiting on design sign-off for the empty-state copy, but I can keep going on the backend.',
      'Our standup volume doubled this month — 118 submissions last week across both squads.',
    ],
    [
      'Shipped the blocker claim flow behind a feature flag and demoed it to the squad.',
      'Hardening the digest so an inactive weekday never shows a "no answers" row.',
      'Blocked on the staging database seat limits — picked up by Priya.',
      'Reminder that the squad deadline moved to 09:30 Berlin time, so early birds get the open badge.',
    ],
  ],
  'maya@huddlecast.dev': [
    [
      'Finished the blocker queue empty state and the claim confirmation toast.',
      'Reviewing Cenius\'s scheduling PR, then refactoring the digest weekday tabs.',
      'The Windows CI runner keeps timing out on the e2e job.',
      'Splitting the queue into open and claimed columns cut the claim-to-resolve time in half.',
    ],
    [
      'Reworked the question editor so reordering no longer needs a page reload.',
      'Writing the mobile pass on the standup form — 390px first, then widening.',
      'Need someone to sanity-check the timezone conversion for Asia/Kolkata.',
      'Small thing: the participation chart reads much better with week labels at 12px.',
    ],
    [
      'Merged the settings screen read-only view for non-leads.',
      'Adding the late badge to the dashboard and the standup banner.',
      'Design review for the new nav is still pending — I can\'t close that out today.',
      'Read the WCAG contrast notes; the muted foreground needed one step of lightening.',
    ],
  ],
  'priya@huddlecast.dev': [
    [
      'Triaged the last four weeks of standup data to check the participation query.',
      'Building the JSON endpoint for the participation chart and its tests.',
      'Staging DB seat limit is still at 20 — I need it raised before load testing.',
      'Fun fact: Wednesday is our strongest standup day, 92% participation.',
    ],
    [
      'Cut the query for the four-week chart from eleven queries down to two.',
      'Writing seed fixtures so the demo shows a real upward trend.',
      'Waiting on the design review of the new nav before I close the ticket.',
      'The digest page now renders in 40ms on the seeded dataset.',
    ],
    [
      'Fixed the participation rate so inactive weekdays no longer count as missed.',
      'Backfilling question positions for the squad that added a fourth prompt.',
      'Need the design review to land before I touch the weekday tabs again.',
      'We should probably stop changing the standup questions mid-week.',
    ],
  ],
  'tobias@huddlecast.dev': [
    [
      'Finished the blocker queue resolve permission test and the 403 inline error.',
      'Wiring flash messages so a failed save keeps every typed answer.',
      'Read access to the analytics warehouse is still the only thing between me and the funnel query.',
      'The resolve button only appears for the claimer now, which killed a whole class of support pings.',
    ],
    [
      'Rewrote the form submission handler so a double click cannot create two submissions.',
      'Adding aria-invalid and field-level errors to the standup textareas.',
      'Still waiting on warehouse access; in the meantime I can work off the digest export.',
      'Worth a read: our late-submission rate dropped from 22% to 9% after the deadline badge shipped.',
    ],
    [
      'Converted the member list into a dense table with submitted and pending status.',
      'Reviewing the seed script so the four weeks of history stay realistic.',
      'Warehouse access request is with IT — blocked pending that.',
      'Tip: tab to the deadline badge for the exact local time in the squad timezone.',
    ],
  ],
  'ines@huddlecast.dev': [
    [
      'Ran the onboarding experiment past 1,200 signups; the variant is up 6.4% on activation.',
      'Writing the readout and prepping the follow-up test on the pricing page.',
      'Landing page copy is still with legal — nothing else is blocked.',
    ],
    [
      'Killed two slow experiments and moved the traffic to the activation test.',
      'Instrumenting the waitlist form so we can attribute activation back to the channel.',
      'Need a second pair of eyes on the event schema before I ship it.',
    ],
    [
      'Shipped the referral experiment analysis and closed the ticket.',
      'Drafting the Q3 growth narrative for the squad review.',
      'Could use a review of the experiment tracking changes — Maya has the context.',
    ],
  ],
};

const BLOCKER_POOL = [
  'Need a review on the migration before it goes to staging',
  'Waiting on the design hand-off for the empty states',
  'Staging environment is out of database seats',
  'Held up by an unanswered question in the squad channel',
  'The e2e job needs a retry before it can go green',
  'Blocked on a decision about the deadline copy',
  'Waiting for the analytics event schema to be signed off',
  'Need someone to look at the timezone conversion on the digest',
  'Environment variables for the preview box are still missing',
  'Pairing slot needed for the blocked queue refactor',
];

// Explicit blocker rows so the escalation queue always has every status on show.
const SPECIAL_BLOCKERS = [
  {
    squad: 'Platform Crew',
    email: 'maya@huddlecast.dev',
    daysAgo: 5,
    line: 'CI is red on the Windows runner — I cannot land the auth refactor',
    status: 'claimed',
    claimedBy: DEMO.email,
  },
  {
    squad: 'Platform Crew',
    email: 'priya@huddlecast.dev',
    daysAgo: 4,
    line: 'Design review for the new nav is still pending',
    status: 'open',
  },
  {
    squad: 'Platform Crew',
    email: 'tobias@huddlecast.dev',
    daysAgo: 3,
    line: 'Need read access to the warehouse to finish the funnel query',
    status: 'open',
  },
  {
    squad: 'Platform Crew',
    email: 'maya@huddlecast.dev',
    daysAgo: 11,
    line: 'Staging database migration window was never scheduled',
    status: 'resolved',
    claimedBy: 'priya@huddlecast.dev',
  },
  {
    squad: 'Growth Guild',
    email: 'ines@huddlecast.dev',
    daysAgo: 3,
    line: 'Landing page copy is stuck in legal review',
    status: 'claimed',
    claimedBy: DEMO.email,
  },
  {
    squad: 'Growth Guild',
    email: 'maya@huddlecast.dev',
    daysAgo: 6,
    line: 'Experiment tracking events double-fire on iOS',
    status: 'open',
  },
];

function nowIso(offsetHours = 0) {
  return new Date(Date.now() - offsetHours * 3600 * 1000).toISOString();
}

function ensureUser(db, user) {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(user.email);
  if (existing) return existing.id;
  const hash = bcrypt.hashSync(user.password, BCRYPT_ROUNDS);
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)')
    .run(user.name, user.email, hash, nowIso());
  return Number(info.lastInsertRowid);
}

function ensureSquad(db, squad) {
  const existing = db.prepare('SELECT id FROM squads WHERE name = ?').get(squad.name);
  if (existing) return existing.id;
  const info = db
    .prepare(
      'INSERT INTO squads (name, timezone, deadline_time, active_weekdays, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    .run(squad.name, squad.timezone, squad.deadline, squad.activeWeekdays, nowIso());
  return Number(info.lastInsertRowid);
}

function ensureMembership(db, userId, squadId, role) {
  const existing = db
    .prepare('SELECT id, role FROM memberships WHERE user_id = ? AND squad_id = ?')
    .get(userId, squadId);
  if (existing) return existing.id;
  const info = db
    .prepare('INSERT INTO memberships (user_id, squad_id, role) VALUES (?, ?, ?)')
    .run(userId, squadId, role);
  return Number(info.lastInsertRowid);
}

function ensureQuestion(db, squadId, prompt, position) {
  const existing = db
    .prepare('SELECT id FROM questions WHERE squad_id = ? AND prompt = ?')
    .get(squadId, prompt);
  if (existing) return existing.id;
  const info = db
    .prepare('INSERT INTO questions (squad_id, prompt, position, active, created_at) VALUES (?, ?, ?, 1, ?)')
    .run(squadId, prompt, position, nowIso());
  return Number(info.lastInsertRowid);
}

function ensureSubmission(db, { squadId, userId, localDate, createdAt }) {
  const existing = db
    .prepare('SELECT id FROM submissions WHERE squad_id = ? AND user_id = ? AND local_date = ?')
    .get(squadId, userId, localDate);
  if (existing) return { id: existing.id, created: false };
  const info = db
    .prepare(
      'INSERT INTO submissions (squad_id, user_id, local_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    )
    .run(squadId, userId, localDate, createdAt, createdAt);
  return { id: Number(info.lastInsertRowid), created: true };
}

function ensureAnswer(db, submissionId, questionId, body) {
  db.prepare('INSERT OR IGNORE INTO answers (submission_id, question_id, body) VALUES (?, ?, ?)').run(
    submissionId,
    questionId,
    body
  );
}

function ensureBlocker(db, blocker) {
  const existing = db
    .prepare('SELECT id FROM blockers WHERE submission_id = ? AND line_text = ?')
    .get(blocker.submissionId, blocker.line);
  if (existing) return existing.id;
  const info = db
    .prepare(
      `INSERT INTO blockers
        (submission_id, squad_id, user_id, line_text, status, claimed_by, claimed_at, resolved_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      blocker.submissionId,
      blocker.squadId,
      blocker.userId,
      blocker.line,
      blocker.status,
      blocker.claimedBy || null,
      blocker.claimedAt || null,
      blocker.resolvedAt || null,
      blocker.createdAt
    );
  return Number(info.lastInsertRowid);
}

/** Older weeks are deliberately patchier so the participation chart trends up. */
function shouldSkip(memberIndex, daysAgo) {
  if ((memberIndex + daysAgo * 3) % 9 === 4) return true;
  if (daysAgo > 14 && (memberIndex + daysAgo) % 4 === 0) return true;
  return false;
}

function seed() {
  initSchema();
  const db = getDb();
  const stats = { users: 0, squads: 0, memberships: 0, questions: 0, submissions: 0, blockers: 0 };

  const run = db.transaction(() => {
    const userIds = new Map();
    for (const user of USERS) {
      userIds.set(user.email, ensureUser(db, user));
      stats.users += 1;
    }

    const squadRecords = [];
    for (const squad of SQUADS) {
      const squadId = ensureSquad(db, squad);
      stats.squads += 1;
      const questionIds = squad.questions.map((prompt, index) => {
        stats.questions += 1;
        return ensureQuestion(db, squadId, prompt, index + 1);
      });
      for (const member of squad.members) {
        ensureMembership(db, userIds.get(member.email), squadId, member.role);
        stats.memberships += 1;
      }
      squadRecords.push({ squad, squadId, questionIds });
    }

    for (const { squad, squadId, questionIds } of squadRecords) {
      const activeDays = parseActiveDays(squad.activeWeekdays);
      const today = localParts(squad.timezone, new Date()).date;
      const members = squad.members.map((member) => ({
        email: member.email,
        userId: userIds.get(member.email),
      }));

      for (let daysAgo = SPAN_DAYS - 1; daysAgo >= 0; daysAgo -= 1) {
        const localDate = addDays(today, -daysAgo);
        const weekday = weekdayOf(localDate);
        if (!activeDays.includes(weekday)) continue;

        members.forEach((member, memberIndex) => {
          // Leave today's standup for the demo account unanswered so the
          // dashboard shows a live "Submit standup" call to action.
          if (daysAgo === 0 && member.email === DEMO.email) return;
          if (shouldSkip(memberIndex, daysAgo)) return;

          const createdAt = `${localDate}T${String(7 + memberIndex).padStart(2, '0')}:12:00.000Z`;
          const { id: submissionId, created } = ensureSubmission(db, {
            squadId,
            userId: member.userId,
            localDate,
            createdAt,
          });
          if (created) stats.submissions += 1;

          const sets = ANSWER_SETS[member.email] || [];
          const set = sets.length ? sets[(daysAgo + memberIndex) % sets.length] : [];
          questionIds.forEach((questionId, index) => {
            const body = set[index];
            if (body) ensureAnswer(db, submissionId, questionId, body);
          });

          const special = SPECIAL_BLOCKERS.find(
            (item) =>
              item.squad === squad.name && item.email === member.email && item.daysAgo === daysAgo
          );
          if (special) {
            const claimedById = special.claimedBy ? userIds.get(special.claimedBy) : null;
            ensureBlocker(db, {
              submissionId,
              squadId,
              userId: member.userId,
              line: special.line,
              status: special.status,
              claimedBy: claimedById,
              claimedAt: claimedById ? nowIso(24 * Math.max(daysAgo - 1, 1)) : null,
              resolvedAt: special.status === 'resolved' ? nowIso(24 * Math.max(daysAgo - 2, 1)) : null,
              createdAt,
            });
            stats.blockers += 1;
          } else if (daysAgo <= 9 && (memberIndex + daysAgo) % 11 === 2) {
            ensureBlocker(db, {
              submissionId,
              squadId,
              userId: member.userId,
              line: BLOCKER_POOL[(memberIndex * 3 + daysAgo) % BLOCKER_POOL.length],
              status: 'open',
              createdAt,
            });
            stats.blockers += 1;
          }
        });
      }
    }
  });

  run();
  return stats;
}

module.exports = { seed, DEMO, USERS };

if (require.main === module) {
  const stats = seed();
  const db = getDb();
  const users = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const squads = db.prepare('SELECT COUNT(*) AS n FROM squads').get().n;
  const submissions = db.prepare('SELECT COUNT(*) AS n FROM submissions').get().n;
  const blockers = db.prepare('SELECT COUNT(*) AS n FROM blockers').get().n;
  console.log(
    `[huddlecast] seeded ${users} users, ${squads} squads, ${submissions} submissions, ${blockers} blockers ` +
      `(${stats.submissions} new submissions this run).`
  );
  console.log(`[huddlecast] demo login: ${DEMO.email} / ${DEMO.password}`);
}
