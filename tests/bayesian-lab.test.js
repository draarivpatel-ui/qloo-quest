'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Q = require('../engine.js');
const L = require('../bayesian-lab.js');

const lab = L.createLab(Q);
const CASE0 = Q.CASES[0].id;
const CASE1 = Q.CASES[1].id;

// One shared comparator run per case keeps the file fast; every assertion is
// read-only against these deterministic results.
const compare0 = lab.compareInterrogationPolicies(CASE0, {});
const matrix = lab.compareCaseMatrix({});
const traj0 = lab.trajectorySeries(CASE0, {});
const brief0 = lab.buildAuditBrief({
  caseRef: CASE0, activePolicy: 'max-info-gain', focusedStep: 3, labView: 'charts',
  compare: compare0, matrix: matrix, trajectory: traj0, domainBreakdown: null
});

/* ---------- FIPS 180-4 SHA-256 ---------- */

for (const [input, expected] of L.SHA256_KATS) {
  test(`sha256 KAT ${JSON.stringify(input).slice(0, 30)}`, () => {
    assert.equal(L.sha256Hex(input), expected);
  });
}

test('sha256 handles a multi-block message of one million bytes', () => {
  assert.equal(L.sha256Hex('a'.repeat(1000000)), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
});

test('sha256 is deterministic and lowercase hex', () => {
  const a = L.sha256Hex('repeat me twice');
  const b = L.sha256Hex('repeat me twice');
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
});

test('sha256Bytes of the empty input matches the empty-string digest', () => {
  const hex = L.sha256Bytes([]).map((b) => b.toString(16).padStart(2, '0')).join('');
  assert.equal(hex, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
});

test('utf8EncodeBytes round-trips ASCII and multi-byte text', () => {
  assert.deepEqual(L.utf8EncodeBytes('abc'), [97, 98, 99]);
  const bytes = L.utf8EncodeBytes('café ünïcode');
  assert.equal(L.utf8DecodeStrict(bytes), 'café ünïcode');
});

test('utf8EncodeBytes replaces a lone surrogate with U+FFFD', () => {
  const bytes = L.utf8EncodeBytes('x' + String.fromCharCode(0xd800));
  assert.deepEqual(bytes.slice(-3), [0xef, 0xbf, 0xbd]);
});

test('utf8DecodeStrict rejects overlong encodings', () => {
  assert.equal(L.utf8DecodeStrict([0xc0, 0x80]), null);
  assert.equal(L.utf8DecodeStrict([0xed, 0xa0, 0x80]), null);
});

/* ---------- canonical JSON ---------- */

test('canonicalJson sorts object keys regardless of insertion order', () => {
  const a = L.canonicalJson({ b: 1, a: 2 });
  const b = L.canonicalJson({ a: 2, b: 1 });
  assert.equal(a, b);
  assert.equal(a, '{"a":2,"b":1}');
});

test('canonicalJson sorts nested object keys but keeps array order', () => {
  const s = L.canonicalJson({ z: [{ y: 1, x: 2 }, { b: 0 }] });
  assert.equal(s, '{"z":[{"x":2,"y":1},{"b":0}]}');
});

test('canonicalJson is stable across repeated calls', () => {
  const v = { k: [1, 2, { d: 'x', c: 'y' }], a: null };
  assert.equal(L.canonicalJson(v), L.canonicalJson(v));
});

test('canonicalJson returns stable text for numbers, null and booleans', () => {
  assert.equal(L.canonicalJson({ t: true, f: false, n: null, i: -0 }), '{"f":false,"i":0,"n":null,"t":true}');
});

/* ---------- policy and view registries ---------- */

test('there are exactly four interrogation policies with unique ids', () => {
  assert.equal(L.POLICIES.length, 4);
  assert.deepEqual(L.POLICY_IDS, ['max-info-gain', 'sequential-order', 'alibi-first', 'random-seeded']);
  assert.equal(new Set(L.POLICY_IDS).size, 4);
});

test('every policy exposes an id and a non-empty label', () => {
  for (const p of L.POLICIES) {
    assert.equal(typeof p.id, 'string');
    assert.ok(p.label.length >= 3, p.id);
  }
});

for (const pid of L.POLICY_IDS) {
  test(`getPolicyById resolves ${pid}`, () => {
    assert.equal(L.getPolicyById(pid).id, pid);
  });
}

test('getPolicyById fails closed on unknown ids', () => {
  assert.equal(L.getPolicyById('nope'), null);
  assert.equal(L.getPolicyById(''), null);
  assert.equal(L.getPolicyById(null), null);
  assert.equal(L.getPolicyById(42), null);
});

test('there are three lab views with unique ids', () => {
  assert.equal(L.LAB_VIEWS.length, 3);
  assert.deepEqual(L.LAB_VIEW_IDS, ['matrix', 'charts', 'audit']);
  for (const v of L.LAB_VIEWS) assert.ok(v.label.length >= 3);
});

test('getLabViewById fails closed on unknown views', () => {
  assert.equal(L.getLabViewById('matrix').id, 'matrix');
  assert.equal(L.getLabViewById('HACK'), null);
  assert.equal(L.getLabViewById(undefined), null);
});

/* ---------- case resolution ---------- */

test('resolveCase returns the curated case object by id', () => {
  const c = lab.resolveCase(CASE0);
  assert.equal(c.id, CASE0);
  assert.equal(c.generated, false);
});

test('resolveCase resolves a generated case by gen-id', () => {
  const c = lab.resolveCase('gen-21');
  assert.equal(c.id, 'gen-21');
  assert.equal(c.generated, true);
  assert.deepEqual(c, Q.generateCase(21));
});

test('resolveCase fails closed on unknown and hostile refs', () => {
  for (const ref of ['NOPE', 'gen-0', 'gen-1000000', 'gen--3', '', null, undefined, 42, {}, NaN]) {
    assert.equal(lab.resolveCase(ref), null, JSON.stringify(ref));
  }
});

test('isGenCaseId accepts only gen- plus a safe six-digit seed', () => {
  assert.equal(L.isGenCaseId('gen-1'), true);
  assert.equal(L.isGenCaseId('gen-999999'), true);
  assert.equal(L.isGenCaseId('gen-1000000'), false);
  assert.equal(L.isGenCaseId('gen-abc'), false);
  assert.equal(L.isGenCaseId('gen-'), false);
  assert.equal(L.isGenCaseId('GEN-5'), false);
  assert.equal(L.isGenCaseId(null), false);
});

test('seedFromGenId extracts the seed or null', () => {
  assert.equal(L.seedFromGenId('gen-7'), 7);
  assert.equal(L.seedFromGenId('gen-123456'), 123456);
  assert.equal(L.seedFromGenId('gen-1000000'), null);
  assert.equal(L.seedFromGenId('rooftop-market-fraud'), null);
});

/* ---------- policyOrder ---------- */

test('sequential-order lists every witness topic pair in case order', () => {
  const c = Q.getCase(CASE0);
  const order = lab.policyOrder(c, 'sequential-order', 1);
  const total = c.witnesses.reduce((n, w) => n + w.topics.length, 0);
  assert.equal(order.length, total);
  assert.equal(order[0].witness.id, c.witnesses[0].id);
  assert.equal(order[0].topic.id, c.witnesses[0].topics[0].id);
});

test('alibi-first orders alibi-kind topics before everything else', () => {
  const c = Q.getCase(CASE0);
  const order = lab.policyOrder(c, 'alibi-first', 1);
  const kinds = order.map((d) => Q.extractClue(c.clueIndex[d.topic.clueId]).kind);
  const firstNonAlibi = kinds.findIndex((k) => k !== 'alibi');
  assert.ok(firstNonAlibi > 0, 'expected at least one alibi topic');
  assert.ok(kinds.slice(0, firstNonAlibi).every((k) => k === 'alibi'));
  assert.ok(kinds.slice(firstNonAlibi).every((k) => k !== 'alibi'));
});

test('random-seeded is deterministic for a fixed seed and differs across seeds', () => {
  const c = Q.getCase(CASE0);
  const key = (o) => o.map((d) => d.witness.id + ':' + d.topic.id).join(',');
  assert.equal(key(lab.policyOrder(c, 'random-seeded', 5)), key(lab.policyOrder(c, 'random-seeded', 5)));
  const a = key(lab.policyOrder(c, 'random-seeded', 5));
  const b = key(lab.policyOrder(c, 'random-seeded', 6));
  assert.notEqual(a, b);
});

test('random-seeded order is a permutation of the full deck', () => {
  const c = Q.getCase(CASE0);
  const seq = lab.policyOrder(c, 'sequential-order', 1).map((d) => d.witness.id + ':' + d.topic.id).sort();
  const rnd = lab.policyOrder(c, 'random-seeded', 42).map((d) => d.witness.id + ':' + d.topic.id).sort();
  assert.deepEqual(rnd, seq);
});

test('policyOrder fails closed on bad input', () => {
  assert.deepEqual(lab.policyOrder(null, 'sequential-order', 1), []);
  assert.deepEqual(lab.policyOrder({}, 'sequential-order', 1), []);
});

/* ---------- runPolicyExperiment ---------- */

for (const pid of L.POLICY_IDS) {
  test(`runPolicyExperiment ${pid}: runs the full budget with normalized steps`, () => {
    const run = lab.runPolicyExperiment(CASE0, pid, {});
    assert.equal(run.ok, true);
    assert.equal(run.policyId, pid);
    assert.equal(run.budget, 6);
    assert.equal(run.steps.length, 7);
    assert.equal(run.steps[0].step, 0);
    assert.equal(run.steps[0].action, null);
    for (const s of run.steps) {
      assert.equal(s.posteriorSum, 1, `step ${s.step} sum`);
      assert.ok(s.normalized, `step ${s.step} normalized`);
      assert.ok(s.entropyBits >= 0 && s.entropyBits <= 2 + 1e-9, `step ${s.step} entropy ${s.entropyBits}`);
      assert.ok(s.culpritProbability >= 0 && s.culpritProbability <= 1);
      assert.ok(s.posterior.every((p) => Number.isFinite(p) && p >= 0));
    }
    assert.equal(run.normalizationOk, true);
  });
}

test('runPolicyExperiment records a plausible uniform prior at step 0', () => {
  const run = lab.runPolicyExperiment(CASE0, 'max-info-gain', {});
  const prior = run.steps[0].posterior;
  assert.equal(prior.length, 4);
  assert.ok(prior.every((p) => Math.abs(p - 0.25) < 1e-9));
  assert.equal(run.steps[0].entropyBits, 2);
});

test('runPolicyExperiment lockStep is the first step at 90 percent culprit posterior', () => {
  const run = lab.runPolicyExperiment(CASE0, 'max-info-gain', {});
  if (run.lockStep === null) {
    assert.ok(run.steps.every((s) => s.culpritProbability < L.LOCK_THRESHOLD));
  } else {
    assert.ok(run.steps[run.lockStep].culpritProbability >= L.LOCK_THRESHOLD);
    for (let i = 0; i < run.lockStep; i += 1) {
      assert.ok(run.steps[i].culpritProbability < L.LOCK_THRESHOLD, `step ${i}`);
    }
  }
});

test('runPolicyExperiment accuses the top suspect and reports the verdict', () => {
  const run = lab.runPolicyExperiment(CASE0, 'max-info-gain', {});
  assert.equal(run.accusation.attempted, true);
  assert.equal(run.accusation.ok, true);
  assert.equal(run.accusation.personaOk, true);
  assert.equal(run.accusation.cityOk, true);
  assert.equal(typeof run.accusation.score, 'number');
});

test('runPolicyExperiment is fully deterministic', () => {
  const a = lab.runPolicyExperiment(CASE1, 'random-seeded', { seed: 9 });
  const b = lab.runPolicyExperiment(CASE1, 'random-seeded', { seed: 9 });
  assert.deepEqual(a, b);
});

test('runPolicyExperiment on a generated case resolves gen ids', () => {
  const run = lab.runPolicyExperiment('gen-77', 'sequential-order', {});
  assert.equal(run.ok, true);
  assert.equal(run.generated, true);
  assert.equal(run.caseId, 'gen-77');
});

test('runPolicyExperiment fails closed on unknown policies', () => {
  for (const pid of ['HACK', '', null, undefined, 7, NaN]) {
    const run = lab.runPolicyExperiment(CASE0, pid, {});
    assert.equal(run.ok, false, JSON.stringify(pid));
    assert.equal(run.reason, 'UNKNOWN_POLICY');
  }
});

test('runPolicyExperiment fails closed on unknown cases', () => {
  for (const ref of ['NOPE', 'gen-0', '', null, 3, {}, NaN, Infinity]) {
    const run = lab.runPolicyExperiment(ref, 'max-info-gain', {});
    assert.equal(run.ok, false, JSON.stringify(ref));
    assert.equal(run.reason, 'INVALID_CASE');
  }
});

test('runPolicyExperiment requires an engine', () => {
  const run = L.runPolicyExperiment(null, CASE0, 'max-info-gain', {});
  assert.equal(run.ok, false);
  assert.equal(run.reason, 'ENGINE_REQUIRED');
});

test('runPolicyExperiment accepts a case object as the ref', () => {
  const run = lab.runPolicyExperiment(Q.getCase(CASE0), 'sequential-order', {});
  assert.equal(run.ok, true);
  assert.equal(run.caseId, CASE0);
});

test('hostile seeds are normalized to the case hash', () => {
  for (const seed of [NaN, Infinity, -Infinity, 'x', {}, 1.5]) {
    const run = lab.runPolicyExperiment(CASE0, 'random-seeded', { seed });
    assert.equal(run.ok, true, JSON.stringify(seed));
    assert.equal(Number.isSafeInteger(run.seed), true);
    assert.equal(run.seed, Q.hashString(CASE0));
  }
});

test('per-step actions name the witness, topic and clue that were asked', () => {
  const run = lab.runPolicyExperiment(CASE0, 'sequential-order', {});
  const first = run.steps[1].action;
  assert.equal(first.witness, 'w1');
  assert.equal(typeof first.witnessName, 'string');
  assert.equal(typeof first.topic, 'string');
  assert.equal(typeof first.question, 'string');
  assert.equal(typeof first.clueId, 'string');
  assert.equal(typeof first.infoGainBits, 'number');
});

test('entropy stays inside [0, log2(4)] across every policy and case', () => {
  for (const mc of matrix.cases) {
    for (const r of mc.compare.rows) {
      for (const s of r.run.steps) {
        assert.ok(s.entropyBits >= 0 && s.entropyBits <= 2 + 1e-9, `${mc.caseId}/${r.policyId}/step ${s.step}`);
      }
    }
  }
});

test('posterior sums to exactly 1.0 at every step of every run', () => {
  for (const mc of matrix.cases) {
    for (const r of mc.compare.rows) {
      for (const s of r.run.steps) {
        assert.equal(s.posteriorSum, 1, `${mc.caseId}/${r.policyId}/step ${s.step}`);
      }
    }
  }
});

test('every policy accuses the true persona on all six curated cases', () => {
  for (const mc of matrix.cases) {
    for (const r of mc.rows) {
      assert.equal(r.personaOk, true, `${mc.caseId}/${r.policyId}`);
    }
  }
});

/* ---------- compareInterrogationPolicies / matrix / trajectory ---------- */

test('compareInterrogationPolicies returns four ok rows with metadata', () => {
  assert.equal(compare0.ok, true);
  assert.equal(compare0.rows.length, 4);
  assert.equal(compare0.caseId, CASE0);
  assert.equal(compare0.budget, 6);
  assert.equal(compare0.culprit, Q.getCase(CASE0).culprit);
  for (const r of compare0.rows) {
    assert.equal(r.ok, true);
    assert.equal(r.normalizationOk, true);
    assert.equal(typeof r.finalEntropyBits, 'number');
  }
});

test('compareInterrogationPolicies fails closed on an invalid case', () => {
  const res = lab.compareInterrogationPolicies('NOPE', {});
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'INVALID_CASE');
  assert.deepEqual(res.rows, []);
});

test('compareInterrogationPolicies throws without an engine', () => {
  assert.throws(() => L.compareInterrogationPolicies(null, CASE0, {}), /requires the QlooQuest engine/);
});

test('compareCaseMatrix covers six curated cases x four policies', () => {
  assert.equal(matrix.ok, true);
  assert.equal(matrix.cases.length, 6);
  assert.deepEqual(matrix.policies, L.POLICY_IDS);
  for (const mc of matrix.cases) {
    assert.equal(mc.rows.length, 4);
    assert.deepEqual(mc.rows.map((r) => r.policyId), L.POLICY_IDS);
  }
});

test('compareCaseMatrix appends an extra generated case once', () => {
  const gen = Q.generateCase(21);
  const m = lab.compareCaseMatrix({ extraCases: [gen, gen] });
  assert.equal(m.cases.length, 7);
  assert.equal(m.cases[6].caseId, 'gen-21');
  assert.equal(m.cases[6].generated, true);
  assert.equal(m.cases[6].rows.length, 4);
});

test('trajectorySeries exposes steps 0..6 for all four policies', () => {
  assert.equal(traj0.ok, true);
  assert.deepEqual(traj0.steps, [0, 1, 2, 3, 4, 5, 6]);
  for (const pid of L.POLICY_IDS) {
    const pts = traj0.series[pid];
    assert.equal(pts.length, 7, pid);
    assert.ok(pts.every((p) => p.normalized));
    assert.ok(pts.every((p) => typeof p.topSuspectId === 'string'));
  }
});

test('trajectorySeries fails closed on an invalid case', () => {
  const res = lab.trajectorySeries('NOPE', {});
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'INVALID_CASE');
  assert.deepEqual(res.steps, []);
  assert.deepEqual(res.series, {});
});

/* ---------- domainBreakdown ---------- */

test('domainBreakdown returns one row per domain with normalized shares', () => {
  const c = Q.getCase(CASE0);
  const clueIds = c.clues.map((x) => x.id);
  const rows = lab.domainBreakdown(c, clueIds, c.culprit);
  assert.equal(rows.length, 5);
  const sum = rows.reduce((a, r) => a + r.contribution, 0);
  assert.ok(Math.abs(sum - 1) < 1e-6, `contribution sum ${sum}`);
  for (const r of rows) {
    assert.equal(typeof r.domain, 'string');
    assert.ok(r.entityCount >= 0);
    assert.ok(r.meanAffinity >= 0 && r.meanAffinity <= 1);
  }
});

test('domainBreakdown is all zeros with no clue entities', () => {
  const c = Q.getCase(CASE0);
  const rows = lab.domainBreakdown(c, [], c.culprit);
  assert.equal(rows.length, 5);
  for (const r of rows) {
    assert.equal(r.entityCount, 0);
    assert.equal(r.contribution, 0);
    assert.equal(r.meanAffinity, 0);
  }
});

test('domainBreakdown ignores unknown clue ids and unknown suspects', () => {
  const c = Q.getCase(CASE0);
  const rows = lab.domainBreakdown(c, ['NOPE', null, 5], c.culprit);
  assert.ok(rows.every((r) => r.entityCount === 0));
  const rows2 = lab.domainBreakdown(c, c.clues.map((x) => x.id), 'NOPE');
  assert.ok(rows2.every((r) => r.entityCount === 0));
});

test('domainBreakdown dedupes entities shared across clues', () => {
  const c = Q.getCase(CASE0);
  const clueIds = c.clues.map((x) => x.id);
  const rows = lab.domainBreakdown(c, clueIds.concat(clueIds), c.culprit);
  const rowsSingle = lab.domainBreakdown(c, clueIds, c.culprit);
  assert.deepEqual(rows, rowsSingle);
});

/* ---------- clearedSuspects ---------- */

test('clearedSuspects is empty when nothing is discovered', () => {
  const c = Q.getCase(CASE0);
  assert.deepEqual(lab.clearedSuspects(c, []), []);
  assert.deepEqual(lab.clearedSuspects(c, null), []);
});

test('clearedSuspects clears a suspect only with a proven alibi in another city', () => {
  const c = Q.getCase(CASE0);
  const alibiClues = c.clues.filter((cl) => {
    try { return Q.extractClue(cl).kind === 'alibi'; } catch (e) { return false; }
  });
  assert.ok(alibiClues.length >= 1);
  const cleared = lab.clearedSuspects(c, alibiClues.map((x) => x.id));
  for (const sid of cleared) {
    const s = c.suspects.find((x) => x.id === sid);
    assert.ok(s.alibi && s.alibi.hub !== c.crimeHub, sid);
  }
});

test('clearedSuspects does not clear a suspect whose alibi is in the crime hub', () => {
  const c = Q.getCase(CASE0);
  const cleared = lab.clearedSuspects(c, c.clues.map((x) => x.id));
  for (const s of c.suspects) {
    if (!s.alibi) continue;
    const hasProof = c.clues.some((cl) => {
      try {
        const f = Q.extractClue(cl);
        return f.kind === 'alibi' && f.alibiFor === s.id;
      } catch (e) { return false; }
    });
    if (s.alibi.hub === c.crimeHub || !hasProof) {
      assert.ok(!cleared.includes(s.id), s.id);
    }
  }
});

/* ---------- audited deduction brief ---------- */

test('buildAuditBrief stamps a 64-hex sha256 digest', () => {
  assert.match(brief0.auditDigest, /^[0-9a-f]{64}$/);
  assert.equal(brief0.format, L.BRIEF_FORMAT);
  assert.equal(brief0.caseId, CASE0);
  assert.equal(brief0.activePolicy, 'max-info-gain');
  assert.equal(brief0.focusedStep, 3);
  assert.equal(brief0.labView, 'charts');
});

test('buildAuditBrief returns the cached object for an identical snapshot', () => {
  const again = lab.buildAuditBrief({
    caseRef: CASE0, activePolicy: 'max-info-gain', focusedStep: 3, labView: 'charts',
    compare: compare0, matrix: matrix, trajectory: traj0, domainBreakdown: null
  });
  assert.equal(again, brief0);
  assert.equal(lab._briefCacheSize(), 1);
});

test('buildAuditBrief changes the digest when the state changes', () => {
  const other = lab.buildAuditBrief({
    caseRef: CASE0, activePolicy: 'alibi-first', focusedStep: 3, labView: 'charts',
    compare: compare0, matrix: matrix, trajectory: traj0, domainBreakdown: null
  });
  assert.notEqual(other.auditDigest, brief0.auditDigest);
});

test('buildAuditBrief freezes the stamped payload', () => {
  assert.equal(Object.isFrozen(brief0), true);
  assert.equal(Object.isFrozen(brief0.policies[0]), true);
});

test('buildAuditBrief normalizes a hostile snapshot to defaults', () => {
  const b = lab.buildAuditBrief({ caseRef: 'NOPE', activePolicy: 'HACK', focusedStep: 99, labView: 'HACK' });
  assert.equal(b.caseId, Q.CASES[0].id);
  assert.equal(b.activePolicy, 'max-info-gain');
  assert.equal(b.focusedStep, 6);
  assert.equal(b.labView, 'matrix');
});

test('verifyAuditBrief accepts a clean brief', () => {
  const res = lab.verifyAuditBrief(brief0);
  assert.equal(res.ok, true);
  assert.equal(res.reason, 'OK');
  assert.equal(res.expectedDigest, brief0.auditDigest);
});

test('verifyAuditBrief detects a tampered payload', () => {
  const tampered = lab.tamperAuditBrief(brief0);
  const res = lab.verifyAuditBrief(tampered);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'DIGEST_MISMATCH');
  assert.equal(res.actualDigest, brief0.auditDigest);
  assert.notEqual(res.expectedDigest, brief0.auditDigest);
});

test('verifyAuditBrief reports a missing or malformed digest', () => {
  const noDigest = Object.assign({}, brief0);
  delete noDigest.auditDigest;
  assert.equal(lab.verifyAuditBrief(noDigest).reason, 'MISSING_DIGEST');
  const badHex = Object.assign({}, brief0, { auditDigest: 'xyz' });
  assert.equal(lab.verifyAuditBrief(badHex).reason, 'MISSING_DIGEST');
});

test('verifyAuditBrief fails closed on malformed briefs', () => {
  for (const b of [null, undefined, 5, 'x', [], NaN]) {
    assert.equal(lab.verifyAuditBrief(b).reason, 'MALFORMED_BRIEF', JSON.stringify(b));
  }
});

test('tamperAuditBrief mutates a copy and leaves the original untouched', () => {
  const tampered = lab.tamperAuditBrief(brief0);
  assert.notEqual(tampered, brief0);
  assert.equal(lab.verifyAuditBrief(brief0).ok, true);
  assert.equal(lab.verifyAuditBrief(tampered).ok, false);
});

/* ---------- CSV and exports ---------- */

test('csvEscapeCell neutralizes spreadsheet formula leads', () => {
  for (const v of ['=CMD()', '+SUM(A1)', '-10+1', '@echo', '\t=1+1', '\r=2+2', ' =x', '\n=CMD()', '   -2+2', '\u0000=CMD()', '\u001f=CMD()', '\u200b=CMD()', '\u00ad=CMD()', '\u202e=CMD()', ' \u200b=CMD()']) {
    const esc = L.csvEscapeCell(v);
    assert.ok(esc.startsWith("'") || esc.startsWith('"\''), JSON.stringify(v) + ' -> ' + JSON.stringify(esc));
  }
});

test('csvEscapeCell leaves plain cells untouched', () => {
  assert.equal(L.csvEscapeCell('plain'), 'plain');
  assert.equal(L.csvEscapeCell(42), '42');
  assert.equal(L.csvEscapeCell(true), 'true');
  assert.equal(L.csvEscapeCell(null), '');
});

test('csvEscapeCell quotes commas, quotes and newlines', () => {
  assert.equal(L.csvEscapeCell('a,b'), '"a,b"');
  assert.equal(L.csvEscapeCell('she said "hi"'), '"she said ""hi"""');
  assert.equal(L.csvEscapeCell('line\nline'), '"line\nline"');
});

test('the JSON, CSV and Markdown exports all carry the same digest', () => {
  const json = lab.exportJsonBrief(brief0);
  const csv = lab.exportCsvBrief(brief0);
  const md = lab.exportMarkdownBrief(brief0);
  assert.ok(json.includes(brief0.auditDigest));
  assert.ok(csv.includes('# sha256 ' + brief0.auditDigest));
  assert.ok(md.includes('sha256: ' + brief0.auditDigest));
  assert.equal(brief0.auditDigest.length, 64);
});

test('exportJsonBrief round-trips the stamped payload', () => {
  const parsed = JSON.parse(lab.exportJsonBrief(brief0));
  assert.equal(parsed.auditDigest, brief0.auditDigest);
  assert.equal(parsed.caseId, CASE0);
  assert.equal(parsed.policies.length, 4);
});

test('exportCsvBrief has a provenance header and four policy rows', () => {
  const lines = lab.exportCsvBrief(brief0).trim().split('\n');
  assert.equal(lines[0], '# qlooquest audited deduction brief');
  assert.match(lines[2], /^# sha256 [0-9a-f]{64}$/);
  const headerIdx = lines.findIndex((l) => l.startsWith('policy_id,'));
  assert.ok(headerIdx > 0);
  assert.equal(lines.length - headerIdx - 1, 4);
  for (const l of lines) assert.ok(!/^[=+\-@\t\r]/.test(l), l);
});

test('exportCsvBrief escapes hostile cell values inside rows', () => {
  const hostile = Object.assign({}, brief0, {
    policies: [{ policyId: '=x', label: '+y', lockStep: null, lockedBy90: false, finalEntropyBits: null, entropyCollapsedBits: null, culpritProbability: null, personaOk: false, cityOk: false, score: null, normalizationOk: false }]
  });
  const csv = lab.exportCsvBrief(hostile);
  assert.ok(csv.includes("'=x"), 'escaped policy id present');
  const dataLines = csv.split('\n').filter((l) => !l.startsWith('#'));
  for (const l of dataLines.slice(1)) {
    if (l) assert.ok(/^'/.test(l), l);
  }
});

test('exportMarkdownBrief ends with the digest footer and lists all policies', () => {
  const md = lab.exportMarkdownBrief(brief0);
  assert.ok(md.startsWith('# QlooQuest Audited Deduction Brief'));
  assert.ok(md.trimEnd().endsWith('sha256: ' + brief0.auditDigest));
  for (const p of L.POLICIES) assert.ok(md.includes(p.label));
  assert.ok(md.includes('| Case |'));
});

test('exports degrade gracefully on malformed input', () => {
  assert.equal(L.exportJsonBrief(null), 'null');
  assert.equal(L.exportCsvBrief(null), '');
  assert.equal(L.exportMarkdownBrief(undefined), '');
});

/* ---------- b64url codec ---------- */

test('b64urlEncodeText/b64urlDecodeText round-trip ASCII and unicode', () => {
  for (const s of ['hello', '{"v":1}', 'café ünïcode', 'a'.repeat(500)]) {
    assert.equal(L.b64urlDecodeText(L.b64urlEncodeText(s)), s);
  }
});

test('b64url output uses the URL-safe alphabet without padding', () => {
  const token = L.b64urlEncodeText('{"v":1,"c":"x","w":"audit"}');
  assert.match(token, /^[A-Za-z0-9_-]+$/);
});

test('b64urlDecodeText rejects hostile tokens', () => {
  assert.equal(L.b64urlDecodeText(''), null);
  assert.equal(L.b64urlDecodeText('a+b/c='), null);
  assert.equal(L.b64urlDecodeText('A'), null);
  assert.equal(L.b64urlDecodeText('A'.repeat(4097)), null);
  assert.equal(L.b64urlDecodeText('****'), null);
  assert.equal(L.b64urlDecodeText(null), null);
  assert.equal(L.b64urlDecodeText(123), null);
});

/* ---------- #qq= bookmark codec ---------- */

test('normalizeBookmarkState accepts a minimal curated state with defaults', () => {
  const s = lab.normalizeBookmarkState({ v: 1, c: CASE0 });
  assert.deepEqual(s, { v: 1, c: CASE0, s: null, p: 'max-info-gain', i: 0, w: 'matrix' });
});

test('normalizeBookmarkState accepts a fully populated state', () => {
  const s = lab.normalizeBookmarkState({ v: 1, c: CASE1, p: 'alibi-first', i: 5, w: 'audit' });
  assert.deepEqual(s, { v: 1, c: CASE1, s: null, p: 'alibi-first', i: 5, w: 'audit' });
});

test('normalizeBookmarkState accepts generated cases by id or by gen+seed', () => {
  const a = lab.normalizeBookmarkState({ v: 1, c: 'gen-21' });
  assert.deepEqual(a, { v: 1, c: 'gen-21', s: 21, p: 'max-info-gain', i: 0, w: 'matrix' });
  const b = lab.normalizeBookmarkState({ v: 1, c: 'gen', s: 42 });
  assert.equal(b.c, 'gen-42');
  assert.equal(b.s, 42);
});

test('normalizeBookmarkState rejects a missing or wrong version', () => {
  for (const raw of [{ c: CASE0 }, { v: 2, c: CASE0 }, { v: '1', c: CASE0 }, { v: 1.5, c: CASE0 }]) {
    assert.equal(lab.normalizeBookmarkState(raw), null, JSON.stringify(raw));
  }
});

test('normalizeBookmarkState rejects missing, non-string or unknown cases', () => {
  for (const raw of [{ v: 1 }, { v: 1, c: 42 }, { v: 1, c: '' }, { v: 1, c: 'NOPE' }, { v: 1, c: null }]) {
    assert.equal(lab.normalizeBookmarkState(raw), null, JSON.stringify(raw));
  }
});

test('normalizeBookmarkState rejects gen ids whose seed disagrees or is out of range', () => {
  assert.equal(lab.normalizeBookmarkState({ v: 1, c: 'gen-7', s: 8 }), null);
  assert.equal(lab.normalizeBookmarkState({ v: 1, c: 'gen-9999999', s: 9999999 }), null);
  assert.equal(lab.normalizeBookmarkState({ v: 1, c: 'gen', s: 0 }), null);
  assert.equal(lab.normalizeBookmarkState({ v: 1, c: 'gen', s: 'x' }), null);
});

test('normalizeBookmarkState rejects hostile inquiry steps', () => {
  for (const i of [-1, 7, 99, 2.5, '4', NaN, Infinity, -0.5]) {
    assert.equal(lab.normalizeBookmarkState({ v: 1, c: CASE0, i }), null, JSON.stringify(i));
  }
});

test('normalizeBookmarkState rejects unknown policies and views', () => {
  assert.equal(lab.normalizeBookmarkState({ v: 1, c: CASE0, p: 'HACK' }), null);
  assert.equal(lab.normalizeBookmarkState({ v: 1, c: CASE0, p: 5 }), null);
  assert.equal(lab.normalizeBookmarkState({ v: 1, c: CASE0, w: 'HACK' }), null);
  assert.equal(lab.normalizeBookmarkState({ v: 1, c: CASE0, w: {} }), null);
});

test('normalizeBookmarkState rejects prototype-polluting own keys', () => {
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    const raw = JSON.parse('{"v":1,"c":"' + CASE0 + '","' + key + '":{"i":99}}');
    assert.equal(lab.normalizeBookmarkState(raw), null, key);
  }
});

test('normalizeBookmarkState ignores unknown extra keys but validates known ones', () => {
  const s = lab.normalizeBookmarkState({ v: 1, c: CASE0, extra: 'fine', i: 2 });
  assert.equal(s.i, 2);
  assert.equal(Object.prototype.hasOwnProperty.call(s, 'extra'), false);
});

test('normalizeBookmarkState rejects non-plain inputs', () => {
  for (const raw of [null, undefined, 'x', 5, [1, 2], NaN, true]) {
    assert.equal(lab.normalizeBookmarkState(raw), null, JSON.stringify(raw));
  }
});

test('normalizeBookmarkState canonicalizes -0 to +0', () => {
  const s = lab.normalizeBookmarkState({ v: 1, c: CASE0, i: -0 });
  assert.ok(s !== null);
  assert.equal(Object.is(s.i, -0), false);
  assert.equal(s.i, 0);
});

test('encodeBookmarkHash produces a #qq= hash that decodes to the same state', () => {
  const state = { v: 1, c: CASE1, p: 'sequential-order', i: 4, w: 'charts' };
  const hash = lab.encodeBookmarkHash(state);
  assert.ok(hash.startsWith('#qq='));
  const dec = lab.decodeBookmarkHash(hash);
  assert.equal(dec.ok, true);
  assert.deepEqual(dec.state, { v: 1, c: CASE1, s: null, p: 'sequential-order', i: 4, w: 'charts' });
});

test('encodeBookmarkHash round-trips a generated case with its seed', () => {
  const hash = lab.encodeBookmarkHash({ v: 1, c: 'gen-21', s: 21, p: 'random-seeded', i: 6, w: 'audit' });
  const dec = lab.decodeBookmarkHash(hash);
  assert.equal(dec.ok, true);
  assert.equal(dec.state.c, 'gen-21');
  assert.equal(dec.state.s, 21);
  assert.equal(dec.state.w, 'audit');
});

test('encodeBookmarkHash returns null for unencodable state', () => {
  assert.equal(lab.encodeBookmarkHash({}), null);
  assert.equal(lab.encodeBookmarkHash(null), null);
  assert.equal(lab.encodeBookmarkHash({ v: 1, c: 'NOPE' }), null);
  assert.equal(lab.encodeBookmarkHash({ v: 1, c: CASE0, i: -3 }), null);
});

test('decodeBookmarkHash accepts a full URL, a bare hash and a hash inside a longer fragment', () => {
  const hash = lab.encodeBookmarkHash({ v: 1, c: CASE0 });
  for (const input of [hash, 'https://aariv.me/qloo-quest/' + hash, '#x=1' + hash]) {
    const dec = lab.decodeBookmarkHash(input);
    assert.equal(dec.ok, true, input);
    assert.equal(dec.state.c, CASE0);
  }
  const bare = lab.decodeBookmarkHash(hash.slice(4));
  assert.equal(bare.ok, false);
  assert.equal(bare.reason, 'MISSING_PREFIX');
});

test('decodeBookmarkHash fails closed with explicit reasons', () => {
  const cases = [
    [null, 'NON_STRING_HASH'],
    [42, 'NON_STRING_HASH'],
    ['#other=abc', 'MISSING_PREFIX'],
    ['', 'MISSING_PREFIX'],
    ['#qq=!!!', 'INVALID_TOKEN'],
    ['#qq=A', 'INVALID_BASE64URL'],
    ['#qq=' + 'A'.repeat(5000), 'INVALID_TOKEN'],
    ['#qq=' + L.b64urlEncodeText('not json'), 'INVALID_JSON'],
    ['#qq=' + L.b64urlEncodeText('[1,2,3]'), 'INVALID_STATE'],
    ['#qq=' + L.b64urlEncodeText('{"v":1,"c":"NOPE"}'), 'INVALID_STATE'],
    ['#qq=' + L.b64urlEncodeText('{"v":1,"c":"gen-7","s":8}'), 'INVALID_STATE']
  ];
  for (const [input, reason] of cases) {
    const dec = lab.decodeBookmarkHash(input);
    assert.equal(dec.ok, false, JSON.stringify(input).slice(0, 60));
    assert.equal(dec.reason, reason, JSON.stringify(input).slice(0, 60));
    assert.equal(dec.state, null);
  }
});

test('decodeBookmarkHash decodes only the qq token from a compound hash', () => {
  const hash = lab.encodeBookmarkHash({ v: 1, c: CASE0 });
  const dec = lab.decodeBookmarkHash(hash + '&junk=1');
  assert.equal(dec.ok, true);
  assert.equal(dec.state.c, CASE0);
});

/* ---------- in-page self-test runner ---------- */

test('runLabSelfTests reports at least 16 checks', () => {
  const st = lab.runLabSelfTests();
  assert.ok(st.total >= 16, st.total);
  assert.equal(st.passed, st.total);
  assert.equal(st.ok, true);
});

test('runLabSelfTests results carry id, name and detail for every check', () => {
  const st = lab.runLabSelfTests();
  for (const r of st.results) {
    assert.equal(typeof r.id, 'string');
    assert.equal(typeof r.name, 'string');
    assert.equal(typeof r.detail, 'string');
    assert.equal(typeof r.ok, 'boolean');
  }
});

test('the bound lab factory exposes the full analysis surface', () => {
  for (const k of ['runPolicyExperiment', 'compareInterrogationPolicies', 'compareCaseMatrix', 'trajectorySeries',
    'domainBreakdown', 'buildAuditBrief', 'verifyAuditBrief', 'tamperAuditBrief', 'exportJsonBrief',
    'exportCsvBrief', 'exportMarkdownBrief', 'csvEscapeCell', 'encodeBookmarkHash', 'decodeBookmarkHash',
    'normalizeBookmarkState', 'runLabSelfTests', 'isGenCaseId', 'seedFromGenId', 'sha256Hex', 'canonicalJson']) {
    assert.equal(typeof lab[k], 'function', k);
  }
  assert.equal(lab.POLICIES.length, 4);
  assert.deepEqual(lab.POLICY_IDS, L.POLICY_IDS);
  assert.deepEqual(lab.LAB_VIEW_IDS, L.LAB_VIEW_IDS);
});

test('createLab requires the engine', () => {
  assert.throws(() => L.createLab(null), /requires the QlooQuest engine/);
});

/* ---------- hostile numeric probes ---------- */

test('hostile numeric inputs never produce a valid run', () => {
  for (const ref of [NaN, Infinity, -Infinity, -0, 0, 1e9, { id: 'x' }]) {
    const run = lab.runPolicyExperiment(ref, 'max-info-gain', {});
    assert.equal(run.ok, false, JSON.stringify(ref));
  }
});

test('hostile opts objects are tolerated', () => {
  for (const opts of [null, 'x', 5, NaN, { seed: 'not-a-seed' }, { seed: -9 }, { extraCases: 'x' }]) {
    const run = lab.runPolicyExperiment(CASE0, 'sequential-order', opts);
    assert.equal(run.ok, true, JSON.stringify(opts));
  }
});

/* ---------- full per-case x per-policy grid ---------- */

for (const c of Q.CASES) {
  for (const pid of L.POLICY_IDS) {
    test(`grid: ${pid} on ${c.id} solves and normalizes`, () => {
      const run = lab.runPolicyExperiment(c.id, pid, {});
      assert.equal(run.ok, true);
      assert.equal(run.steps.length, c.budget + 1);
      assert.equal(run.normalizationOk, true);
      assert.equal(run.accusation.attempted, true);
      assert.equal(run.accusation.personaOk, true);
      assert.ok(run.entropyCollapsedBits > 0, 'entropy must collapse');
    });
  }
}

for (const c of Q.CASES) {
  test(`#qq= round-trip restores ${c.id}`, () => {
    const hash = lab.encodeBookmarkHash({ v: 1, c: c.id, p: 'random-seeded', i: 2, w: 'charts' });
    const dec = lab.decodeBookmarkHash(hash);
    assert.equal(dec.ok, true);
    assert.deepEqual(dec.state, { v: 1, c: c.id, s: null, p: 'random-seeded', i: 2, w: 'charts' });
  });
}

for (const c of Q.CASES) {
  test(`trajectory on ${c.id} is normalized at every step of every policy`, () => {
    const t = lab.trajectorySeries(c.id, {});
    assert.equal(t.ok, true);
    for (const pid of L.POLICY_IDS) {
      assert.ok(t.series[pid].every((p) => p.normalized), `${c.id}/${pid}`);
      assert.equal(t.series[pid].length, c.budget + 1);
    }
  });
}

for (const c of Q.CASES) {
  test(`domain contributions sum to one on ${c.id}`, () => {
    const rows = lab.domainBreakdown(c, c.clues.map((x) => x.id), c.culprit);
    const sum = rows.reduce((a, r) => a + r.contribution, 0);
    assert.ok(Math.abs(sum - 1) < 1e-6, `${c.id}: ${sum}`);
  });
}

for (const pid of L.POLICY_IDS) {
  test(`policyOrder ${pid} covers the full deck on a generated case`, () => {
    const c = Q.generateCase(7);
    const order = lab.policyOrder(c, pid, 3);
    const total = c.witnesses.reduce((n, w) => n + w.topics.length, 0);
    assert.equal(order.length, total);
    assert.equal(new Set(order.map((d) => d.witness.id + ':' + d.topic.id)).size, total);
  });
}

test('runPolicyExperiment fails closed on a malformed case object', () => {
  const broken = JSON.parse(JSON.stringify(Q.getCase(CASE0)));
  broken.witnesses = [{ id: 'w1', name: 'Broken', role: 'fixture', topics: [null] }];
  const run = lab.runPolicyExperiment(broken, 'sequential-order', {});
  assert.equal(run.ok, false);
  assert.equal(run.reason, 'INVALID_CASE');
});
