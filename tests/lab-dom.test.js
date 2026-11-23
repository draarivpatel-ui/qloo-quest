'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Q = require('../engine.js');
const L = require('../bayesian-lab.js');
const App = require('../app.js');
const { createFakeDocument, fakeTarget } = require('./helpers/fake-dom.js');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function mountLab(opts) {
  const doc = createFakeDocument();
  const o = Object.assign({ lab: L.createLab(Q), location: { hash: '', href: 'http://localhost/' } }, opts || {});
  const ctl = App.createController(Q, doc, o).init();
  return { doc, ctl, el: (id) => doc.els[id] };
}

function mountNoLab() {
  const doc = createFakeDocument();
  const ctl = App.createController(Q, doc, {}).init();
  return { doc, ctl, el: (id) => doc.els[id] };
}

/* ---------- static markup ---------- */

test('LAB-DOM 01: the lab section exists with every required control id', () => {
  const ids = ['section-qq-lab', 'select-lab-case', 'select-lab-policy', 'btn-lab-load',
    'tab-lab-matrix', 'tab-lab-charts', 'tab-lab-audit',
    'lab-view-matrix', 'lab-view-charts', 'lab-view-audit',
    'tbody-lab-compare', 'svg-lab-entropy', 'svg-lab-posterior', 'tbody-lab-domains',
    'lab-digest', 'lab-export-preview', 'lab-verify-status',
    'btn-lab-json', 'btn-lab-csv', 'btn-lab-md', 'btn-lab-share', 'btn-lab-verify', 'btn-lab-selftest',
    'lab-selftest-summary', 'list-lab-selftests', 'lab-compare-status', 'lab-trajectory-status',
    'caption-lab-entropy', 'caption-lab-posterior'];
  for (const id of ids) assert.ok(html.includes('id="' + id + '"'), id);
});

test('LAB-DOM 02: the lab section is hidden until the module loads it', () => {
  assert.match(html, /<section class="lab-shell" id="section-qq-lab"[^>]*hidden>/);
});

test('LAB-DOM 03: both lab selects are labelled', () => {
  assert.match(html, /<label[^>]*for="select-lab-case"/);
  assert.match(html, /<label[^>]*for="select-lab-policy"/);
});

test('LAB-DOM 04: the charts carry accessible svg labels', () => {
  assert.match(html, /<svg id="svg-lab-entropy"[^>]*role="img"[^>]*aria-label="[^"]+"/);
  assert.match(html, /<svg id="svg-lab-posterior"[^>]*role="img"[^>]*aria-label="[^"]+"/);
});

test('LAB-DOM 05: the lab tabs form an accessible view group', () => {
  assert.match(html, /<div class="lab-tabs" role="group" aria-label="Lab views">/);
  for (const v of ['matrix', 'charts', 'audit']) {
    assert.match(html, new RegExp('id="tab-lab-' + v + '"[^>]*aria-pressed="(true|false)"'), v);
  }
});

/* ---------- mount behaviour ---------- */

test('LAB-DOM 06: the lab renders when the module is provided', () => {
  const { el } = mountLab();
  assert.equal(el('section-qq-lab').hidden, false);
  assert.match(el('select-lab-case').innerHTML, /last-train-cipher/);
  assert.equal(el('select-lab-case').value, 'last-train-cipher');
  assert.equal(el('select-lab-policy').value, 'max-info-gain');
});

test('LAB-DOM 07: the lab hides gracefully when the module is absent', () => {
  const { el } = mountNoLab();
  assert.equal(el('section-qq-lab').hidden, true);
});

test('LAB-DOM 08: lab actions are inert without the module', () => {
  const { ctl } = mountNoLab();
  assert.equal(ctl.labSetCase('neon-hanbok-heist'), false);
  assert.equal(ctl.labSetPolicy('alibi-first'), false);
  assert.equal(ctl.labSetStep(3), false);
  assert.equal(ctl.labSetView('charts'), false);
  assert.equal(ctl.labExport('json'), null);
  assert.equal(ctl.labShare(), null);
  assert.equal(ctl.labLoadToDesk(), false);
});

test('LAB-DOM 09: the matrix view renders six case rows with four cells each', () => {
  const { el } = mountLab();
  const rows = el('tbody-lab-compare').innerHTML.match(/<tr class="lab-case-row/g) || [];
  assert.equal(rows.length, 6);
  const cells = el('tbody-lab-compare').innerHTML.match(/lab-cell-(lock|nolock)/g) || [];
  assert.equal(cells.length, 24);
});

test('LAB-DOM 10: matrix cells show a lock step or no-lock plus the accusation', () => {
  const { el } = mountLab();
  const htmlRows = el('tbody-lab-compare').innerHTML;
  assert.match(htmlRows, /lock [0-6]|no lock/);
  assert.match(htmlRows, /lab-cell-acc (right|wrong)/);
  assert.match(htmlRows, /Last Train Cipher/);
});

test('LAB-DOM 11: the focused case row is highlighted in the matrix', () => {
  const { el } = mountLab();
  const rows = el('tbody-lab-compare').innerHTML.split('</tr>');
  const active = rows.filter((r) => r.includes('lab-case-active'));
  assert.equal(active.length, 1);
  assert.match(active[0], /Last Train Cipher/);
});

test('LAB-DOM 12: the lab case selector lists all six curated cases', () => {
  const { el } = mountLab();
  assert.equal((el('select-lab-case').innerHTML.match(/<option/g) || []).length, 6);
  for (const c of Q.CASES) assert.ok(el('select-lab-case').innerHTML.includes(c.id), c.id);
});

test('LAB-DOM 13: the policy selector lists all four policies', () => {
  const { el } = mountLab();
  const opts = el('select-lab-policy').innerHTML.match(/<option value="([^"]+)"/g) || [];
  assert.equal(opts.length, 4);
  for (const pid of L.POLICY_IDS) assert.ok(el('select-lab-policy').innerHTML.includes(pid), pid);
});

test('LAB-DOM 14: the digest line shows the stamped sha256 fingerprint', () => {
  const { el } = mountLab();
  assert.match(el('lab-digest').textContent, /^sha256 [0-9a-f]{64}$/);
});

test('LAB-DOM 15: entropy and posterior charts render series for all four policies', () => {
  const { el } = mountLab();
  for (const svgId of ['svg-lab-entropy', 'svg-lab-posterior']) {
    const polylines = el(svgId).innerHTML.match(/<polyline/g) || [];
    assert.equal(polylines.length, 4, svgId);
    const markers = el(svgId).innerHTML.match(/class="plot-marker/g) || [];
    assert.equal(markers.length, 28, svgId);
  }
});

test('LAB-DOM 16: chart markers are keyboard focusable with data hooks and labels', () => {
  const { el } = mountLab();
  const svg = el('svg-lab-entropy').innerHTML;
  assert.match(svg, /class="plot-marker[^"]*" tabindex="0" role="button" data-act="lab-step"/);
  assert.match(svg, /data-policy="max-info-gain" data-step="3"/);
  assert.match(svg, /aria-label="[^"]+step [0-6][^"]+"/);
});

test('LAB-DOM 17: the posterior chart draws the 90 percent lock threshold', () => {
  const { el } = mountLab();
  assert.match(el('svg-lab-posterior').innerHTML, /90% lock/);
  assert.match(el('svg-lab-posterior').innerHTML, /stroke-dasharray="6,4"/);
});

test('LAB-DOM 18: the trajectory status describes the focused step', () => {
  const { el } = mountLab();
  const t = el('lab-trajectory-status').innerHTML;
  assert.match(t, /Step 0 of 6 under Max Information Gain/);
  assert.match(t, /uniform prior/);
  assert.match(t, /Entropy 2\.000 bits/);
});

test('LAB-DOM 19: the domain table starts empty at step zero', () => {
  const { el } = mountLab();
  assert.match(el('tbody-lab-domains').innerHTML, /No clue entities at this step/);
});

test('LAB-DOM 20: advancing the step fills the domain breakdown table', () => {
  const { ctl, el } = mountLab();
  ctl.labSetStep(4);
  const rows = el('tbody-lab-domains').innerHTML.match(/<tr><td>/g) || [];
  assert.equal(rows.length, 5);
  assert.match(el('tbody-lab-domains').innerHTML, /artist|movie|place|book|brand/);
});

/* ---------- interaction ---------- */

test('LAB-DOM 21: clicking a matrix row focuses that case', () => {
  const { ctl, el } = mountLab();
  el('tbody-lab-compare').dispatch('click', { target: fakeTarget({ case: 'neon-hanbok-heist' }) });
  assert.equal(ctl.lab.caseId, 'neon-hanbok-heist');
  assert.equal(el('select-lab-case').value, 'neon-hanbok-heist');
  assert.match(el('tbody-lab-compare').innerHTML.split('</tr>').filter((r) => r.includes('lab-case-active'))[0], /Neon Hanbok Heist/);
});

test('LAB-DOM 22: Enter on a matrix row also focuses that case', () => {
  const { ctl, el } = mountLab();
  el('tbody-lab-compare').dispatch('keydown', { target: fakeTarget({ case: 'fog-signal-blackout' }), key: 'Enter', preventDefault() {} });
  assert.equal(ctl.lab.caseId, 'fog-signal-blackout');
});

test('LAB-DOM 23: unrelated keys on the matrix do nothing', () => {
  const { ctl, el } = mountLab();
  el('tbody-lab-compare').dispatch('keydown', { target: fakeTarget({ case: 'fog-signal-blackout' }), key: 'a' });
  assert.equal(ctl.lab.caseId, 'last-train-cipher');
});

test('LAB-DOM 24: the lab case select changes the focused case', () => {
  const { ctl, el } = mountLab();
  el('select-lab-case').dispatch('change', { target: { value: 'papyrus-clerk-forgery' } });
  assert.equal(ctl.lab.caseId, 'papyrus-clerk-forgery');
});

test('LAB-DOM 25: the policy select changes the focused policy', () => {
  const { ctl, el } = mountLab();
  el('select-lab-policy').dispatch('change', { target: { value: 'alibi-first' } });
  assert.equal(ctl.lab.policyId, 'alibi-first');
});

test('LAB-DOM 26: clicking an entropy marker sets policy and step', () => {
  const { ctl, el } = mountLab();
  el('svg-lab-entropy').dispatch('click', { target: fakeTarget({ act: 'lab-step', policy: 'alibi-first', step: '4' }) });
  assert.equal(ctl.lab.policyId, 'alibi-first');
  assert.equal(ctl.lab.step, 4);
  assert.match(el('lab-trajectory-status').innerHTML, /Step 4 of 6 under Alibi First/);
  assert.match(el('svg-lab-entropy').innerHTML, /class="plot-marker sel" tabindex="0" role="button" data-act="lab-step" data-policy="alibi-first" data-step="4"/);
});

test('LAB-DOM 27: clicking a posterior marker responds the same way', () => {
  const { ctl, el } = mountLab();
  el('svg-lab-posterior').dispatch('click', { target: fakeTarget({ act: 'lab-step', policy: 'random-seeded', step: '2' }) });
  assert.equal(ctl.lab.policyId, 'random-seeded');
  assert.equal(ctl.lab.step, 2);
});

test('LAB-DOM 28: Enter on a chart marker applies the step', () => {
  const { ctl, el } = mountLab();
  el('svg-lab-entropy').dispatch('keydown', { target: fakeTarget({ act: 'lab-step', policy: 'sequential-order', step: '5' }), key: 'Enter', preventDefault() {} });
  assert.equal(ctl.lab.policyId, 'sequential-order');
  assert.equal(ctl.lab.step, 5);
});

test('LAB-DOM 29: labSetStep clamps hostile inputs into 0..6', () => {
  const { ctl } = mountLab();
  ctl.labSetStep(-5);
  assert.equal(ctl.lab.step, 0);
  ctl.labSetStep(99);
  assert.equal(ctl.lab.step, 6);
  ctl.labSetStep('x');
  assert.equal(ctl.lab.step, 0);
  ctl.labSetStep(NaN);
  assert.equal(ctl.lab.step, 0);
  ctl.labSetStep(4.7);
  assert.equal(ctl.lab.step, 4);
});

test('LAB-DOM 30: labSetPolicy and labSetCase reject unknown ids', () => {
  const { ctl } = mountLab();
  assert.equal(ctl.labSetPolicy('HACK'), false);
  assert.equal(ctl.labSetPolicy(null), false);
  assert.equal(ctl.labSetCase('NOPE'), false);
  assert.equal(ctl.labSetCase('gen-1000000'), false);
  assert.equal(ctl.labSetCase(7), false);
});

test('LAB-DOM 31: the tabs switch which lab view is visible', () => {
  const { ctl, el } = mountLab();
  assert.equal(el('lab-view-matrix').hidden, false);
  assert.equal(el('lab-view-charts').hidden, true);
  el('tab-lab-charts').dispatch('click');
  assert.equal(ctl.lab.view, 'charts');
  assert.equal(el('lab-view-matrix').hidden, true);
  assert.equal(el('lab-view-charts').hidden, false);
  assert.equal(el('lab-view-audit').hidden, true);
  assert.match(el('tab-lab-charts').className, /active/);
  el('tab-lab-audit').dispatch('click');
  assert.equal(ctl.lab.view, 'audit');
  assert.equal(el('lab-view-audit').hidden, false);
  el('tab-lab-matrix').dispatch('click');
  assert.equal(ctl.lab.view, 'matrix');
});

test('LAB-DOM 32: labSetView rejects unknown views', () => {
  const { ctl } = mountLab();
  assert.equal(ctl.labSetView('HACK'), false);
  assert.equal(ctl.lab.view, 'matrix');
});

test('LAB-DOM 33: Load Case into Detective Desk loads the focused lab case', () => {
  const { ctl, el } = mountLab();
  ctl.labSetCase('concrete-samba-sabotage');
  el('btn-lab-load').dispatch('click');
  assert.equal(ctl.state.caseObj.id, 'concrete-samba-sabotage');
  assert.match(el('case-title').textContent, /Concrete Samba Sabotage/);
});

test('LAB-DOM 34: Load Case into Detective Desk handles a generated lab case', () => {
  const { ctl } = mountLab();
  ctl.labSetCase('gen-21');
  ctl.labLoadToDesk();
  assert.equal(ctl.state.caseObj.id, 'gen-21');
  assert.equal(ctl.state.caseObj.generated, true);
});

/* ---------- audit bar ---------- */

test('LAB-DOM 35: the JSON export fills the preview and carries the on-page digest', () => {
  const { el, ctl } = mountLab();
  const text = ctl.labExport('json');
  assert.equal(el('lab-export-preview').textContent, text);
  const digest = el('lab-digest').textContent.replace('sha256 ', '');
  assert.ok(text.includes(digest));
  assert.equal(JSON.parse(text).auditDigest, digest);
});

test('LAB-DOM 36: the CSV export carries the same digest in its provenance header', () => {
  const { el, ctl } = mountLab();
  const text = ctl.labExport('csv');
  const digest = el('lab-digest').textContent.replace('sha256 ', '');
  assert.ok(text.includes('# sha256 ' + digest));
});

test('LAB-DOM 37: the Markdown export carries the same digest in its footer', () => {
  const { el, ctl } = mountLab();
  const text = ctl.labExport('md');
  const digest = el('lab-digest').textContent.replace('sha256 ', '');
  assert.ok(text.trimEnd().endsWith('sha256: ' + digest));
});

test('LAB-DOM 38: all four digest surfaces agree for the same lab state', () => {
  const { el, ctl } = mountLab();
  const digest = el('lab-digest').textContent.replace('sha256 ', '');
  for (const fmt of ['json', 'csv', 'md']) {
    assert.ok(ctl.labExport(fmt).includes(digest), fmt);
  }
});

test('LAB-DOM 39: changing the lab state changes the digest everywhere', () => {
  const { el, ctl } = mountLab();
  const before = el('lab-digest').textContent;
  ctl.labSetStep(2);
  const after = el('lab-digest').textContent;
  assert.notEqual(before, after);
});

test('LAB-DOM 40: the share button writes a #qq= link into location and preview', () => {
  const { el, ctl } = mountLab();
  const loc = { hash: '', href: 'http://localhost/index.html' };
  const doc = createFakeDocument();
  const ctl2 = App.createController(Q, doc, { lab: L.createLab(Q), location: loc }).init();
  ctl2.labSetCase('neon-hanbok-heist');
  ctl2.labSetPolicy('sequential-order');
  ctl2.labSetStep(2);
  ctl2.labSetView('charts');
  const share = ctl2.labShare();
  assert.ok(share.hash.startsWith('#qq='));
  assert.equal(loc.hash, share.hash);
  const dec = L.createLab(Q).decodeBookmarkHash(share.hash);
  assert.equal(dec.ok, true);
  assert.equal(dec.state.c, 'neon-hanbok-heist');
  assert.equal(dec.state.p, 'sequential-order');
  assert.equal(dec.state.i, 2);
  assert.equal(dec.state.w, 'charts');
  assert.ok(el || ctl);
  assert.match(doc.els['lab-verify-status'].textContent, /Bookmark hash encodes/);
});

test('LAB-DOM 41: the verify button reports a clean brief plus tamper detection', () => {
  const { el, ctl } = mountLab();
  ctl.labVerifyDemo();
  const t = el('lab-verify-status').textContent;
  assert.match(t, /sha256 [0-9a-f]{20}\.\.\. verifies clean/);
  assert.match(t, /TAMPER DETECTED/);
});

test('LAB-DOM 42: the self-test runner reports a full pass and lists every check', () => {
  const { el, ctl } = mountLab();
  const res = ctl.labRunSelfTests();
  assert.equal(res.ok, true);
  assert.ok(res.total >= 16);
  assert.match(el('lab-selftest-summary').textContent, new RegExp(res.total + '/' + res.total + ' passing'));
  assert.match(el('lab-selftest-summary').className, /pass/);
  const items = el('list-lab-selftests').innerHTML.match(/<li/g) || [];
  assert.equal(items.length, res.total);
});

test('LAB-DOM 43: dispatching the self-test button runs the suite', () => {
  const { el } = mountLab();
  el('btn-lab-selftest').dispatch('click');
  assert.match(el('lab-selftest-summary').textContent, /\/[0-9]+ passing/);
});

/* ---------- #qq= restore ---------- */

test('LAB-DOM 44: a bookmark hash restores case, policy, step and view', () => {
  const lab2 = L.createLab(Q);
  const hash = lab2.encodeBookmarkHash({ v: 1, c: 'neon-hanbok-heist', p: 'alibi-first', i: 3, w: 'audit' });
  const doc = createFakeDocument();
  const ctl = App.createController(Q, doc, { lab: lab2, location: { hash, href: 'http://localhost/' } }).init();
  assert.equal(ctl.lab.caseId, 'neon-hanbok-heist');
  assert.equal(ctl.lab.policyId, 'alibi-first');
  assert.equal(ctl.lab.step, 3);
  assert.equal(ctl.lab.view, 'audit');
  assert.equal(ctl.state.caseObj.id, 'neon-hanbok-heist');
  assert.equal(doc.els['lab-view-audit'].hidden, false);
  assert.equal(doc.els['select-lab-case'].value, 'neon-hanbok-heist');
});

test('LAB-DOM 45: a generated-case bookmark restores the generated desk and lab selector', () => {
  const lab2 = L.createLab(Q);
  const hash = lab2.encodeBookmarkHash({ v: 1, c: 'gen-21', s: 21, p: 'random-seeded', i: 6, w: 'charts' });
  const doc = createFakeDocument();
  const ctl = App.createController(Q, doc, { lab: lab2, location: { hash, href: 'http://localhost/' } }).init();
  assert.equal(ctl.state.caseObj.id, 'gen-21');
  assert.equal(ctl.lab.caseId, 'gen-21');
  assert.match(doc.els['select-lab-case'].innerHTML, /gen-21/);
  assert.equal(doc.els['select-lab-case'].value, 'gen-21');
  assert.equal(doc.els['lab-view-charts'].hidden, false);
});

test('LAB-DOM 46: a hostile or malformed hash falls back to the default case', () => {
  for (const hash of ['#qq=!!!', '#qq=AAAA', '#other=x', '#qq=' + Buffer.from('{"v":1,"c":"NOPE"}').toString('base64url')]) {
    const doc = createFakeDocument();
    const ctl = App.createController(Q, doc, { lab: L.createLab(Q), location: { hash, href: 'http://localhost/' } }).init();
    assert.equal(ctl.state.caseObj.id, 'last-train-cipher', hash);
    assert.equal(ctl.lab.caseId, 'last-train-cipher', hash);
    assert.equal(doc.els['section-qq-lab'].hidden, false);
  }
});

test('LAB-DOM 47: a bookmark round-trips every lab field through the share link', () => {
  const labA = L.createLab(Q);
  const docA = createFakeDocument();
  const locA = { hash: '', href: 'http://localhost/' };
  const ctlA = App.createController(Q, docA, { lab: labA, location: locA }).init();
  ctlA.labSetCase('fog-signal-blackout');
  ctlA.labSetPolicy('random-seeded');
  ctlA.labSetStep(5);
  ctlA.labSetView('audit');
  ctlA.labShare();
  const docB = createFakeDocument();
  const ctlB = App.createController(Q, docB, { lab: L.createLab(Q), location: { hash: locA.hash, href: 'http://localhost/' } }).init();
  assert.equal(ctlB.lab.caseId, 'fog-signal-blackout');
  assert.equal(ctlB.lab.policyId, 'random-seeded');
  assert.equal(ctlB.lab.step, 5);
  assert.equal(ctlB.lab.view, 'audit');
  assert.equal(ctlB.state.caseObj.id, 'fog-signal-blackout');
});

test('LAB-DOM 48: an empty hash loads the default case normally', () => {
  const doc = createFakeDocument();
  const ctl = App.createController(Q, doc, { lab: L.createLab(Q), location: { hash: '', href: 'http://localhost/' } }).init();
  assert.equal(ctl.state.caseObj.id, 'last-train-cipher');
  assert.equal(ctl.lab.caseId, 'last-train-cipher');
});

test('LAB-DOM 49: the lab follows the desk when a generated case is loaded', () => {
  const { ctl, el } = mountLab();
  ctl.loadGenerated(11);
  const sel = el('select-lab-case');
  assert.match(sel.innerHTML, /gen-11/);
  assert.match(el('tbody-lab-compare').innerHTML, /gen-11/);
});

test('LAB-DOM 50: the lab keeps working after the desk case is solved', () => {
  const { ctl, el } = mountLab();
  ctl.solveFull();
  assert.equal(ctl.state.over, true);
  assert.match(el('tbody-lab-compare').innerHTML, /lock [0-6]|no lock/);
  assert.match(el('lab-digest').textContent, /sha256 [0-9a-f]{64}/);
});
