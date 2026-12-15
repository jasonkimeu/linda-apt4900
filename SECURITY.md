# Security Policy

Linda handles children's personal data and the evidence schools use to prove they protect it. Security is a product requirement, not a feature. This file explains how to report a problem and how Linda is built to be safe. The full threat model is in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) §11.

> **Stage: pre-launch. The application is built through Milestone 8a.** Each control below is marked with the milestone that shipped it; a control marked *planned* is not built yet.

---

## Reporting a vulnerability

Use GitHub's **private vulnerability reporting** on this repository (Security → Report a vulnerability). A dedicated `security@` address will replace this once Linda's domain is live. You will receive an acknowledgement within **3 business days**.

Please include:

- what you found and where (URL, request, screenshot)
- the steps to reproduce it
- what an attacker could do with it
- how you would like to be credited, if at all

Please do **not** open a public GitHub issue, and do not share the finding with anyone else until it is fixed.

### Rules for research

- Use only your own accounts and **synthetic data**. Never test against a real school's account.
- If you encounter real personal data (a child's, a parent's or a staff member's), **stop immediately**, do not keep or share it, and tell us in your report.
- Do not degrade the service for others (no denial-of-service, no high-rate scanning of production).
- Do not send SMS to phone numbers you do not own.

If you follow these rules in good faith, we will not take legal action against you or report you to the authorities over your research. We cannot waive anyone else's rights, or the law itself (including the Computer Misuse and Cybercrimes Act, 2018).

### Out of scope

- Third-party services Linda relies on (see the sub-processor table). Report those to the provider, and tell us too if it affects Linda.
- Findings that require an already-compromised device or browser.
- Missing headers or best practices with no demonstrated impact; scanner output without a working proof of concept.

---

## How we respond

1. Acknowledge within 3 business days.
2. Assess severity and impact; contain critical issues within 24 hours.
3. Fix, verify and deploy; add a regression test.
4. **If personal data was exposed**, Linda (as data processor) notifies each affected school (the data controller) without delay and, where reasonably practicable, **within 48 hours** of becoming aware (Data Protection Act, 2019, s. 43(3)), with the facts the school needs to meet its own duty to notify the Data Commissioner within 72 hours (s. 43(1)).
5. Credit the reporter if they wish.

---

## Security posture

### Data protection by design

- **Processing in Kenya:** production school, learner and guardian data is processed on self-hosted infrastructure in a Nairobi data centre, with nightly backups created and encrypted on that host and stored in a second Kenyan location. Staff identity data is held by Clerk in the United States under contractual safeguards. This meets the Data Protection (General) Regulations, 2021, reg. 26 for basic education data, and keeps sensitive family details (s. 2) in Kenya (`docs/ARCHITECTURE.md` §8, subject to advocate sign-off before launch).
- **Development uses synthetic data only.** No real school data is ever entered in development or preview environments.
- **Data minimisation:** Linda stores the minimum needed for consent and rights handling. No birth certificate numbers or health data in v1. SMS show only a child's first name and last initial.
- **No personal data to AI:** policy drafting sends only the canonical list in `docs/ARCHITECTURE.md` §6.3 (structured, non-personal metadata only) to the AI provider.
- **Retention:** learners who leave are erased after the school's retention period; SMS bodies are removed after 12 months; a school's data is deleted within 30 days of contract end and backups age out within 35 days.
- **Encryption:** TLS for all traffic; encrypted storage; backups encrypted to a public key whose private key is held offline in Kenya.

### Access control

- **Tenant isolation:** every server function checks that the caller is a member of the school whose data it touches. Cross-tenant tests run in CI.
- **Roles:** owner, data lead, staff, viewer. **Only the owner** can manage billing, people, and deletion of the school or its data. Approving and publishing documents is restricted to the owner or data lead.
- **Multi-factor authentication** for all staff accounts.
- **Parents have no accounts.** They act through expiring, single-purpose link tokens (stored only as hashes) or by SMS from the phone number on record plus a 6-character reference code, with rate limits.
- **Files are never publicly linked.** Every file is served through an authenticated route that checks the caller's membership.

### Integrity and evidence

- **Tamper-evident audit trail:** every compliance-relevant change is chained with HMAC-SHA-256 using a key held outside the database, and the latest chain value is emailed daily to the school owner and a second recipient. Anyone who can change the database but not read the server's secrets cannot forge the chain, and anyone who rewrites history before the last delivered value is detected.

### Application security

- **(M1, implemented)** `scripts/postbuild.mjs` generates `_headers` at build time: a strict Content-Security-Policy whose `script-src` pins the SHA-256 of every inline script, with the exact Clerk and Convex hosts derived from the build's public configuration; the build fails if any script is unaccounted for. The same rule sets HSTS, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy and Permissions-Policy on every static response.
- **(M2, implemented)** The postbuild step also fails if any Convex host compiled into the bundle is missing from `connect-src`. The public lead form is the only unauthenticated write. `leads.submit` is an action that first verifies a Cloudflare Turnstile token with siteverify (secret only in Convex, fails closed if missing), then calls the internal `leads.record` mutation, which validates and normalises every field, recomputes Health Check scores, and rate-limits writes (60 per hour site-wide, 3 per phone number per day). A honeypot drops bot submissions silently, enquiries are deleted after 12 months, and erasure is an internal-only function. Without a Clerk key (demo mode) the CSP allows no Clerk origins at all.
- *(planned)* Strict Content Security Policy (allowing only Linda, Clerk, Convex and Cloudflare Turnstile origins), HSTS, `frame-ancestors 'none'`, `Referrer-Policy` and `Permissions-Policy` on every static asset (via `_headers`), and set by the Consent Worker on every consent-page response, which uses a script-free CSP and `Referrer-Policy: no-referrer` because the page URL carries a token.
- Webhooks: Clerk verified by Svix signature; Africa's Talking (unsigned callbacks) through a secret path, idempotency and matching against known phones and open reference codes; M-Pesa (unsigned callbacks) through a secret path and an STK Push Query before any payment is trusted.
- AI output rendered as sanitised Markdown only; never executed or rendered as raw HTML; drafts require human approval.
- Rate limiting on every public endpoint; bot protection on the public Health Check.
- Secrets live only in server and Cloudflare environment settings, never in the repository or the client bundle; secret scanning and dependency auditing in CI.
- Each release is checked against **OWASP ASVS 5.0 Level 2**.

### Sub-processors (planned)

| Provider | Purpose | Data | Location |
|---|---|---|---|
| Nairobi data centre (to be selected) | Self-hosted application database, functions and files | All school data | Kenya |
| Second Kenyan location (to be selected) | Encrypted backups | Encrypted copy of school data | Kenya |
| Convex (cloud) | Development and preview only | Synthetic data only | United States |
| Clerk | Staff authentication | Staff names, emails, sessions | United States |
| Cloudflare | Web hosting, consent-page proxy, security headers | Request metadata | Global edge network |
| Africa's Talking | SMS | Guardian phone numbers, message text | Kenya |
| Safaricom (M-Pesa Daraja) | Payments | Payer phone number, amounts | Kenya |
| Anthropic | AI drafting | School metadata only; no personal data | United States |
| Email provider (to be selected) | Daily audit values, alerts, invitations | Staff email addresses | To be confirmed |

---

## Supported versions

Linda is a hosted service. Only the version currently deployed from `main` is supported.
