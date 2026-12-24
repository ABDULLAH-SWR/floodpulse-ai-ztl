# Governance

FloodPulse AI is a demonstration with fictional data. This page describes what the code does. It is a design description, not a certification.

## Human oversight

A run goes to a person if any of these is true:

- Severity is 85 or higher.
- Shipment value is over BDT 250,000.
- Cold-chain transit is over 6 hours.
- Confidence is below the threshold (default 0.78, admin adjustable from 0.50 to 0.99).
- The Guardian verdict is not `pass`.

Approvers can approve, edit quantities or reject. Quarantined requests can be released, merged or rejected. Guardian cannot be disabled.

The rule engine decides scores, quantities, corridors and gates. The model writes only the recommendation, rationale, signals, confidence and citations. Its confidence can only lower the rule confidence, by at most 0.08. Citations to documents that were not supplied are dropped.

## Data handling

- State is stored in this browser's `localStorage`. API routes keep no server state.
- Phones, national IDs, emails, coordinates and cued names are redacted before any model call. This cannot be turned off.
- The on-screen masking toggle affects only what you see.
- A detected prompt injection skips the model call.
- The data page offers export and purge. Purge removes citizen fields and memory and keeps the audit record.
- Data residency, retention and zero-model-training settings are a Simulated Policy Control (Production Blueprint). They do not change where or how data is processed.

## Audit

Audit entries are linked with SHA-256 hashes. This makes changes detectable within one browser. It does not make the record tamper-proof, because someone with access to the browser can rebuild the chain.

## Limitations

- No authentication. Roles are a client-side simulation.
- PII detection is pattern based and may miss names that have no cue.
- SOPs and ratios are illustrative, not clinical or government guidance.
- Before real use it needs authentication, a server-side store, external audit anchoring and independent review.
