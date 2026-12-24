# FloodPulse AI

FloodPulse AI turns scattered flood distress reports into verified, policy-checked, human-approved medical dispatches that anyone can audit.

It is a demonstration set in Bangladesh's monsoon floods. All people, phone numbers, IDs, SOPs and ratios are fictional or illustrative.

## Demo path

1. `/demo-user`: three guided field scenarios with real agent runs.
2. `/demo-admin`: approve a high-value dispatch, close a corridor, raise the confidence threshold.
3. `/audit`: trace the decision and verify the hash chain.
4. `/data`: add a policy and see the next relevant run cite it.

The home page has a Judge Directory covering all 13 routes.

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:3000. `GEMINI_API_KEY` is optional. Put it in `.env.local` to use `gemini-3.8-flash`; without it the rule engine answers in Fallback Mode.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serve the build |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type check |
| `npx tsx scripts/check-engine.ts` | Check the engine's expected results |

## Architecture

Client store, then `POST /api/agents/run`: redaction, injection shield, document retrieval, deterministic plan, one model call, validation, response. The client applies approval gates' outcomes and appends audit entries to a SHA-256 hash chain. API routes keep no state.

- `src/lib/ai/engine.ts`: scores, quantities, corridors and gates.
- `src/lib/ai/pii.ts`: redaction, always on for outgoing model text.
- `src/lib/store.tsx`: browser state in `localStorage`.

The model writes only the recommendation, rationale, signals, confidence and citations. It can lower confidence by at most 0.08. A detected injection skips the model.

## Deploy

A standard Next.js project; it can be deployed to Vercel. Set `GEMINI_API_KEY` as a server environment variable if you want live model text. `/prompt` reads `master-prompt.txt` at build time.

## Limitations

- Roles are a client-side simulation with no authentication.
- State lives in one browser's `localStorage`.
- The audit chain is tamper-evident within one browser, not tamper-proof.
- PII detection is pattern based and may miss uncued names.
- Data residency, retention and zero-training controls are simulated.
- No certification is claimed.

See [docs/GOVERNANCE.md](docs/GOVERNANCE.md).
