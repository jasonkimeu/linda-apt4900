# Linda — Architecture

Status: **M0 design, approved before any feature code.** Owner: Jason. Last updated 2026-10-22.

This document is the source of truth for how Linda is built. If code and this document disagree, fix one of them in the same PR.

---

## 1. Goals and non-goals

**Goals**

1. A private school with no compliance staff becomes **registration-ready within 14 days** of signing up ("registration-ready" is defined in §6.1).
2. **Verifiable parental consent per child and per purpose**, reaching every parent, including those on basic phones.
3. Evidence a school can **prove**: every compliance-relevant change is recorded in a keyed, tamper-evident trail.
4. **Lawful by construction**: school, learner and guardian data processed in Kenya (§8), no personal data sent to the AI, legal deadlines enforced by the system.
5. Production quality: secure, accessible, fast on mid-range Android phones over 3G/4G, and cheap to run per school.

**Non-goals (v1)**

- Legal advice. Linda is a workflow tool; AI output is always a draft that a person approves. Linda is not affiliated with or endorsed by the ODPC.
- Direct submission to ODPC systems (no public API). Linda prepares the information; the school submits it.
- Integration with NEMIS or school management systems. Learners and guardians are imported from CSV or spreadsheet.
- Native mobile apps. The web app is responsive and installable (PWA), and the PWA caches **no personal data** offline.
- Kiswahili interface (planned after launch). Parent-facing SMS and the consent page accept Kiswahili replies and can be bilingual from M4.

---

## 2. System context

```mermaid
flowchart LR
  staff([School staff<br/>owner, data lead, staff]) -- HTTPS --> web[Linda web app<br/>Cloudflare Workers static assets]
  parent([Parents and guardians]) -- consent link --> cw[Consent Worker<br/>/c/* zero-JS pages]
  cw --> cx
  parent <-- two-way SMS --> at[Africa's Talking<br/>SMS, Kenya]
  web -- Convex client --> cx[(Convex<br/>functions + database + files<br/>hosted per §8)]
  web -- sign-in --> clerk[Clerk<br/>staff identity + MFA]
  at -- inbound SMS + delivery reports --> cx
  cx -- structured metadata only --> claude[Claude API<br/>policy drafts]
  cx -- STK Push + STK Push Query --> mpesa[M-Pesa Daraja]
  mpesa -- payment callback --> cx
  cx -- nightly encrypted backup --> ke[(Second Kenyan location<br/>encrypted backup)]
  cx -- email --> mail[Email provider<br/>daily audit head, alerts]
  school([School]) -. submits prepared report .-> odpc[ODPC portal]
```

---

## 3. Components

| Component | Technology | Responsibility |
|---|---|---|
| **Web** | React 19, React Router (framework mode), Vite, Tailwind 4, TypeScript strict | Marketing pages are **prerendered**; the staff app (`/app/*`) and auth pages are **client-rendered** (SPA). |
| **Static hosting** | Cloudflare Workers static assets with `_headers` and `_redirects` | Serves the site; `_headers` sets CSP, HSTS, `frame-ancestors 'none'`, Referrer-Policy and Permissions-Policy on every asset. No secrets. |
| **Consent Worker** | One small Worker route with `run_worker_first: ["/c/*"]` | Proxies the parent consent page to a Convex HTTP action that renders **zero-JavaScript HTML** (fast on 3G, nothing to break on old phones), applies Cloudflare rate limiting by client IP, and forwards with an HMAC header so Convex can trust the request. Because `_headers` applies only to static assets, the Worker sets its own headers on every `/c/*` response: a script-free CSP (`default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'`), HSTS, `frame-ancestors 'none'` and **`Referrer-Policy: no-referrer`** (the token is in the URL). |
| **Backend** | Convex queries, mutations, actions, HTTP actions, scheduler, crons, file storage | All business logic and data. Every function authorises the caller (§4). |
| **Auth** | Clerk (staff users, sessions, MFA) | Clerk proves who the person is. **Schools, memberships and roles live in Convex** (ADR-2, revised in M3): no Clerk Organizations, no webhooks. |
| **SMS** | Africa's Talking (outbound bulk SMS, shared shortcode with the `LINDA` keyword for replies, delivery reports) | Consent requests and replies; alerts to staff. |
| **AI** | Claude API (current Sonnet model for drafting) from Convex actions | Drafts privacy notices, policies and retention schedules from **structured, non-personal metadata**. |
| **Payments** | M-Pesa Daraja STK Push, confirmed with **STK Push Query** | Termly or annual subscription payments, receipts. |
| **Backup in Kenya** | Encrypted nightly snapshot to a second Kenyan location | Disaster recovery; keeps the Chapter Two promise of a nightly encrypted copy of school data in a Kenyan data centre. |
| **Email** | Transactional email API (Cloudflare Email Service REST, or equivalent) | Daily audit-chain head, alerts, invitations. |

Why framework-mode React Router rather than a plain SPA: the marketing site must be fast, crawlable and premium (prerendered HTML, no layout shift), while the staff app needs no SSR. One codebase, one design system, one deploy.

---

## 4. Tenancy, identity and roles

- **Identity from Clerk, everything else in Convex** (ADR-2, revised in M3). Convex verifies Clerk's short-lived session token (JWT template `convex`) and reads `tokenIdentifier`, `email` and `email_verified`. Schools, memberships and roles are Convex rows; there are no Clerk Organizations and no webhooks to verify, order or reconcile.
- **Creating and joining a school.** The first signed-in user creates the school and becomes its `owner`. Owners invite people by email with a role; the invitation becomes an active membership the first time that person signs in with the **same, verified** email (`members.acceptInvites`). Invitations lapse after 14 days (the owner can invite again); a duplicate invitation for someone already in the school is discarded and audited. Email addresses of members are shown to owners only.
- **Every call names its school.** School functions take a `schoolId`; `requireMember` finds the caller's active membership in that school and checks the minimum role. "No such school" and "not a member" return the same `forbidden` error, so nothing leaks. Rows fetched by id are checked against the school (`own()`), so an id from another school is `not_found`.
- **Roles** (stored on `memberships`):

| Role | Can |
|---|---|
| `owner` | Everything; **only role that can manage billing, delete the school or its data, and manage people**; receives the daily audit head |
| `data_lead` | Manage inventory, suppliers, consent campaigns; **approve and publish documents**; manage breaches and requests |
| `staff` | View, log breaches and requests, prepare drafts (cannot approve or publish) |
| `viewer` | Read-only (for example a board member or auditor) |

- **MFA required for all staff accounts.** Clerk is configured to require two-step verification at every sign-in, and `requireIdentity` independently rejects any token whose `two_factor_enabled` claim (added to the JWT template) is not `true`. This is on by default; only the development deployment sets `REQUIRE_MFA=0` (its test identities have no second factor).
- **At least one owner.** The last owner cannot be demoted or removed; removing or demoting the data lead clears the school's `dataLeadId`.
- **Parents and guardians have no accounts.** They act through (a) a consent link token or (b) an SMS from the phone number on record that includes the request's reference code. Possession of the registered phone is the verification factor; the school confirms guardian identity and phone at enrolment and **re-verifies phone numbers each school year** (numbers are recycled in Kenya).
- **Guards** in `convex/lib/auth.ts`, used by every function:
  - `requireMember(ctx, schoolId, minRole)` for staff functions;
  - `requireConsentToken(ctx, token)` for the consent page (SHA-256 hash lookup, expiry, revocation, HMAC header from the Consent Worker);
  - `requireWebhook(request, source)` for HTTP actions (§11).

---

## 5. Data model (Convex)

All school tables carry `schoolId` and every index starts with it, **except deliberate global indexes** used before the school is known: `memberships.by_token` (the caller's schools) and `memberships.by_email_status` (accepting invitations), both keyed to the verified caller; and, from M4, `consentRequests.by_refCode` (inbound SMS) and `consentRequests.by_tokenHash` (consent page), which are high-entropy and return one row.

| Table | Key fields | Notes |
|---|---|---|
| `schools` | `name`, `county`, `postalAddress`, `phone`, `email`, `legalEstablishment`, `learnerCount`, `staffCount`, `turnoverBand`, `dataLeadId`, `createdBy` (+ `plan`, `odpcRegistration` in later milestones) | Profile fields mirror Form DPR 1 Sections 1, 6 and 7. The ODPC fee category depends on staff count and turnover, not learners |
| `memberships` | `schoolId`, `email`, `name`, `role`, `status` (`invited`/`active`), `tokenIdentifier?`, `invitedBy?` | App roles (§4); indexes by school, school + token, school + email, token, email + status |
| `securityMeasures` | `schoolId`, `risk`, `safeguard`, `templateKey?` | Form DPR 1 Section 5 (risks and safeguards) |
| `processingActivities` | `schoolId`, `name`, `purpose`, `dataSubjects[]`, `dataCategories[]`, `sensitive[]` (Form DPR 1 Section 3 categories), `lawfulBasis` (DPA s. 30(1)), `retention`, `storage[]`, `templateKey?` | Record of processing (RoPA); Form DPR 1 Sections 2 and 3 |
| `suppliers` | `schoolId`, `name`, `service`, `country`, `activityIds[]`, `learnerScope` (`all`/`some`/`none`), `hasDpa`, `templateKey?` | Purpose and legal basis come from the linked activities; non-Kenyan countries fill Form DPR 1 Section 4. Answers "which learners are affected" when a supplier is breached (Chapter Two, Benefit 7) |
| `learners` | `schoolId`, `firstName`, `lastInitial`, `class`, `admissionRef`, `status` (`active`/`left`), `leftAt?` | Minimal: no birth certificate numbers or health data in v1 |
| `guardians` | `schoolId`, `name`, `phoneE164`, `phoneVerifiedAt`, `email?`, `preferredLanguage` | Phone normalised to E.164 (+254…) |
| `guardianships` | `schoolId`, `learnerId`, `guardianId`, `relationship`, `isPrimary` | Many-to-many; **these links are sensitive "family details"** (DPA s. 2), see §8 |
| `purposes` | `schoolId`, `key`, `title`, `plainDescription`, `lawfulBasis`, `requiresConsent`, `active` | For example "Photos on the school website" |
| `consentCampaigns` | `schoolId`, `title`, `purposeIds[]`, `audience`, `status`, `sentAt`, `closesAt` | |
| `consentRequests` | `schoolId`, `campaignId`, `learnerId`, `guardianId`, `refCode`, `tokenHash`, `expiresAt`, `status` | `refCode`: 6 characters of Crockford base32, unique among open requests |
| `consentRecords` | `schoolId`, `learnerId`, `guardianId`, `purposeId`, `decision` (`granted`/`refused`/`withdrawn`), `channel` (`link`/`sms`/`staff`), `phoneE164?`, `smsMessageId?`, `evidenceFileId?`, `noticeVersion`, `requestId?`, `at` | **Append-only.** Staff entries require an uploaded paper slip |
| `smsMessages` | `schoolId?`, `direction`, `phoneE164`, `body`, `providerMessageId`, `status`, `segments`, `costKes`, `at` | Idempotent on `providerMessageId` |
| `documents` / `documentVersions` | `kind`, `title`, `version`, `body` (Markdown), `source` (`ai`/`human`), `status` (`draft`/`approved`/`published`/`superseded`), `approvedBy`, `approvedAt`, `inputSnapshotHash`, `promptVersion` | AI drafts are never published without approval |
| `breaches` | `schoolId`, `title`, `discoveredAt`, `occurredAt`, `categories[]`, `affectedSubjects`, `realRiskOfHarm`, `status`, `notifiedOdpcAt?`, `subjectsNotifiedAt?`, `reportDraft` | §6.4 |
| `requests` | `schoolId`, `type`, `subject`, `receivedAt`, `dueAt`, `status`, `channel`, `notes` | `dueAt` per §9 |
| `tasks` | `schoolId`, `kind`, `title`, `dueAt`, `assigneeId?`, `doneAt?` | Onboarding checklist and reminders |
| `auditState` | `schoolId`, `seq`, `mac`, `keyId` | One document per school: the chain head |
| `auditEvents` | `schoolId`, `seq`, `at`, `actor`, `action`, `entityType`, `entityId`, `payloadHash`, `mac`, `keyId` | **Append-only**, no personal data (ids and hashes only), so erasure never breaks the chain |
| `auditHeads` | `schoolId`, `date`, `seq`, `mac`, `sentTo[]`, `sentAt` | Daily heads delivered to the owner and a second recipient |
| `subscriptions` / `payments` | `plan`, `billing` (`annual`/`termly`), `status`, `termStart`, `termEnd`; `amountKes`, `phoneE164`, `checkoutRequestId` (unique), `mpesaReceipt?`, `status` | Idempotent on `checkoutRequestId` |
| `backupRuns` (global) | `startedAt`, `finishedAt`, `objectKey`, `bytes`, `sha256`, `keyId`, `status`, `restoreTestedAt?` | Backup evidence |
| `leads` (global, M2) | `kind` (`founding`/`walkthrough`/`question`/`health_check`), `name`, `school`, `phone` (E.164), `email?`, `learners?`, `plan?`, `message?`, `healthCheck?` (`answers`, server-computed `score`), `marketingConsent`, `privacyNoticeVersion`, `convertedAt?`; index `by_phone` | Website enquiries and Health Check reports. `leads.submit` (action) verifies a Cloudflare Turnstile token, then internal `leads.record` validates, normalises and rate-limits (60 per hour site-wide, 3 per phone per day); honeypot; Health Check answers only on `health_check` leads and always complete; deleted after 12 months unless converted; `eraseByPhone` for erasure requests. Stored in Convex Cloud production (ADR-12) |

**Files** (paper consent slips, uploaded policies, evidence packs) live in Convex file storage on the same host as the primary data (§8) and are **served only through an authenticated HTTP action** that checks membership and streams the file. Convex storage URLs, which are public to anyone holding them, are never sent to the client.

---

## 6. Key flows

### 6.1 Onboarding and registration readiness (M3)

1. Owner signs up (Clerk, MFA) and creates the school in Linda (`schools.create`), becoming its owner; staff join by email invitation.
2. Guided setup asks plain-language questions (what you collect, why, where it is kept, who you share it with) and pre-fills **processing activities**, **purposes** and **suppliers** from Kenyan school templates.
3. The readiness engine maps answers to the ODPC registration form fields and the fee tier, and produces a **Registration Pack**.
4. **"Registration-ready"** means: every readiness checklist item complete, a Registration Pack generated, and a privacy notice approved. This is the condition behind the Ready-in-14 Promise.

### 6.2 Consent campaign (M4)

```mermaid
sequenceDiagram
  participant S as Staff
  participant L as Linda (Convex)
  participant AT as Africa's Talking
  participant P as Parent
  S->>L: Launch campaign (purposes, classes)
  L->>L: Action creates consentRequests (refCode, token from a CSPRNG)
  L->>AT: Send SMS per guardian
  AT->>P: Kilimani Academy asks consent for Amani W.<br/>1 Photos on website 2 School trips<br/>Reply: LINDA 7KQ4MX 1 YES 2 NO<br/>or open linda.co.ke/c/…
  alt Smartphone
    P->>L: Opens link (zero-JS page), chooses per purpose
  else Basic phone
    P->>AT: LINDA 7KQ4MX 1 YES 2 NO
    AT->>L: Inbound SMS webhook (keyword LINDA)
    L->>L: Match sender phone + refCode, parse
  end
  L->>L: Append consentRecords + auditEvents (same transaction)
  L->>AT: Confirmation SMS with summary and how to withdraw
```

- **Keyword routing:** replies start with `LINDA` (the shared-shortcode keyword). Grammar, case-insensitive and tolerant of spacing: `LINDA <REF> <n> <YES|NO|Y|N|NDIO|HAPANA> …`, `LINDA <REF> ALL YES`, `LINDA <REF> ONDOA` or `LINDA <REF> WITHDRAW` (withdraw everything). `STOP` is avoided because carriers treat it as a bulk-SMS opt-out.
- **Reference codes:** 6 characters of Crockford base32 (about 1 billion values), unique among open requests, generated with a cryptographically secure generator **inside an action** (Convex queries and mutations use a seeded generator).
- **Messages:** sent SMS show only the child's first name and last initial. Typical requests are two SMS segments; the per-school SMS budget counts segments. Reply cost to parents depends on the shortcode's rating; zero-rated replies are preferred and recorded in ADR-4.
- **Delivery failures:** failed delivery reports trigger one retry; then the next guardian is tried; then the request is flagged for staff to collect a signed paper slip (recorded with `channel: "staff"` and an uploaded scan).
- **Duplicates:** inbound messages are idempotent on the provider message id; a repeated identical decision is ignored.
- **Several children:** one guardian with several children receives one request (one reference code) per child.
- **Two guardians who disagree:** the **most protective decision wins** (any refusal or withdrawal by a linked guardian means "no" for that purpose), and the conflict is flagged for staff.
- **Withdrawal at any time** (DPA s. 32(2)): by SMS at any time, through the consent link (the token stays valid for withdrawal after it expires for granting), or recorded by staff.
- The notice version shown or sent is stored with each record.
- **As built (M4a):**
  - Endpoints (`convex/http.ts`): `POST /sms/inbound/<AT_WEBHOOK_SECRET>`, `POST /sms/delivery/<AT_WEBHOOK_SECRET>`, `GET|POST /c/<token>` (through the Consent Worker, which adds `X-Linda-Proxy: <CONSENT_PROXY_SECRET>`).
  - The link token is never stored, so **reminders and the delivery retry carry the reference code and reply instructions only**; the first link keeps working.
  - Messages from numbers that match no guardian get **no reply** (the shortcode cannot be used to probe codes). A reply from a known guardian that cannot be read gets a help SMS.
  - After a campaign closes (30 days), refusals and withdrawals still count; grants need a new request.
  - Without `AT_API_KEY` every SMS is recorded as `simulated` and never sent.
  - `consentStatus` (one row per learner × purpose, written only by `recordDecisions`) holds the current answer; lists and tallies read it instead of every record. A grant older than its purpose's validity counts as waiting.
  - Request statuses: `queued → sent → answered`; a failed first send or delivery report → one retry (reply instructions only) → `failed` (paper slip); `queued|sent → closed` after 30 days or when the learner leaves. Only an SMS of kind `request` moves this machine.
  - SMS retention: messages from numbers that match no guardian are deleted after 30 days, all others after 13 months; consent records keep the phone and time as evidence.
  - Request paths contain consent tokens and the webhook secret: Cloudflare and Convex request logs must stay access-restricted and short-lived.
  - Crons (`convex/crons.ts`): reminders and retries hourly; close expired requests daily; re-consent drafts daily (staff send them).

### 6.3 Policy drafting (M5)

1. Staff picks a document type. Linda builds an **input snapshot from structured fields only**. **This is the canonical list of everything sent to the AI** (other documents refer here):
   - school name and county;
   - processing activities: data categories, purposes, lawful bases, retention periods;
   - consent purposes (titles and plain descriptions);
   - supplier names, services and countries, whether a written agreement is on file, and whether the supplier acts largely for itself (payments, banking, social networks).

   **No learner, guardian or staff personal data and no free-text notes.** Every string in the snapshot is checked: a phone number (mobile or landline), email, honorific with a name ("Mrs Otieno"), 7 to 9-digit ID or admission number, or two consecutive words of a staff member's or guardian's name blocks drafting until it is changed. The error names the record and field, never the text.
2. A Convex action calls the Claude API (`claude-opus-5-5`, 4-minute timeout, one retry) with a fixed, versioned prompt that names the sections of the Act to apply (principles, rights, notice, consent, children, security, processors, breach, transfers), and returns Markdown. The same checks run on the output, which must also keep every contact placeholder; on a refusal, an error or a failed check the template draft is used and the user is told why.
3. Contact details (DPO name, phone, address) are inserted **after** generation from the school profile, never sent in the prompt.
4. The draft is stored as `documentVersions(status=draft, source=ai)` with the snapshot hash, prompt version and model. A new version supersedes an unapproved draft. A `data_lead` or `owner` must approve the latest version (not while a contact detail is missing) and can publish only the approved version; approval and publication are audit events whose payload includes the text's hash.
5. Output is rendered as sanitised Markdown, never HTML. The model has no tools.

### 6.4 Breach response (M6)

- Logging a breach starts the clock from `discoveredAt`. If `realRiskOfHarm` is true, the breach shows a live 72-hour countdown with reminders at +24 h, +48 h and +66 h and is overdue at +72 h (DPA s. 43(1)(a)); the reminders are derived from the deadline in the app and on Home (M6), and reach staff by email once the daily email exists (M9). If notification is late, Linda requires the reasons the Act asks for (s. 43(2)) before recording it, and a breach with a real risk of harm cannot be closed until the ODPC report is recorded.
- Breach and request records hold personal data, so they share the consent hub's residency gate (`requireConsentHub`): production refuses writes until Kenyan hosting is live; the demo and the development deployment have them.
- Linda pre-fills every field of the ODPC breach form and drafts the **written notice to affected parents** required by s. 43(1)(b). The school submits to the ODPC and records the time.
- If a breach occurs at Linda itself (as processor), Linda notifies each affected school within **48 hours** (s. 43(3)).

### 6.5 Parents' requests (M6)

`dueAt` per §9 (`convex/lib/deadlines.ts`: Cap. 2 s. 57 counting in East Africa Time, Sundays and dated public holidays skipped). A request is "due soon" from 80% of its window and overdue after it; open requests and unreported breaches appear, soonest first, on Home and in Incidents, and in the daily email (M9). Closing records the outcome (done or refused, with the reason).

### 6.6 Evidence pack (M7)

One click exports a PDF + JSON bundle: registration status, processing activities, suppliers, current published documents, consent coverage per purpose, breach and request logs, and the audit-chain verification result with the latest head.

**As built (M7, deviation):** the pack is generated in the signed-in app for data leads and owners, printed or saved as a PDF from the browser, and downloaded as JSON; it is not stored and served through the authenticated file route. Requesters' names and contacts are left out; breach titles and reasons are included as written. The audit result is included once an owner has verified the chain in that browser tab. Verification catches edits, insertions and deletions anywhere in the chain; removal of the newest events together with a rolled-back head is caught only against the daily head sent to two recipients, which arrives with the email sender (M9).

### 6.7 Billing (M8)

Owner chooses a plan → STK Push to the owner's phone → Daraja callback to a Convex HTTP action (secret path) → Linda calls **STK Push Query** with the `CheckoutRequestID` and activates only on a confirmed success → receipt by email and SMS. Processing is idempotent on `CheckoutRequestID`. Before M8, founding-school deposits are taken through a Lipa na M-Pesa Till and recorded manually (§13).

**As built (M8a):** `convex/billing.ts`, `convex/lib/billing.ts`, `convex/lib/daraja.ts`. Self-serve plans are Essentials and Complete (Concierge is sold by application and exceeds M-Pesa transaction limits); Paybill by default, a Till with `DARAJA_TILL`. The callback is `/pay/callback/<secret>` (Daraja rejects callback URLs containing "mpesa" or "query"). One payment may wait per school; prompts are limited to 5 per phone and 10 per school a day; only Safaricom mobiles (07…, 01…) are accepted; payments and the owner's phone are shown to the owner only. A callback the query contradicts is ignored (tested). The query maps only Daraja's "still processing" answers to pending; any other error is unknown. A payment is confirmed after 90 seconds and by a 5-minute cron; after 30 minutes a clean "still processing" fails it, but any doubt (an unreachable Daraja, or a callback receipt) makes it **unconfirmed**, never failed: the owner is told not to pay again and the cron keeps checking. A termly payment covers four calendar months; paying early extends the current term on the same plan, and the plan can change only when the term ends. Receipts go by SMS now and by email once the sender exists (M9). Without Daraja credentials, payments are refused unless `BILLING_SIMULATE=1` (development deployments only), so missing settings can never give a plan away.

### 6.8 Data lifecycle

| Event | What happens |
|---|---|
| Learner leaves | Marked `left`; consent requests stop; personal fields erased after the school's retention period (default: end of the following school year), leaving pseudonymous consent records (ids and hashes) as evidence |
| Erasure request | Personal fields erased or replaced with a hash. On append-only `consentRecords`, erasing `phoneE164` (and other personal fields) is the **only** mutation ever allowed, and it is itself an audit event. Audit events hold ids and hashes only, so erasure never breaks the chain |
| Contract ends | The owner can export everything; Linda deletes the school's data from the primary store, files and Clerk organization within 30 days; backups age out within 35 days |
| SMS logs | Kept 12 months, then message bodies removed (metadata kept for billing) |
| Website leads (`leads`) | Deleted after 12 months unless the lead became a customer (daily cron `purge expired leads`); marketing follow-up only with express, unticked-by-default consent (DPA s. 37); erased on request |

---

### 6.9 Supporting features promised in the offer

| Feature | Milestone | Design note |
|---|---|---|
| Termly re-consent autopilot | M4 | At the start of each term, a campaign is drafted automatically for new learners and for purposes whose notice changed; staff confirm before sending |
| Registration renewal tracker | M7 | The certificate number and expiry are recorded on the Registration Pack (`schools.setRegistration`). From 60 days before expiry Home counts down to the last day to apply, 30 days before expiry (the ODPC requires renewal at least 30 days before expiry); "renewal overdue" after it, "expired" after expiry. Email reminders at 60 and 30 days come with the email sender (M9) |
| Staff briefing and quiz | M9 | Recorded briefing + 10-question quiz; completion per staff member shown on the dashboard |
| Board compliance report | M7 | Termly one-page report from the same figures as the evidence pack, printed or saved as a PDF from the browser |
| Parent Trust page | M7 | Public page per school showing **school-level information only**: registration status, the published privacy notice, the purposes the school asks consent for, and how to contact the school or withdraw consent. No learner, guardian or staff data. Public at `/trust/<schoolId>` only while a data lead or owner has published it (`schools.setTrustPublished`, audited, reversible); otherwise the address shows nothing |

## 7. Audit trail (keyed, tamper-evident)

```
mac_n       = HMAC-SHA-256(K_school(keyId_n), encode("linda-audit-v1", keyId_n, mac_{n-1}, seq_n, at_n,
                                                  actor_n, action_n, entityType_n, entityId_n, payloadMac_n))
payloadMac_n = HMAC-SHA-256(K_school, "payload|" + canonicalJson(payload_n))
K_school    = HMAC-SHA-256(K_master(keyId), "linda-audit-v1:" + schoolId)
```

- `encode` is a canonical, length-prefixed encoding (no ambiguous concatenation) that starts with the format version and the key id, so neither can be changed without breaking the MAC.
- **Payloads are digested with the school key**, never stored and never plainly hashed: a plain SHA-256 of a phone number could be brute-forced.
- **Keys and rotation.** `AUDIT_KEY` (base64, at least 32 bytes) with `AUDIT_KEY_ID` signs new events; each deployment has its own. On rotation, the retired key stays in the environment as `AUDIT_KEY_<ID>` (for example `AUDIT_KEY_PROD_K1`), and verification looks up each event's recorded `keyId`. Master keys live only in the backend environment, separate from the backup key, with an offline copy in Kenya.
- **Verification** (`audit.verify`, owners only) is an action that reads the chain 500 events at a time, re-computes every MAC from the one before, and finally checks that the chain ends exactly at the stored head (`auditState`). Edits, gaps, deletions anywhere, a wrong or missing key, and removal of the newest events are all detected.
- **Same transaction:** every mutation that changes consent, requests, breaches, documents, membership or billing calls `appendAudit()` (built in **M3**), which reads and updates the school's single `auditState` head and inserts the event atomically. Convex's optimistic concurrency serialises writers per school; a burst of 1,000 SMS replies to one school is part of the load test (§14).
- **Daily head:** a cron emails the latest `seq` and `mac` to the owner and a second recipient chosen by the school.
- **What it protects against:** anyone who can modify the database but not read the backend secrets cannot forge a valid chain; and anyone (including the operator) who rewrites history **before** the last delivered head is detected, because the owner holds independent copies of the heads. Events after the last delivered head are protected only by the key.
- **Third-party verification:** an inspector can verify the chain only with `K_school`. On a lawful request, Linda runs verification and, if needed, discloses `K_school` for that school only, under a documented procedure.

---

## 8. Data residency and transfers

**The law:**

- Data Protection (General) Regulations 2021, **reg. 26(1)–(2)(e)**: personal data processed to offer early childhood or basic education must be processed through a server and data centre in Kenya, **or** at least one serving copy must be stored in a Kenyan data centre.
- DPA **s. 48**: transfers out of Kenya need proof of appropriate safeguards (or another s. 48 ground).
- DPA **s. 49(1)**: sensitive personal data may be processed outside Kenya only with the data subject's consent and confirmed safeguards. Guardian–child links are "family details including names of the person's children" (s. 2), which is **sensitive personal data**.

**Decision (ADR-7):** **production personal data is processed in Kenya.** Convex is open source and self-hostable, so production runs on **self-hosted Convex in a Nairobi data centre**, with files stored there too, and encrypted nightly backups in a second Kenyan location. This satisfies reg. 26 directly and avoids sending sensitive family details abroad. The code is identical on Convex Cloud and self-hosted Convex.

| Data flow | Where | Legal basis / safeguard |
|---|---|---|
| School, learner, guardian, consent data and files | Self-hosted Convex, Nairobi (production) | Processed in Kenya (reg. 26) |
| Development and preview data | Convex Cloud | **Synthetic data only**; no real school data ever |
| Staff identity (names, emails, sessions) | Clerk (US) | s. 48 safeguards: Clerk's data processing agreement; staff are adults; no learner data |
| Policy drafting | Anthropic (US) | No personal data sent (§6.3) |
| SMS | Africa's Talking (Kenya) | Processor agreement |
| Payments | Safaricom M-Pesa (Kenya) | Processor agreement |
| Web traffic and security headers | Cloudflare (global edge) | Request metadata only; no personal data stored |
| Email (audit heads, alerts) | Email provider (to be selected) | Staff email addresses only; s. 48 safeguards |

**Feasibility and fallback decision:** self-hosted Convex is a single node backed by Postgres (or SQLite) and S3-compatible file storage; Linda owns its patching, TLS, monitoring, uptime, upgrades and DDoS protection (Cloudflare in front). To retire this risk early, **M3 includes a self-hosting spike** (stand up an instance, deploy, export, restore) and an operations note (RTO 4 hours, RPO 24 hours, monthly patch window, uptime monitoring and alerting, named on-call: Jason). **Decision date: end of M3.** If the spike fails, switch to the fallback below and record it in ADR-7.

**Launch gate:** an advocate confirms this analysis (including reg. 26, s. 49 and whether staff data at Clerk needs further safeguards) before any real school data is entered. If self-hosting proves impractical, the fallback is Convex Cloud + a Kenyan serving copy (reg. 26(1)(b)) + **separate, unbundled parental consent for processing outside Kenya** (s. 49(1)); that fallback needs its own legal sign-off.

**Linda's own obligations:** Linda is a data processor for each school. Before launch: a Data Processing Agreement with each school, ODPC registration of Linda as a data processor, Linda's own DPIA (s. 31), and a DPIA template for schools.

---

## 9. Legal deadlines encoded in the system

| Obligation | Deadline | Source |
|---|---|---|
| Breach notification to the ODPC (real risk of harm) | 72 hours from awareness; reasons required if late | DPA 2019 s. 43(1)(a), s. 43(2) |
| Breach notice to affected data subjects | Within a reasonably practical period | s. 43(1)(b) |
| Processor (Linda) to controller (school) | Within 48 hours where reasonably practicable | s. 43(3) |
| Data access request | 7 days | Data Protection (General) Regulations 2021, reg. 9(4) |
| Rectification | 14 days | reg. 10(4) |
| Erasure | 14 days | reg. 12(3) |
| Objection | 14 days | reg. 8(3) |
| Restriction | 14 days | reg. 7(3) |
| Portability | 30 days | reg. 11(3) |
| ODPC registration certificate | Valid 24 months; renew at least 30 days before expiry (Linda reminds at 60 and 30 days) | ODPC FAQs |

Day-counted deadlines follow the Interpretation and General Provisions Act (Cap. 2), s. 57: the day of receipt is excluded, and a deadline whose last day falls on a Sunday, public holiday or official non-working day moves to the next day that is not one of those. Hour-counted deadlines (72 h, 48 h) run continuously. All times are stored in UTC and shown in Africa/Nairobi. Kenyan public holidays are maintained in a dated table. Linda counts Saturdays (only Sundays and gazetted public holidays move a deadline), the earlier and safer reading of "official non-working days"; holidays set by gazette notice are added only once gazetted, so a deadline can only fall earlier than the true one, never later.

---

## 10. Promises made in the APT 4900UB documents (must ship)

The approved Project Selection and Chapters One and Two commit the product to the following. Each must be true in the shipped system (or a recorded ADR must explain the deviation, for Chapter Three to reflect):

**Features**

- [ ] Registration readiness mapped to the Kenyan Act and ODPC fee tiers
- [ ] Two-way SMS consent per child and per purpose (secure link on smartphones, YES/NO reply on basic phones); withdrawal at any time; each decision recorded with a timestamp and phone number
- [ ] AI drafting grounded in the school's data map and the text of the Kenyan Act; **human approval before publication**; only the canonical non-personal metadata in §6.3 sent to the AI
- [ ] Breach log with a 72-hour countdown and a pre-filled ODPC report
- [ ] Parents' request tracker with legal deadlines
- [ ] Readiness dashboard and one-click evidence pack
- [ ] Keyed tamper-evident audit trail (HMAC-SHA-256) with the latest value sent to the owner daily
- [ ] Role-based access and encryption
- [ ] Supplier list inside the data inventory, with purpose and legal basis, showing which learners are affected
- [ ] Published termly price, paid through M-Pesa
- [ ] Nightly encrypted copy in a Kenyan data centre (delivered as the Kenyan backup; primary processing is also in Kenya, ADR-7)
- [ ] Responsive, mobile-first interface (phone and tablet)

**Evaluation measures (Chapter Two, Table 2.2)**

- [ ] Share of learners with a recorded, current consent per purpose
- [ ] Cost per school per year compared with consultancy
- [ ] OWASP ASVS checks passed; tampering detected in tests
- [ ] Time to produce an evidence pack; deadlines met
- [ ] System Usability Scale score; task completion time
- [ ] Records needed for registration found in one place
- [ ] Share of suppliers recorded with purpose and legal basis
- [ ] Response time with many schools active (performance and scalability)

**Study commitments (Chapter One, Table 1.2)**

- [ ] USIU-Africa Institutional Review Board approval and a NACOSTI research licence **before testing with participants**
- [ ] Synthetic data only in development and testing
- [ ] Legal templates reviewed by a Kenyan advocate; clear "not legal advice" disclaimers
- [ ] Three pilot schools (Project Selection), recruited through the Kenya Private Schools Association and personal networks

---

## 11. Security model

**Assets:** children's and guardians' personal data (including sensitive family details), consent evidence, school documents, staff accounts, payment records, backend secrets.

| Threat | Control |
|---|---|
| Cross-tenant data access | `requireMember` on every function; school-scoped indexes; CI tests call every function as a member of another school and expect rejection |
| Account takeover | MFA for all staff; session lifetime limits; new-device emails |
| Forged consent | Link tokens: 128-bit from a CSPRNG (generated in actions), stored as SHA-256 hashes, expiring, revocable. SMS: sender phone must match the guardian and the reference code. Rate limits per phone, per code and per IP |
| Webhook spoofing | **Clerk:** Svix signature + `svix-id` dedupe. **Africa's Talking** (callbacks are unsigned): long random secret path segment, idempotency on the provider message id, and every inbound message must match a known guardian phone and open reference code. **Daraja** (unsigned callbacks): secret path, then STK Push Query before trusting any payment |
| Consent page abuse | Cloudflare rate limiting at the Consent Worker; Turnstile on the form if abuse appears |
| Tampering with history | HMAC chain with off-database key + daily heads to two recipients (§7) |
| Unlawful transfer | Primary processing in Kenya; no personal data to the AI; sub-processor safeguards (§8) |
| Prompt injection | Structured fields only; no tools; sanitised Markdown output; human approval |
| XSS / clickjacking | React escaping; no raw HTML except sanitised Markdown; strict CSP via `_headers` allowing only Clerk, Convex (`https` and `wss`) and Turnstile origins; `frame-ancestors 'none'` |
| Public file URLs | Files served only through the authenticated HTTP action (§5) |
| Abuse and cost attacks | `@convex-dev/rate-limiter` on public functions; Turnstile on the health check; per-school SMS budgets |
| Secrets exposure | Secrets only in backend and Cloudflare environment settings; never in the client bundle; `.dev.vars` git-ignored; secret scanning and dependency audit in CI |
| Key loss or compromise | Separate keys for the audit chain and backups, each with a `keyId` and a written rotation procedure; the backup private key is held offline in Kenya with an escrow copy (§12) |
| Data loss | Self-hosted database backups + nightly encrypted Kenyan backup (created and encrypted on the Nairobi host) + monthly restore test |

Verification target: **OWASP ASVS 5.0 Level 2** for the app, checked per release.

---

## 12. Backups (Kenya)

Nightly, a cron job **on the Nairobi production host itself** takes a full snapshot (`convex export`, including files), encrypts it **on that host before anything leaves it** to an **X25519 public key** (age format), uploads it to a second Kenyan location and deletes the plaintext; the snapshot never passes through CI or any service outside Kenya; `backupRuns` records size, SHA-256 and `keyId`. Only the public key is on the server. The private key is kept offline in Kenya with an escrow copy, so backups stay readable if the primary is lost and stay unreadable if the server is compromised. Backups are kept 35 days. A monthly restore test decrypts the latest backup into a scratch deployment and compares record counts and hashes.

---

## 13. Environments, delivery and launch gates

| Environment | Web | Backend | Data |
|---|---|---|---|
| Local | `bun run dev` | Convex Cloud dev deployment | Synthetic only |
| Preview | Cloudflare preview URLs per PR | Convex Cloud preview deployments | Synthetic only |
| Production | Cloudflare Workers, custom domain | Self-hosted Convex, Nairobi (ADR-7) | Real school data after the launch gates |

- **CI (GitHub Actions):** typecheck, lint, unit tests (Vitest), Convex function tests, dependency audit, secret scanning; end-to-end smoke tests (Playwright) from M2.
- **Deploy (web):** Cloudflare Workers Builds from `main` builds and deploys the static site and the Consent Worker. It holds no backend credentials.
- **Deploy (backend):** during M1–M7, Convex Cloud (synthetic data) deploys from GitHub Actions with a `CONVEX_DEPLOY_KEY` secret. For production (self-hosted, ADR-7), the backend deploys from a **protected GitHub Actions environment with manual approval**, using `CONVEX_SELF_HOSTED_URL` and `CONVEX_SELF_HOSTED_ADMIN_KEY`; the admin key (which can read all production data) is never stored in Cloudflare. (Convex Cloud preview deployments may need a paid plan; confirmed in M1.)
- **Observability:** Cloudflare Workers observability; Convex logs; alerts on the inbound SMS webhook and the payment callback.

**Launch gates (before any real school data):**

1. Production hosting in Kenya live (ADR-7) and the Kenyan backup restore-tested.
2. Advocate sign-off on §8, the Terms, the Privacy Policy and the Data Processing Agreement.
3. Linda registered with the ODPC as a data processor; Linda's DPIA complete.
4. For research activities (usability testing, pilot evaluation): USIU-Africa IRB approval and a NACOSTI licence.
5. Security review against OWASP ASVS Level 2 with no high findings.

Before these gates, revenue can still start: **founding-school deposits** (fully refundable) can be taken through a Lipa na M-Pesa Till once the marketing site is live, with onboarding scheduled after launch.

---

## 14. Testing strategy

| Layer | Tooling | What is proved |
|---|---|---|
| Unit | Vitest | Reply parser (including Kiswahili and malformed replies), deadline calculator (Cap. 2 s. 57, holidays), HMAC chain and canonical encoding, readiness scoring, phone normalisation |
| Backend | `convex-test` | Every function's authorisation (including cross-tenant denial), audit events written in the same transaction, idempotent webhooks |
| End to end | Playwright | Sign-up → onboarding → consent campaign → link and SMS replies → evidence pack |
| Visual and responsive | Browser QA at 375, 744, 1024 and 1440 px | Layout, motion, iOS/iPadOS conventions, no overflow |
| Accessibility | axe in Playwright + manual VoiceOver and TalkBack pass | WCAG 2.2 AA |
| Load | k6 or equivalent against preview | Response time with many schools active; 1,000 SMS replies to one school (audit-head contention) |
| Security | OWASP ASVS checklist, dependency audit, manual review per PR | No high findings at release |

---

## 15. Architecture decision records

| # | Decision | Alternatives considered |
|---|---|---|
| ADR-1 | Convex as the only backend | A separate Worker API + D1: more moving parts, no realtime, more auth surface |
| ADR-2 | Clerk for staff identity only; **schools, memberships and roles in Convex**, joined by verified-email invitations (revised in M3) | Clerk Organizations with membership webhooks (Svix verification, ordering, nightly reconciliation: more moving parts for no gain); roles in Clerk (custom roles are plan-gated) |
| ADR-3 | Parents act without accounts (token or phone + reference code) | Parent accounts: adoption collapses on basic phones |
| ADR-4 | Shared shortcode with the `LINDA` keyword, 6-character reference codes, zero-rated replies preferred | Dedicated shortcode: expensive and slow; USSD: higher cost per session, revisit after launch |
| ADR-5 | AI receives structured, non-personal metadata only | Full records for "better" drafts: unlawful transfer risk, no quality gain |
| ADR-6 | HMAC chain with canonical encoding + daily heads to two recipients | Plain hash chain (forgeable with database access); blockchain anchoring (cost without benefit at this scale) |
| ADR-7 | **Production processing in Kenya on self-hosted Convex**; Kenyan encrypted backups | Convex Cloud + Kenyan serving copy + s. 49 parental consent for transfer (fallback, needs legal sign-off) |
| ADR-8 | M-Pesa STK Push confirmed by STK Push Query, idempotent on `CheckoutRequestID` | Trust callbacks alone (unsigned); Transaction Status Query (asynchronous, also unsigned) |
| ADR-9 | **Files in Convex file storage with the primary data in Kenya**, served through an authenticated route. Chapter Two (Figure 2.5) shows Cloudflare R2; R2 has no Kenyan location, so it holds only public marketing assets. Chapter Three will reflect this | R2 for school files (data would leave Kenya); public Convex storage URLs (anyone with the link can read) |
| ADR-10 | Static assets with `_headers`; a Worker only for `/c/*` (consent page proxy, rate limiting) | A Worker in front of every request (more latency and code for no benefit) |
| ADR-11 | Consent page as zero-JavaScript HTML rendered by a Convex HTTP action | The React SPA (too heavy for basic smartphones on 3G) |
| ADR-12 | **Website enquiries in Convex Cloud production** (`perfect-iguana-221`) from M2; the Health Check is scored in the browser and only sent when the director books a walkthrough | Waiting for the Nairobi deployment before taking any enquiry (no first dollar for months); a third-party form service (another processor, no shared validation). Directors' contact details are not basic education data (reg. 26); the transfer is disclosed in `/privacy` and relies on s. 48(c). No school or learner data goes to this deployment: consent-hub writes require `CONSENT_HUB=1`, which only the development deployment (synthetic data) sets until the Nairobi deployment passes the launch gate, and the Consent Worker points at the development deployment |
