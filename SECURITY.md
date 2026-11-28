# Security policy

## Reporting a vulnerability

Use the private GitHub Security Advisory form at [Report a vulnerability](https://github.com/draarivpatel-ui/qloo-quest/security/advisories/new). Do not open a public issue, pull request or discussion with exploit details.

Never include a live secret, API key, token, cookie, private key, victim hostname or proprietary payload in a report. Use synthetic values and redacted transcripts.

## Supported versions

| Version | Status |
| --- | --- |
| 1.x | Supported |

Security fixes are applied to the latest state of the default branch.

## Scope

This policy covers the taste-graph engine, the Bayesian deduction crew, case generation, and the optional Qloo API connector.

In scope:

- Cross-site scripting or DOM injection through rendered witness, suspect, clue, network or trace output.
- Prototype pollution, runtime hijack keys or hostile input accepted by the engine, case generator, seeded share state or the connector request builder.
- Formula injection or control-character smuggling through exported case or trace data.
- A network call beyond the documented Qloo insights endpoint, or any path that stores or transmits a pasted API key beyond the request the user started.

Out of scope:

- Game balance, deduction quality or taste-graph realism. These are design properties, not security defects.
- Vulnerabilities in the Qloo API itself, or in downstream use of a key the user pasted voluntarily.
- Denial of service through intentionally extreme input that only affects the local browser tab.

## Coordinated disclosure

- Acknowledgment: within 3 business days.
- Initial assessment: within 14 calendar days.
- Fix or mitigation plan: within 90 calendar days for confirmed reports.
- Coordinated public disclosure: up to 90 days by default, adjusted by mutual agreement when exploitation or user risk requires a different date.

We support good-faith security research. If you follow this policy, we will not pursue legal action against you and we will credit your report if you would like.
