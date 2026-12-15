# Linda — Design System and UX

Status: **M0 design.** Last updated 2026-10-22.

The brief: **extremely premium**, so a school director feels Linda is worth ten times its price; **white main background**; purposeful animation; fully responsive, with **iOS-style UX on phones** and **iPadOS-style UX on tablets**. References: beautifului.dev, beui.dev, rareui.com, transitions.dev, ui.shadcn.com, ui-skills.com, coss.com/ui, designsystemchecklist.com, reui.io/components, and Emil Kowalski's "You don't need animations".

---

## 1. Principles

1. **Calm authority.** Linda handles children's data and legal deadlines. The interface should feel like a well-run bank or a top law firm: quiet, exact, confident. Never playful about risk.
2. **Show, don't tell** ("your proof is your differentiator"). Real numbers, real product screens, real deadlines. No stock photos of smiling children, no vague icon grids.
3. **One obvious next step.** Every screen answers "what should I do now?" with a single primary action.
4. **Native on every device.** On a phone it behaves like an iOS app; on a tablet like an iPadOS app; on a desktop like a focused productivity tool.
5. **Motion with a reason.** Motion explains, confirms or keeps spatial continuity. If it does none of these, it does not ship.
6. **Accessible by default.** WCAG 2.2 AA is the floor, not a phase.

**Anti-patterns we refuse** ("AI slop"): purple-to-blue gradients, glassmorphism everywhere, emoji as icons, centred walls of text, three identical feature cards with generic icons, fake testimonials, lorem ipsum, decorative motion on every element.

---

### Reference sites and what Linda takes from each

| Reference | Taken into Linda |
|---|---|
| ui.shadcn.com | Component source and API shape (Radix primitives, copied in and restyled) |
| coss.com/ui | Restraint: neutral surfaces, precise borders, dense-but-calm product UI |
| reui.io/components | Data-dense patterns for tables, filters and stat cards on desktop |
| beui.dev, rareui.com, beautifului.dev | Marketing composition: editorial type, generous whitespace, product shown not described |
| transitions.dev | Page and shared-element transition patterns (used sparingly, see §4) |
| ui-skills.com | Interaction details: focus, pressed and disabled states, form ergonomics |
| designsystemchecklist.com | Coverage audit of foundations, components and documentation before M2 ships |
| emilkowal.ski, "You don't need animations" | Motion rules in §4: purpose first, frequency decides, no keyboard animation, under 300 ms |

## 2. Brand

- **Name:** Linda (Swahili, "protect"). Wordmark set in the display face, lowercase `linda`, with a small shield-shaped counter in the "a" (designed in M2).
- **Voice:** plain, short, specific. Present tense, active voice, one idea per sentence. Name the law only when it helps ("Section 33 requires a parent's consent"). Never threaten; inform.
- **Taglines (test in M2):** "Data protection your school can prove." / "Every parent's consent. Every deadline met. Proof on demand."

---

## 3. Foundations (design tokens)

Tokens live in `app/styles/tokens.css` as CSS variables and are exposed to Tailwind 4 through `@theme`. Light mode only in v1 (white is the brand); dark mode is a post-launch decision.

### 3.1 Colour

| Token | Value | Use |
|---|---|---|
| `--bg` | `#FFFFFF` | Page background (always white) |
| `--surface` | `#F7F7F5` | Grouped list backgrounds, inset panels (warm, not blue-grey) |
| `--surface-2` | `#EFEFEC` | Pressed states, skeletons |
| `--ink` | `#0A0A0B` | Primary text |
| `--ink-2` | `#3D3D42` | Secondary text |
| `--muted` | `#6B6B73` | Tertiary text, captions (≥ 4.5:1 on white) |
| `--line` | `#E7E7E4` | Decorative hairlines and dividers only (not control boundaries) |
| `--line-strong` | `#8E8E93` | Borders of inputs, checkboxes and other controls (≈ 3.3:1 on white, meets WCAG 1.4.11) |
| `--brand` | `#0E6B4E` | Linda green: primary actions, focus, "protected" states |
| `--brand-ink` | `#08452F` | Text on brand-tinted backgrounds |
| `--brand-tint` | `#E9F4EF` | Selected rows, success backgrounds |
| `--amber` | `#B45309` | Deadlines approaching |
| `--amber-tint` | `#FDF3E7` | |
| `--red` | `#B42318` | Overdue, breaches, destructive actions |
| `--red-tint` | `#FDECEA` | |

Rules: colour never carries meaning alone (always paired with text or an icon). Brand green is reserved for the primary action, "protected" states and, following the iOS tint convention, navigation controls (Back, the active tab or sidebar item); it is not decoration. Amber and red are reserved for deadlines and risk.

### 3.2 Typography

| Role | Face | Notes |
|---|---|---|
| Display and headings | **Geist** (variable), tight tracking (−0.02 em at ≥ 32 px) | Self-hosted with `@fontsource-variable/geist` |
| Editorial accent (marketing only) | **Newsreader** italic | One or two words per headline, never body text |
| Body and UI | **Geist** | 16 px base on phones (prevents iOS zoom on inputs) |
| Numbers, codes, timers | **Geist Mono**, tabular figures | Reference codes (`7KQ4MX`), countdowns, KES amounts |

Scale (rem, 1 rem = 16 px): 0.75 · 0.8125 · 0.875 · 1 · 1.125 · 1.25 · 1.5 · 2 · 2.5 · 3.5 · 4.5. Line height 1.5 for body, 1.1 to 1.2 for display. Maximum line length 68 characters.

### 3.3 Space, radius, elevation

- **Spacing:** 4 px grid (Tailwind default). Section rhythm on marketing pages: 96 px (phone 64 px).
- **Radius:** 10 px inputs and buttons; 12 px inset grouped lists; 16 px cards; 22 px sheets and modals (iOS continuous-corner feel); 999 px pills and segmented controls.
- **Elevation:** hairline borders first; shadows only for floating layers (menus, sheets, toasts): `0 1px 2px rgb(0 0 0 / .04), 0 8px 24px rgb(0 0 0 / .08)`.
- **Touch targets:** at least 44 × 44 px (Apple HIG); spacing between targets at least 8 px.

### 3.4 Iconography and imagery

- **Lucide** icons at 1.5 px stroke, 20 px in the app, 24 px on marketing pages.
- Imagery = **real product UI** rendered crisply (no device-mockup clichés), plus simple diagrams. Any photos of schools must be licensed and must not show identifiable children (we practise what we sell).

---

## 4. Motion

Library: **`motion`** (Motion for React) for sheets, shared-element and marketing sequences; CSS transitions for everything else.

| Token | Value | Use |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | Entrances, expanding, most UI |
| `--ease-in-out` | `cubic-bezier(0.77, 0, 0.175, 1)` | Elements moving on screen |
| `--dur-1` | 120 ms | Press feedback, toggles |
| `--dur-2` | 180 ms | Menus, popovers, tooltips |
| `--dur-3` | 240 ms | Sheets, page-level transitions in the app |
| Spring (sheets) | `{ type: "spring", duration: 0.45, bounce: 0.12 }` | iOS-style bottom sheets |
| Marketing reveals | 500 to 800 ms, staggered 60 ms | Hero, section reveals (rarely seen, so allowed) |

Rules (after Emil Kowalski):

1. **Purpose first.** Explain a feature, confirm a press, or keep spatial consistency (a toast leaves the way it came).
2. **Frequency decides.** Things used many times a day (list hovers, tab switches, table rows) get **no** animation or the shortest one.
3. **Never animate keyboard-initiated actions** (command menu, shortcuts, typing).
4. **App motion stays under 300 ms**, with two documented exceptions: gesture-driven sheets use a physical spring (the sheet follows the finger, so its settle time is not a delay), and the once-per-session audit seal (400 ms) never blocks input. Marketing pages may take longer.
5. Tooltips: delay the first one (500 ms); once one is open, others open instantly with no animation.
6. Animate `transform` and `opacity` only. No layout thrash, no animated `height` on long lists.
7. **`prefers-reduced-motion`:** all non-essential motion is removed; essential state changes become fades of 120 ms or less.

**Signature moments** (the "worth 10×" details, each used once):

- The **consent ring** on the dashboard fills as replies arrive in real time.
- The **72-hour breach clock** ticks in mono digits and shifts amber, then red; no animation beyond the digit change.
- The **audit seal**: when verification passes, a shield outline draws once (400 ms).
- Marketing hero: an SMS bubble "LINDA 7KQ4MX 1 YES 2 NO" arrives, then flows into a consent record row, then the ring fills. One continuous story, played once, replayable on click.

---

## 5. Responsive shells

Breakpoints: **phone < 744 px**, **tablet 744–1279 px** (744 px is iPad mini in portrait), **desktop ≥ 1280 px**. Inside the tablet range, **portrait (744–1023 px)** uses the overlay sidebar and **landscape (≥ 1024 px, the `laptop` breakpoint)** uses the persistent sidebar, as on desktop. Layout switches on width; the interaction style also respects `(pointer: coarse)` and `(hover: hover)`.

### 5.1 Phone: iOS-style

- **Large title** navigation bar that collapses into an inline title on scroll; translucent white background with a hairline when scrolled.
- **Bottom tab bar** (5 items): Home, Consent, Documents, Incidents, More. Icons plus labels, 49 px tall plus the safe-area inset.
- **Inset grouped lists** for settings and details (Settings-app style): rounded 12 px groups on `--surface`, chevrons for navigation, toggles on the right.
- **Bottom sheets** for create and edit actions instead of centred modals: content-sized up to 92% of the viewport (the large detent), dismissed by dragging the grabber or header down, closing with a 240 ms tween.
- Back navigation uses the browser's own history (Safari's and Android's native back gestures keep working; no custom edge-swipe that would fight them) plus a "‹ Back" text button; forward pushes use the View Transitions API (slide from the right, 240 ms) where supported, instant elsewhere.
- Primary action as a full-width button pinned above the tab bar when a flow needs it.
- Respect `env(safe-area-inset-*)`; `viewport-fit=cover`; inputs at 16 px to prevent zoom; numeric keypad for phone and code fields.

### 5.2 Tablet: iPadOS-style

- **Collapsible sidebar** (iPadOS source list) with sections; in portrait it overlays, in landscape it sits beside content.
- **Split view** for list → detail (for example campaigns on the left, the selected campaign on the right).
- **Popovers** anchored to the control instead of sheets; **form sheets** (centred, 540 px wide) for create flows.
- Pointer support: hover highlights and right-click context menus where useful; keyboard shortcuts on hardware keyboards.

### 5.3 Desktop

- Persistent sidebar (240 px) + content + optional **inspector** panel (360 px) for details.
- Command menu (`⌘K` / `Ctrl K`) for navigation and actions (never animated).
- Dense but calm tables with sticky headers; row actions on hover.

---

## 6. Components

Built from **shadcn/ui** source (Radix primitives) and restyled to these tokens, plus:

| Need | Choice |
|---|---|
| Bottom sheet / drawer | Radix Dialog + Motion drag (small in-house component; Vaul is not used because its maintenance status is uncertain) |
| Toasts | Sonner (bottom on phone, bottom-right on desktop) |
| Command menu | cmdk |
| Charts (consent ring, readiness) | Hand-built SVG (small, accessible, no chart library) |
| Forms | React Hook Form + Zod (shared schemas with Convex validators where possible) |
| Icons | Lucide |

Core inventory for M1: Button (primary, secondary, ghost, destructive; sizes; loading), Input, Textarea, Select, Segmented control, Switch, Checkbox, Radio group, Badge/Status pill, Card, Inset grouped list, Table, Tabs, Sheet, Dialog, Popover, Tooltip, Toast, Skeleton, Empty state, Progress ring, Countdown, Stat, Breadcrumb, Avatar, Sidebar, Tab bar, Large-title header, Command menu.

Every component documents: anatomy, states (default, hover, focus-visible, active, disabled, loading, error), keyboard behaviour, ARIA, and motion.

---

## 7. Key screens (information architecture)

**App**

- **Home:** readiness score, consent coverage ring, next three tasks, live deadlines (breaches, requests), audit-seal status.
- **Consent:** purposes, campaigns (create, send, live results), per-learner consent lookup, withdrawals.
- **Documents:** privacy notice, policies, retention schedule; draft → review → approve → publish timeline.
- **Incidents:** breaches (72-hour clock), parents' requests (deadlines).
- **Inventory** (under More on phones): processing activities, suppliers, registration readiness.
- **Settings:** school profile, people and roles, SMS sender, billing, audit-chain heads, data export.

**Public**

- **Consent page `/c/:token`:** a **zero-JavaScript HTML form** rendered by the backend (ADR-11): school logo and name, the child's first name and last initial, each purpose in plain language with Yes/No, the privacy notice link, submit, then a confirmation with how to withdraw. Same tokens and type as the app, inlined CSS under 15 KB; works on a 320 px screen over 3G and on old browsers.

**Marketing** (structured by `docs/OFFER.md`)

1. Hero: the pain and the promise ("A school was fined KES 4.55 million for posting pupils' photos without consent. Linda helps you get every parent's consent on record."), primary CTA "Get your free Data Protection Health Check", secondary "See pricing".
2. Proof bar: hard facts, each with its source (ODPC registration is mandatory for schools; the KES 4.55 million fine; about 15,800 registered organisations but only about 170 with school-like names).
3. The problem, in the director's words.
4. How Linda works: three steps with the signature hero animation.
5. The stack: every component with its value (Grand Slam Offer).
6. The guarantee.
7. Pricing: anchor (Concierge for School Groups) first, then Complete and Essentials.
8. FAQ: objections answered (cost, time, "we are too small", "is this legal advice?", data residency).
9. Final CTA.
10. Footer disclaimer on every page: "Linda is a compliance workflow tool. It is not legal advice and is not affiliated with or endorsed by the Office of the Data Protection Commissioner."

### 7.1 Screen states (every screen designs all of these)

| State | Treatment |
|---|---|
| Loading | Skeletons that match the final layout (no spinners for content) |
| Empty | One sentence on what this is for, one primary action, an example of a finished state |
| Error | Plain-language cause, what to do next, retry; never a raw error code |
| Offline | Banner "You're offline. Changes will not save until you reconnect." Read-only until online; no personal data cached |
| SMS failed | Per-guardian status with the next fallback step (retry, other guardian, paper slip) |
| No permission | Explains which role is needed and who in the school can grant it |
| Session expired | Sheet to sign in again without losing the current form |
| Deadline states | Normal → amber (from 80% of the window, as `deadlineState`) → red (overdue), always with text, never colour alone |

---

## 8. Accessibility checklist (WCAG 2.2 AA)

- Text contrast ≥ 4.5:1 (≥ 3:1 for large text and UI boundaries).
- Visible focus (2 px brand ring, 2 px offset) on every interactive element.
- Full keyboard operation; no keyboard traps; sheets and dialogs trap focus and restore it.
- Targets ≥ 44 × 44 px on touch; ≥ 24 × 24 px minimum anywhere (WCAG 2.5.8).
- Every input has a visible label; errors are announced (`aria-live`) and described in text.
- `lang="en"` (and `lang="sw"` for Kiswahili notices); headings in order; landmarks.
- Reduced motion honoured (§4).
- Tested with axe and a manual VoiceOver (iOS) and TalkBack (Android) pass before launch.

---

## 9. Performance budget

- Marketing pages: LCP < 2.0 s on a mid-range Android over 4G; CLS < 0.05; JavaScript ≤ 150 KB gzip before interaction (revised in M2 from 120 KB: React 19 and React Router alone are ≈ 104 KB, tailwind-merge ≈ 13 KB; measured 144 KB on the home page). Every marketing page is prerendered and its motion is CSS, so first paint and LCP never wait for JavaScript.
- App shell: interactive < 3 s on 4G; route chunks lazy-loaded.
- Consent page: zero JavaScript, inlined CSS under 15 KB, works without hover, readable at 320 px.
- Fonts: Geist and Geist Mono (variable, Latin subset served by `unicode-range`), Geist preloaded from the root; Newsreader italic on marketing pages only, subset to Latin with the weight axis (55 KB, `scripts/subset-fonts.py`) and preloaded there; `font-display: swap`; no icon fonts.

### 9.1 Marketing motion as built (M2)

| Moment | How | Notes |
|---|---|---|
| Hero entrance | `.rise` keyframes (fade and slide), 900 ms, 90 ms stagger; the headline and lead paragraph use `.rise-solid` (slide only) | Runs on the prerendered HTML, before hydration. The largest text must never start transparent: transparent text does not count as painted, which held Largest Contentful Paint back to about 4 s on a throttled phone |
| Consent story | CSS keyframes with per-beat delays (SMS arrives 0.5 s, typing 1.5 s, reply 2.4 s, record 3.2 s, ring 3.8 s, chips 4.6 s); Replay remounts it | Final frame under reduced motion |
| Scroll reveals | `[data-reveal]` + `useScrollReveal`: only elements below the fold are hidden, after hydration; 700 ms, 60 ms stagger | Never hides on-screen content; StrictMode-safe |
| Guarantee seal | Shield outline draws once when revealed (1.2 s) | Signature moment |
| Pricing toggle | Pill slides (240 ms); price fades in | Segmented control, `aria-pressed` |
| FAQ | Native `<details name>`; height animates via `::details-content` where supported | Zero JavaScript |
| Health Check | Each question slides in from the trailing edge (280 ms); focus moves to the new question | Score ring fills once on results |
