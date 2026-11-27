'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');

const { getDb } = require('../db');
const { DEMO } = require('../db/seed');

const router = express.Router();

/** Only allow redirects back into this app. */
function safeNext(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}

router.get('/login', (req, res) => {
  if (req.session.userId) return res.redirect(safeNext(req.query.next));

  return res.render('login', {
    title: 'Sign in',
    fieldErrors: {},
    formError: null,
    values: { email: '' },
    next: safeNext(req.query.next),
    demo: DEMO,
  });
});

router.post('/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const next = safeNext(req.body.next);
  const fieldErrors = {};

  if (!email) fieldErrors.email = 'Enter your email address.';
  else if (!email.includes('@')) fieldErrors.email = 'Enter a valid email address.';
  if (!password) fieldErrors.password = 'Enter your password.';

  if (Object.keys(fieldErrors).length > 0) {
    return res.status(422).render('login', {
      title: 'Sign in',
      fieldErrors,
      formError: null,
      values: { email },
      next,
      demo: DEMO,
    });
  }

  const user = getDb()
    .prepare('SELECT id, name, email, password_hash FROM users WHERE lower(email) = ?')
    .get(email);

  const passwordsMatch = user ? await bcrypt.compare(password, user.password_hash) : false;
  if (!user || !passwordsMatch) {
    return res.status(401).render('login', {
      title: 'Sign in',
      fieldErrors: {},
      formError: 'Email or password is incorrect.',
      values: { email },
      next,
      demo: DEMO,
    });
  }

  // Rotate the session id on login so a pre-login session cannot be replayed.
  return req.session.regenerate((regenerateError) => {
    if (regenerateError) return res.status(500).render('login', {
      title: 'Sign in',
      fieldErrors: {},
      formError: 'Could not start a session. Try again.',
      values: { email },
      next,
      demo: DEMO,
    });

    req.session.userId = user.id;
    req.flash('success', `Signed in as ${user.name}.`);
    return req.session.save(() => res.redirect(next));
  });
});

router.post('/logout', (req, res, next) => {
  if (!req.session) return res.redirect('/login');
  return req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('huddlecast.sid');
    return res.redirect('/login');
  });
});

module.exports = router;
