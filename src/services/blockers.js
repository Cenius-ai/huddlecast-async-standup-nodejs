'use strict';

const { getDb } = require('../db');

/** A blocker someone has picked up (or closed) is never rewritten by its author. */
function isLocked(blocker) {
  return blocker.status !== 'open' || blocker.claimed_by !== null;
}

/**
 * Reconcile a submission's blocker lines against what the author just typed.
 * Lines that still exist keep their row (and id). Unclaimed open lines that were
 * removed are deleted. Claimed or resolved blockers are preserved untouched so
 * nobody's picked-up work disappears and no duplicate open row is created.
 */
function reconcileBlockers({ submissionId, squadId, userId, lines, now = new Date().toISOString() }) {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM blockers WHERE submission_id = ?').all(submissionId);
  const locked = existing.filter(isLocked);
  const open = existing.filter((blocker) => !isLocked(blocker));

  const lockedLines = new Set(locked.map((blocker) => blocker.line_text.toLowerCase()));
  const openByLine = new Map(open.map((blocker) => [blocker.line_text.toLowerCase(), blocker]));

  const insert = db.prepare(
    `INSERT INTO blockers (submission_id, squad_id, user_id, line_text, status, created_at)
     VALUES (?, ?, ?, ?, 'open', ?)`
  );
  const remove = db.prepare('DELETE FROM blockers WHERE id = ?');

  const keptIds = new Set();
  const touched = { added: 0, replaced: 0, removed: 0, kept: 0 };

  for (const line of lines) {
    const key = line.toLowerCase();
    if (lockedLines.has(key)) {
      // Already handled by a teammate: keep the existing row, add nothing.
      keptIds.add(key);
      touched.kept += 1;
      continue;
    }
    const matched = openByLine.get(key);
    if (matched) {
      keptIds.add(key);
      touched.kept += 1;
      continue;
    }
    insert.run(submissionId, squadId, userId, line, now);
    touched.added += 1;
  }

  for (const blocker of open) {
    if (!keptIds.has(blocker.line_text.toLowerCase())) {
      remove.run(blocker.id);
      touched.removed += 1;
    }
  }

  return touched;
}

function findBlocker(blockerId) {
  return getDb()
    .prepare(
      `SELECT b.*, u.name AS author_name, c.name AS claimer_name
         FROM blockers b
         JOIN users u ON u.id = b.user_id
         LEFT JOIN users c ON c.id = b.claimed_by
        WHERE b.id = ?`
    )
    .get(blockerId);
}

/** Open + claimed blockers for one squad, claimed-but-unresolved first. */
function queueForSquad(squadId) {
  return getDb()
    .prepare(
      `SELECT b.id, b.line_text, b.status, b.claimed_by, b.claimed_at, b.resolved_at, b.created_at,
              s.local_date, u.name AS author_name, u.id AS author_id, c.name AS claimer_name
         FROM blockers b
         JOIN submissions s ON s.id = b.submission_id
         JOIN users u ON u.id = b.user_id
         LEFT JOIN users c ON c.id = b.claimed_by
        WHERE b.squad_id = ? AND b.status IN ('open', 'claimed')
        ORDER BY CASE b.status WHEN 'open' THEN 0 ELSE 1 END, s.local_date DESC, b.id DESC`
    )
    .all(squadId);
}

function openCountForSquads(squadIds) {
  if (!squadIds.length) return 0;
  const placeholders = squadIds.map(() => '?').join(', ');
  return getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM blockers WHERE squad_id IN (${placeholders}) AND status IN ('open', 'claimed')`
    )
    .get(...squadIds).n;
}

/** Resolved blockers that came out of one squad, newest first. */
function recentlyResolved(squadId, limit = 6) {
  return getDb()
    .prepare(
      `SELECT b.id, b.line_text, b.resolved_at, u.name AS author_name, c.name AS claimer_name
         FROM blockers b
         JOIN users u ON u.id = b.user_id
         LEFT JOIN users c ON c.id = b.claimed_by
        WHERE b.squad_id = ? AND b.status = 'resolved'
        ORDER BY b.resolved_at DESC
        LIMIT ?`
    )
    .all(squadId, limit);
}

/**
 * Claim an open blocker. Returns { ok, blocker } — a blocker already claimed by
 * someone else is a no-op and reports it.
 */
function claim(blockerId, userId, now = new Date().toISOString()) {
  const db = getDb();
  const blocker = db.prepare('SELECT * FROM blockers WHERE id = ?').get(blockerId);
  if (!blocker) return { ok: false, reason: 'missing' };
  if (blocker.status !== 'open') return { ok: false, reason: 'taken', blocker };
  const info = db
    .prepare(
      `UPDATE blockers SET status = 'claimed', claimed_by = ?, claimed_at = ?
        WHERE id = ? AND status = 'open'`
    )
    .run(userId, now, blockerId);
  return { ok: info.changes === 1, blocker };
}

/**
 * Resolve a claimed blocker. Only the teammate who claimed it may resolve it —
 * this is re-checked here, not just in the UI.
 */
function resolve(blockerId, userId, now = new Date().toISOString()) {
  const db = getDb();
  const blocker = db.prepare('SELECT * FROM blockers WHERE id = ?').get(blockerId);
  if (!blocker) return { ok: false, reason: 'missing' };
  if (blocker.status !== 'claimed') return { ok: false, reason: 'not-claimed', blocker };
  if (blocker.claimed_by !== userId) return { ok: false, reason: 'not-claimer', blocker };
  const info = db
    .prepare(
      `UPDATE blockers SET status = 'resolved', resolved_at = ?
        WHERE id = ? AND status = 'claimed' AND claimed_by = ?`
    )
    .run(now, blockerId, userId);
  return { ok: info.changes === 1, blocker };
}

module.exports = {
  reconcileBlockers,
  findBlocker,
  queueForSquad,
  openCountForSquads,
  recentlyResolved,
  claim,
  resolve,
};
