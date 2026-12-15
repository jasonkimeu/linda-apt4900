# Linda: An AI-Assisted Data Protection Compliance Platform for Private Schools in Kenya

**APT 4900 Capstone Project, USIU-Africa.** Jason Muinde (668504), BSc Applied Computer Technology. Supervisor: Prof. Stanley Githinji.

Linda helps a private school in Kenya meet the Data Protection Act, 2019. A school records what personal data it holds and why. It collects parents' consent by SMS on any phone. It drafts its privacy notice and policies from its own records and has a person approve them. It meets the 72-hour breach and 30-day request deadlines, and it proves all of this with a tamper-evident audit trail.

| | |
|---|---|
| Live site | https://linda.jasonkimeu.workers.dev |
| Staff app (synthetic demo school, no sign-in) | https://linda.jasonkimeu.workers.dev/app |
| **Live statistics from the database** | https://linda.jasonkimeu.workers.dev/live |
| **Statistics API endpoint (JSON)** | https://linda.jasonkimeu.workers.dev/api/stats |
| Final report and demo guide | [`report/`](report/) |

SDGs addressed: **SDG 4** (Quality Education: safe learning environments), **SDG 16** (Peace, Justice and Strong Institutions: target 16.10 on protecting fundamental freedoms, and accountable institutions) and **SDG 9** (Industry, Innovation and Infrastructure: affordable digital services for SMEs).

---

## 1. What is in this repository

| Folder | Contents |
|---|---|
| `app/` | **Frontend**: React 19 + React Router (SPA, marketing pages prerendered), Tailwind CSS 4 |
| `convex/` | **Backend and database**: Convex schema (`schema.ts`), queries, mutations, actions, HTTP endpoints (`http.ts`), crons, and pure business logic in `convex/lib/` |
| `convex/*.test.ts`, `convex/lib/*.test.ts` | Backend unit and integration tests (Vitest + convex-test) |
| `worker/` | Cloudflare Worker: the parent consent page proxy (`/c/*`) and the statistics proxy (`/api/stats`) |
| `scripts/` | Build checks (Content Security Policy generation and verification) |
| `docs/` | Architecture (`ARCHITECTURE.md`), design system (`DESIGN.md`), offer, pricing and revenue model (`OFFER.md`) |
| `report/` | Final project report (Chapters 1–6) and the demonstration guide |
| `SECURITY.md` | Security controls and how to report a vulnerability |

No passwords, API keys, database credentials or `.env` files are included. `.env.example` lists the variables, with empty values.

## 2. Architecture (left to right)

```
Users                   Cloudflare (edge)                    Convex (backend + database)          External services
─────                   ─────────────────                    ───────────────────────────          ─────────────────
School staff ──HTTPS──▶ Static React app ──WebSocket──▶      Queries / mutations / actions  ───▶  Claude API (drafts; no learner data)
Parents (SMS/link) ───▶ Worker /c/* ───────HTTPS──────▶      HTTP actions (/c, /sms, /pay)  ───▶  Africa's Talking (two-way SMS)
Examiner / public ────▶ Worker /api/stats ─HTTPS──────▶      GET /api/stats → stats.forSchool ──▶ M-Pesa Daraja (STK Push + Query)
                                                             Document database (23 tables, indexed by school)
                                                             Crons: reminders, deadlines, retention
```

Clerk provides staff sign-in, MFA and organisations once its keys are set. Until then the staff app runs in demo mode, on a synthetic school held in the browser, and reuses the same pure logic as the backend (`convex/lib/`). Full design: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## 3. The database

Linda uses **Convex**, a hosted document database with a TypeScript function runtime. The schema is code, in [`convex/schema.ts`](convex/schema.ts): 24 tables, each with typed fields and indexes. The main ones are:

| Table | Holds |
|---|---|
| `schools`, `memberships` | Tenant (one school) and staff roles: owner, data lead, staff, viewer |
| `processingActivities`, `suppliers`, `securityMeasures` | The school's data inventory, used for the ODPC registration (Form DPR 1) |
| `learners`, `guardians`, `guardianships` | Roster (first name and last initial only) and parent phone numbers |
| `purposes`, `consentCampaigns`, `consentRequests`, `consentRecords`, `consentStatus` | Consent: append-only records plus a current-status projection per learner and purpose |
| `documents`, `documentVersions` | Privacy notice and policies, versioned, with approval and publication |
| `breaches`, `requests` | Breach register (72-hour clock) and data-subject requests (statutory deadlines) |
| `auditEvents`, `auditState` | HMAC-SHA-256 hash-chained audit trail per school |
| `subscriptions`, `payments` | Plans and M-Pesa payments |

Every school-scoped table is indexed by `schoolId`, and every function checks membership and role before it reads or writes (`convex/lib/auth.ts`). There are no database scripts to run: `bunx convex dev` creates the tables and indexes from `schema.ts`.

## 4. How to run it

Requirements: [Bun](https://bun.sh) 1.3+ and a free [Convex](https://convex.dev) account.

```bash
bun install

# Backend: creates a Convex dev deployment, pushes the schema and functions,
# writes CONVEX_DEPLOYMENT and VITE_CONVEX_URL to .env.local, and watches for changes.
bunx convex dev

# Frontend (in a second terminal): http://localhost:5173
bun run dev
```

To run the staff app without Clerk keys, set `VITE_DEMO=1` in `.env.local`. It then uses the synthetic demo school.

To seed the synthetic school that the statistics endpoint reports on (development deployment only):

```bash
bunx convex env set CONSENT_HUB 1            # residency gate: synthetic learner data allowed
bunx convex run stats:seedDemo               # prints the school's id (re-running returns the same id)
bunx convex env set STATS_SCHOOL_ID <that id>
```

Checks:

```bash
bun run typecheck   # TypeScript (app and backend)
bun run lint        # ESLint, zero warnings
bun run test        # 199 automated tests (Vitest + convex-test)
bun run check       # all of the above plus Prettier
```

Optional server variables, set with `bunx convex env set` (the app degrades gracefully without them):

- `ANTHROPIC_API_KEY`: AI drafting. Without it, drafts come from legal templates.
- `AT_*`: Africa's Talking SMS.
- `DARAJA_*`: M-Pesa.
- `AUDIT_KEY` and `AUDIT_KEY_ID`: the audit-chain HMAC key.
- `TURNSTILE_SECRET`: bot protection on the marketing forms.

## 5. Statistics API endpoint

```
GET https://linda.jasonkimeu.workers.dev/api/stats
GET https://<deployment>.convex.site/api/stats      (the same response, straight from Convex)
```

Example response (abridged; the live response lists keys alphabetically and has a few more counters):

```json
{
  "school": "Mwangaza Academy (synthetic)",
  "generatedAt": "2026-12-15T08:34:33.213Z",
  "readiness": { "score": 65, "done": 4, "total": 6 },
  "inventory": { "activities": 10, "suppliers": 8, "suppliersWithoutDpa": 2, "safeguards": 7 },
  "learners": 24,
  "consent": [{ "purpose": "Photos on school website", "granted": 18, "total": 24 }],
  "incidents": {
    "breaches": { "total": 2, "open": 1, "reportable": 1, "reportedOnTime": 1, "overdue": 0 },
    "requests": { "total": 3, "open": 1, "closedOnTime": 1, "closedLate": 1, "overdue": 0 }
  },
  "deadlinesMet": 67
}
```

The page at **`/live`** fetches this endpoint every 15 seconds and shows the same figures. If you change a record in the Convex dashboard (for example, set one `consentStatus` row to `refused`) and press Refresh, the page and the JSON change together.

## 6. How the backend retrieves the statistics from the database

1. **Request.** The browser calls `GET /api/stats` on the site. The Cloudflare Worker (`worker/index.ts`) allows only GET and HEAD, rate-limits by IP, and forwards the request to the Convex HTTP action at `/api/stats`.
2. **HTTP action.** `convex/http.ts` reads `STATS_SCHOOL_ID` from the deployment's environment and runs the internal query `stats.forSchool` with the current time.
3. **Query (`convex/stats.ts`).** In one consistent read transaction, the query does the following:
   - loads the school. It answers only for the seeded synthetic school, so a mistyped id can never publish a real one;
   - reads `processingActivities`, `suppliers`, `securityMeasures` and `purposes` through their `by_school` indexes;
   - reads active `learners` through `by_school_status`;
   - reads `consentStatus` through `by_school_purpose`, once per active purpose;
   - reads the 500 most recent `breaches` (`by_school_discovered`) and `requests` (`by_school_received`);
   - reads the privacy notice (`documents.by_school_kind`).
4. **Computation.** The rows go through the same pure functions the signed-in Home and Evidence screens use:
   - `readiness()` in `convex/lib/readiness.ts` computes the weighted registration-readiness score;
   - `currentStatus()` in `convex/lib/consent.ts` treats a grant older than its purpose's validity as pending;
   - `consentCoverage()`, `incidentStats()` and `deadlinesMet()` in `convex/lib/evidence.ts` apply the 72-hour and statutory deadline rules, counted in East Africa Time.

   Because the API and the app share one implementation, the API's numbers always equal the app's numbers.
5. **Response.** The result is JSON containing aggregates only. It returns no names, phone numbers or record ids, and is sent with `Cache-Control: no-store`.

Tests: `convex/stats.test.ts` covers the following:

- the figures are computed from seeded rows;
- a database change appears in the next response;
- expired grants count as pending;
- the seed is idempotent and refused outside the development deployment;
- unseeded schools are never reported.

## 7. Status

| Milestone | Delivered |
|---|---|
| M0–M2 | Design and architecture; design system; marketing site with the free 15-question Health Check |
| M3 | Tenancy and roles, onboarding, data inventory, readiness score, ODPC Registration Pack |
| M4 | Consent hub: roster import, SMS consent campaigns (two-way SMS and a zero-JavaScript web page), reminders, paper consent |
| M5 | Policy studio: privacy notice, policy and retention schedule drafted from records (Claude or template), with human approval and versioning |
| M6 | Incidents: breach register with the 72-hour ODPC clock and reg. 38(1) report; data-subject requests with statutory deadlines |
| M7 | Evidence: tamper-evident audit verification, evidence pack, governance board view, ODPC registration renewal, public Parent Trust page |
| M8a | Billing: M-Pesa STK Push confirmed by STK Push Query; termly and annual plans |
| Demo | Live statistics API and page for the backend demonstration |

Next, planned: data lifecycle (retention-based erasure and school closure), Clerk sign-in in production, and Kenyan hosting for learner data (Data Protection (General) Regulations, reg. 26).

## Licence

Proprietary; source visible for academic assessment. See [LICENSE](LICENSE).
