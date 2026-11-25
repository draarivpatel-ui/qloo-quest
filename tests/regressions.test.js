// Regression tests for the 2026-11-24 hardening audit.
// Each test names the failure mode it pins down.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Q = require('../engine.js');

/* ---------------- Bayesian evidence double-counting ---------------- */

test('posteriorFor does not double-count a repeated clue id', () => {
  const c = Q.CASES[0];
  const cid = c.clues[0].id;
  assert.deepEqual(Q.posteriorFor(c, [cid, cid]), Q.posteriorFor(c, [cid]));
  assert.deepEqual(
    Q.posteriorFor(c, [cid, c.clues[1].id, cid]),
    Q.posteriorFor(c, [cid, c.clues[1].id])
  );
});

test('bayesTrace dedupes repeated evidence in the audited arithmetic', () => {
  const c = Q.CASES[0];
  const cid = c.clues[0].id;
  const once = Q.bayesTrace(c, [cid]);
  const twice = Q.bayesTrace(c, [cid, cid]);
  assert.equal(twice.steps.length, once.steps.length);
  assert.deepEqual(twice.final, once.final);
});

test('clueInfluence treats the clue list as a set', () => {
  const c = Q.CASES[0];
  const ids = c.clues.slice(0, 3).map((k) => k.id);
  const deduped = Q.clueInfluence(c, ids);
  const repeated = Q.clueInfluence(c, [ids[0], ids[0], ids[1], ids[2]]);
  assert.equal(repeated.length, deduped.length);
  assert.deepEqual(repeated, deduped);
});

/* ---------------- nearestEntities count clamping ---------------- */

test('nearestEntities clamps negative, zero and fractional take counts', () => {
  const c = Q.CASES[0];
  const culprit = c.suspects.filter((s) => s.id === c.culprit)[0];
  const prof = Q.profileOf(culprit.likes);
  assert.equal(Q.nearestEntities(prof, 0, culprit.likes).length, 0);
  assert.equal(Q.nearestEntities(prof, -5, culprit.likes).length, 0);
  const three = Q.nearestEntities(prof, 3, culprit.likes);
  assert.equal(Q.nearestEntities(prof, 3.7, culprit.likes).length, three.length);
});

/* ---------------- accessibility: skip-link target ---------------- */

test('skip-link hides vertically without living outside the viewport', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  const rule = css.match(/\.skip\s*\{([^}]+)\}/);
  assert.ok(rule, 'skip-link rule exists');
  assert.match(rule[1], /left:\s*8px/);
  assert.match(rule[1], /transform:\s*translateY\(-180%\)/);
  assert.doesNotMatch(rule[1], /left:\s*-\d/);
});

test('skip-link target main is focusable so keyboard focus actually moves', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const m = html.match(/<main[^>]*id="main"[^>]*>/);
  assert.ok(m, 'main element with id main exists');
  assert.ok(/tabindex="-1"/.test(m[0]), 'main must carry tabindex="-1" for the skip link to move focus');
});
