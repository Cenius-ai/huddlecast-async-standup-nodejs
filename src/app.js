'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const session = require('express-session');

const format = require('./lib/format');
const { attachViewer } = require('./middleware/auth');

const PROJECT_ROOT = path.resolve(__dirname, '..');

/**
 * Response headers. All JavaScript lives in external same-origin files, so
 * `script-src 'self'` needs no nonce and never blocks the app's own scripts.
 */
function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; ')
  );
  return next();
}

/** One-message flash stored in the session and consumed by the next render. */
function flashMiddleware(req, res, next) {
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  req.flash = (type, message) => {
    req.session.flash = { type, message };
  };
  return next();
}

/**
 * Synchroniser-token CSRF protection: the token lives in the session and every
 * form posts it back as `_csrf`.
 */
function csrfMiddleware(req, res, next) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(16).toString('hex');
  }
  res.locals.csrfToken = req.session.csrfToken;

  if (req.method === 'POST') {
    const submitted = req.body?._csrf || req.get('x-csrf-token');
    if (!submitted || submitted !== req.session.csrfToken) {
      return res.status(403).render('error', {
        title: 'Session expired',
        status: 403,
        message: 'Your form session expired. Reload the page and try again.',
      });
    }
  }
  return next();
}

/** Wrap every view in views/layout.ejs without pulling in a layout package. */
function layoutMiddleware(req, res, next) {
  const renderView = res.render.bind(res);
  res.render = (view, options = {}, callback) => {
    // A broken layout must never recurse: after the first failure the view is
    // rendered on its own so the error handler can still answer.
    if (view === 'layout' || res.locals.layoutBroken) return renderView(view, options, callback);
    return renderView(view, options, (error, body) => {
      if (error) return callback ? callback(error) : next(error);
      const layoutData = { ...options, body, title: options.title || 'Huddlecast' };
      return renderView('layout', layoutData, (layoutError, html) => {
        if (layoutError) {
          res.locals.layoutBroken = true;
          return callback ? callback(layoutError) : next(layoutError);
        }
        res.send(html);
        return undefined;
      });
    });
  };
  return next();
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('views', path.join(PROJECT_ROOT, 'views'));
  app.set('view engine', 'ejs');

  app.use(securityHeaders);
  app.use(express.urlencoded({ extended: false, limit: '200kb' }));
  app.use(express.static(path.join(PROJECT_ROOT, 'public'), { maxAge: '1h' }));

  const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
  if (!process.env.SESSION_SECRET) {
    console.warn('[huddlecast] SESSION_SECRET not set — generated an ephemeral one for this process.');
  }
  app.use(
    session({
      name: 'huddlecast.sid',
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE === 'true',
        maxAge: 1000 * 60 * 60 * 12,
      },
    })
  );

  app.use(attachViewer);
  app.use(flashMiddleware);
  app.use(csrfMiddleware);
  app.use(layoutMiddleware);

  // View helpers shared by every template.
  app.use((req, res, next) => {
    res.locals.format = format;
    res.locals.currentPath = req.path;
    res.locals.pageSquadId = Number.parseInt(req.query.squadId, 10) || null;
    next();
  });

  app.get('/health', (req, res) => res.type('text/plain').send('ok'));

  app.use('/', require('./routes/auth'));
  app.use('/', require('./routes/dashboard'));
  app.use('/', require('./routes/standup'));
  app.use('/', require('./routes/digest'));
  app.use('/', require('./routes/blockers'));
  app.use('/', require('./routes/settings'));
  app.use('/', require('./routes/questions'));
  app.use('/', require('./routes/api'));

  app.use((req, res) => {
    res.status(404).render('404', {
      title: 'Not found',
      message: 'That page does not exist in Huddlecast.',
    });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    console.error('[huddlecast] unhandled error', error);
    if (res.headersSent) return;
    res.status(500);
    if (res.locals.layoutBroken) {
      res
        .type('html')
        .send(
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Error · Huddlecast</title></head>' +
            '<body style="background:#0c0c11;color:#efeff5;font-family:monospace;padding:48px">' +
            '<h1>Something went wrong</h1><p>Reload the page and try again.</p></body></html>'
        );
      return;
    }
    res.render('error', {
      title: 'Something went wrong',
      status: 500,
      message: 'Huddlecast hit an unexpected error. Try that again in a moment.',
    });
  });

  return app;
}

module.exports = { createApp };
