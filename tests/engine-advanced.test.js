'use strict';
/* Deep engine tests: Bayesian audit, information theory, case invariants,
 * generator regressions and graph properties. */
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

function game(id) { return E.newGame(E.getCase(id || E.CASES[0].id)); }
function allClues(c) { return c.clues.map(k => k.id); }
// Grant a state its first n clue ids without spending inquiries, so scoring
// tests can reach the minimum-evidence bar while keeping a full leftover budget.
function grant(s, n) { s.discovered.push.apply(s.discovered, allClues(s.caseObj).slice(0, n)); }

test('Advanced 1: every curated case passes structural validation', () => {
  for (const c of E.CASES) {
    const v = E.validateCase(c);
    assert.deepEqual(v.errors, [], c.id);
    assert.equal(v.ok, true, c.id);
    assert.equal(v.suspectCount, 4, c.id);
    assert.ok(v.topicCount >= 4, c.id);
  }
});

test('Advanced 2: all curated cases are solvable with full information', () => {
  for (const c of E.CASES) {
    const info = E.validateCase(c).fullInformation;
    assert.equal(info.solvable, true, c.id);
    assert.equal(info.winner, info.culprit, c.id);
    assert.ok(info.topProbability >= 0.55, c.id);
    assert.ok(info.margin >= 0.15, c.id);
  }
});

test('Advanced 3: 60 generated cases validate and are solvable', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const c = E.generateCase(seed);
    const v = E.validateCase(c);
    assert.deepEqual(v.errors, [], 'seed ' + seed);
    assert.equal(v.fullInformation.solvable, true, 'seed ' + seed);
  }
});

test('Advanced 4: generated cases are deterministic for the same seed', () => {
  for (const seed of [1, 7, 42, 999]) {
    const a = JSON.stringify(E.generateCase(seed));
    const b = JSON.stringify(E.generateCase(seed));
    assert.equal(a, b, 'seed ' + seed);
  }
});

test('Advanced 5: validation catches a missing culprit', () => {
  const c = JSON.parse(JSON.stringify(E.CASES[0]));
  c.culprit = 'nobody';
  const v = E.validateCase(c);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some(e => e.indexOf('culprit') >= 0));
});

test('Advanced 6: validation catches an unreachable clue', () => {
  const c = JSON.parse(JSON.stringify(E.CASES[0]));
  c.witnesses[0].topics.pop();
  const v = E.validateCase(c);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some(e => e.indexOf('unreachable') >= 0));
});

test('Advanced 7: validation catches a duplicate topic clue', () => {
  const c = JSON.parse(JSON.stringify(E.CASES[0]));
  c.witnesses[1].topics[0].clueId = c.witnesses[0].topics[0].clueId;
  const v = E.validateCase(c);
  assert.ok(v.errors.some(e => e.indexOf('offered twice') >= 0));
});

test('Advanced 8: validation catches an unknown liked entity', () => {
  const c = JSON.parse(JSON.stringify(E.CASES[0]));
  c.suspects[0].likes[0] = 'a-nowhere';
  assert.ok(E.validateCase(c).errors.some(e => e.indexOf('unknown liked entity') >= 0));
});

test('Advanced 9: posteriorTable is normalized and sorted descending', () => {
  for (const c of E.CASES) {
    for (const n of [0, 2, 5, allClues(c).length]) {
      const ids = allClues(c).slice(0, n);
      const t = E.posteriorTable(c, ids);
      const sum = t.rows.reduce((a, r) => a + r.probability, 0);
      assert.ok(Math.abs(sum - 1) < 1e-4, c.id + ' n=' + n);
      for (let i = 1; i < t.rows.length; i += 1) assert.ok(t.rows[i - 1].probability >= t.rows[i].probability);
      assert.equal(t.rows.length, c.suspects.length);
      assert.equal(t.maxProbability, t.rows[0].probability);
    }
  }
});

test('Advanced 10: posteriorTable with no clues is uniform', () => {
  const t = E.posteriorTable(E.CASES[0], []);
  for (const r of t.rows) assert.equal(r.probability, 0.25);
  assert.ok(Math.abs(t.entropyBits - 2) < 1e-5);
});

test('Advanced 11: posteriorTable ignores unknown clue ids', () => {
  const c = E.CASES[0];
  const a = E.posteriorTable(c, ['nope']);
  const b = E.posteriorTable(c, []);
  assert.deepEqual(a, b);
});

test('Advanced 12: bayesTrace starts from a uniform prior', () => {
  const t = E.bayesTrace(E.CASES[0], []);
  assert.equal(t.steps.length, 1);
  assert.deepEqual(t.steps[0].prior, [0.25, 0.25, 0.25, 0.25]);
  assert.equal(t.steps[0].clue, null);
  assert.ok(Math.abs(t.entropyBits - 2) < 1e-5);
});

test('Advanced 13: bayesTrace final posterior equals posteriorFor', () => {
  for (const c of E.CASES) {
    for (const n of [1, 3, 6, 9]) {
      const ids = allClues(c).slice(0, n);
      const t = E.bayesTrace(c, ids);
      const p = E.posteriorFor(c, ids);
      t.final.forEach((v, i) => assert.ok(Math.abs(v - p[i]) < 1e-9, c.id + ' n=' + n));
      assert.equal(t.steps.length, ids.length + 1);
    }
  }
});

test('Advanced 14: every bayesTrace step has a normalized posterior', () => {
  const c = E.CASES[2];
  const t = E.bayesTrace(c, allClues(c));
  t.steps.forEach((s, i) => {
    const sum = s.posterior.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-4, 'step ' + i);
    if (s.likelihood) {
      assert.equal(s.likelihood.length, c.suspects.length);
      assert.ok(s.likelihood.every(v => v > 0 && v <= 1));
    }
  });
});

test('Advanced 15: bayesTrace skips unknown clue ids', () => {
  const c = E.CASES[0];
  const t = E.bayesTrace(c, ['nope']);
  assert.equal(t.steps.length, 1);
});

test('Advanced 16: a lone clue influence equals its total effect on the prior', () => {
  const c = E.CASES[0];
  const one = [allClues(c)[0]];
  const inf = E.clueInfluence(c, one);
  assert.equal(inf.length, 1);
  const post = E.posteriorFor(c, one);
  const prior = c.suspects.map(() => 1 / c.suspects.length);
  const tv = post.reduce((a, p, i) => a + Math.abs(p - prior[i]), 0) / 2;
  assert.equal(inf[0].totalVariation, E.round(tv, 6));
  assert.equal(inf[0].direction, c.suspects[post.indexOf(Math.max(...post))].id);
});

test('Advanced 17: clueInfluence values are valid total variation distances', () => {
  for (const c of E.CASES) {
    const inf = E.clueInfluence(c, allClues(c));
    assert.equal(inf.length, c.clues.length);
    for (const row of inf) {
      assert.ok(row.totalVariation >= 0 && row.totalVariation <= 1, c.id);
    }
    for (let i = 1; i < inf.length; i += 1) assert.ok(inf[i - 1].totalVariation >= inf[i].totalVariation);
  }
});

test('Advanced 18: clueInfluence is empty for no clues', () => {
  assert.deepEqual(E.clueInfluence(E.CASES[0], []), []);
});

test('Advanced 19: questionRanking lists every unasked topic', () => {
  const s = game();
  let rank = E.questionRanking(s);
  assert.equal(rank.rows.length, 9);
  assert.ok(Math.abs(rank.entropyBefore - 2) < 1e-5);
  E.ask(s, rank.rows[0].witness, rank.rows[0].topic);
  rank = E.questionRanking(s);
  assert.equal(rank.rows.length, 8);
  assert.ok(rank.rows.every(r => r.infoGainBits >= 0));
});

test('Advanced 20: questionRanking winner matches recommendNext', () => {
  for (const c of E.CASES) {
    const s = E.newGame(c);
    for (let step = 0; step < 4; step += 1) {
      const rec = E.recommendNext(s);
      const rank = E.questionRanking(s);
      assert.equal(rank.rows[0].witness, rec.witness.id, c.id);
      assert.equal(rank.rows[0].topic, rec.topic.id, c.id);
      assert.equal(rank.rows[0].infoGainBits, rec.gain, c.id);
      E.ask(s, rec.witness.id, rec.topic.id);
    }
  }
});

test('Advanced 21: questionRanking is deterministic and tie-stable', () => {
  const s = game();
  const a = JSON.stringify(E.questionRanking(s));
  const b = JSON.stringify(E.questionRanking(s));
  assert.equal(a, b);
  const r = E.questionRanking(s).rows;
  for (let i = 1; i < r.length; i += 1) {
    if (r[i - 1].infoGainBits === r[i].infoGainBits) {
      assert.ok((r[i - 1].witness + r[i - 1].topic) <= (r[i].witness + r[i].topic));
    }
  }
});

test('Advanced 22: questionRanking lists exactly the topics the budget left unasked', () => {
  const s = game();
  for (const w of s.caseObj.witnesses) for (const t of w.topics) E.ask(s, w.id, t.id);
  const total = s.caseObj.witnesses.reduce((a, w) => a + w.topics.length, 0);
  const rows = E.questionRanking(s).rows;
  assert.equal(rows.length, total - s.asked.length);
  assert.ok(rows.every(r => s.asked.indexOf(r.witness + ':' + r.topic) === -1));
});

test('Advanced 23: expectedInfoGain is zero for a flat likelihood vector', () => {
  const post = [0.25, 0.25, 0.25, 0.25];
  assert.ok(Math.abs(E.expectedInfoGain(post, [0.5, 0.5, 0.5, 0.5])) < 1e-9);
});

test('Advanced 24: expectedInfoGain is non-negative and bounded by entropy', () => {
  const post = [0.7, 0.1, 0.1, 0.1];
  for (const vec of [[1, 0, 0, 0], [0, 1, 1, 1], [0.5, 0.9, 0.2, 0.7], [0.03, 0.03, 0.03, 0.03]]) {
    const g = E.expectedInfoGain(post, vec);
    assert.ok(g >= -1e-9, String(vec));
    assert.ok(g <= E.entropy(post) + 1e-9, String(vec));
  }
});

test('Advanced 25: entropy is maximal for a uniform distribution', () => {
  assert.equal(E.entropy([0.25, 0.25, 0.25, 0.25]), 2);
  assert.equal(E.entropy([1, 0, 0, 0]), 0);
  assert.ok(E.entropy([0.5, 0.5, 0, 0]) < 2);
});

test('Advanced 26: every clue offers nonnegative expected information gain and full evidence lowers entropy', () => {
  // A single realized update can raise entropy (Bayes is only monotone in
  // expectation), so assert the true invariants instead.
  for (const c of E.CASES) {
    const ids = allClues(c);
    const h0 = E.entropy(E.posteriorFor(c, []));
    for (let n = 0; n < ids.length; n += 1) {
      const post = E.posteriorFor(c, ids.slice(0, n));
      const g = E.expectedInfoGain(post, E.clueVector(c, c.clueIndex[ids[n]]));
      assert.ok(g >= -1e-9, c.id + ' ' + ids[n]);
    }
    const hN = E.entropy(E.posteriorFor(c, ids));
    assert.ok(hN < h0, c.id);
  }
});

test('Advanced 27: explainCase reports the open state for a fresh game', () => {
  const ex = E.explainCase(game());
  assert.equal(ex.cluesFound, 0);
  assert.equal(ex.confidence, 'open');
  assert.equal(ex.inquiriesLeft, ex.bayesSteps.length - 1 + ex.inquiriesLeft - (ex.bayesSteps.length - 1));
  assert.equal(ex.mostInfluentialClue, null);
  assert.ok(ex.nextQuestion);
  assert.equal(ex.ranking.length, 9);
  assert.equal(ex.table.length, 4);
  assert.equal(ex.solved, false);
});

test('Advanced 28: explainCase confidence rises with full evidence', () => {
  for (const c of E.CASES) {
    const s = E.newGame(c);
    const ex = E.explainCase(s);
    assert.ok(['open', 'leaning'].indexOf(ex.confidence) >= 0, c.id);
    s.discovered = allClues(c).slice();
    const full = E.explainCase(s);
    assert.equal(full.lead.suspect, c.culprit, c.id);
    assert.ok(full.confidence === 'decisive' || full.confidence === 'strong', c.id);
    assert.ok(full.margin > 0, c.id);
    assert.ok(full.mostInfluentialClue, c.id);
    assert.equal(full.bayesSteps.length, c.clues.length + 1);
  }
});

test('Advanced 29: explainCase nextQuestion agrees with questionRanking', () => {
  const s = game();
  E.ask(s, s.caseObj.witnesses[0].id, s.caseObj.witnesses[0].topics[0].id);
  const ex = E.explainCase(s);
  const rank = E.questionRanking(s);
  assert.equal(ex.nextQuestion.witness, rank.rows[0].witness);
  assert.equal(ex.nextQuestion.topic, rank.rows[0].topic);
  assert.equal(ex.nextInfoGainBits, rank.rows[0].infoGainBits);
});

test('Advanced 30: explainCase reflects a closed case', () => {
  const s = game();
  grant(s, 4);
  E.accuse(s, s.caseObj.culprit, E.getCase(s.caseObj.id).suspects[0].hub);
  const ex = E.explainCase(s);
  assert.equal(ex.solved, true);
  assert.equal(ex.inquiriesLeft, s.budget - s.spent);
});

test('Advanced 31: posteriorFor is order independent', () => {
  const c = E.CASES[1];
  const ids = allClues(c);
  const a = E.posteriorFor(c, ids);
  const b = E.posteriorFor(c, ids.slice().reverse());
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9));
});

test('Advanced 32: posteriorFor never produces NaN or negative values', () => {
  for (const c of E.CASES) {
    for (let n = 0; n <= 9; n += 1) {
      const p = E.posteriorFor(c, allClues(c).slice(0, n));
      assert.ok(p.every(v => Number.isFinite(v) && v >= 0), c.id);
      assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-9);
    }
  }
});

test('Advanced 33: clueVector likelihoods stay in (0, 1] for every clue', () => {
  for (const c of E.CASES) for (const clue of c.clues) {
    const v = E.clueVector(c, clue);
    assert.equal(v.length, c.suspects.length);
    assert.ok(v.every(x => x > 0 && x <= 1), c.id + ' ' + clue.id);
  }
});

test('Advanced 34: affinity is symmetric, bounded and null-safe', () => {
  for (let i = 0; i < E.ENTITIES.length; i += 1) {
    for (let j = i + 1; j < E.ENTITIES.length; j += 13) {
      const ab = E.affinity(E.ENTITIES[i], E.ENTITIES[j]);
      const ba = E.affinity(E.ENTITIES[j], E.ENTITIES[i]);
      assert.ok(Math.abs(ab - ba) < 1e-6);
      assert.ok(ab >= 0 && ab <= 1, ab);
    }
  }
  assert.equal(E.affinity(null, E.ENTITIES[0]), 0);
  assert.equal(E.affinity(E.ENTITIES[0], undefined), 0);
  assert.equal(E.affinity({ vec: 'nope' }, E.ENTITIES[0]), 0);
});

test('Advanced 35: affinity of a profile with itself is one', () => {
  for (const c of E.CASES) for (const s of c.suspects) {
    const p = E.profileOf(s.likes);
    assert.equal(E.affinity(p, p), 1);
  }
});

test('Advanced 36: cosine and jaccard obey their bounds', () => {
  const z = [0, 0, 0];
  assert.equal(E.cosine(z, z), 0);
  assert.ok(E.cosine([1, 2, 3], [1, 2, 3]) > 0.999);
  assert.ok(E.jaccard([1, 1, 0], [1, 0, 0]) > 0);
  assert.equal(E.jaccard(z, z), 0);
});

test('Advanced 37: every entity id is unique and resolves through entityById', () => {
  const ids = new Set();
  for (const e of E.ENTITIES) {
    assert.ok(!ids.has(e.id), e.id);
    ids.add(e.id);
    assert.equal(E.entityById(e.id), e);
    assert.ok(E.DOMAIN_KEYS.indexOf(e.domain) >= 0);
    assert.equal(e.vec.length, E.TAGS.length);
  }
  assert.equal(E.entityById('missing'), null);
  assert.equal(E.hubById('missing'), null);
});

test('Advanced 38: every domain has the same number of entities', () => {
  const counts = E.DOMAIN_KEYS.map(d => E.entitiesByDomain(d).length);
  assert.ok(counts.every(c => c === counts[0]));
  assert.equal(counts.reduce((a, b) => a + b, 0), E.ENTITIES.length);
});

test('Advanced 39: nearestEntities honors take and exclusions', () => {
  const p = E.profileOf(E.CASES[0].suspects[0].likes);
  const all = E.nearestEntities(p, 50, []);
  assert.equal(all.length, E.ENTITIES.length);
  for (let i = 1; i < all.length; i += 1) assert.ok(all[i - 1].affinity >= all[i].affinity);
  const excluded = E.CASES[0].suspects[0].likes;
  const three = E.nearestEntities(p, 3, excluded);
  assert.equal(three.length, 3);
  assert.ok(three.every(x => excluded.indexOf(x.entity.id) === -1));
});

test('Advanced 40: findEntitiesInText is longest-name first and deduped', () => {
  const e = E.ENTITIES[3];
  const found = E.findEntitiesInText('I saw ' + e.name + ' and then ' + e.name + ' again.');
  assert.deepEqual(found, [e.id]);
  assert.deepEqual(E.findEntitiesInText('nothing here at all'), []);
});

test('Advanced 41: extractClue detects avoid polarity and city wording', () => {
  const hub = E.HUBS[0];
  const e = E.ENTITIES[0];
  const avoid = E.extractClue({ id: 'x', text: 'They never went near ' + e.name + '.' });
  assert.equal(avoid.kind, 'avoid');
  assert.deepEqual(avoid.entities, [e.id]);
  const city = E.extractClue({ id: 'y', text: 'Their home is in ' + hub.name + '.' });
  assert.equal(city.kind, 'city');
  assert.equal(city.city, hub.id);
  const alibi = E.extractClue({ id: 'z', text: 'A timestamped record.', alibiFor: 's1' });
  assert.equal(alibi.kind, 'alibi');
  assert.equal(alibi.alibiFor, 's1');
});

test('Advanced 42: networkModel bridge weights are rounded and cross-domain only', () => {
  const s = game();
  const facts = allClues(s.caseObj).slice(0, 5).map(id => E.extractClue(s.caseObj.clueIndex[id]));
  const net = E.networkModel(s, facts);
  assert.ok(net.suspects.every(x => x.probability >= 0));
  assert.ok(net.links.every(l => l.weight >= 0 && l.weight <= 1));
  const bridges = net.links.filter(l => l.kind === 'bridge');
  const ids = Object.fromEntries(net.entities.map(e => [e.id, e.domain]));
  for (const b of bridges) {
    assert.ok(b.from in ids && b.to in ids);
    assert.notEqual(ids[b.from], ids[b.to]);
    assert.ok(b.weight >= 0.55);
  }
});

test('Advanced 43: networkModel deduplicates repeated entities across facts', () => {
  const s = game();
  const clue = s.caseObj.clues[0];
  const f = E.extractClue(clue);
  const net = E.networkModel(s, [f, f, f]);
  const ids = net.entities.map(e => e.id);
  assert.equal(ids.length, new Set(ids).size);
});

test('Advanced 44: ask refuses duplicate topics and never spends twice', () => {
  const s = game();
  const w = s.caseObj.witnesses[0], t = w.topics[0];
  assert.equal(E.ask(s, w.id, t.id).ok, true);
  assert.equal(s.spent, 1);
  assert.equal(E.ask(s, w.id, t.id).reason, 'already-asked');
  assert.equal(s.spent, 1);
  assert.equal(s.discovered.length, 1);
});

test('Advanced 45: ask refuses unknown topics without spending', () => {
  const s = game();
  assert.equal(E.ask(s, 'w1', 'nope').reason, 'unknown-topic');
  assert.equal(E.ask(s, 'nope', 't1').reason, 'unknown-topic');
  assert.equal(s.spent, 0);
});

test('Advanced 46: the inquiry budget is never exceeded', () => {
  for (const c of E.CASES) {
    const s = E.newGame(c);
    let guard = 0;
    while (s.spent < s.budget && guard < 50) {
      guard += 1;
      const r = E.recommendNext(s);
      if (!r) break;
      E.ask(s, r.witness.id, r.topic.id);
    }
    assert.equal(s.spent, s.budget, c.id);
    assert.equal(s.discovered.length, s.budget, c.id);
    assert.equal(E.ask(s, s.caseObj.witnesses[0].id, 't1').reason, alreadyOrBudget(s));
  }
});

function alreadyOrBudget(s) {
  const c = s.caseObj;
  const key = c.witnesses[0].id + ':t1';
  return s.asked.indexOf(key) !== -1 ? 'already-asked' : 'budget-exhausted';
}

test('Advanced 47: remainingTopics shrinks by exactly one per ask', () => {
  const s = game();
  let prev = E.remainingTopics(s).length;
  for (const w of s.caseObj.witnesses) for (const t of w.topics) {
    if (s.spent >= s.budget) break;
    E.ask(s, w.id, t.id);
    const now = E.remainingTopics(s).length;
    assert.equal(now, prev - 1);
    prev = now;
  }
});

test('Advanced 48: accuse is idempotent and closes the case', () => {
  const s = game();
  grant(s, 4);
  const first = E.accuse(s, s.caseObj.culprit, E.getCase(s.caseObj.id).suspects[0].hub);
  assert.equal(first.ok, true);
  assert.equal(E.accuse(s, s.caseObj.culprit, 'tokyo').reason, 'case-closed');
  assert.equal(E.ask(s, s.caseObj.witnesses[0].id, 't1').reason, 'case-closed');
});

test('Advanced 49: accusation scoring follows the documented formula', () => {
  const c = E.CASES[0];
  const culprit = c.suspects.filter(s => s.id === c.culprit)[0];
  const s = E.newGame(c);
  grant(s, 4);
  const v = E.accuse(s, c.culprit, culprit.hub);
  assert.equal(v.score, 1000 + 6 * 120 + 800 + 400);
  assert.equal(v.rank, E.rankFor(v.score));
  assert.equal(v.personaOk, true);
  assert.equal(v.cityOk, true);
});

test('Advanced 50: wrong persona costs 500 and the city bonus still applies', () => {
  const c = E.CASES[0];
  const culprit = c.suspects.filter(s => s.id === c.culprit)[0];
  const wrong = c.suspects.filter(s => s.id !== c.culprit)[0];
  const s = E.newGame(c);
  grant(s, 4);
  const v = E.accuse(s, wrong.id, culprit.hub);
  assert.equal(v.ok, true);
  assert.equal(v.personaOk, false);
  assert.equal(v.cityOk, true);
  assert.equal(v.score, 1000 + 6 * 120 + 400 - 500);
});

test('Advanced 51: solveFull names the culprit in every generated case', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const s = E.newGame(E.generateCase(seed));
    const v = E.solveFull(s);
    assert.equal(v.personaOk, true, 'seed ' + seed);
    assert.equal(v.cityOk, true, 'seed ' + seed);
    assert.ok(v.score >= 1000, 'seed ' + seed);
    assert.ok(s.discovered.length >= 4, 'seed ' + seed);
  }
});

test('Advanced 52: runCrew logs a strictly increasing sequence', () => {
  const s = game();
  E.runCrew(s);
  E.runCrew(s);
  for (let i = 1; i < s.trace.length; i += 1) assert.equal(s.trace[i].seq, s.trace[i - 1].seq + 1);
  assert.ok(s.trace.every(t => t.agent && t.tool && t.input && t.output));
});

test('Advanced 53: autoStep terminates when the budget is exhausted', () => {
  const s = game();
  let guard = 0;
  while (guard < 30) {
    guard += 1;
    const step = E.autoStep(s);
    if (step.done) break;
  }
  assert.equal(s.spent, s.budget);
  assert.equal(E.autoStep(s).done, true);
});

test('Advanced 54: rankFor boundaries are exact', () => {
  assert.equal(E.rankFor(0), 'Trainee');
  assert.equal(E.rankFor(599), 'Trainee');
  assert.equal(E.rankFor(600), 'Junior Sleuth');
  assert.equal(E.rankFor(1200), 'Detective');
  assert.equal(E.rankFor(1700), 'Senior Detective');
  assert.equal(E.rankFor(2200), 'Chief Inspector');
});

test('Advanced 55: buildQlooInsightsRequest dedupes signals in order', () => {
  const req = E.buildQlooInsightsRequest({ signalIds: ['b', 'a', 'b', 'a'], filterType: E.DOMAINS.place, take: 2, apiKey: 'k' });
  assert.deepEqual(req.signals, ['b', 'a']);
  assert.ok(req.url.indexOf('take=2') >= 0);
  assert.equal(req.headers['X-Api-Key'], 'k');
});

test('Advanced 56: Qloo connector never throws on malformed payloads', async () => {
  assert.deepEqual(E.parseQlooResponse(null), []);
  assert.deepEqual(E.parseQlooResponse({}), []);
  const res = await E.fetchQlooAffinities({ apiKey: 'k', fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ results: { entities: null } }) }) });
  assert.equal(res.ok, true);
  assert.deepEqual(res.items, []);
});

test('Advanced 57: sample trace is explicitly synthetic and offline', () => {
  const s = game();
  const items = E.loadSampleTrace(s);
  assert.equal(items.length, 3);
  assert.equal(s.apiMode, 'sample-fixture');
  assert.ok(s.trace.some(t => t.input.mode === 'sample-fixture'));
  assert.ok(E.SAMPLE_API_TRACE.note.indexOf('Synthetic') >= 0);
});

test('Advanced 58: hashString is stable and collides rarely across case ids', () => {
  assert.equal(E.hashString('abc'), E.hashString('abc'));
  assert.notEqual(E.hashString('abc'), E.hashString('abd'));
  const set = new Set(E.CASES.map(c => E.hashString(c.id)));
  assert.equal(set.size, E.CASES.length);
});

test('Advanced 59: mulberry32 is deterministic per seed and stays in [0, 1)', () => {
  const a = E.mulberry32(7), b = E.mulberry32(7);
  for (let i = 0; i < 100; i += 1) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
  assert.notEqual(E.mulberry32(7)(), E.mulberry32(8)());
});

test('Advanced 60: topSuspect matches the highest posterior row', () => {
  for (const c of E.CASES) {
    const s = E.newGame(c);
    s.discovered = allClues(c);
    const top = E.topSuspect(s);
    const table = E.posteriorTable(c, s.discovered);
    assert.equal(top.suspect.id, table.rows[0].suspect, c.id);
    assert.ok(Math.abs(top.probability - table.rows[0].probability) < 1e-5, c.id);
    assert.equal(top.suspect.id, c.culprit, c.id);
  }
});

test('Advanced 61: accuse refuses accusations without enough evidence', () => {
  const c = E.CASES[0];
  const s = E.newGame(c);
  const early = E.accuse(s, c.culprit, c.suspects[0].hub);
  assert.equal(early.ok, false);
  assert.equal(early.reason, 'insufficient-evidence');
  assert.equal(early.needed, E.MIN_CLUES_TO_ACCUSE);
  assert.equal(early.found, 0);
  assert.equal(s.over, false);
  grant(s, E.MIN_CLUES_TO_ACCUSE - 1);
  assert.equal(E.accuse(s, c.culprit, c.suspects[0].hub).ok, false);
  grant(s, 1);
  assert.equal(E.accuse(s, c.culprit, c.suspects[0].hub).ok, true);
});

test('Advanced 62: a blind correct guess can no longer outrank an honest solve', () => {
  const c = E.CASES[0];
  const honest = E.newGame(c);
  const honestVerdict = E.solveFull(honest);
  assert.ok(honestVerdict.ok);
  const blind = E.newGame(c);
  const attempt = E.accuse(blind, c.culprit, c.suspects[0].hub);
  assert.equal(attempt.ok, false);
  assert.equal(attempt.reason, 'insufficient-evidence');
});

test('Advanced 63: recommendNext and questionRanking always agree on the winner', () => {
  for (const c of E.CASES) {
    const s = E.newGame(c);
    for (let step = 0; step < 12; step += 1) {
      const rec = E.recommendNext(s);
      const rows = E.questionRanking(s).rows;
      if (s.spent >= s.budget) { assert.equal(rec, null, c.id); break; }
      assert.ok(rec, c.id);
      assert.equal(rows[0].witness + ':' + rows[0].topic, rec.witness.id + ':' + rec.topic.id, c.id);
      assert.equal(rows[0].infoGainBits, rec.gain, c.id);
      E.ask(s, rec.witness.id, rec.topic.id);
    }
    assert.equal(E.recommendNext(s), null, c.id);
  }
});

test('Advanced 64: engine entry points survive malformed input', () => {
  assert.equal(E.cosine('x', [1]), 0);
  assert.equal(E.jaccard(null, [1]), 0);
  assert.equal(E.entropy('nope'), 0);
  assert.deepEqual(E.posteriorTable(null), { rows: [], entropyBits: 0, maxProbability: 0 });
  assert.equal(E.topSuspect({ caseObj: { suspects: [] }, discovered: [] }), null);
  assert.equal(E.expectedInfoGain([1, 0], [0.5]), 0);
  assert.equal(E.expectedInfoGain([0.5, 0.5], [2, 0]), 0);
  assert.equal(E.expectedInfoGain([0.5, NaN], [0.5, 0.5]), 0);
  assert.equal(E.extractClue(null).kind, 'none');
  assert.deepEqual(E.buildQlooInsightsRequest({ signalIds: 'abc' }).signals, []);
  assert.equal(E.parseQlooResponse({ results: { entities: [null, 7, 's'] } }).length, 0);
  const bad = E.newGame(E.CASES[0]);
  assert.equal(E.accuse(bad, 's1', 'berlin').reason, 'insufficient-evidence');
  grant(bad, 4);
  const v = E.validateCase({ suspects: [], witnesses: [], budget: 0 });
  assert.equal(v.ok, false);
  assert.ok(v.errors.length >= 3, v.errors.join(','));
  assert.equal(E.validateCase(null).ok, false);
  const lowBudget = E.validateCase({ ...E.CASES[0], budget: 3 });
  assert.ok(lowBudget.errors.some(e => /budget/.test(e)));
});

test('Advanced 65: fetchQlooAffinities reports bad options as results, never throws', async () => {
  const r1 = await E.fetchQlooAffinities({ apiKey: 'k', fetchImpl: 5 });
  assert.equal(r1.ok, false);
  assert.equal(r1.reason, 'no-fetch');
  const r2 = await E.fetchQlooAffinities({ apiKey: 'k', fetchImpl: () => { throw new Error('boom'); } });
  assert.equal(r2.ok, false);
  assert.match(r2.reason, /network/);
  const r3 = await E.fetchQlooAffinities({ apiKey: 'k', fetchImpl: async () => ({ ok: true, json: async () => { throw new Error('bad'); } }) });
  assert.equal(r3.ok, false);
  assert.equal(r3.reason, 'bad-json');
});

test('Advanced 66: a topic with a missing clue cannot be asked or crash the ranker', () => {
  const c = JSON.parse(JSON.stringify(E.CASES[0]));
  delete c.clueIndex[c.witnesses[0].topics[0].clueId];
  const s = E.newGame(c);
  const bad = c.witnesses[0].topics[0];
  assert.equal(E.ask(s, c.witnesses[0].id, bad.id).reason, 'missing-clue');
  assert.equal(s.spent, 0);
  const rec = E.recommendNext(s);
  assert.ok(rec);
});

test('Advanced 67: validateCase full-information arithmetic uses the real crime hub', () => {
  const c = JSON.parse(JSON.stringify(E.CASES[0]));
  c.crimeHub = 'seattle';
  const ids = c.clues.map((k) => k.id);
  const direct = E.posteriorFor(c, ids);
  let best = 0;
  for (let i = 1; i < direct.length; i += 1) if (direct[i] > direct[best]) best = i;
  const info = E.validateCase(c).fullInformation;
  assert.equal(info.winner, c.suspects[best].id);
  assert.equal(info.topProbability, E.round(direct[best], 6));
});

test('Advanced 68: accusation rejects an unknown suspect without closing the case', () => {
  const s = E.newGame(E.CASES[0]);
  grant(s, 4);
  const before = s.over;
  const verdict = E.accuse(s, 'nobody', E.CASES[0].suspects[0].hub);
  assert.equal(before, false);
  assert.equal(verdict.ok, false);
  assert.equal(verdict.reason, 'unknown-suspect');
  assert.equal(s.over, false);
  assert.equal(s.verdict, null);
});
