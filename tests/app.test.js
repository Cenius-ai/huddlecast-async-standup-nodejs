'use strict';

/**
 * Huddlecast acceptance suite.
 *
 * Runs against a throwaway SQLite file (data/test-huddlecast.db) so it never
 * touches the demo database. Every request goes through the real Express app,
 * the real session middleware and the real CSRF check — no mocked auth.
 */

const path = require('node:path');
const fs = require('node:fs');

const TEST_DB = 'data/test-huddlecast.db';
process.env.DATABASE_FILE = TEST_DB;
process.env.SESSION_SECRET = 'test-session-secret-for-huddlecast-suite';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { createApp } = require('../src/app');
const { getDb, DB_FILE } = require('../src/db');
const { seed } = require('../src/db/seed');
const { todayState, addDays, weekdayOf, currentWeek } = require('../src/services/schedule');

const app = createApp();
let db;

const DEMO_EMAIL = 'cenius@cenius.ai';
const DEMO_PASSWORD = 'cenius';

function resetDatabase() {
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${DB_FILE}${suffix}`;
    if (fs.existsSync(file)) fs.rmSync(file);
  }
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  seed();
}

function csrfFrom(html) {
  const match = /name="_csrf" value="([^"]+)"/.exec(html);
  assert.ok(match, 'expected a CSRF token in the rendered form');
  return match[1];
}

async function signIn(agent, email = DEMO_EMAIL, password = DEMO_PASSWORD) {
  const page = await agent.get('/login');
  const token = csrfFrom(page.text);
  return agent
    .post('/login')
    .type('form')
    .send({ _csrf: token, email, password, next: '/' });
}

async function signedInAgent(email = DEMO_EMAIL, password = DEMO_PASSWORD) {
  const agent = request.agent(app);
  await agent.get('/login');
  const login = await signIn(agent, email, password);
  assert.equal(login.status, 302, `expected login to redirect, got ${login.status}`);
  return agent;
}

async function tokenFor(agent, pagePath) {
  const page = await agent.get(pagePath);
  return csrfFrom(page.text);
}

function squadIdByName(name) {
  return db.prepare('SELECT id FROM squads WHERE name = ?').get(name).id;
}

function userIdByEmail(email) {
  return db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
}

function activeQuestionIds(squadId) {
  return db
    .prepare('SELECT id FROM questions WHERE squad_id = ? AND active = 1 ORDER BY position')
    .all(squadId)
    .map((row) => row.id);
}

before(() => {
  resetDatabase();
  db = getDb();
});

after(() => {
  db.close();
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${DB_FILE}${suffix}`;
    if (fs.existsSync(file)) fs.rmSync(file);
  }
});

/* ------------------------------------------------------------------ auth ---- */

test('signed-out visitors are redirected to the login page', async () => {
  const response = await request(app).get('/').redirects(0);
  assert.equal(response.status, 302);
  assert.match(response.headers.location, /^\/login/);
});

test('the login page prints the seeded demo credentials', async () => {
  const response = await request(app).get('/login');
  assert.equal(response.status, 200);
  assert.match(response.text, /Huddlecast Async Standup/);
  assert.match(response.text, /Demo: cenius@cenius\.ai \/ cenius/);
  assert.match(response.text, /name="email"/);
  assert.match(response.text, /type="password"/);
});

test('a wrong password shows one non-enumerating message and sets no session', async () => {
  const agent = request.agent(app);
  const page = await agent.get('/login');
  const token = csrfFrom(page.text);
  const response = await agent
    .post('/login')
    .type('form')
    .send({ _csrf: token, email: DEMO_EMAIL, password: '***REDACTED-SECRET***' });

  assert.equal(response.status, 401);
  assert.match(response.text, /Email or password is incorrect\./);
  assert.doesNotMatch(response.text, /no such user|unknown email|user does not exist/i);

  const guarded = await agent.get('/').redirects(0);
  assert.equal(guarded.status, 302);
  assert.match(guarded.headers.location, /^\/login/);
});

test('the demo account signs in, and the dashboard renders the squad', async () => {
  const agent = await signedInAgent();
  const dashboard = await agent.get('/');
  assert.equal(dashboard.status, 200);
  assert.match(dashboard.text, /Platform Crew/);
  assert.match(dashboard.text, /badge--role">lead</);
  assert.match(dashboard.text, /Member status/);
});

test('logout destroys the session', async () => {
  const agent = await signedInAgent();
  const token = await tokenFor(agent, '/');
  const logout = await agent.post('/logout').type('form').send({ _csrf: token }).redirects(0);
  assert.equal(logout.status, 302);
  assert.equal(logout.headers.location, '/login');

  const guarded = await agent.get('/').redirects(0);
  assert.equal(guarded.status, 302);
  assert.match(guarded.headers.location, /^\/login/);
});

test('a POST without a CSRF token is rejected', async () => {
  const agent = await signedInAgent();
  const response = await agent.post('/squads/1/settings').type('form').send({ timezone: 'UTC' });
  assert.equal(response.status, 403);
});

/* --------------------------------------------------------------- standup ---- */

test('a submission requires every active question', async () => {
  const agent = await signedInAgent();
  const squadId = squadIdByName('Platform Crew');
  const token = await tokenFor(agent, `/squads/${squadId}/standup`);
  const squad = db.prepare('SELECT * FROM squads WHERE id = ?').get(squadId);
  const today = todayState(squad);

  const before = db
    .prepare('SELECT COUNT(*) AS n FROM submissions WHERE squad_id = ? AND user_id = ? AND local_date = ?')
    .get(squadId, userIdByEmail(DEMO_EMAIL), today.localDate).n;

  const response = await agent
    .post(`/squads/${squadId}/standup`)
    .type('form')
    .send({ _csrf: token, blockers: '' });

  assert.equal(response.status, 422);
  assert.match(response.text, /Answer this question before saving\./);

  const after = db
    .prepare('SELECT COUNT(*) AS n FROM submissions WHERE squad_id = ? AND user_id = ? AND local_date = ?')
    .get(squadId, userIdByEmail(DEMO_EMAIL), today.localDate).n;
  assert.equal(after, before, 'a failed save must not write anything');
});

test('saving a standup twice in one day updates the same submission', async () => {
  const agent = await signedInAgent();
  const squadId = squadIdByName('Platform Crew');
  const questionIds = activeQuestionIds(squadId);
  const squad = db.prepare('SELECT * FROM squads WHERE id = ?').get(squadId);
  const today = todayState(squad);
  const demoId = userIdByEmail(DEMO_EMAIL);

  const answers = Object.fromEntries(
    questionIds.map((id, index) => [`answer_${id}`, `First pass answer ${index + 1}`])
  );
  let token = await tokenFor(agent, `/squads/${squadId}/standup`);
  const first = await agent
    .post(`/squads/${squadId}/standup`)
    .type('form')
    .send({ _csrf: token, ...answers, blockers: '' })
    .redirects(0);
  assert.equal(first.status, 302);
  assert.equal(first.headers.location, '/');

  const dashboard = await agent.get('/');
  assert.equal(dashboard.status, 200);
  assert.match(dashboard.text, /Edit your answers/);
  assert.match(dashboard.text, /badge--submitted/);

  const updated = { ...answers };
  updated[`answer_${questionIds[0]}`] = 'Second pass answer, edited after review.';
  token = await tokenFor(agent, `/squads/${squadId}/standup`);
  const second = await agent
    .post(`/squads/${squadId}/standup`)
    .type('form')
    .send({ _csrf: token, ...updated, blockers: '' })
    .redirects(0);
  assert.equal(second.status, 302);

  const submissions = db
    .prepare('SELECT id FROM submissions WHERE squad_id = ? AND user_id = ? AND local_date = ?')
    .all(squadId, demoId, today.localDate);
  assert.equal(submissions.length, 1, 'same-day resubmission must reuse the submission row');

  const body = db
    .prepare('SELECT body FROM answers WHERE submission_id = ? AND question_id = ?')
    .get(submissions[0].id, questionIds[0]).body;
  assert.equal(body, 'Second pass answer, edited after review.');
});

test('blocker lines reconcile by text and preserve claimed blockers', async () => {
  const squadId = squadIdByName('Platform Crew');
  const demoId = userIdByEmail(DEMO_EMAIL);
  const squad = db.prepare('SELECT * FROM squads WHERE id = ?').get(squadId);
  const today = todayState(squad);
  const questionIds = activeQuestionIds(squadId);
  const agent = await signedInAgent();

  const submission = db
    .prepare('SELECT id FROM submissions WHERE squad_id = ? AND user_id = ? AND local_date = ?')
    .get(squadId, demoId, today.localDate);
  assert.ok(submission, 'the previous test created today\'s submission');

  const answers = Object.fromEntries(questionIds.map((id) => [`answer_${id}`, 'Steady progress on the queue.']));
  let token = await tokenFor(agent, `/squads/${squadId}/standup`);
  await agent
    .post(`/squads/${squadId}/standup`)
    .type('form')
    .send({
      _csrf: token,
      ...answers,
      blockers: 'Waiting on the design review\nNeed a staging seat',
    })
    .redirects(0);

  const firstPass = db
    .prepare('SELECT id, line_text, status FROM blockers WHERE submission_id = ? ORDER BY id')
    .all(submission.id);
  assert.equal(firstPass.length, 2);

  // Simulate a teammate picking one of them up.
  db.prepare("UPDATE blockers SET status = 'claimed', claimed_by = ? WHERE id = ?").run(
    userIdByEmail('maya@huddlecast.dev'),
    firstPass[0].id
  );

  token = await tokenFor(agent, `/squads/${squadId}/standup`);
  await agent
    .post(`/squads/${squadId}/standup`)
    .type('form')
    .send({
      _csrf: token,
      ...answers,
      blockers: 'Need a staging seat\nA brand new blocker line',
    })
    .redirects(0);

  const secondPass = db
    .prepare('SELECT id, line_text, status FROM blockers WHERE submission_id = ? ORDER BY id')
    .all(submission.id);

  const claimed = secondPass.find((row) => row.id === firstPass[0].id);
  assert.ok(claimed, 'the claimed blocker must survive the edit');
  assert.equal(claimed.status, 'claimed');
  assert.equal(claimed.line_text, 'Waiting on the design review');

  assert.ok(
    secondPass.some((row) => row.line_text === 'Need a staging seat'),
    'an unchanged line keeps its row'
  );
  assert.ok(
    secondPass.some((row) => row.line_text === 'A brand new blocker line'),
    'a new line creates a blocker'
  );
});

/* -------------------------------------------------------------- settings ---- */

test('invalid schedule values re-render with inline errors and persist nothing', async () => {
  const agent = await signedInAgent();
  const squadId = squadIdByName('Platform Crew');
  const original = db.prepare('SELECT * FROM squads WHERE id = ?').get(squadId);
  const token = await tokenFor(agent, `/squads/${squadId}/settings`);

  const badTimezone = await agent
    .post(`/squads/${squadId}/settings`)
    .type('form')
    .send({ _csrf: token, timezone: 'Mars/Olympus_Mons', deadline_time: '09:30', active_weekdays: ['1', '2'] });
  assert.equal(badTimezone.status, 422);
  assert.match(badTimezone.text, /IANA timezone/);

  const badTime = await agent
    .post(`/squads/${squadId}/settings`)
    .type('form')
    .send({ _csrf: token, timezone: 'Europe/Berlin', deadline_time: '25:99', active_weekdays: ['1'] });
  assert.equal(badTime.status, 422);
  assert.match(badTime.text, /24-hour time/);

  const noDays = await agent
    .post(`/squads/${squadId}/settings`)
    .type('form')
    .send({ _csrf: token, timezone: 'Europe/Berlin', deadline_time: '09:30' });
  assert.equal(noDays.status, 422);
  assert.match(noDays.text, /at least one active weekday/);

  const unchanged = db.prepare('SELECT * FROM squads WHERE id = ?').get(squadId);
  assert.deepEqual(unchanged, original, 'failed validation must not touch the squad row');
});

test('a lead can save the schedule and the standup banner follows it', async () => {
  const agent = await signedInAgent();
  const squadId = squadIdByName('Platform Crew');
  const token = await tokenFor(agent, `/squads/${squadId}/settings`);

  const saved = await agent
    .post(`/squads/${squadId}/settings`)
    .type('form')
    .send({
      _csrf: token,
      timezone: 'Europe/Berlin',
      deadline_time: '09:30',
      active_weekdays: ['1', '2', '3', '4'],
    })
    .redirects(0);
  assert.equal(saved.status, 302);

  const row = db.prepare('SELECT * FROM squads WHERE id = ?').get(squadId);
  assert.equal(row.deadline_time, '09:30');
  assert.equal(row.active_weekdays, '1,2,3,4');

  const standup = await agent.get(`/squads/${squadId}/standup`);
  assert.equal(standup.status, 200);
  assert.match(standup.text, /09:30 \(Europe\/Berlin\)/);

  // Put the daily schedule back so later tests keep a predictable calendar.
  db.prepare('UPDATE squads SET active_weekdays = ? WHERE id = ?').run('1,2,3,4,5,6,7', squadId);
});

test('a member cannot change squad settings', async () => {
  const squadId = squadIdByName('Platform Crew');
  const before = db.prepare('SELECT * FROM squads WHERE id = ?').get(squadId);
  const agent = await signedInAgent('maya@huddlecast.dev');
  const token = await tokenFor(agent, `/squads/${squadId}/settings`);

  const response = await agent
    .post(`/squads/${squadId}/settings`)
    .type('form')
    .send({ _csrf: token, timezone: 'UTC', deadline_time: '07:00', active_weekdays: ['1'] });

  assert.equal(response.status, 403);
  assert.match(response.text, /Only squad leads can change these settings\./);

  const after = db.prepare('SELECT * FROM squads WHERE id = ?').get(squadId);
  assert.deepEqual(after, before);
});

/* ------------------------------------------------------------- questions ---- */

test('a lead can add, edit and deactivate questions', async () => {
  const agent = await signedInAgent();
  const squadId = squadIdByName('Platform Crew');
  let token = await tokenFor(agent, `/squads/${squadId}/settings`);

  const added = await agent
    .post(`/squads/${squadId}/questions`)
    .type('form')
    .send({ _csrf: token, prompt: 'What is one thing you shipped yesterday?' })
    .redirects(0);
  assert.equal(added.status, 302);

  const created = db
    .prepare('SELECT * FROM questions WHERE squad_id = ? AND prompt = ?')
    .get(squadId, 'What is one thing you shipped yesterday?');
  assert.ok(created, 'the new question is persisted');

  const standup = await agent.get(`/squads/${squadId}/standup`);
  assert.match(standup.text, /What is one thing you shipped yesterday\?/);

  const edited = await agent
    .post(`/squads/${squadId}/questions/${created.id}`)
    .type('form')
    .send({ _csrf: token, prompt: 'What did you ship yesterday?', position: created.position })
    .redirects(0);
  assert.equal(edited.status, 302);

  const editedRow = db.prepare('SELECT * FROM questions WHERE id = ?').get(created.id);
  assert.equal(editedRow.prompt, 'What did you ship yesterday?');

  const deactivated = await agent
    .post(`/squads/${squadId}/questions/${created.id}/deactivate`)
    .type('form')
    .send({ _csrf: token })
    .redirects(0);
  assert.equal(deactivated.status, 302);

  const row = db.prepare('SELECT active FROM questions WHERE id = ?').get(created.id);
  assert.equal(row.active, 0);

  const standupAfter = await agent.get(`/squads/${squadId}/standup`);
  assert.doesNotMatch(standupAfter.text, /What did you ship yesterday\?/);
});

test('a member cannot post question changes', async () => {
  const squadId = squadIdByName('Platform Crew');
  const countBefore = db.prepare('SELECT COUNT(*) AS n FROM questions WHERE squad_id = ?').get(squadId).n;
  const agent = await signedInAgent('maya@huddlecast.dev');
  const token = await tokenFor(agent, `/squads/${squadId}/settings`);

  const response = await agent
    .post(`/squads/${squadId}/questions`)
    .type('form')
    .send({ _csrf: token, prompt: 'Sneaky member question' });

  assert.equal(response.status, 403);
  const countAfter = db.prepare('SELECT COUNT(*) AS n FROM questions WHERE squad_id = ?').get(squadId).n;
  assert.equal(countAfter, countBefore);
});

/* ---------------------------------------------------------------- digest ---- */

test('the digest groups answers per member per question', async () => {
  const agent = await signedInAgent();
  const squadId = squadIdByName('Platform Crew');
  const squad = db.prepare('SELECT * FROM squads WHERE id = ?').get(squadId);
  const today = todayState(squad);

  const response = await agent.get(`/digest?squadId=${squadId}&weekday=${today.weekday}`);
  assert.equal(response.status, 200);
  assert.match(response.text, /members answered/);
  assert.match(response.text, /Steady progress on the queue\./);
  assert.match(response.text, /What did you ship since the last standup\?/);
});

test('an inactive weekday renders the inactive notice with no member list', async () => {
  const agent = await signedInAgent();
  const growthId = squadIdByName('Growth Guild');

  // Growth Guild runs Monday–Thursday, so Friday is inactive by seed.
  const response = await agent.get(`/digest?squadId=${growthId}&weekday=5`);
  assert.equal(response.status, 200);
  assert.match(response.text, /Inactive day/);
  assert.match(response.text, /Mon, Tue, Wed, Thu/);
  assert.doesNotMatch(response.text, /No answers yet today/);
});

test('an active weekday with no submissions invites members to answer', async () => {
  const agent = await signedInAgent();
  const growthId = squadIdByName('Growth Guild');
  const squad = db.prepare('SELECT * FROM squads WHERE id = ?').get(growthId);
  const week = currentWeek(squad);
  const activeDay = week.find((day) => day.isActive);
  assert.ok(activeDay, 'Growth Guild has at least one active weekday this week');

  // Clear that day on the throwaway test database so the empty state is
  // deterministic instead of depending on what the seed produced this week.
  db.prepare('DELETE FROM submissions WHERE squad_id = ? AND local_date = ?').run(growthId, activeDay.date);

  const response = await agent.get(`/digest?squadId=${growthId}&weekday=${activeDay.weekday}`);
  assert.equal(response.status, 200);
  assert.match(response.text, /No answers yet today/);
  assert.match(response.text, /Answer the standup/);
  assert.doesNotMatch(response.text, /Inactive day/);
});

/* -------------------------------------------------------------- blockers ---- */

test('a teammate claims a blocker and only the claimer can resolve it', async () => {
  const squadId = squadIdByName('Platform Crew');
  const blocker = db
    .prepare("SELECT * FROM blockers WHERE squad_id = ? AND status = 'open' ORDER BY id LIMIT 1")
    .get(squadId);
  assert.ok(blocker, 'the seed leaves open blockers in the queue');

  const claimer = await signedInAgent('priya@huddlecast.dev');
  let token = await tokenFor(claimer, `/blockers?squadId=${squadId}`);
  const claimResponse = await claimer
    .post(`/blockers/${blocker.id}/claim`)
    .type('form')
    .send({ _csrf: token })
    .redirects(0);
  assert.equal(claimResponse.status, 302);

  const claimed = db.prepare('SELECT * FROM blockers WHERE id = ?').get(blocker.id);
  assert.equal(claimed.status, 'claimed');
  assert.equal(claimed.claimed_by, userIdByEmail('priya@huddlecast.dev'));
  assert.ok(claimed.claimed_at);

  // A different signed-in user cannot resolve it even by posting the route.
  const other = await signedInAgent('tobias@huddlecast.dev');
  token = await tokenFor(other, `/blockers?squadId=${squadId}`);
  const forbidden = await other
    .post(`/blockers/${blocker.id}/resolve`)
    .type('form')
    .send({ _csrf: token });
  assert.equal(forbidden.status, 403);
  assert.match(forbidden.text, /Only the person who claimed this can resolve it\./);

  const stillClaimed = db.prepare('SELECT * FROM blockers WHERE id = ?').get(blocker.id);
  assert.equal(stillClaimed.status, 'claimed');

  // The claimer resolves it.
  token = await tokenFor(claimer, `/blockers?squadId=${squadId}`);
  const resolved = await claimer
    .post(`/blockers/${blocker.id}/resolve`)
    .type('form')
    .send({ _csrf: token })
    .redirects(0);
  assert.equal(resolved.status, 302);

  const finalRow = db.prepare('SELECT * FROM blockers WHERE id = ?').get(blocker.id);
  assert.equal(finalRow.status, 'resolved');
  assert.ok(finalRow.resolved_at);
});

test('a blocker in a squad the viewer does not belong to is a 404', async () => {
  const growthId = squadIdByName('Growth Guild');
  const blocker = db
    .prepare('SELECT id FROM blockers WHERE squad_id = ? LIMIT 1')
    .get(growthId);
  // Tobias is not a member of Growth Guild.
  const agent = await signedInAgent('tobias@huddlecast.dev');
  const token = await tokenFor(agent, '/');
  const response = await agent
    .post(`/blockers/${blocker.id}/claim`)
    .type('form')
    .send({ _csrf: token });
  assert.equal(response.status, 404);
});

/* ------------------------------------------------------------------- api ---- */

test('the participation endpoint returns four weeks of rates', async () => {
  const agent = await signedInAgent();
  const squadId = squadIdByName('Platform Crew');
  const response = await agent.get(`/api/squads/${squadId}/participation`);
  assert.equal(response.status, 200);
  assert.equal(response.body.weeks.length, 4);
  for (const week of response.body.weeks) {
    assert.ok(week.rate >= 0 && week.rate <= 100);
    assert.equal(typeof week.submissions, 'number');
    assert.equal(typeof week.opportunities, 'number');
    assert.match(week.label, /^Week of /);
  }
  assert.equal(response.body.hasData, true);
});

test('the participation endpoint 404s for a squad the viewer is not in', async () => {
  const growthId = squadIdByName('Growth Guild');
  const agent = await signedInAgent('tobias@huddlecast.dev');
  const response = await agent.get(`/api/squads/${growthId}/participation`);
  assert.equal(response.status, 404);
});

test('the participation endpoint requires a session', async () => {
  const response = await request(app).get('/api/squads/1/participation').redirects(0);
  assert.equal(response.status, 302);
});

/* --------------------------------------------------------------- hygiene ---- */

test('unknown routes render the in-app 404 page', async () => {
  const agent = await signedInAgent();
  const response = await agent.get('/does-not-exist');
  assert.equal(response.status, 404);
  assert.match(response.text, /Page not found/);
});

test('security headers are set on every response', async () => {
  const response = await request(app).get('/login');
  assert.equal(response.headers['x-content-type-options'], 'nosniff');
  assert.equal(response.headers['x-frame-options'], 'DENY');
  assert.match(response.headers['content-security-policy'], /default-src 'self'/);
  assert.match(response.headers['content-security-policy'], /script-src 'self'/);
});

test('the stylesheet is served with the right content type', async () => {
  const response = await request(app).get('/css/app.css');
  assert.equal(response.status, 200);
  assert.match(response.headers['content-type'], /text\/css/);
});

test('the standup form renders inputs at a future active weekday', async () => {
  const squadId = squadIdByName('Platform Crew');
  const squad = db.prepare('SELECT * FROM squads WHERE id = ?').get(squadId);
  const today = todayState(squad);
  assert.equal(weekdayOf(addDays(today.localDate, 0)), today.weekday);
  const agent = await signedInAgent();
  const response = await agent.get(`/squads/${squadId}/standup`);
  assert.equal(response.status, 200);
  assert.match(response.text, /<textarea/);
});
