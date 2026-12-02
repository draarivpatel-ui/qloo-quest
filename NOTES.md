# Build notes

Written 2026-10-26 (local clock, checked with `date`). Extended 2026-11-24 with the Bayesian lab.

## Decisions

- Zero dependencies and a UMD engine so judges can open `index.html` from disk or from Pages with no build step.
- Entities are fictional on purpose, so the game never asserts anything about real artists, films, venues, books or companies.
- Likelihoods use a sharpness exponent of 3. With exponent 1 a clue about a nearby city barely separated suspects.
- A single decisive-looking clue can be a red herring, so Solve Full Case never accuses before four inquiries. Before that rule, one case (the fog signal one) was accused wrongly after three.
- The recommender is greedy expected information gain. It does not know which clues are red herrings, and in one case it picks a decoy clue first. This is a known limitation, not hidden.
- Auto-Step costs inquiries like a manual question, so the shortcut is not a cheat.

- The lab does not simulate policies; each policy run is a fresh `newGame`/`ask` sequence through the real engine, so comparator numbers are the game's own numbers.
- Greedy max-information-gain is not always the first to lock: seeded random and sequential win some cases, and two policies never reach the 90 percent mark on rooftop-market-fraud while still accusing correctly. The matrix reports this honestly rather than smoothing it.
- One canonical digest-stamped brief is cached per state key (JSON stringification of the normalized payload), so the page line, JSON, CSV header and Markdown footer can never diverge.
- CSV formula escaping checks the first non-whitespace or control character, not only position 0: ` =x`, `\t=1` and `\r=2+2` all get the apostrophe prefix.
- The bookmark codec is fail-closed: a hash that decodes to anything semantically wrong (unknown case, out-of-range step, prototype key, version mismatch) is dropped entirely and the app loads the default case.
- A `display:grid` panel creates an implicit `auto` column track sized by the widest item's min-content. At 390px the lab panel's track resolved to about 747px and every item overflowed. The track is now `minmax(0, 1fr)` and each `.lab-view` carries `min-width: 0`, so the 560px comparator table scrolls inside `.table-wrap` instead of widening the page.

## What was verified

- All 6 curated cases and 30 generated seeds are solved correctly by the crew within the budget (tests 42 and 50).
- Curated clues are classified by the extractor exactly as the author declared them (test 21).
- Layout was checked in headless Chrome (throwaway profile) at 1400px wide: the opening state, a mid-game state with four clues plus the sample trace, the accusation dialog, and the solved state with the verdict banner. The first look showed a gap caused by shared grid rows, so the page was restructured into three column wrappers. The verdict banner was moved above the board after the solved screenshot showed it below the fold.
- 400 Node tests pass across eight files: engine (60), engine advanced (68), DOM smoke (46), lab unit (163), lab DOM (50), regressions (7), batch5 security (1), static integrity (5). The in-page lab runner reports 20/20 self-tests passing.
- Headless Chromium audit (throwaway profile, CDP, real pointer clicks verified with elementFromPoint) at 1440x900 and 390x844: 42/42 checks per pass, covering comparator row clicks, tab switches, SVG step-marker selection, JSON/CSV/Markdown digest parity, tamper verify, the 20/20 self-test runner, a share-link Page.reload restoring case, policy, step and view, and a malformed hash failing closed to the default case. Zero console errors, zero uncaught exceptions, zero external requests, zero horizontal overflow at both widths. The audit is what caught the grid-track overflow above.

## What is not verified

- The Qloo Insights parameter names and response shape, see the README section on Qloo usage.
- Any browser other than Chrome was not looked at; mobile was verified at 390x844 only, not on a real device.
- Any behaviour on browsers older than those with `<dialog>` support, where a fallback attribute is used.

## Ideas not built

- Weighting live affinities into the posterior.
- A daily seeded case.
