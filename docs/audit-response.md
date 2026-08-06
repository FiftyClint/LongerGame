# Audit Response

**Date:** 2026-08-06
**Responding to:** Session 1 spec audit
**Status:** All 26 items resolved. One blank marked PENDING.

---

## First: the missing file is my error, not yours

`docs/spec.md` exists. It was never uploaded. It is the 1,124-line technical specification containing the stack, the measurement field definitions, the database schema, the week ranges, and the build order.

It is now in the repo. Read it before acting on anything below. Items 1, 2, 3, 19, 23, and 25 are answered there directly and my answers below only confirm what it already says.

Your audit was correct to stop. Do not treat that as a failure.

---

## The finding you buried that matters most

Items 17, 18, and 22 are listed under "silent on things that change behavior." They are not. Together they mean **Stealth Mode does not work.**

The app name is fixed on the home screen at install time. The Stripe statement descriptor lands on a bank statement. The auth method leaks into an inbox or a Google connected-apps list. Stealth Mode changes on-screen labels while leaving all three exposed.

A shared credit card is the single highest-probability disclosure path for this product. You found that. It is the best catch in the audit and it changes the product, not just the code.

Resolution is in items 17, 18, and 22 below.

---

## A. Blockers

### 1. What is a measurement

Answered in `docs/spec.md`. Seven fields, all stored in centimeters:

| Field | Meaning | Tier |
|---|---|---|
| `bpel` | Bone-Pressed Erect Length | Primary |
| `eg` | Erect Girth, mid-shaft | Primary |
| `nbpel` | Non-Bone-Pressed Erect Length | Secondary |
| `eg_base` | Erect Girth at base | Secondary |
| `fl` | Flaccid Length | Secondary |
| `fg` | Flaccid Girth | Secondary |
| `fsl` | Flaccid Stretch Length | Secondary |

Primary fields are always visible on the log form. Secondary fields collapse behind "Show more measurements."

At least one field must have a value to save. None is individually required. Chart defaults to `bpel`.

### 2. What is a phase

A phase is the week range of a program level. Three phases:

- Beginner: training weeks 1 to 8
- Intermediate: training weeks 9 to 20
- Advanced: training week 21 onward

The level-up prompt fires when the user's training week count exceeds the top of their current level's range. It offers a button to Settings. Per PRD Decision 9, the app never changes the level itself.

Advanced has no upper bound, so no level-up prompt fires from it.

### 3. Stack

In `docs/spec.md`. Next.js 14+ App Router, TypeScript, Tailwind, shadcn/ui, Supabase for Postgres and Auth, Stripe, Recharts, Serwist or next-pwa.

**One change from the spec:** hosting is Vercel, not Replit Deployments. The spec predates the move to Claude Code.

### 4. Age gate

**Decided: self-attested date of birth entry. Not a checkbox. Not third-party verification.**

The spec currently describes a checkbox. That is now wrong and the spec is superseded on this point.

Mechanism:
1. User enters date of birth on a full-screen gate after first sign-in.
2. Server computes age from the submitted date.
3. If 18 or older, write `age_verified_at = now()`.
4. **Discard the date of birth. Do not store it.**
5. If under 18, do not create a profile and do not allow retry in the same session.

Rationale: a checkbox is client-side attestation with a server field attached, which is not the hard gate the PRD claims. A date entry is a real assertion the server evaluates. Third-party verification costs money per check, adds signup friction, and forces us to hold identity records, which directly contradicts Principle 1.

Storing only the pass result and discarding the birthdate gives server enforcement without creating a permanent PII record on an account we promised to keep private.

Update the PRD and the privacy copy to describe this accurately. Do not claim verification we do not perform.

---

## B. Contradictions

### 5. Offline copy contradicts itself

You are right. "Blocked" and "will save when you reconnect" are opposites. My error.

**Decided:**

- Reads work offline from cache.
- New measurement entries are blocked offline. Copy: "You're offline. Reconnect to save this measurement." Nothing is queued.
- **A workout session in progress is the exception.** It does not buffer to the end and sync once. It syncs incrementally to the server after every completed exercise.

Incremental sync replaces the buffer approach entirely. It removes the queue, removes conflict handling, and caps worst-case loss at one exercise instead of a full session. It also survives the iOS storage eviction problem in item 26.

Full bidirectional offline sync remains out of scope.

### 6. The 5-entry cap permanently locks out lapsed subscribers

Your best catch. My Decision 7 created this. Clint's answer to my follow-up did not fix it, so here is the corrected model.

**The free tier limit is a visibility limit, not a storage limit.**

- Any user, on any tier, can log unlimited measurements. We never refuse a write and never delete data.
- Free and lapsed users can **view** their 5 most recent entries.
- Pro unlocks viewing everything.

This resolves the audit item completely. A lapsed user with 200 entries can still log entry 201. They see the 5 most recent. Nothing is deleted. Resubscribing restores full visibility instantly.

**Two deliberate changes from what Clint said:**

He said "first 5." I am writing **most recent 5**. First 5 means a lapsed user sees data from months ago and nothing current, which is useless to them and creates no pull to resubscribe. Most recent 5 shows their current state while hiding the history and trend, which is exactly the thing worth paying for. Clint can flip this in one line.

He implied a hard entry cap. I am writing a visibility cap. A storage cap produces the dead read-only account you identified, and also produces the delete-to-free-a-slot exploit in item 10. A visibility cap has neither problem.

**Resubscribe and lapse again:** no special case needed. The rule is stateless. Most recent 5 visible when not Pro, everything visible when Pro. No lapse timestamp, no allowance counter.

### 6b. Export is available to everyone, always

Not in your audit, but it follows from the above and it defuses two risks you raised separately.

**CSV export is available on every tier, including free and lapsed, for the user's complete history regardless of what is visible on screen.**

Rationale: hiding a user's own data while offering no access mechanism is a real data-portability exposure in the EU and UK, which you flagged in section D. It also converts "you are holding my data hostage" into "your data is yours, the analysis is what you pay for." That is a defensible position and it is consistent with Principle 1.

Move export out of the Pro column in the PRD feature table.

### 7. Stealth Mode turns off at lapse

Your recommendation is correct and adopted.

**Once enabled, Stealth Mode never turns off.** It persists through lapse, expiry, and downgrade. It cannot be gated.

Rationale: PRD 5.3 already states Stealth Mode is not gated for revenue reasons. The revenue cost of leaving it on is zero. The cost of turning it off is the specific embarrassing moment the feature exists to prevent, delivered without warning, to a user whose card just declined.

It remains a Pro feature to *enable*. Existing users keep it.

### 8. Free users get a program clock they cannot use

Resolved by the answer to item 20. Program week counts **training weeks**, not calendar weeks.

A user who onboards in January, never trains, and subscribes in July is at training week 0. The tracker reads "Program Week 1" on their first session. No phantom week 26, no deload banner on day one of paying.

Free users still pick a level at onboarding. It assigns their preset routine, which they can use. The program tracker stays Pro-gated.

`program_start_date` is retained for reference but no longer drives the week calculation.

### 9. Custom routine active at lapse

**Decided: the routine stays active and usable. Read-only.**

A lapsed user can follow their custom routine and complete sessions. They cannot create new custom routines or edit existing ones. The routine builder shows an upsell.

Rationale: a routine the user built is their data under Principle 1. Silently swapping them onto a preset they did not choose is the worst of the three options you listed, and an empty workout screen makes the app look broken.

**The distinction you asked for, stated as a rule:** anything the user created or recorded is data and survives lapse in read-only form. The tools that create it are features and gate normally.

---

## C. Silent items

### 10. Is the cap a lifetime total or a live row count

Moot. Item 6 makes it a visibility rule, so neither.

**Users can delete individual measurements.** Deleting does not free a slot, because there are no slots. Deleting removes a row permanently.

### 11. Does the cap block editing

Correct inference, confirmed. The visibility rule never blocks editing. A user can always edit any entry they can see.

### 12. Timezone changes

**Decided:**

- Store the user-local calendar date on each measurement row at write time. It is never recalculated.
- The user can change timezone in Settings.
- **Historical rows keep the date they were logged under.** Your recommendation, adopted, for the reason you gave.
- The app does **not** follow the device timezone automatically. It uses the stored value until the user changes it deliberately.

**On the uniqueness collision you identified:** changing timezone can produce two existing rows mapping to the same local day. Because dates are stored and never recomputed, the stored values do not change, so the unique constraint is never re-evaluated against old rows. The collision cannot occur retroactively.

It can occur on the next write if the user moves across the date line and logs on a day already occupied. Handle with the Decision 1 path: detect the existing row and switch to edit mode.

### 13. past_due

**Decided: `past_due` grants Pro access.**

Access condition becomes:
```
subscription_status IN ('trialing', 'active', 'past_due')
```

Rationale: this is Decision 5 logic. The user paid, their card failed, Stripe is retrying. Cutting access mid-retry generates exactly the chargeback pattern that Section 9 names as the largest existential risk.

**Stripe dunning configuration:** set retries to cancel the subscription after the final failed attempt. That fires `customer.subscription.deleted`, which moves the user to `expired` through the normal path. No separate grace-period logic needed in our code.

Confirm this setting in the Stripe dashboard before launch. It is not the default in all configurations.

### 14. Missed webhook grants Pro forever

Correct. Agreed, and the infrastructure is approved.

**Build a daily reconciliation job.** It queries every profile with a `stripe_subscription_id`, fetches current status from the Stripe API, and corrects any drift. Log every correction.

This does not violate Decision 6. Stripe remains the source of truth. The job reads from Stripe rather than trusting our copy, which is the same principle applied on a schedule instead of on an event.

Add to the build plan as its own step.

### 15. Account deletion with an active subscription

**Decided: one operation, strict order.**

1. Cancel the Stripe subscription via API.
2. Confirm the cancellation succeeded.
3. Only then delete the user via the Supabase Admin API.
4. If step 1 fails, abort. Do not delete. Show the user an error and a support contact.

Deletion is allowed mid-period without cancelling first. The flow handles it.

**Your point about the privacy copy is correct and it needs fixing.** Stripe retains payment records for tax and legal reasons regardless of what we do. Section 8's "removes every row tied to that user" is true of our database and false of the whole system.

Rewrite the privacy copy to say: we delete all of your data from our systems. Our payment processor retains transaction records as required by law.

### 16. Deletion grace period

Your inference is correct and adopted. **Immediate hard delete, gated behind typing DELETE.** No soft delete, no grace period.

Rationale is the one you gave: a grace period contradicts "permanently" and creates a retention claim we would then have to explain.

### 17. Auth method

**Decided: email and password, plus magic link. No Google OAuth. No social sign-in of any kind.**

Rationale: Google OAuth puts a permanent entry in the user's connected-apps list, visible to anyone who opens their account settings. That is an unfixable leak. Email is a leak we can control.

**Sending configuration:**
- From-name: the neutral name (see item 22)
- Sending domain: a neutral domain, not thelongergame.com
- Subject lines contain no product identifier. "Your sign-in link," not "Your TheLongerGame sign-in link."
- Email body uses the neutral name only.

### 18. Statement descriptor

**Decided: the neutral name (see item 22). Never "TheLongerGame."**

Stripe truncates descriptors, so it must be short enough to survive truncation without becoming something worse. Confirm the rendered descriptor in Stripe test mode before launch, not after.

### 19. Rolling averages with sparse data

Answered in `docs/spec.md`. Confirming and adding the anchor rule you correctly identified as missing:

**Minimum data points:**
- 4-week average: requires at least 2 entries in the trailing 28 days
- 12-week average: requires at least 4 entries in the trailing 84 days
- Below minimum, display an em-less placeholder with tooltip "More data needed"

**Anchor rule for change figures, previously undefined:**
- "Change over 30 days" compares the most recent entry against the **nearest entry on or before** the date 30 days ago.
- If no entry exists on or before that date, the figure does not display.
- No interpolation. Ever. An interpolated value is a number we invented about a user's body.

Same rule for 90 days.

### 20. Program week: calendar or training weeks

**Decided: training weeks.**

A training week is a distinct calendar week (user's local timezone, week starting Monday) in which the user completed at least one workout session. Program week equals the count of such weeks.

Rationale: it fixes the returning-user problem, it fixes item 8 entirely, and it makes the deload banner meaningful. Deload after four weeks of actual training is training science. Deload after four weeks on a calendar during which you did nothing is noise.

Your lean was correct.

### 21. Timer on a locked screen

**Decided, both:**

- **Screen Wake Lock during an active session. On by default, toggle in Settings.** The Wake Lock API is well supported. Release it when the session ends or is abandoned.
- **Audio cue at the end of rest intervals. Off by default, toggle in Settings.**

Rationale for the defaults: a timer that silently dies is a broken core feature, so wake lock defaults on. A chime in a public place is a Stealth Mode failure, so audio defaults off. The user opts in to the one with a privacy cost.

Add a vibration option alongside audio. Vibration is silent and solves the same problem.

### 22. Home screen name

**PENDING. Clint fills this in.**

He has confirmed the decision: **the app uses an anonymized name on every external surface.** The name itself is not yet chosen.

Once chosen, that name appears on:
- The PWA home screen icon and `manifest.json` `short_name`
- The browser tab title
- The Stripe statement descriptor
- The email from-name and sending domain
- The app icon design, which must not be visually suggestive

**"TheLongerGame" appears only inside the app after sign-in.** The product identity is intact. The leak surfaces are neutral. That distinction is the whole design.

Do not proceed with PWA manifest configuration, Stripe descriptor setup, or auth email configuration until this value is supplied. Use the literal token `[NEUTRAL_NAME]` as a placeholder anywhere it is needed before then.

### 23. Preset routines and RLS

Your inference is correct on the structure and the spec confirms it. Presets and custom routines **share one table**, distinguished by `is_preset = true` and `user_id = NULL`.

**You correctly identified the security exception this requires.** The read policy carves out ownerless rows:

```sql
CREATE POLICY "All users read preset routines"
ON routines FOR SELECT
USING (is_preset = true);
```

**The problem the spec does not solve, which you did not catch either:** the insert policy is `WITH CHECK (auth.uid() = user_id)`. Preset rows have `user_id = NULL` and fail that check. Presets cannot be seeded through a normal client insert.

**Resolution: seed presets through a SQL migration file, not application code.** Migrations run with elevated privileges and bypass RLS. Do not attempt to seed from the app.

**Second problem, also unsolved in the spec:** custom routine creation is gated to Pro, but the spec says the paywall is enforced via middleware. Routine creation is a server action, not a route, so middleware does not cover it. **Add an explicit subscription check inside the server action itself.**

### 24. Gear guide ordering

**Decided:**

- Sort order is editorial, set by hand via an explicit `sort_order` integer.
- "First product only" for free users means the lowest `sort_order` value.
- Product data lives in a TypeScript constant file, not the database. Changing a price requires a deploy. Acceptable for v1 given the catalog is small and rarely changes.

**Your point on affiliate tracking is correct.** Sending users to a retailer means that retailer sets its own cookies. Update the privacy copy: we run no third-party tracking on our site, and links to retailers are subject to those retailers' own policies.

Do not claim there is no third-party tracking of any kind.

### 25. Performance target definition

Your proposed definition is adopted verbatim.

Lighthouse mobile profile, slow 4G throttling, cold cache, first contentful paint of dashboard content under 2.0 seconds, tested against a seeded account with approximately 200 measurements.

Write the seed script as part of the build so this is repeatable.

### 26. Is iPhone first-class

**Yes. First-class target for launch.**

Consequences, all accepted:

- **No automatic install prompt on iOS.** Build an explicit "Add to Home Screen" walkthrough with Safari-specific instructions and screenshots. Show it after onboarding, dismissible, resurfaceable from Settings.
- **iOS can evict stored data after non-use.** This is why item 5 moved from buffer-and-sync to incremental sync. Worst case is one exercise, not a session.
- Test the Wake Lock behavior from item 21 on iOS Safari specifically. Do not assume parity.

---

## D. Smaller items

**Storage precision.** Store `DECIMAL(5,2)` in centimeters. Display metric to 1 decimal, imperial to 2 decimals. Convert for display only, never round-trip through storage. The flicker you describe comes from re-storing a converted value; we never do that.

**Deleting a routine with completed sessions.** Sessions reference routines with `ON DELETE SET NULL`. Deleting a routine orphans nothing. The session survives with a null routine reference and displays as "Deleted routine."

**Zero active routines.** Legal state. Empty state copy already specified: "Set an active routine to start a workout." Add it to the enumerated empty states list.

**Buffered workout data on device.** Moot under incremental sync. Any residual local state clears on session completion, on logout, and on account deletion.

**Trial abuse is not fully prevented.** You are right. Requiring a card stops casual abuse only. Trial eligibility is keyed on the Stripe customer, and the same card can attach to multiple customers by default.

**Enable Stripe's built-in duplicate-card blocking for trials.** It is a setting, not custom code. It is not perfect and we accept the residual risk for v1.

**Banner dismissal state.** Per-session React state, reset on refresh. No database schema needed. Deliberate: a permanently dismissed deload banner defeats the purpose.

Exception: the iOS install prompt from item 26 needs persistent dismissal. One boolean on the profile.

**Free tier export and data portability.** Resolved by item 6b. Export is available on every tier.

**Sales tax and currency.** Enable Stripe Tax. USD only for v1.

The 7-day trial applies to **both** monthly and annual plans. A monthly subscriber can switch to annual mid-period through the Stripe customer portal, with Stripe handling proration. Do not build custom logic for this.

**Free tier math.** Clint's answer: 5 to start, subject to revision after launch data. Record it in the PRD as a tuning dial, not a principle.

Under item 6 it is now 5 visible entries with unlimited storage, which changes the picture. A free user can log daily forever and see their most recent 5. The conversion pressure comes from the 30-day chart limit, no insights, and no program tracker, not from a storage wall.

This is the better model and it makes the upgrade moment stronger: subscribing reveals everything they already logged.

---

## What I got wrong

Three of these were my errors, not gaps in your reading.

- Item 5: I wrote "blocked" and "will save when you reconnect" in the same sentence.
- Item 6: my Decision 7 created a permanently read-only account while trying to be generous.
- The missing `docs/spec.md`: sequencing error on my end.

Your audit list is better than the seven issues I had found independently. Two of mine were spec-only and invisible to you: the `exercises_completed` JSONB shape being undefined, and the routine-creation server action gate. Both are now in item 23 and the spec.

---

## Proceed

With `docs/spec.md` in the repo and the above resolved, resume the original session at step 2.

**Blocking:** item 22 only. Use `[NEUTRAL_NAME]` as a placeholder and do not configure the manifest, the Stripe descriptor, or auth emails until the real value is supplied.

Everything else is decided. Where you disagree with a decision, raise it before implementing, not after.
