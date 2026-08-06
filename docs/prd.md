# TheLongerGame: Product Requirements Document

**Status:** Seed / v1
**Owner:** Clint Morris
**Last updated:** 2026-08-06

---

## How to use this document

This is the product source of truth. It defines what gets built and why.

- `docs/prd.md` (this file): what and why. Product decisions live here.
- `docs/spec.md`: how. Schema, validation, API contracts, component detail.
- `docs/build-plan.md`: when. Sequencing and verification checkpoints.
- `CLAUDE.md`: standing rules read at the start of every session.

If this document and the spec disagree, this document wins. Raise the conflict rather than resolving it silently.

If something is not covered here, it is not decided. Ask. Do not fill the gap.

---

## 1. Product definition

TheLongerGame is a private Progressive Web App for tracking Natural Penis Enlargement (NPE) practice: measurements over time, structured training routines, and adherence.

It is a tracking and structure tool. It is not a medical device, a treatment, a coaching service, or a community.

**Tagline:** Private Growth Tracking.

### The problem

Men practicing NPE currently track progress in spreadsheets, notes apps, or forum threads. All three fail in the same ways:

- No structure. No program progression, no deload logic, no adherence signal.
- No privacy design. A spreadsheet named "measurements" sitting in a shared Google Drive is a liability.
- No measurement discipline. Values swing day to day based on arousal, temperature, and time of day. Raw logs make noise look like signal.
- Forums mix tracking with advice, hype, and unmoderated claims.

### What we are actually selling

Structure and privacy. Not the ability to record numbers, which a notes app already does for free.

The willingness to pay comes from three things: rolling averages that separate signal from noise, program progression that tells you what week you are in and when to back off, and a product designed so nobody finds out you use it.

---

## 2. Who this is for

**Primary user:** An adult man, 25 to 45, already practicing or seriously researching NPE. Disciplined enough to follow a routine multiple times per week. Already tracking something, badly. Values privacy highly enough that it affects purchase decisions.

He is not a beginner looking for permission or motivation. He has already decided to do this. He wants a better instrument.

**Explicitly not the user:**
- Anyone under 18. Hard gate, server enforced.
- Someone looking for community, validation, or advice from strangers.
- Someone seeking medical intervention. We route those people to a physician, every time.

---

## 3. Positioning and voice

**Tone:** Confident. Minimal. Precise. Never clinical, never desperate, never juvenile.

The visual and copy register should read closer to a premium fitness instrument than to a supplement ad. If a screen would embarrass the user to have open in a coffee shop, it is wrong.

**Copy rules, all user-facing text:**
- No em dashes.
- No exclamation points.
- Direct and plain. No corporate gloss, no hype.
- Never claim the product treats, cures, fixes, improves, or diagnoses anything.
- Never imply a specific outcome or timeline.

---

## 4. Core principles

These are ranked. When two conflict, the higher one wins.

**1. Privacy is absolute.**
No photos, ever. No social features, ever. No third-party tracking scripts. No selling or sharing data. The user can delete everything permanently, on demand, without asking us.

This principle constrains monetization. We do not paywall a user's own data. See Decision 7.

**2. Data integrity over feature count.**
A wrong number is worse than a missing feature. All measurements normalize to centimeters on write. Derived values are computed on read, never stored. Stripe is the only source of truth for subscription state.

**3. No medical claims, ever.**
Not in the app, not in marketing, not in a tooltip. This is a legal and ethical line, not a style preference.

**4. Performance over visual noise.**
Dashboard loads under two seconds on 4G. Charts lazy-load. If a visual flourish costs load time, cut it.

**5. Premium restraint over loud marketing.**
The product should feel like it costs $99 a year. That comes from typography, spacing, and speed, not from gold gradients on every surface.

---

## 5. Feature requirements

### 5.1 Free tier

The free tier is a real product, not a crippled demo. It should be genuinely useful so the user trusts us before paying.

| Capability | Free |
|---|---|
| Measurement logging | Up to 5 entries |
| Measurement history | Full history, always visible |
| Dashboard stats card | Yes |
| Change since first measurement | Yes |
| Trend chart | 30-day range only |
| Preset routines | View and follow |
| Workout timer | Yes |
| Education and safety content | Full access |
| Gear guide | First product only |
| Data export | No |
| Account deletion | Yes, always |

### 5.2 Pro tier

$12.99/month or $99.99/year. 7-day free trial.

Everything in Free, plus:

- Unlimited measurement entries
- Full chart ranges: 30d, 90d, 6m, 1y, all time
- **Insight panel:** change over 30 and 90 days, 4-week and 12-week rolling averages
- **Program tracker:** program week indicator, target sessions per week, deload guidance every fourth week, level-up prompt at phase completion
- **Custom routines:** build and edit your own
- **Stealth Mode:** neutral on-screen labels
- Full gear guide
- CSV data export

### 5.3 Why these are the Pro features

Rolling averages and program tracking are the two things a spreadsheet genuinely cannot do without effort. They are the reason to pay.

Stealth Mode is included in Pro because it is a differentiator no competitor offers, and because it is cheap to build. It is not gated for revenue reasons; it is gated because bundling it raises perceived Pro value at zero marginal cost.

Unlimited entries and full chart ranges are conventional volume gating. They are the floor, not the pitch.

---

## 6. Product decisions

Every decision here is recorded with rationale so it does not get relitigated. If you think one is wrong, raise it. Do not quietly build something else.

### Decision 1: One measurement per calendar day

**Decided:** The database enforces one measurement row per user per calendar day.

**Behavior when the user logs a second time in the same day:** The log form detects an existing entry for today, loads its values, and switches to edit mode. The user sees "Editing today's entry" and their previous values prefilled. Saving overwrites.

**Not:** an error message telling them they already logged today. That is a dead end and they will assume the app is broken.

**Rationale:** More than one measurement per day is noise, not data. Erections vary hour to hour. Allowing multiple daily entries would corrupt every rolling average. But the user must be able to correct a typo.

**Calendar day means the user's local calendar day**, resolved from their stored timezone. A measurement logged at 11pm Central on Monday is Monday, not Tuesday UTC.

### Decision 2: Exactly one active routine

**Decided:** A user has at most one active routine at any time. Activating a routine deactivates the previous one automatically, with no confirmation prompt.

**Rationale:** The workout screen assumes a single active routine. Two active routines is undefined behavior. Enforce at the database level, not just in the UI, so an API call cannot create the invalid state.

### Decision 3: Offline behavior

**Decided:**

- Reading works offline. Cached measurements, routines, and dashboard data remain viewable.
- New writes are blocked offline, with a clear message: "You're offline. This will save when you reconnect."
- **Exception:** a workout session already in progress continues and buffers to local storage. It syncs on reconnect.

**Rationale:** Losing a completed 30-minute session is the worst failure this app can have. It is the moment a user deletes the app. Buffering an in-progress session is a small amount of code that removes the single most damaging failure mode.

Full bidirectional offline sync is out of scope for v1. It is a large piece of work and the rest of the app tolerates being online-only.

### Decision 4: Card required to start a trial

**Decided:** The 7-day trial starts through Stripe Checkout with a payment method on file. No card, no trial.

**Rationale:** Solo operator, no fraud team. Without a card, a user creates unlimited accounts and never pays.

**Tradeoff, stated honestly:** this lowers trial starts. It raises trial-to-paid conversion and eliminates abuse. Given no capacity to fight abuse manually, this is the correct call for v1.

**Copy must be clear:** "No charge until your trial ends. Cancel anytime." Never hide that a card is required.

### Decision 5: Cancellation keeps access through the paid period

**Decided:** A cancelled subscription remains `active` until the paid period ends, then becomes `expired`.

**Rationale:** The user paid through the end of the month. Cutting access at the moment of cancellation is theft and generates chargebacks.

### Decision 6: Stripe is the only source of truth

**Decided:** `subscription_status` mirrors Stripe. Webhooks are authoritative. Client-side state is never trusted for access control.

**Rationale:** Any other arrangement produces users who paid and cannot access, or users who did not pay and can.

### Decision 7: Lapsed subscribers keep their data visible

**Decided:** When a Pro subscriber lapses to free, all previously logged measurements remain fully visible in history. The 5-entry cap applies to **new** entries going forward, not retroactively. The 30-day chart limit does reapply.

**Rationale:** Principle 1 says privacy is absolute and the user's data is theirs. Hiding a man's own logged history behind a paywall directly contradicts the positioning we sell on. It would also generate support tickets and one-star reviews from exactly the audience most sensitive to being handled badly.

The chart range restriction preserves a genuine Pro benefit without taking anything away from them.

**Clint can override this.** If you want the harder monetization posture, say so and this decision gets rewritten. It is recorded here rather than left open so the build is not blocked.

### Decision 8: Stealth Mode does not apply to data export

**Decided:** Stealth Mode changes on-screen labels only. CSV export always uses real column names.

**Rationale:** An export is a data file the user opens deliberately, not a screen someone glances at over their shoulder. Obfuscated column headers make the export useless for its actual purpose.

### Decision 9: Program level is user-selected, never automatic

**Decided:** The user picks beginner, intermediate, or advanced during onboarding and can change it in Settings. Changing it resets the program start date. The app never advances a user's level for them.

**Rationale:** Automatic progression is a recommendation about a user's body, which edges toward the medical claim line. Prompting is fine. Deciding for them is not.

### Decision 10: Deload is guidance, not enforcement

**Decided:** On every fourth program week, the dashboard displays a deload banner suggesting roughly 30 percent less volume. The app does not modify the routine, block exercises, or change timers.

**Rationale:** Same line as Decision 9. We inform. We do not prescribe.

---

## 7. Non-goals

These are not "later." These are decided against for v1, with the condition that would change the answer.

| Not building | Why | Would reconsider if |
|---|---|---|
| Photo capture or storage | Catastrophic privacy and legal exposure. Non-negotiable. | Never. |
| Community, forums, sharing, public profiles | Contradicts Principle 1. Also a moderation burden a solo operator cannot carry. | Never at this scale. |
| AI coaching or recommendations | Edges directly into medical claims. | Regulatory clarity plus real legal review. |
| Native app store submission | App store policy risk for this category is high, and a 30 percent cut on a $99 product is material. | PWA distribution proves demand and store policy allows it. |
| Push notifications | Notification content is a privacy leak on a lock screen. In-app banners cover the retention need. | Notifications can be made content-free and opt-in. |
| Best-of-3 averaged measurement mode | Power-user feature for users we do not have yet. | Users actually request it. |
| Full offline sync | Large build. See Decision 3 for the subset we do handle. | Usage data shows offline sessions are common. |
| Third-party ads or tracking pixels | Contradicts Principle 1. | Never. |

---

## 8. Success criteria

The build is not finished when the features exist. It is finished when these are true.

**Correctness**
- A measurement logged at 11pm in any timezone records on that user's calendar day.
- Switching between imperial and metric never changes a stored value or alters a chart shape.
- A cancelled user retains access until their paid period ends, verified against a real Stripe test event.
- A user cannot read or write another user's data through any route, including direct API calls.
- Deleting an account removes every row tied to that user.

**Performance**
- Dashboard interactive in under two seconds on a throttled 4G connection.
- The app installs to a phone home screen and launches without a browser chrome.

**Product**
- A new user can sign up, verify age, complete onboarding, and log a first measurement without hitting a dead end or a confusing error.
- A free user understands what Pro gives them without the upsell feeling like a hostage negotiation.
- Every screen that can be empty has a designed empty state with a next action.

---

## 9. Risks

**Payment processor risk.** Adult-adjacent products get deplatformed. Stripe's policy on this category should be confirmed in writing before launch, not assumed. If Stripe declines, the entire monetization model needs rework. This is the single largest existential risk and it is not a technical one.

**Category legitimacy.** The NPE space is saturated with fraud and hype. Our credibility comes from refusing to make claims. Any drift toward outcome promises destroys the only durable advantage we have.

**Affiliate dependency.** The gear guide is a revenue line built on third-party affiliate programs that can change terms or terminate. It should never be the primary revenue assumption.

**Single-operator risk.** One person builds, supports, and maintains this. Scope discipline is not a preference, it is the constraint that determines whether it ships.

---

## 10. Open decisions

Nothing is currently blocking the build.

Decision 7 is recorded with a recommendation and is the most likely one to be overridden. Flag it if you want it changed before implementation begins.

---

## 11. Change log

| Date | Change | By |
|---|---|---|
| 2026-08-06 | Seed PRD created. Decisions 1 through 10 recorded. | Clint / Claude |
