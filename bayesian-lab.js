'use strict';

/*
 * QlooQuest Bayesian Information-Gain & Interrogation-Policy Lab.
 * A zero-dependency UMD module (Node require or window.QlooQuestBayesLab) that
 * drives the real QlooQuest engine: a 4-policy interrogation comparator across
 * the six handwritten cases plus seeded generated cases, Shannon-entropy
 * trajectories, a cross-domain affinity contribution breakdown, a pure-JS
 * FIPS 180-4 SHA-256 audited brief exporter, a strict #qq= bookmark codec and
 * an in-page deterministic self-test runner. Every entity and case is
 * synthetic; the lab never makes a network request.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QlooQuestBayesLab = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {

  /* ---------- Lab catalogs ---------- */

  var BRIEF_FORMAT = 'QLOOQUEST_DEDUCTION_BRIEF_V1';
  var BRIEF_DISCLOSURE = 'Deterministic local Bayesian analysis of the QlooQuest taste graph. All 50 entities, suspects, witnesses and clue text are invented synthetic fixtures; the lab performs no network request and no live Qloo call.';
  var BOOKMARK_PREFIX = 'qq=';
  var BOOKMARK_VERSION = 1;
  var MAX_INQUIRY_STEP = 6;
  var MIN_SEED = 1;
  var MAX_SEED = 999999;
  var LOCK_THRESHOLD = 0.9;
  var B64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var B64URL_RE = /^[A-Za-z0-9_-]+$/;
  var B64URL_CUT_RE = /[^A-Za-z0-9_-]/;
  var BLOCKED_STATE_KEYS = ['__proto__', 'prototype', 'constructor'];

  var LAB_VIEWS = Object.freeze([
    { id: 'matrix', label: 'Policy Matrix' },
    { id: 'charts', label: 'Entropy and Posterior' },
    { id: 'audit', label: 'Audit and Self-Tests' }
  ]);
  var LAB_VIEW_IDS = Object.freeze(LAB_VIEWS.map(function (v) { return v.id; }));

  var POLICIES = Object.freeze([
    { id: 'max-info-gain', label: 'Max Information Gain', detail: 'Asks the question with the highest expected entropy reduction each step, the same greedy rule the crew uses.' },
    { id: 'sequential-order', label: 'Sequential Order', detail: 'Walks the witness deck in order, first topic to last.' },
    { id: 'alibi-first', label: 'Alibi First', detail: 'Asks every alibi-clearing question before any taste clue.' },
    { id: 'random-seeded', label: 'Seeded Random', detail: 'Picks uniformly among the remaining topics with a deterministic mulberry32 stream.' }
  ]);
  var POLICY_IDS = Object.freeze(POLICIES.map(function (p) { return p.id; }));

  function getPolicyById(id) {
    for (var i = 0; i < POLICIES.length; i += 1) if (POLICIES[i].id === id) return POLICIES[i];
    return null;
  }

  function getLabViewById(id) {
    for (var i = 0; i < LAB_VIEWS.length; i += 1) if (LAB_VIEWS[i].id === id) return LAB_VIEWS[i];
    return null;
  }

  function clampStep(n) {
    if (!Number.isSafeInteger(n)) return 0;
    return Math.max(0, Math.min(MAX_INQUIRY_STEP, n));
  }

  /* ---------- Case resolution ---------- */

  function isPlainObject(x) {
    return !!x && typeof x === 'object' && !Array.isArray(x);
  }

  function isGenCaseId(id) {
    return typeof id === 'string' && /^gen-\d{1,6}$/.test(id);
  }

  function seedFromGenId(id) {
    var n = parseInt(String(id).slice(4), 10);
    return Number.isSafeInteger(n) && n >= MIN_SEED && n <= MAX_SEED ? n : null;
  }

  // Accepts a case id string ('last-train-cipher' or 'gen-21'), a case object,
  // or { id: 'gen-21', seed: 21 }. Returns the built case object or null.
  function resolveCase(engine, ref) {
    if (!engine) return null;
    if (ref && typeof ref === 'object' && !Array.isArray(ref)) {
      if (Array.isArray(ref.suspects) && Array.isArray(ref.clues)) return ref;
      if (typeof ref.seed === 'number' && Number.isSafeInteger(ref.seed)) {
        try { return engine.generateCase(ref.seed); } catch (e) { return null; }
      }
      if (typeof ref.id === 'string') return resolveCase(engine, ref.id);
      return null;
    }
    if (typeof ref !== 'string' || !ref) return null;
    if (isGenCaseId(ref)) {
      var seed = seedFromGenId(ref);
      if (seed === null) return null;
      try { return engine.generateCase(seed); } catch (e) { return null; }
    }
    var c = null;
    try { c = engine.getCase(ref); } catch (e) { c = null; }
    return c;
  }

  /* ---------- Interrogation policies ---------- */

  // The full deterministic ask order a policy would take through a case's deck.
  // The lab treats the clue catalog as inspectable: alibi-first orders by the
  // extracted clue kind, the same facts the crew's extractor would produce.
  function policyOrder(engine, caseObj, policyId, seed) {
    if (!engine || !caseObj || !Array.isArray(caseObj.witnesses)) return [];
    var deck = [];
    caseObj.witnesses.forEach(function (w) {
      (Array.isArray(w.topics) ? w.topics : []).forEach(function (t) {
        deck.push({ witness: w, topic: t });
      });
    });
    if (policyId === 'sequential-order') return deck;
    if (policyId === 'alibi-first') {
      var alibi = [];
      var rest = [];
      deck.forEach(function (d) {
        var clue = caseObj.clueIndex ? caseObj.clueIndex[d.topic.clueId] : null;
        var kind = null;
        if (clue) {
          try { kind = engine.extractClue(clue).kind; } catch (e) { kind = null; }
        }
        (kind === 'alibi' ? alibi : rest).push(d);
      });
      return alibi.concat(rest);
    }
    if (policyId === 'random-seeded') {
      var s = Number.isSafeInteger(seed) ? seed >>> 0 : engine.hashString(caseObj.id);
      var rng = engine.mulberry32(s);
      var pool = deck.slice();
      var out = [];
      while (pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
      return out;
    }
    return deck;
  }

  /* ---------- Policy experiment runner ---------- */

  function clearedSuspects(engine, caseObj, discovered) {
    var foundAlibi = {};
    (discovered || []).forEach(function (cid) {
      var clue = caseObj.clueIndex ? caseObj.clueIndex[cid] : null;
      if (!clue) return;
      var f;
      try { f = engine.extractClue(clue); } catch (e) { f = null; }
      if (f && f.kind === 'alibi' && f.alibiFor) foundAlibi[f.alibiFor] = true;
    });
    return caseObj.suspects.filter(function (s) {
      return !!(s.alibi && foundAlibi[s.id] && s.alibi.hub !== caseObj.crimeHub);
    }).map(function (s) { return s.id; });
  }

  function emptyRun(caseRef, policyId, reason) {
    return {
      ok: false,
      reason: reason || 'INVALID_CASE',
      caseId: caseRef ? String(caseRef) : null,
      policyId: policyId || null,
      steps: [],
      lockStep: null,
      inquiriesToLock: null,
      accusation: null,
      finalEntropyBits: null,
      entropyCollapsedBits: null
    };
  }

  // Drives a fresh game through the real engine under one policy for the full
  // inquiry budget, recording the exact posterior, its sum, the entropy and the
  // culprit's probability after every inquiry (step 0 is the uniform prior).
  function runPolicyExperiment(engine, caseRef, policyId, opts) {
    if (!engine) return emptyRun(caseRef, policyId, 'ENGINE_REQUIRED');
    var policy = getPolicyById(policyId);
    if (!policy) return emptyRun(caseRef, policyId, 'UNKNOWN_POLICY');
    var caseObj = resolveCase(engine, caseRef);
    if (!caseObj || !Array.isArray(caseObj.suspects) || !caseObj.suspects.length) {
      return emptyRun(caseRef, policyId, 'INVALID_CASE');
    }
    var validation = null;
    try { validation = engine.validateCase(caseObj); } catch (e) { validation = null; }
    if (!validation || validation.ok !== true) {
      return emptyRun(caseRef, policyId, 'INVALID_CASE');
    }
    var o = isPlainObject(opts) ? opts : {};
    var seed = Number.isSafeInteger(o.seed) ? o.seed >>> 0 : engine.hashString(caseObj.id);
    var budget = Math.max(0, Math.min(MAX_INQUIRY_STEP, caseObj.budget || 0));
    var state;
    try {
      state = engine.newGame(caseObj);
    } catch (e) {
      return emptyRun(caseRef, policyId, 'STATE_ERROR');
    }
    var order = policyOrder(engine, caseObj, policyId, seed);
    var deckPos = 0;
    var culpritIdx = -1;
    for (var ci = 0; ci < caseObj.suspects.length; ci += 1) {
      if (caseObj.suspects[ci].id === caseObj.culprit) culpritIdx = ci;
    }
    var steps = [];
    var lockStep = null;

    function recordStep(k, action) {
      var post = engine.posterior(state);
      var sum = 0;
      var allOk = post.length === caseObj.suspects.length;
      var best = 0;
      for (var i = 0; i < post.length; i += 1) {
        if (!Number.isFinite(post[i]) || post[i] < 0) allOk = false;
        sum += post[i];
        if (post[i] > post[best]) best = i;
      }
      var residual = Math.abs(sum - 1);
      var h = engine.entropy(post);
      var culpritP = culpritIdx >= 0 ? post[culpritIdx] : 0;
      steps.push({
        step: k,
        action: action,
        posterior: post.map(function (x) { return engine.round(x, 9); }),
        posteriorSum: engine.round(sum, 12),
        posteriorResidual: residual,
        normalized: residual <= 1e-9 && allOk,
        entropyBits: engine.round(h, 9),
        culpritId: caseObj.culprit,
        culpritProbability: engine.round(culpritP, 9),
        topSuspectId: caseObj.suspects[best] ? caseObj.suspects[best].id : null,
        topProbability: engine.round(post[best], 9),
        cleared: clearedSuspects(engine, caseObj, state.discovered)
      });
      if (lockStep === null && culpritP >= LOCK_THRESHOLD) lockStep = k;
    }

    recordStep(0, null);
    var spent = 0;
    while (spent < budget) {
      var pick = null;
      var gain = null;
      if (policyId === 'max-info-gain') {
        var rec = engine.recommendNext(state);
        if (!rec) break;
        pick = rec;
        gain = rec.gain;
      } else {
        while (deckPos < order.length) {
          var cand = order[deckPos];
          deckPos += 1;
          var key = cand.witness.id + ':' + cand.topic.id;
          if (state.asked.indexOf(key) === -1) {
            var clue = caseObj.clueIndex[cand.topic.clueId];
            var vec = engine.clueVector(caseObj, clue);
            gain = engine.round(engine.expectedInfoGain(engine.posterior(state), vec), 6);
            pick = { witness: cand.witness, topic: cand.topic, gain: gain };
            break;
          }
        }
        if (!pick) break;
      }
      var res = engine.ask(state, pick.witness.id, pick.topic.id);
      if (!res.ok) break;
      spent += 1;
      recordStep(spent, {
        witness: pick.witness.id,
        witnessName: pick.witness.name,
        topic: pick.topic.id,
        question: pick.topic.question,
        clueId: pick.topic.clueId,
        infoGainBits: gain
      });
    }

    var last = steps[steps.length - 1];
    var accusation = { attempted: false, ok: false, personaOk: null, cityOk: null, score: null, reason: null };
    var topId = last.topSuspectId;
    var topHub = null;
    for (var si = 0; si < caseObj.suspects.length; si += 1) {
      if (caseObj.suspects[si].id === topId) topHub = caseObj.suspects[si].hub;
    }
    if (topId && topHub) {
      accusation.attempted = true;
      var v = engine.accuse(state, topId, topHub);
      accusation.ok = v.ok === true;
      accusation.reason = v.ok ? null : (v.reason || 'refused');
      if (v.ok) {
        accusation.personaOk = v.personaOk === true;
        accusation.cityOk = v.cityOk === true;
        accusation.score = v.score;
      }
    }

    return {
      ok: true,
      caseId: caseObj.id,
      caseTitle: caseObj.title,
      generated: !!caseObj.generated,
      policyId: policyId,
      policyLabel: policy.label,
      seed: seed,
      budget: budget,
      steps: steps,
      lockStep: lockStep,
      inquiriesToLock: lockStep,
      lockedBy90: lockStep !== null,
      accusation: accusation,
      finalEntropyBits: last.entropyBits,
      finalCulpritProbability: last.culpritProbability,
      entropyCollapsedBits: engine.round(steps[0].entropyBits - last.entropyBits, 9),
      normalizationOk: steps.every(function (s) { return s.normalized; })
    };
  }

  /* ---------- 4-policy comparator ---------- */

  function policyRow(engine, caseObj, policyId, opts) {
    var run = runPolicyExperiment(engine, caseObj, policyId, opts);
    if (!run.ok) {
      return { policyId: policyId, label: (getPolicyById(policyId) || {}).label || policyId, ok: false, run: run };
    }
    var acc = run.accusation;
    return {
      policyId: policyId,
      label: run.policyLabel,
      ok: true,
      lockStep: run.lockStep,
      inquiriesToLock: run.inquiriesToLock,
      lockedBy90: run.lockedBy90,
      finalEntropyBits: run.finalEntropyBits,
      entropyCollapsedBits: run.entropyCollapsedBits,
      culpritProbability: run.finalCulpritProbability,
      accusationAttempted: acc.attempted,
      personaOk: acc.personaOk,
      cityOk: acc.cityOk,
      score: acc.score,
      accusationReason: acc.reason,
      normalizationOk: run.normalizationOk,
      run: run
    };
  }

  function compareInterrogationPolicies(engine, caseRef, opts) {
    if (!engine) throw new Error('compareInterrogationPolicies requires the QlooQuest engine');
    var caseObj = resolveCase(engine, caseRef);
    if (!caseObj) {
      return { ok: false, reason: 'INVALID_CASE', caseId: typeof caseRef === 'string' ? caseRef : null, rows: [] };
    }
    var rows = POLICIES.map(function (p) { return policyRow(engine, caseObj, p.id, opts); });
    return {
      ok: rows.every(function (r) { return r.ok; }),
      caseId: caseObj.id,
      caseTitle: caseObj.title,
      generated: !!caseObj.generated,
      culprit: caseObj.culprit,
      budget: Math.min(MAX_INQUIRY_STEP, caseObj.budget || 0),
      rows: rows
    };
  }

  // The full 4-policy x N-case matrix. opts.extraCases lets the UI add the
  // currently loaded generated case as one more row.
  function compareCaseMatrix(engine, opts) {
    if (!engine) throw new Error('compareCaseMatrix requires the QlooQuest engine');
    var o = isPlainObject(opts) ? opts : {};
    var refs = engine.CASES.map(function (c) { return c.id; });
    var extra = [];
    if (Array.isArray(o.extraCases)) {
      o.extraCases.forEach(function (r) {
        var c = resolveCase(engine, r);
        if (c && refs.indexOf(c.id) === -1) { refs.push(c.id); extra.push(c); }
      });
    }
    var cases = refs.map(function (ref) {
      var caseObj = extra.filter(function (c) { return c.id === ref; })[0] || engine.getCase(ref) || resolveCase(engine, ref);
      var cmp = compareInterrogationPolicies(engine, caseObj, o);
      return {
        caseId: caseObj.id,
        title: caseObj.title,
        generated: !!caseObj.generated,
        culprit: caseObj.culprit,
        rows: cmp.rows.map(function (r) {
          return {
            policyId: r.policyId,
            lockStep: r.lockStep,
            lockedBy90: r.lockedBy90,
            personaOk: r.personaOk,
            cityOk: r.cityOk,
            score: r.score,
            finalEntropyBits: r.finalEntropyBits,
            culpritProbability: r.culpritProbability,
            normalizationOk: r.normalizationOk
          };
        }),
        compare: cmp
      };
    });
    return { ok: true, policies: POLICY_IDS, cases: cases };
  }

  // Entropy and posterior trajectories for the four policies on one case.
  function trajectorySeries(engine, caseRef, opts) {
    if (!engine) throw new Error('trajectorySeries requires the QlooQuest engine');
    var cmp = compareInterrogationPolicies(engine, caseRef, opts);
    if (!cmp.ok) return { ok: false, reason: cmp.reason || 'INVALID_CASE', caseId: cmp.caseId, steps: [], series: {} };
    var stepCount = cmp.budget + 1;
    var series = {};
    cmp.rows.forEach(function (r) {
      series[r.policyId] = r.run.steps.map(function (s) {
        return {
          step: s.step,
          entropyBits: s.entropyBits,
          culpritProbability: s.culpritProbability,
          topSuspectId: s.topSuspectId,
          topProbability: s.topProbability,
          normalized: s.normalized,
          cleared: s.cleared
        };
      });
    });
    return {
      ok: true,
      caseId: cmp.caseId,
      caseTitle: cmp.caseTitle,
      steps: Array.apply(null, Array(stepCount)).map(function (_, i) { return i; }),
      series: series,
      compare: cmp
    };
  }

  /* ---------- Cross-domain affinity contribution breakdown ---------- */

  // How the top suspect's profile aligns with the discovered clue entities,
  // per domain: entity count, mean affinity and the normalized share of the
  // total affinity mass (contributions sum to exactly 1, or all zero).
  function domainBreakdown(engine, caseObj, clueIds, suspectId) {
    if (!engine) throw new Error('domainBreakdown requires the QlooQuest engine');
    var out = engine.DOMAIN_KEYS.map(function (d) {
      return { domain: d, entityCount: 0, meanAffinity: 0, affinityMass: 0, contribution: 0 };
    });
    if (!caseObj || !Array.isArray(caseObj.suspects)) return out;
    var suspect = null;
    caseObj.suspects.forEach(function (s) { if (s.id === suspectId) suspect = s; });
    if (!suspect) return out;
    var prof = engine.profileOf(suspect.likes);
    var seen = {};
    var entityIds = [];
    (Array.isArray(clueIds) ? clueIds : []).forEach(function (cid) {
      var clue = caseObj.clueIndex ? caseObj.clueIndex[cid] : null;
      if (!clue) return;
      var f;
      try { f = clue._facts || engine.extractClue(clue); } catch (e) { f = null; }
      if (!f) return;
      f.entities.forEach(function (id) {
        if (!seen[id] && engine.entityById(id)) { seen[id] = true; entityIds.push(id); }
      });
    });
    var total = 0;
    entityIds.forEach(function (id) {
      var e = engine.entityById(id);
      var a = engine.affinity(prof, e);
      var row = out[engine.DOMAIN_KEYS.indexOf(e.domain)];
      row.entityCount += 1;
      row.affinityMass += a;
      total += a;
    });
    out.forEach(function (row) {
      row.affinityMass = engine.round(row.affinityMass, 9);
      row.meanAffinity = row.entityCount ? engine.round(row.affinityMass / row.entityCount, 9) : 0;
      row.contribution = total > 0 ? engine.round(row.affinityMass / total, 9) : 0;
    });
    return out;
  }

  /* ---------- Pure-JS FIPS 180-4 SHA-256 ---------- */

  var SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function utf8EncodeBytes(str) {
    var s = String(str);
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length &&
        s.charCodeAt(i + 1) >= 0xdc00 && s.charCodeAt(i + 1) < 0xe000) {
        var c2 = s.charCodeAt(++i);
        var cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else if (c >= 0xd800 && c < 0xe000) {
        out.push(0xef, 0xbf, 0xbd);
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function sha256Bytes(bytes) {
    var len = bytes.length;
    var bitLenLo = (len << 3) >>> 0;
    var bitLenHi = Math.floor(len / 0x20000000) >>> 0;
    var padded = Math.ceil((len + 9) / 64) * 64;
    var msg = new Array(padded);
    var i;
    for (i = 0; i < padded; i += 1) msg[i] = 0;
    for (i = 0; i < len; i += 1) msg[i] = bytes[i] & 0xff;
    msg[len] = 0x80;
    msg[padded - 8] = (bitLenHi >>> 24) & 0xff;
    msg[padded - 7] = (bitLenHi >>> 16) & 0xff;
    msg[padded - 6] = (bitLenHi >>> 8) & 0xff;
    msg[padded - 5] = bitLenHi & 0xff;
    msg[padded - 4] = (bitLenLo >>> 24) & 0xff;
    msg[padded - 3] = (bitLenLo >>> 16) & 0xff;
    msg[padded - 2] = (bitLenLo >>> 8) & 0xff;
    msg[padded - 1] = bitLenLo & 0xff;

    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var w = new Array(64);
    var rotr = function (x, n) { return ((x >>> n) | (x << (32 - n))) >>> 0; };

    for (var off = 0; off < padded; off += 64) {
      var t;
      for (t = 0; t < 16; t += 1) {
        w[t] = ((msg[off + t * 4] << 24) | (msg[off + t * 4 + 1] << 16) |
          (msg[off + t * 4 + 2] << 8) | msg[off + t * 4 + 3]) >>> 0;
      }
      for (t = 16; t < 64; t += 1) {
        var s0 = (rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3)) >>> 0;
        var s1 = (rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10)) >>> 0;
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (t = 0; t < 64; t += 1) {
        var S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
        var ch = ((e & f) ^ ((~e >>> 0) & g)) >>> 0;
        var t1 = (hh + S1 + ch + SHA256_K[t] + w[t]) >>> 0;
        var S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
        var maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        var t2 = (S0 + maj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0;
      h[3] = (h[3] + d) >>> 0; h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0;
      h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
    }
    return h;
  }

  function sha256Hex(str) {
    var words = sha256Bytes(utf8EncodeBytes(str));
    var out = '';
    for (var i = 0; i < 8; i += 1) {
      var hex = words[i].toString(16);
      while (hex.length < 8) hex = '0' + hex;
      out += hex;
    }
    return out;
  }

  /* ---------- Canonical JSON, digest, audited brief ---------- */

  var CANONICAL_MAX_DEPTH = 80;

  function canonicalize(value, seen, depth) {
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value === 'string') return value;
    if (typeof value === 'object') {
      var level = depth || 0;
      if (level >= CANONICAL_MAX_DEPTH) throw new TypeError('canonicalize depth limit exceeded');
      var visited = seen || new Set();
      if (visited.has(value)) throw new TypeError('canonicalize cyclic structure');
      visited.add(value);
      var out;
      if (Array.isArray(value)) {
        out = value.map(function (v) { return canonicalize(v, visited, level + 1); });
      } else {
        out = Object.create(null);
        var keys = Object.keys(value).sort();
        for (var i = 0; i < keys.length; i += 1) {
          var k = keys[i];
          if (!Object.prototype.hasOwnProperty.call(value, k)) continue;
          var v = value[k];
          if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
          out[k] = canonicalize(v, visited, level + 1);
        }
      }
      visited.delete(value);
      return out;
    }
    return null;
  }

  function canonicalJson(value) {
    return JSON.stringify(canonicalize(value));
  }

  function deepFreeze(value) {
    if (value && typeof value === 'object') {
      var keys = Object.keys(value);
      for (var i = 0; i < keys.length; i += 1) {
        if (Object.prototype.hasOwnProperty.call(value, keys[i])) deepFreeze(value[keys[i]]);
      }
      return Object.freeze(value);
    }
    return value;
  }

  function stripDigest(brief) {
    var out = Object.create(null);
    var keys = Object.keys(brief);
    for (var i = 0; i < keys.length; i += 1) {
      if (keys[i] !== 'auditDigest' && Object.prototype.hasOwnProperty.call(brief, keys[i])) {
        out[keys[i]] = brief[keys[i]];
      }
    }
    return out;
  }

  function digestOfPayload(payloadSansDigest) {
    return sha256Hex(BRIEF_FORMAT + '|' + canonicalJson(payloadSansDigest));
  }

  function snapshotPolicyRows(compare) {
    var rows = (compare && Array.isArray(compare.rows)) ? compare.rows : [];
    return rows.map(function (r) {
      return {
        policyId: typeof r.policyId === 'string' ? r.policyId : 'unknown',
        label: typeof r.label === 'string' ? r.label : 'unknown',
        lockStep: Number.isSafeInteger(r.lockStep) ? r.lockStep : null,
        lockedBy90: r.lockedBy90 === true,
        finalEntropyBits: Number.isFinite(r.finalEntropyBits) ? r.finalEntropyBits : null,
        entropyCollapsedBits: Number.isFinite(r.entropyCollapsedBits) ? r.entropyCollapsedBits : null,
        culpritProbability: Number.isFinite(r.culpritProbability) ? r.culpritProbability : null,
        personaOk: r.personaOk === true,
        cityOk: r.cityOk === true,
        score: Number.isSafeInteger(r.score) ? r.score : null,
        normalizationOk: r.normalizationOk === true
      };
    });
  }

  // One canonical digest-stamped payload per state key: the on-page fingerprint,
  // JSON export, CSV provenance header and Markdown footer all reuse it.
  function buildAuditPayload(engine, snapshot) {
    var snap = isPlainObject(snapshot) ? snapshot : {};
    var caseObj = resolveCase(engine, snap.caseRef || snap.caseId);
    if (!caseObj && typeof snap.caseId === 'string') caseObj = engine.getCase(snap.caseId);
    if (!caseObj) caseObj = engine.CASES[0];
    var compare = isPlainObject(snap.compare) ? snap.compare : null;
    var matrix = isPlainObject(snap.matrix) ? snap.matrix : null;
    var trajectory = isPlainObject(snap.trajectory) ? snap.trajectory : null;
    var domains = Array.isArray(snap.domainBreakdown) ? snap.domainBreakdown : null;

    var matrixCases = (matrix && Array.isArray(matrix.cases) ? matrix.cases : []).map(function (mc) {
      var per = {};
      (Array.isArray(mc.rows) ? mc.rows : []).forEach(function (r) {
        per[r.policyId] = {
          lockStep: Number.isSafeInteger(r.lockStep) ? r.lockStep : null,
          personaOk: r.personaOk === true,
          culpritProbability: Number.isFinite(r.culpritProbability) ? r.culpritProbability : null
        };
      });
      return { caseId: String(mc.caseId), title: String(mc.title || ''), generated: mc.generated === true, policies: per };
    });

    var trajectorySummary = null;
    if (trajectory && trajectory.series && isPlainObject(trajectory.series)) {
      var sers = {};
      POLICY_IDS.forEach(function (pid) {
        var pts = Array.isArray(trajectory.series[pid]) ? trajectory.series[pid] : [];
        sers[pid] = {
          entropyBits: pts.map(function (p) { return Number.isFinite(p.entropyBits) ? p.entropyBits : null; }),
          culpritProbability: pts.map(function (p) { return Number.isFinite(p.culpritProbability) ? p.culpritProbability : null; })
        };
      });
      trajectorySummary = { caseId: trajectory.caseId, steps: trajectory.steps || [], series: sers };
    }

    var domainRows = (domains || []).map(function (d) {
      return {
        domain: typeof d.domain === 'string' ? d.domain : 'unknown',
        entityCount: Number.isSafeInteger(d.entityCount) ? d.entityCount : 0,
        meanAffinity: Number.isFinite(d.meanAffinity) ? d.meanAffinity : 0,
        contribution: Number.isFinite(d.contribution) ? d.contribution : 0
      };
    });

    return {
      format: BRIEF_FORMAT,
      caseId: caseObj.id,
      caseTitle: caseObj.title,
      generated: !!caseObj.generated,
      generatedSeed: caseObj.generated ? seedFromGenId(caseObj.id) : null,
      activePolicy: getPolicyById(snap.activePolicy) ? snap.activePolicy : 'max-info-gain',
      focusedStep: clampStep(snap.focusedStep),
      labView: getLabViewById(snap.labView) ? snap.labView : 'matrix',
      lockThreshold: LOCK_THRESHOLD,
      policies: snapshotPolicyRows(compare),
      matrix: matrixCases,
      trajectory: trajectorySummary,
      domainBreakdown: domainRows,
      disclosure: BRIEF_DISCLOSURE
    };
  }

  function verifyAuditBrief(brief) {
    if (!brief || typeof brief !== 'object' || Array.isArray(brief)) {
      return { ok: false, reason: 'MALFORMED_BRIEF', expectedDigest: null, actualDigest: null };
    }
    if (typeof brief.auditDigest !== 'string' || !/^[0-9a-f]{64}$/.test(brief.auditDigest)) {
      return {
        ok: false,
        reason: 'MISSING_DIGEST',
        expectedDigest: null,
        actualDigest: typeof brief.auditDigest === 'string' ? brief.auditDigest : null
      };
    }
    var expected = null;
    try {
      expected = digestOfPayload(stripDigest(brief));
    } catch (e) {
      return { ok: false, reason: 'PAYLOAD_UNSAFE', expectedDigest: null, actualDigest: brief.auditDigest };
    }
    return {
      ok: expected === brief.auditDigest,
      reason: expected === brief.auditDigest ? 'OK' : 'DIGEST_MISMATCH',
      expectedDigest: expected,
      actualDigest: brief.auditDigest
    };
  }

  function tamperAuditBrief(brief) {
    if (!brief || typeof brief !== 'object' || Array.isArray(brief)) return brief;
    var clone;
    try {
      clone = JSON.parse(JSON.stringify(brief));
    } catch (e) {
      return brief;
    }
    if (!clone || typeof clone !== 'object' || Array.isArray(clone)) return brief;
    if (Array.isArray(clone.policies) && clone.policies.length > 0 &&
      clone.policies[0] && typeof clone.policies[0] === 'object' &&
      Number.isFinite(clone.policies[0].culpritProbability)) {
      clone.policies[0].culpritProbability += 0.0001;
    } else {
      clone.caseTitle = String(clone.caseTitle || '') + ' ';
    }
    return clone;
  }

  /* ---------- Formula-safe CSV + export formats ---------- */

  function csvEscapeCell(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
    var s = String(value);
    var lead = (s.match(/^[\s\p{Cc}\p{Cf}\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufe00-\ufe0f\ufeff]*/u) || [''])[0];
    var rest = s.slice(lead.length);
    var formulaStart = lead.length > 0 || /^[=+\-@]/.test(rest);
    var needsQuote = /[",\n\r]/.test(s);
    if (formulaStart) s = "'" + s;
    if (needsQuote) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportJsonBrief(stamped) {
    if (!stamped || typeof stamped !== 'object') return 'null';
    return JSON.stringify(stamped, null, 2);
  }

  function exportCsvBrief(stamped) {
    if (!stamped || typeof stamped !== 'object') return '';
    var lines = [];
    lines.push('# qlooquest audited deduction brief');
    lines.push('# format ' + stamped.format);
    lines.push('# sha256 ' + stamped.auditDigest);
    lines.push('# case ' + stamped.caseId + ' policy ' + stamped.activePolicy + ' step ' + stamped.focusedStep);
    lines.push('# ' + stamped.disclosure);
    lines.push('policy_id,label,lock_step,locked_by_90,final_entropy_bits,entropy_collapsed_bits,culprit_probability,accusation_persona_ok,accusation_city_ok,score,normalization_ok');
    (stamped.policies || []).forEach(function (r) {
      lines.push([
        r.policyId,
        r.label,
        r.lockStep === null ? 'none' : r.lockStep,
        r.lockedBy90,
        r.finalEntropyBits,
        r.entropyCollapsedBits,
        r.culpritProbability,
        r.personaOk,
        r.cityOk,
        r.score === null ? 'n/a' : r.score,
        r.normalizationOk
      ].map(csvEscapeCell).join(','));
    });
    return lines.join('\n') + '\n';
  }

  function exportMarkdownBrief(stamped) {
    if (!stamped || typeof stamped !== 'object' || Array.isArray(stamped)) return '';
    var lines = [];
    lines.push('# QlooQuest Audited Deduction Brief');
    lines.push('');
    lines.push('Case: ' + String(stamped.caseTitle || 'n/a') + ' (' + String(stamped.caseId || 'n/a') + ')' +
      (stamped.generated ? ', generated seed ' + String(stamped.generatedSeed) : ''));
    lines.push('Active policy: ' + String(stamped.activePolicy || 'n/a') +
      '. Focused step: ' + String(stamped.focusedStep) +
      '. Lab view: ' + String(stamped.labView || 'n/a') + '.');
    lines.push('');
    lines.push('| Policy | Lock step | Final entropy | Culprit P | Persona | City | Score |');
    lines.push('| --- | --- | --- | --- | --- | --- | --- |');
    (Array.isArray(stamped.policies) ? stamped.policies : []).forEach(function (r) {
      lines.push('| ' + r.policyId + ' | ' + (r.lockStep === null ? 'never' : 'step ' + r.lockStep) +
        ' | ' + (r.finalEntropyBits === null ? 'n/a' : r.finalEntropyBits + ' bits') +
        ' | ' + (r.culpritProbability === null ? 'n/a' : r.culpritProbability) +
        ' | ' + (r.personaOk ? 'right' : 'wrong') +
        ' | ' + (r.cityOk ? 'right' : 'wrong') +
        ' | ' + (r.score === null ? 'n/a' : r.score) + ' |');
    });
    if (Array.isArray(stamped.matrix) && stamped.matrix.length) {
      lines.push('');
      lines.push('| Case | ' + POLICIES.map(function (p) { return p.label; }).join(' | ') + ' |');
      lines.push('| --- | --- | --- | --- | --- |');
      stamped.matrix.forEach(function (mc) {
        var cells = POLICY_IDS.map(function (pid) {
          var c = mc.policies ? mc.policies[pid] : null;
          if (!c) return 'n/a';
          var lock = c.lockStep === null ? 'no lock' : 'lock ' + c.lockStep;
          return lock + ', ' + (c.personaOk ? 'right' : 'wrong');
        });
        lines.push('| ' + mc.title + ' | ' + cells.join(' | ') + ' |');
      });
    }
    if (Array.isArray(stamped.domainBreakdown) && stamped.domainBreakdown.length) {
      lines.push('');
      lines.push('| Domain | Clue entities | Mean affinity | Share |');
      lines.push('| --- | --- | --- | --- |');
      stamped.domainBreakdown.forEach(function (d) {
        lines.push('| ' + d.domain + ' | ' + d.entityCount + ' | ' + d.meanAffinity + ' | ' + d.contribution + ' |');
      });
    }
    lines.push('');
    lines.push(String(stamped.disclosure || ''));
    lines.push('');
    lines.push('sha256: ' + stamped.auditDigest);
    lines.push('');
    return lines.join('\n');
  }

  /* ---------- Strict #qq= bookmark codec ---------- */

  function utf8DecodeStrict(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      if (b < 0x80) {
        s += String.fromCharCode(b);
        continue;
      }
      var cp;
      var need;
      if ((b & 0xe0) === 0xc0) { cp = b & 0x1f; need = 1; }
      else if ((b & 0xf0) === 0xe0) { cp = b & 0x0f; need = 2; }
      else if ((b & 0xf8) === 0xf0) { cp = b & 0x07; need = 3; }
      else return null;
      if (i + need >= bytes.length) return null;
      for (var j = 1; j <= need; j += 1) {
        var cb = bytes[i + j];
        if ((cb & 0xc0) !== 0x80) return null;
        cp = (cp << 6) | (cb & 0x3f);
      }
      i += need;
      if ((need === 1 && cp < 0x80) || (need === 2 && cp < 0x800) || (need === 3 && cp < 0x10000)) return null;
      if (cp >= 0xd800 && cp <= 0xdfff) return null;
      if (cp > 0x10ffff) return null;
      if (cp > 0xffff) {
        var v = cp - 0x10000;
        s += String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff));
      } else {
        s += String.fromCharCode(cp);
      }
    }
    return s;
  }

  function b64urlEncodeText(str) {
    var bytes = utf8EncodeBytes(str);
    var out = '';
    for (var i = 0; i < bytes.length; i += 3) {
      var a = bytes[i];
      var b = i + 1 < bytes.length ? bytes[i + 1] : null;
      var c = i + 2 < bytes.length ? bytes[i + 2] : null;
      out += B64URL_ALPHABET[a >> 2];
      out += B64URL_ALPHABET[((a & 3) << 4) | (b === null ? 0 : b >> 4)];
      out += b === null ? '' : B64URL_ALPHABET[((b & 15) << 2) | (c === null ? 0 : c >> 6)];
      out += c === null ? '' : B64URL_ALPHABET[c & 63];
    }
    return out;
  }

  function b64urlDecodeText(token) {
    if (typeof token !== 'string' || token.length === 0 || token.length > 4096 || !B64URL_RE.test(token)) {
      return null;
    }
    var vals = [];
    for (var i = 0; i < token.length; i++) {
      vals.push(B64URL_ALPHABET.indexOf(token[i]));
    }
    if (vals.length % 4 === 1) return null;
    var bytes = [];
    for (i = 0; i < vals.length; i += 4) {
      var a = vals[i];
      var b = vals[i + 1];
      if (b === undefined) return null;
      bytes.push((a << 2) | (b >> 4));
      var c = vals[i + 2];
      if (c !== undefined) {
        bytes.push(((b & 15) << 4) | (c >> 2));
        var d = vals[i + 3];
        if (d !== undefined) {
          bytes.push(((c & 3) << 6) | d);
        }
      }
    }
    return utf8DecodeStrict(bytes);
  }

  // Fail-closed normalization: plain object only, own enumerable keys read via
  // hasOwnProperty, prototype-polluting names rejected, unknown keys ignored,
  // every known field range-checked against the live engine catalogs.
  function normalizeBookmarkState(engine, raw) {
    if (!isPlainObject(raw)) return null;
    var keys = Object.keys(raw);
    for (var i = 0; i < keys.length; i += 1) {
      if (BLOCKED_STATE_KEYS.indexOf(keys[i]) >= 0) return null;
    }
    if (!Object.prototype.hasOwnProperty.call(raw, 'v') || raw.v !== BOOKMARK_VERSION) return null;
    if (!Object.prototype.hasOwnProperty.call(raw, 'c') || typeof raw.c !== 'string' || !raw.c) return null;

    var caseId = raw.c;
    var seed = null;
    var hasS = Object.prototype.hasOwnProperty.call(raw, 's') && raw.s !== null && raw.s !== undefined;
    if (isGenCaseId(caseId)) {
      seed = seedFromGenId(caseId);
      if (seed === null) return null;
      if (hasS && (!Number.isSafeInteger(raw.s) || raw.s !== seed)) return null;
    } else if (caseId === 'gen') {
      if (!hasS || !Number.isSafeInteger(raw.s) || raw.s < MIN_SEED || raw.s > MAX_SEED) return null;
      seed = raw.s + 0;
      caseId = 'gen-' + seed;
    } else {
      var known = null;
      try { known = engine.getCase(caseId); } catch (e) { known = null; }
      if (!known || known.id !== caseId) return null;
      if (hasS) {
        if (!Number.isSafeInteger(raw.s) || raw.s < MIN_SEED || raw.s > MAX_SEED) return null;
        seed = raw.s;
      }
    }

    var out = {
      v: BOOKMARK_VERSION,
      c: caseId,
      s: seed,
      p: 'max-info-gain',
      i: 0,
      w: 'matrix'
    };
    if (Object.prototype.hasOwnProperty.call(raw, 'p')) {
      if (typeof raw.p !== 'string' || !getPolicyById(raw.p)) return null;
      out.p = raw.p;
    }
    if (Object.prototype.hasOwnProperty.call(raw, 'i')) {
      if (!Number.isSafeInteger(raw.i) || raw.i < 0 || raw.i > MAX_INQUIRY_STEP) return null;
      out.i = raw.i + 0;
    }
    if (Object.prototype.hasOwnProperty.call(raw, 'w')) {
      if (typeof raw.w !== 'string' || !getLabViewById(raw.w)) return null;
      out.w = raw.w;
    }
    return out;
  }

  function encodeBookmarkHash(engine, rawState) {
    if (!engine) throw new Error('encodeBookmarkHash requires the QlooQuest engine');
    var norm = normalizeBookmarkState(engine, rawState);
    if (!norm) return null;
    return '#' + BOOKMARK_PREFIX + b64urlEncodeText(JSON.stringify(norm));
  }

  function decodeBookmarkHash(engine, input) {
    if (!engine) throw new Error('decodeBookmarkHash requires the QlooQuest engine');
    if (typeof input !== 'string') {
      return { ok: false, reason: 'NON_STRING_HASH', state: null };
    }
    var idx = input.indexOf('#' + BOOKMARK_PREFIX);
    if (idx < 0) idx = input.indexOf(BOOKMARK_PREFIX);
    if (idx < 0) {
      return { ok: false, reason: 'MISSING_PREFIX', state: null };
    }
    var token = input.slice(idx + (input[idx] === '#' ? 1 : 0) + BOOKMARK_PREFIX.length);
    var cut = token.search(B64URL_CUT_RE);
    if (cut >= 0) token = token.slice(0, cut);
    if (!token || token.length > 4096 || !B64URL_RE.test(token)) {
      return { ok: false, reason: 'INVALID_TOKEN', state: null };
    }
    var text = b64urlDecodeText(token);
    if (text === null) {
      return { ok: false, reason: 'INVALID_BASE64URL', state: null };
    }
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      return { ok: false, reason: 'INVALID_JSON', state: null };
    }
    var norm = normalizeBookmarkState(engine, parsed);
    if (!norm) {
      return { ok: false, reason: 'INVALID_STATE', state: null };
    }
    return { ok: true, reason: 'OK', state: norm };
  }

  /* ---------- In-page deterministic self-tests ---------- */

  var SHA256_KATS = [
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    ['hello world', 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9'],
    ['QlooQuest deduction brief', '879bd307acea329bebc6ce6162158fa241fbd2dee59b124f7430586d8df5b33f'],
    ['line1\nline2', '683376e290829b482c2655745caffa7a1dccfa10afaa62dac2b42dd6c68d0f83'],
    ['tab\tsep', '018f0f844e2222bca764785fd7a4d7cae39d12c2f895560771dcecf9a7d99944'],
    ['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'b35439a4ac6f0948b6d6f9e3c6af0f5f590ce20f1bde7090ef7970686ec6738a'],
    ['zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz', '72996563049cc84daa2c3f31fd5c3d10770e69d6ebbb8da5b6d76db303dbae43'],
    ['café ünïcode', 'e8a1933626ee7e5e52f383d44432430e076143f078c655cbcabe92f8e3f0f2ad']
  ];

  function runLabSelfTests(engine) {
    if (!engine) throw new Error('runLabSelfTests requires the QlooQuest engine');
    var lab = createLab(engine);
    var results = [];
    var rec = function (id, name, fn) {
      try {
        var r = fn();
        var ok = r === true || (r && r.ok === true);
        results.push({ id: id, name: name, ok: ok, detail: (r && r.detail) || (ok ? 'ok' : String(r)) });
      } catch (err) {
        results.push({ id: id, name: name, ok: false, detail: 'threw ' + String((err && err.message) || err) });
      }
    };

    rec('sha256-kat', 'SHA-256 known-answer vectors match FIPS 180-4', function () {
      for (var i = 0; i < SHA256_KATS.length; i += 1) {
        if (sha256Hex(SHA256_KATS[i][0]) !== SHA256_KATS[i][1]) {
          return { ok: false, detail: 'mismatch on vector ' + i };
        }
      }
      return { ok: true, detail: SHA256_KATS.length + ' vectors verified' };
    });

    rec('sha256-edge', 'SHA-256 handles multi-block and surrogate edge inputs', function () {
      var long = new Array(400).join('q');
      var h1 = sha256Hex(long);
      if (!/^[0-9a-f]{64}$/.test(h1)) return { ok: false, detail: 'bad digest shape' };
      if (sha256Hex(long) !== h1) return { ok: false, detail: 'non-deterministic' };
      var lone = sha256Hex('lone \ud800 surrogate');
      if (!/^[0-9a-f]{64}$/.test(lone)) return { ok: false, detail: 'lone surrogate broke digest' };
      return { ok: true, detail: 'multi-block and edge inputs digest cleanly' };
    });

    rec('posterior-normalization', 'Posterior sums to exactly 1.0 at every step of every policy', function () {
      var worst = 0;
      engine.CASES.forEach(function (c) {
        POLICY_IDS.forEach(function (pid) {
          var run = runPolicyExperiment(engine, c.id, pid, {});
          run.steps.forEach(function (s) {
            if (s.posteriorResidual > worst) worst = s.posteriorResidual;
            if (!s.normalized) throw new Error('not normalized ' + c.id + ' ' + pid + ' step ' + s.step);
          });
        });
      });
      return { ok: true, detail: 'max residual ' + worst.toExponential(2) + ' across 168 points' };
    });

    rec('entropy-bounds', 'Shannon entropy stays inside [0, log2(N)] on every step', function () {
      var maxH = Math.log2(engine.CASES[0].suspects.length);
      for (var ci = 0; ci < engine.CASES.length; ci += 1) {
        for (var pi = 0; pi < POLICY_IDS.length; pi += 1) {
          var run = runPolicyExperiment(engine, engine.CASES[ci].id, POLICY_IDS[pi], {});
          for (var si = 0; si < run.steps.length; si += 1) {
            var h = run.steps[si].entropyBits;
            if (!(h >= 0 && h <= maxH + 1e-9)) {
              return { ok: false, detail: 'out of bounds ' + h + ' on ' + engine.CASES[ci].id };
            }
          }
        }
      }
      return { ok: true, detail: 'all steps inside [0, ' + maxH.toFixed(3) + '] bits' };
    });

    rec('entropy-collapse', 'Full evidence collapses entropy below the uniform prior', function () {
      for (var i = 0; i < engine.CASES.length; i += 1) {
        var run = runPolicyExperiment(engine, engine.CASES[i].id, 'max-info-gain', {});
        if (!(run.finalEntropyBits < run.steps[0].entropyBits)) {
          return { ok: false, detail: 'no collapse on ' + engine.CASES[i].id };
        }
      }
      return { ok: true, detail: 'max-info-gain collapses entropy on all six cases' };
    });

    rec('affinity-symmetry', 'Cross-domain affinity is symmetric aff(A,B) = aff(B,A)', function () {
      for (var i = 0; i < engine.ENTITIES.length; i += 7) {
        for (var j = i + 1; j < engine.ENTITIES.length; j += 11) {
          var ab = engine.affinity(engine.ENTITIES[i], engine.ENTITIES[j]);
          var ba = engine.affinity(engine.ENTITIES[j], engine.ENTITIES[i]);
          if (ab !== ba) return { ok: false, detail: 'asymmetric pair ' + i + ',' + j };
          if (ab < 0 || ab > 1) return { ok: false, detail: 'out of bounds' };
        }
      }
      return { ok: true, detail: 'symmetric across sampled pairs' };
    });

    rec('alibi-gating', 'Alibi clearance requires a proof clue and a different city', function () {
      for (var i = 0; i < engine.CASES.length; i += 1) {
        var c = engine.CASES[i];
        var run = runPolicyExperiment(engine, c.id, 'alibi-first', {});
        var finalStep = run.steps[run.steps.length - 1];
        var expected = clearedSuspects(engine, c, c.clues.map(function (k) { return k.id; }));
        if (finalStep.cleared.join(',') !== expected.join(',')) {
          return { ok: false, detail: 'clearance mismatch on ' + c.id };
        }
        finalStep.cleared.forEach(function (sid) {
          var s = c.suspects.filter(function (x) { return x.id === sid; })[0];
          if (!s.alibi || s.alibi.hub === c.crimeHub) throw new Error('bad clearance ' + sid);
        });
      }
      var forged = JSON.parse(JSON.stringify(engine.CASES[0]));
      forged.suspects[0].alibi = { hub: forged.crimeHub, claim: 'same city' };
      forged.clues[0].alibiFor = forged.suspects[0].id;
      delete forged.clues[0]._facts;
      var sameCity = clearedSuspects(engine, forged, [forged.clues[0].id]);
      if (sameCity.length !== 0) return { ok: false, detail: 'same-city alibi cleared' };
      return { ok: true, detail: 'proof plus different city gates every clearance' };
    });

    rec('accusation-gating', 'Accusation is refused below the minimum evidence bar', function () {
      var g = engine.newGame(engine.CASES[0]);
      var early = engine.accuse(g, engine.CASES[0].culprit, engine.CASES[0].suspects[0].hub);
      if (early.ok || early.reason !== 'insufficient-evidence') {
        return { ok: false, detail: 'zero-evidence accusation allowed' };
      }
      var g2 = engine.newGame(engine.CASES[0]);
      g2.discovered = engine.CASES[0].clues.slice(0, engine.MIN_CLUES_TO_ACCUSE - 1).map(function (k) { return k.id; });
      var mid = engine.accuse(g2, engine.CASES[0].culprit, engine.CASES[0].suspects[0].hub);
      if (mid.ok) return { ok: false, detail: 'three-clue accusation allowed' };
      return { ok: true, detail: 'bar holds at ' + engine.MIN_CLUES_TO_ACCUSE + ' clues' };
    });

    rec('info-gain-nonneg', 'Every remaining question offers nonnegative expected information gain', function () {
      for (var i = 0; i < engine.CASES.length; i += 1) {
        var st = engine.newGame(engine.CASES[i]);
        for (var step = 0; step < st.budget; step += 1) {
          var rank = engine.questionRanking(st);
          for (var r = 0; r < rank.rows.length; r += 1) {
            if (rank.rows[r].infoGainBits < -1e-9) {
              return { ok: false, detail: 'negative gain on ' + engine.CASES[i].id };
            }
          }
          var rec2 = engine.recommendNext(st);
          if (!rec2) break;
          engine.ask(st, rec2.witness.id, rec2.topic.id);
        }
      }
      return { ok: true, detail: 'no negative expected gain anywhere' };
    });

    rec('max-info-gain-accuracy', 'Max-information-gain accuses the true culprit on all six cases', function () {
      for (var i = 0; i < engine.CASES.length; i += 1) {
        var run = runPolicyExperiment(engine, engine.CASES[i].id, 'max-info-gain', {});
        if (!run.accusation.personaOk || !run.accusation.cityOk) {
          return { ok: false, detail: 'missed on ' + engine.CASES[i].id };
        }
      }
      return { ok: true, detail: '6/6 cases solved at full accuracy' };
    });

    rec('generated-cases', 'Seeded generated cases yield valid trajectories and a correct crew solve', function () {
      for (var seed = 1; seed <= 12; seed += 1) {
        for (var pi = 0; pi < POLICY_IDS.length; pi += 1) {
          var run = runPolicyExperiment(engine, 'gen-' + seed, POLICY_IDS[pi], {});
          if (!run.ok || run.steps.length !== run.budget + 1) {
            return { ok: false, detail: 'bad run seed ' + seed + ' ' + POLICY_IDS[pi] };
          }
        }
        var crew = runPolicyExperiment(engine, 'gen-' + seed, 'max-info-gain', {});
        if (!crew.accusation.personaOk) return { ok: false, detail: 'crew missed seed ' + seed };
      }
      return { ok: true, detail: '48 generated runs valid, 12/12 crew solves' };
    });

    rec('policy-determinism', 'Every policy replays byte-identical trajectories', function () {
      for (var i = 0; i < engine.CASES.length; i += 1) {
        for (var pi = 0; pi < POLICY_IDS.length; pi += 1) {
          var a = runPolicyExperiment(engine, engine.CASES[i].id, POLICY_IDS[pi], {});
          var b = runPolicyExperiment(engine, engine.CASES[i].id, POLICY_IDS[pi], {});
          if (canonicalJson(a.steps) !== canonicalJson(b.steps)) {
            return { ok: false, detail: 'nondeterministic ' + engine.CASES[i].id + ' ' + POLICY_IDS[pi] };
          }
        }
      }
      return { ok: true, detail: '24 runs replay exactly' };
    });

    rec('step-markers', 'Each trajectory spans step 0 through the full inquiry budget', function () {
      for (var i = 0; i < engine.CASES.length; i += 1) {
        var run = runPolicyExperiment(engine, engine.CASES[i].id, 'sequential-order', {});
        if (run.steps.length !== run.budget + 1) return { ok: false, detail: 'short trajectory ' + engine.CASES[i].id };
        for (var k = 0; k < run.steps.length; k += 1) {
          if (run.steps[k].step !== k) return { ok: false, detail: 'step indices broken' };
          if (k > 0 && !run.steps[k].action) return { ok: false, detail: 'missing action' };
        }
      }
      return { ok: true, detail: 'step 0..' + MAX_INQUIRY_STEP + ' on every case' };
    });

    rec('domain-breakdown', 'Five-domain contribution shares sum to exactly 1', function () {
      for (var i = 0; i < engine.CASES.length; i += 1) {
        var c = engine.CASES[i];
        var run = runPolicyExperiment(engine, c.id, 'max-info-gain', {});
        var top = run.steps[run.steps.length - 1].topSuspectId;
        var rows = domainBreakdown(engine, c, c.clues.map(function (k) { return k.id; }), top);
        var sum = rows.reduce(function (a, d) { return a + d.contribution; }, 0);
        if (Math.abs(sum - 1) > 1e-6) return { ok: false, detail: 'shares drift on ' + c.id };
        var countSum = rows.reduce(function (a, d) { return a + d.entityCount; }, 0);
        if (countSum < 1) return { ok: false, detail: 'no entities counted on ' + c.id };
      }
      return { ok: true, detail: 'shares normalize across all six cases' };
    });

    rec('csv-formula-escape', 'CSV cells neutralize formula injection', function () {
      var hostile = ['=CMD()', '+SUM(A1)', '-10+1', '@echo', '\t=1+1', '\r=2+2', ' =x', '\n=CMD()', '\u0000=CMD()', '\u200b=CMD()', '\u00ad=CMD()', '\u202e=CMD()'];
      for (var i = 0; i < hostile.length; i += 1) {
        var esc = csvEscapeCell(hostile[i]);
        if (esc.charAt(0) !== "'" && esc.slice(0, 2) !== "\"'") {
          return { ok: false, detail: 'unescaped formula cell ' + JSON.stringify(hostile[i]) };
        }
      }
      if (csvEscapeCell('plain').indexOf("'") >= 0) return { ok: false, detail: 'over-escaped plain cell' };
      return { ok: true, detail: 'formula leads are quoted with a prefix apostrophe' };
    });

    rec('tamper-detection', 'Brief digest verification detects single-field tampering', function () {
      var cmp = compareInterrogationPolicies(engine, engine.CASES[0].id, {});
      var brief = lab.buildAuditBrief({ caseRef: engine.CASES[0].id, compare: cmp });
      var good = lab.verifyAuditBrief(brief);
      if (!good.ok) return { ok: false, detail: 'clean brief failed verification' };
      var tampered = tamperAuditBrief(brief);
      var bad = lab.verifyAuditBrief(tampered);
      if (bad.ok) return { ok: false, detail: 'tampered brief passed verification' };
      return { ok: true, detail: 'digest mismatch detected on tampered copy' };
    });

    rec('digest-parity', 'On-page digest equals JSON, CSV and Markdown digests', function () {
      var cmp = compareInterrogationPolicies(engine, engine.CASES[0].id, {});
      var brief = lab.buildAuditBrief({ caseRef: engine.CASES[0].id, compare: cmp });
      var json = exportJsonBrief(brief);
      var csv = exportCsvBrief(brief);
      var md = exportMarkdownBrief(brief);
      var d = brief.auditDigest;
      if (json.indexOf(d) < 0) return { ok: false, detail: 'digest missing from JSON export' };
      if (csv.indexOf(d) < 0) return { ok: false, detail: 'digest missing from CSV export' };
      if (md.indexOf(d) < 0) return { ok: false, detail: 'digest missing from Markdown export' };
      var again = lab.buildAuditBrief({ caseRef: engine.CASES[0].id, compare: cmp });
      if (again.auditDigest !== d) return { ok: false, detail: 'cached digest drifted' };
      if (again !== brief) return { ok: false, detail: 'cache returned a different object' };
      return { ok: true, detail: 'one canonical digest stamps every surface' };
    });

    rec('qq-round-trip', 'Bookmark codec round-trips the full lab state', function () {
      var source = { v: 1, c: engine.CASES[1].id, p: 'alibi-first', i: 4, w: 'charts' };
      var hash = encodeBookmarkHash(engine, source);
      if (typeof hash !== 'string' || hash.indexOf('#qq=') !== 0) return { ok: false, detail: 'encode failed' };
      var decoded = decodeBookmarkHash(engine, hash);
      if (!decoded.ok) return { ok: false, detail: 'decode failed: ' + decoded.reason };
      var st = decoded.state;
      if (st.c !== source.c || st.p !== source.p || st.i !== source.i || st.w !== source.w) {
        return { ok: false, detail: 'state drift after round-trip' };
      }
      var gen = { v: 1, c: 'gen-21', s: 21, p: 'random-seeded', i: 6, w: 'audit' };
      var ghash = encodeBookmarkHash(engine, gen);
      var gdec = decodeBookmarkHash(engine, ghash);
      if (!gdec.ok || gdec.state.c !== 'gen-21' || gdec.state.s !== 21) {
        return { ok: false, detail: 'generated seed lost in round-trip' };
      }
      var bare = decodeBookmarkHash(engine, '#qq=' + b64urlEncodeText('{"v":1,"c":"gen-7"}'));
      if (!bare.ok || bare.state.s !== 7 || bare.state.c !== 'gen-7') {
        return { ok: false, detail: 'gen id without explicit seed failed' };
      }
      return { ok: true, detail: 'curated and generated states restore exactly' };
    });

    rec('qq-hostile', 'Bookmark codec fails closed on hostile and malformed input', function () {
      var bads = [
        '{"v":1,"c":"' + engine.CASES[0].id + '","__proto__":{"x":1}}',
        '{"v":1,"c":"' + engine.CASES[0].id + '","constructor":{"x":1}}',
        '{"v":2,"c":"' + engine.CASES[0].id + '"}',
        '{"v":1,"c":"NOPE"}',
        '{"v":1,"c":"' + engine.CASES[0].id + '","i":-3}',
        '{"v":1,"c":"' + engine.CASES[0].id + '","i":99}',
        '{"v":1,"c":"' + engine.CASES[0].id + '","i":2.5}',
        '{"v":1,"c":"' + engine.CASES[0].id + '","p":"HACK"}',
        '{"v":1,"c":"' + engine.CASES[0].id + '","w":"HACK"}',
        '{"v":1,"c":"gen","s":0}',
        '{"v":1,"c":"gen-7","s":8}',
        '{"v":1,"c":"gen-9999999","s":9999999}',
        'not json at all',
        '[1,2,3]',
        'null',
        '42'
      ];
      for (var i = 0; i < bads.length; i += 1) {
        var token = b64urlEncodeText(bads[i]);
        var res = decodeBookmarkHash(engine, '#qq=' + token);
        if (res.ok) return { ok: false, detail: 'accepted hostile payload ' + bads[i].slice(0, 44) };
      }
      var garbage = ['#qq=', '#qq=!!!', '#qq=AAAA', '', null, 42, {}];
      for (var g = 0; g < garbage.length; g += 1) {
        var res2 = decodeBookmarkHash(engine, garbage[g]);
        if (res2.ok) return { ok: false, detail: 'accepted garbage input ' + JSON.stringify(garbage[g]) };
      }
      return { ok: true, detail: 'hostile and malformed hashes rejected' };
    });

    rec('bookmark-normalize', 'State normalization rejects non-plain shapes and bad fields', function () {
      var cid = engine.CASES[0].id;
      var cases = [
        null, undefined, 5, 'x', [], [{ v: 1, c: cid }],
        { v: 1, c: cid, i: -1 }, { v: 1, c: cid, i: 7 },
        { v: 1, c: cid, p: 'nope' },
        { v: 1, c: cid, w: 'nope' },
        { v: 1, c: cid, extra: { deep: [{ proto: 1 }] } }
      ];
      var verdicts = cases.map(function (x) { return normalizeBookmarkState(engine, x); });
      for (var i = 0; i <= 5; i += 1) {
        if (verdicts[i] !== null) return { ok: false, detail: 'non-plain shape accepted at ' + i };
      }
      for (i = 6; i <= 9; i += 1) {
        if (verdicts[i] !== null) return { ok: false, detail: 'bad field accepted at ' + i };
      }
      if (verdicts[10] === null) {
        return { ok: false, detail: 'unknown extra key should be ignored, not rejected' };
      }
      return { ok: true, detail: 'normalization is strict where it matters' };
    });

    var passed = results.filter(function (r) { return r.ok; }).length;
    return {
      total: results.length,
      passed: passed,
      ok: passed === results.length,
      results: results
    };
  }

  /* ---------- Lab context factory ---------- */

  function createLab(engine) {
    if (!engine) throw new Error('createLab requires the QlooQuest engine');
    var briefCache = new Map();

    function buildAuditBrief(snapshot) {
      var payload = buildAuditPayload(engine, snapshot);
      var key = canonicalJson(payload);
      if (briefCache.has(key)) {
        return briefCache.get(key);
      }
      var stamped = deepFreeze(Object.assign({}, payload, {
        auditDigest: sha256Hex(BRIEF_FORMAT + '|' + key)
      }));
      briefCache.set(key, stamped);
      return stamped;
    }

    return {
      POLICIES: POLICIES,
      POLICY_IDS: POLICY_IDS,
      LAB_VIEWS: LAB_VIEWS,
      LAB_VIEW_IDS: LAB_VIEW_IDS,
      BOOKMARK_PREFIX: BOOKMARK_PREFIX,
      getPolicyById: getPolicyById,
      getLabViewById: getLabViewById,
      isGenCaseId: isGenCaseId,
      seedFromGenId: seedFromGenId,
      resolveCase: function (ref) { return resolveCase(engine, ref); },
      policyOrder: function (caseObj, policyId, seed) { return policyOrder(engine, caseObj, policyId, seed); },
      runPolicyExperiment: function (caseRef, policyId, opts) { return runPolicyExperiment(engine, caseRef, policyId, opts); },
      compareInterrogationPolicies: function (caseRef, opts) { return compareInterrogationPolicies(engine, caseRef, opts); },
      compareCaseMatrix: function (opts) { return compareCaseMatrix(engine, opts); },
      trajectorySeries: function (caseRef, opts) { return trajectorySeries(engine, caseRef, opts); },
      domainBreakdown: function (caseObj, clueIds, suspectId) { return domainBreakdown(engine, caseObj, clueIds, suspectId); },
      clearedSuspects: function (caseObj, discovered) { return clearedSuspects(engine, caseObj, discovered); },
      sha256Hex: sha256Hex,
      canonicalJson: canonicalJson,
      buildAuditBrief: buildAuditBrief,
      verifyAuditBrief: verifyAuditBrief,
      tamperAuditBrief: tamperAuditBrief,
      exportJsonBrief: exportJsonBrief,
      exportCsvBrief: exportCsvBrief,
      exportMarkdownBrief: exportMarkdownBrief,
      csvEscapeCell: csvEscapeCell,
      encodeBookmarkHash: function (state) { return encodeBookmarkHash(engine, state); },
      decodeBookmarkHash: function (hash) { return decodeBookmarkHash(engine, hash); },
      normalizeBookmarkState: function (raw) { return normalizeBookmarkState(engine, raw); },
      runLabSelfTests: function () { return runLabSelfTests(engine); },
      _briefCacheSize: function () { return briefCache.size; }
    };
  }

  return {
    BRIEF_FORMAT: BRIEF_FORMAT,
    BRIEF_DISCLOSURE: BRIEF_DISCLOSURE,
    BOOKMARK_PREFIX: BOOKMARK_PREFIX,
    BOOKMARK_VERSION: BOOKMARK_VERSION,
    MAX_INQUIRY_STEP: MAX_INQUIRY_STEP,
    LOCK_THRESHOLD: LOCK_THRESHOLD,
    POLICIES: POLICIES,
    POLICY_IDS: POLICY_IDS,
    LAB_VIEWS: LAB_VIEWS,
    LAB_VIEW_IDS: LAB_VIEW_IDS,
    SHA256_KATS: SHA256_KATS,
    getPolicyById: getPolicyById,
    getLabViewById: getLabViewById,
    isGenCaseId: isGenCaseId,
    seedFromGenId: seedFromGenId,
    resolveCase: resolveCase,
    policyOrder: policyOrder,
    clearedSuspects: clearedSuspects,
    runPolicyExperiment: runPolicyExperiment,
    compareInterrogationPolicies: compareInterrogationPolicies,
    compareCaseMatrix: compareCaseMatrix,
    trajectorySeries: trajectorySeries,
    domainBreakdown: domainBreakdown,
    sha256Bytes: sha256Bytes,
    sha256Hex: sha256Hex,
    utf8EncodeBytes: utf8EncodeBytes,
    utf8DecodeStrict: utf8DecodeStrict,
    canonicalize: canonicalize,
    canonicalJson: canonicalJson,
    buildAuditPayload: buildAuditPayload,
    digestOfPayload: digestOfPayload,
    verifyAuditBrief: verifyAuditBrief,
    tamperAuditBrief: tamperAuditBrief,
    csvEscapeCell: csvEscapeCell,
    exportJsonBrief: exportJsonBrief,
    exportCsvBrief: exportCsvBrief,
    exportMarkdownBrief: exportMarkdownBrief,
    b64urlEncodeText: b64urlEncodeText,
    b64urlDecodeText: b64urlDecodeText,
    normalizeBookmarkState: normalizeBookmarkState,
    encodeBookmarkHash: encodeBookmarkHash,
    decodeBookmarkHash: decodeBookmarkHash,
    runLabSelfTests: runLabSelfTests,
    createLab: createLab
  };
});
