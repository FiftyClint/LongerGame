# Build Plan

**Status:** Phase 0 complete. Phase 1 not started.
**Last updated:** 2026-08-06

---

## How to read this

The spec lists 24 build steps in order. This document groups them into nine phases. Every phase ends somewhere that builds, runs, and can be committed. You can stop after any phase and still have a working app.

Each phase has three parts:

- **What gets built.** The work, mapped to the spec's numbered build order.
- **Stop here and check.** Things you do by hand, one action per line, with what you should see. Do not let me mark a phase done until you have done these.
- **What could break silently.** The failures that still compile, still look right on screen, and are wrong anyway. These are the ones that cost real money to find later. Each has a check that would catch it.

That third section is the important one. A green build tells you the code parses. It tells you nothing about whether a measurement landed on the correct day.

## The standing rule

Before any phase is called done, `npm run verify` must pass. That runs type checking, linting, tests, and a production build in sequence. Passing that is the floor, not the finish line.

## The two-account test

Several phases ask you to repeat this. It is the only reliable way to catch the worst class of bug in this app.

1. Create a second account with a different email address.
2. Log different measurements on each.
3. Confirm each account sees only its own data.

Do this in two different browsers, or one normal window and one private window. Same browser, two tabs, shares a login and proves nothing.

---

## Phase 0: Project setup

**Spec build order:** step 1 (partial)
**Status:** Complete, this session.

### What was built

Next.js 16 with the App Router, TypeScript, Tailwind 4, ESLint. Supabase, Stripe, Recharts, Serwist, Zod, date-fns and Vitest installed. Test runner configured and passing. `.gitignore` and `.env.example` written. Next.js telemetry disabled.

### Carried forward

shadcn/ui is not initialised. It downloads from `ui.shadcn.com`, which the build environment blocked. First task of Phase 1.

---

## Phase 1: Foundations and the look

**Spec build order:** step 1 (remainder), step 2
**Ends at:** an app you can sign into, styled correctly, with nothing behind the login yet.

### What gets built

1. Initialise shadcn/ui: `npx shadcn@latest init -y --base base --preset nova --css-variables`
2. Apply the spec's design tokens: the colour palette, Inter, the 0.5rem and 0.375rem radii, dark mode default.
3. Supabase project created, keys into `.env.local`.
4. Supabase browser and server clients, using `@supabase/ssr`.
5. Sign up, sign in, sign out, password reset.
6. Browser timezone captured on first authenticated load and written to `profiles.timezone`.

### Stop here and check

- Open the app. The background is near-black, not white.
- Sign up with a real email address you can open.
- Confirm you receive the confirmation email, and that clicking the link signs you in rather than landing on an error.
- Sign out. Confirm you are actually signed out and cannot get back in by pressing the browser back button.
- Use "forgot password" end to end and confirm you can sign in with the new password.
- In Supabase, open the `profiles` table and confirm your row has a `timezone` that matches where you are.

### What could break silently

- **Timezone capture fails and leaves the column null.** Everything still works today. Then a measurement logged near midnight lands on the wrong day, forever, and rolling averages drift. *Check: look at the column and confirm it holds something like `America/Chicago`, not empty.*
- **The confirmation email link points at localhost in production.** Works perfectly on your machine, breaks for every real user. *Check: the Supabase redirect URL setting matches `NEXT_PUBLIC_APP_URL`.*
- **The service role key gets used in browser code.** It bypasses every security rule in the database. Nothing looks wrong. *Check: search the codebase for `SUPABASE_SERVICE_ROLE_KEY` and confirm every use is in a server file.*
- **Sign-out leaves the session cookie behind.** *Check: sign out, then paste a logged-in URL directly into the address bar.*

**Commit.** Working state: an app you can sign into.

---

## Phase 2: Database and the rules that protect it

**Spec build order:** steps 3, 4, 5
**Ends at:** a locked-down database with the age gate enforced on the server.

### What gets built

1. All tables from the spec: `profiles`, `measurements`, `routines`, `routine_exercises`, `workout_sessions`, `goals`, `affiliate_clicks`, `billing_events`.
2. Three additions from `docs/decisions-session-2.md`: `blocked_signups` for refused age checks, `rate_limits` for the counters in Phase 8, and `user_routine_schedules` for per-user schedule overrides.
3. `profiles.timezone` is **`NOT NULL`**, and `routines.scheduled_days` is added for the training schedule.
4. Indexes, the `updated_at` trigger, and the automatic profile-creation trigger.
5. RLS enabled on every user table, with separate policies per operation. No `FOR ALL`.
6. The preset-routine read policy for ownerless rows.
7. Middleware protecting every authenticated route, checking both the session and `age_verified_at`.
8. **The age gate moves into signup.** Date of birth and timezone are collected on the signup form. The server evaluates age **before creating the account**. Under 18 means no account, no profile, and a hashed email written to `blocked_signups`. **The date of birth is discarded either way.**
9. Server-side measurement validation with Zod: range 0.1 to 50 cm, notes stripped of HTML and capped at 500 characters.

### Stop here and check

- Try to sign up with a date of birth under 18. Confirm you are refused.
- In Supabase, confirm **no account and no profile row** were created for that attempt.
- Try that same email address again. Confirm you are refused a second time.
- Try a different email address with the same under-18 date. Confirm you are refused, and understand that this is a fresh block rather than the same one.
- Sign up successfully. In Supabase, confirm the profile has `age_verified_at` set and a real `timezone`, and that **no date of birth appears in any table**.
- Paste `/dashboard` into the address bar while signed out. Confirm you are sent to sign-in, not shown the page.
- **Run the two-account test.**

### What could break silently

- **RLS policies written but RLS never enabled on the table.** The policies sit there doing nothing and every user can read every other user's measurements. This looks completely normal until there are two users. It is the single most damaging bug available in this app. *Check: in Supabase, confirm every table shows RLS as enabled, and run the two-account test.*
- **RLS enabled but a SELECT policy missing.** Queries return empty rather than erroring, so the app shows "No measurements yet" and looks like a working empty state. *Check: log a measurement, then confirm it appears. If a screen is empty when it should not be, suspect a missing policy before suspecting the query.*
- **The age check running after the account is created.** If the order slips back to the spec's original sequence, an under-18 attempt leaves a real account and profile behind. *Check: fail the gate, then look for an account in Supabase Auth. There must not be one.*
- **The block being recorded but never checked.** The table fills up and nothing reads it, so every refused user simply tries again. Nothing looks wrong. *Check: refuse an email, then attempt that exact email again.*
- **A timezone default sneaking in.** If the column gets a default of UTC to satisfy `NOT NULL`, a failed capture writes measurements against the wrong day silently, which is the exact failure the `NOT NULL` exists to prevent. *Check: the column has no default. A signup with no timezone must fail loudly.*
- **The date of birth surviving somewhere.** Logs, an error message, Supabase auth metadata, or a form field echoed back. *Check: search the codebase and the auth user record for it after a successful signup.*
- **Validation exists on the form but not on the server.** The screen rejects a bad value, so it looks enforced. A direct API call still writes it. *Check: this needs a test, not a click.*

**Commit.** Working state: a secured, empty database.

---

## Phase 3: Getting measurements in

**Spec build order:** steps 6, 7, 8
**Ends at:** a user can sign up, onboard, log measurements, and see their history.

### What gets built

1. The five-step onboarding flow, with step 5 setting `active_program_level` and `program_start_date`. **Step 4, setting a goal, shows the Pro upsell to free users** with an obvious skip.
2. The measurement log form: two primary fields, five secondary behind "Show more", tooltips, unit labels.
3. Unit conversion on write, in one place only.
4. Same-day detection: an existing entry loads its values and switches to edit mode, per PRD Decision 1.
5. Measurement history, newest first, with per-entry deltas, date filtering, edit and delete.
6. The visibility rule for non-Pro users: they see their **first 5 entries**, oldest first, in history and on the chart. **Visibility only. Writes are never refused.**
7. The dashboard headline number always reads the **true latest** measurement, even when that entry is outside the visible 5. Build the read helpers as two distinct things now, so Phase 4 cannot confuse them.

### Stop here and check

- Complete onboarding as a new user without hitting a dead end.
- Log a measurement in inches. In Supabase, confirm the stored number is the centimetre value, roughly 2.54 times larger.
- Switch to metric in settings. Confirm the displayed history changes units but the shape and ordering are identical.
- Switch back to imperial. Confirm you get your original numbers back exactly, not 6.49 where you typed 6.5.
- Log again on the same day. Confirm it says you are editing today's entry and prefills, rather than showing an error.
- **Near midnight, log a measurement.** Confirm it records today's date, not tomorrow's. This is the one check nobody remembers to do.
- Log more than five entries. Confirm all of them save, that the history list shows the **five oldest**, and that the dashboard headline still moves to your newest number.

### What could break silently

- **An imperial value stored without conversion.** Every chart still looks correct, because the shape of the line does not change. The numbers are simply wrong by a factor of 2.54, and every historical entry is corrupted. *Check: look at the raw value in Supabase after typing a known number.*
- **Conversion applied twice.** Same class of failure, harder to spot. *Check: the same one. 6.5 inches must be 16.51 in the database.*
- **The wrong day near midnight.** Only reproduces in a narrow window, only for some timezones, and quietly corrupts rolling averages. *Check: the midnight test above, or a test that fakes the clock.*
- **Rounding drift on unit switching.** Storing a converted value back into the database instead of converting for display only. Values creep each time the user toggles. *Check: toggle units four times and confirm the number is unchanged.*
- **The visibility limit implemented as a storage limit.** The app refuses to save, or deletes old entries. This directly violates hard rule 7 and destroys user data. *Check: log ten entries as a free user and confirm all ten exist in Supabase.*
- **Delete removes the row but the history screen still shows it from cache.** *Check: delete an entry, then reload the page.*

**Commit.** Working state: the core loop of the product.

---

## Phase 4: The dashboard

**Spec build order:** step 9
**Ends at:** the screen the product is actually sold on.

### What gets built

1. Stats card: latest values, change since first measurement, goal progress.
2. Insight panel: 30 and 90 day change, 4-week and 12-week rolling averages, with the minimum-data rules.
3. Trend chart in Recharts, lazy-loaded, with measurement-type toggles and range selection.
4. Activity summary: streak, sessions this month, days since last measurement.
5. Program tracker: training-week count, target sessions, deload banner, level-up prompt.
6. Behavioural nudges.
7. All empty states.

### Stop here and check

- With no measurements at all, confirm the dashboard shows a designed empty state and not a broken chart.
- With one measurement, confirm nothing shows a nonsense average or divides by zero.
- Confirm rolling averages stay hidden until there is enough data, rather than showing a number computed from two points.
- Work out one 30-day change figure by hand from your own entries and confirm the screen agrees.
- Confirm the chart does not load until you scroll to it.

### What could break silently

- **Every number in this phase is plausible when wrong.** A rolling average over the wrong window, or a 30-day change anchored to the wrong entry, produces a number that looks entirely reasonable. Nobody will ever notice by looking. *Check: these need unit tests with fixed input data. This is the phase where tests stop being optional.*
- **Averages computed over the entries that are visible rather than all entries.** Correct for Pro users, wrong for free users, and wrong in a way that follows the paywall. This is the likeliest bug in the whole build, because the free tier now deliberately shows one set of entries while computing from another. *Check: as a free user with twenty entries, confirm "change since first measurement" runs from the true first to the true latest, not from entry 1 to entry 5.*
- **Interpolation sneaking in.** The audit response forbids it: an interpolated value is a number invented about a user's body. If no entry exists on or before the anchor date, the figure does not display. *Check: leave a deliberate gap and confirm the figure disappears rather than estimating.*
- **Program week counting calendar weeks.** Looks perfect for a user who trains every week. Wrong for anyone who takes a break, which is the case the rule exists for. *Check: a user with no sessions must read week 0, not week 12.*
- **Streak computed in UTC rather than the user's timezone.** Streaks break at the wrong hour for anyone not on UTC. *Check: complete a session late at night and confirm the streak holds the next day.*
- **The chart imported normally instead of lazily.** The two second target is missed and nothing tells you. *Check: the build output shows the chart in a separate chunk.*

**Commit.** Working state: a genuinely useful product.

---

## Phase 5: Routines and the workout timer

**Spec build order:** steps 10, 11, 12
**Ends at:** a user can follow a routine and complete a timed session.

### What gets built

1. Routine library, with the active routine highlighted.
2. **Preset routines seeded through a SQL migration, not application code.** Preset rows have no owner and cannot pass the insert policy, so app-side seeding cannot work.
3. Custom routine builder, with an explicit subscription check inside the server action.
4. Exactly one active routine, enforced in the database, not just the UI.
5. Workout timer: countdown ring, rep counter, rest timers, session summary.
6. **Incremental sync: the session saves to the server after each completed exercise**, per audit item 5. Not buffered to the end.
7. Screen wake lock during a session, on by default. Audio cue off by default. Vibration option.
8. **Routine schedules.** Each routine carries the weekdays it runs on. Presets ship with fixed defaults: Beginner Mon/Wed/Fri, Intermediate Mon/Tue/Thu/Fri, Advanced Mon/Tue/Thu/Fri/Sat. A rest day is any day not on the schedule.
9. **Pro users can adjust their schedule**, stored in `user_routine_schedules` as a per-user override. **Never write a user's change to a shared preset row.** Free users get the defaults as shipped.
10. **Timezone-correct streak calculation, built on the schedule:** consecutive scheduled training days with a completed session. Days off the schedule are skipped and can never break a streak.
11. **Changing a schedule restarts the streak from that date.** History is never re-evaluated against the new days. The save screen says so before the user confirms.
12. Compliance becomes sessions completed divided by scheduled days that week, replacing the spec's target-range guess.

### Stop here and check

- Confirm all three preset routines appear for a brand new user.
- Activate a routine, then activate a different one. Confirm the first deactivates automatically with no prompt.
- Start a workout. **Lock your phone for two minutes mid-session.** Unlock. Confirm the timer is still correct and did not drift or stop.
- Start a workout, complete two exercises, then force-close the app. Reopen. Confirm those two exercises were saved.
- Complete a full session and confirm the streak increases.
- **Skip a day that is not on the schedule. Confirm the streak holds.** This is the whole point of the schedule and the one thing to check by hand.
- Skip a day that **is** on the schedule. Confirm the streak breaks.
- As a free user, confirm you can follow presets but cannot create a custom routine or change the schedule.
- **As a Pro user, change your scheduled days. Then sign in as a different account and confirm that account's preset still shows the original days.** This is the check that catches one user's edit leaking to everyone.
- Confirm the app warns you that your streak restarts before you save a schedule change, and that it does restart rather than collapsing.

### What could break silently

- **Preset seeding fails and the empty state covers for it.** The screen says "Choose a preset routine or build your own", which is a designed empty state, so it looks intentional. *Check: count the presets. There must be three.*
- **Two active routines at once.** The workout screen assumes one. It will pick whichever it finds first, which may not be the one highlighted. *Check: enforce with a database constraint, then try to create the state directly in Supabase and confirm it is refused.*
- **The Pro check on custom routines left to middleware.** Middleware does not run for server actions. The screen hides the button, so it looks gated, while a direct call still works. This is hard rule 8. *Check: the gate must be inside the action itself.*
- **Wake lock not released.** The user's screen stays on until the battery dies, long after the workout ended. *Check: end a session and confirm the screen dims normally.*
- **Wake lock behaves differently on iPhone.** iOS is a first-class target and cannot be assumed to match. *Check: test on a real iPhone, not a simulator.*
- **Incremental sync silently failing on a weak connection.** The user finishes a session believing it saved. This is the failure the PRD calls the worst one available. *Check: turn on airplane mode mid-session and confirm the app tells the truth about what was saved.*
- **The streak ignoring the schedule and counting plain consecutive days.** It will look correct for anyone training daily and quietly punish everyone following the rest-day guidance on the safety page. *Check: the two schedule checks above. They need unit tests with fixed dates as well, because this only reproduces across a week.*
- **A schedule change rewriting history.** If the streak is evaluated across all past days using the new schedule, adding a training day retroactively fills the past with missed sessions and a long streak collapses for no reason the user can see. The rule is that counting starts at the change date. *Check: build a streak, add a day to the schedule, and confirm the streak restarts rather than collapsing to a smaller number.*
- **A per-user schedule override written to the shared preset row.** Preset routines have no owner and every account reads the same record, so one Pro user's edit silently changes the schedule for every user in the system. It looks completely correct while testing with one account. *Check: the two-account schedule test above. Also confirm no update policy exists on routines for rows where `user_id IS NULL`.*

**Commit.** Working state: the full free-tier product.

---

## Phase 6: Money

**Spec build order:** steps 15, 16, plus the reconciliation job from audit item 14
**Ends at:** people can pay, and the paywall holds.

### What gets built

1. Stripe products and prices, in test mode. 7-day trial on both. Stripe Tax on. USD only.
2. Checkout session creation and the redirect flow.
3. Customer portal for self-service cancellation.
4. Webhook endpoint with signature verification and idempotency via `billing_events`.
5. The status state machine. **`trialing`, never `trial`.** Pro access is `trialing`, `active`, or `past_due`.
6. Paywall enforcement: middleware for routes, explicit checks inside every server action.
7. **The nightly reconciliation job**, reading each subscription's true state from Stripe and correcting drift.
8. Stripe dunning set to cancel after the final failed retry.

### A note on ordering

The spec puts the paywall at step 16, after the dashboard and routines are already built. That means going back through finished screens and adding gates, and a gate that gets missed looks exactly like a screen that works.

**I recommend building a single `hasProAccess()` helper in Phase 3 that returns true for everyone until this phase**, so each gate is written next to the feature it guards instead of retrofitted across five phases. This is a change to the spec's order and I want your approval before doing it.

### Stop here and check

Use Stripe test mode and card `4242 4242 4242 4242` throughout.

- Start a trial. Confirm Pro features unlock.
- In the Stripe dashboard, confirm the subscription shows a trial ending in 7 days.
- Cancel through the customer portal. **Confirm you still have Pro access.** You paid through the period.
- In Stripe, advance the subscription past the period end. Confirm access is removed.
- Use test card `4000 0000 0000 0341`, which fails on renewal. Confirm the user keeps access while Stripe retries.
- Confirm the statement descriptor in Stripe test mode is the neutral name and never "TheLongerGame".

### What could break silently

- **Webhook signature not verified.** Anyone who finds the URL can grant themselves a subscription. Everything looks normal. *Check: send an unsigned request and confirm it is rejected.*
- **A missed webhook leaves a cancelled user on Pro forever.** Stripe gives up retrying after about three days and nothing in the app ever notices. This is exactly what the reconciliation job exists for. *Check: turn the webhook endpoint off, cancel a subscription, wait for the nightly job, and confirm it corrects the status.*
- **Writing `trial` instead of `trialing`.** The database CHECK constraint rejects it. If that error is swallowed, the user pays and stays on the free tier. The spec's own status table says `trial` while the constraint and the access check say `trialing`. *Check: start a trial and read the actual value in the `profiles` table.*
- **`past_due` cutting off access.** A paying customer with an expired card is locked out mid-retry, which is the chargeback pattern the PRD names as the largest existential risk. *Check: the failing-renewal card test above.*
- **Test keys left in production, or live keys used while testing.** *Check: production environment variables start with `sk_live_`, local ones with `sk_test_`.*
- **A server action without its own subscription check.** The screen hides the button. A direct call still works. *Check: list every Pro-gated mutation and confirm each has its own check.*

**Commit.** Working state: a product that can take money.

---

## Phase 7: Content, goals, and settings

**Spec build order:** steps 13, 14, 17, 18
**Ends at:** everything a user manages about themselves.

### What gets built

1. Gear guide from a TypeScript constants file, with affiliate click tracking and the disclosure banner.
2. Education and safety pages, including the full contraindications list.
3. Goal management.
4. Settings: units, program level, Stealth Mode, subscription management, CSV export, account deletion.
5. **CSV export on every tier, complete history**, per audit item 6b.
6. **Account deletion: cancel Stripe first, confirm it succeeded, only then delete.** If the cancellation fails, abort and show an error.
7. **Stealth Mode, which never turns off once enabled**, including on lapse.

### Stop here and check

- Export as a free user with twenty entries. Confirm the file contains all twenty, not five.
- Confirm exported values are in your chosen units and the column headers are the real names, not the Stealth Mode aliases.
- Turn on Stealth Mode. Confirm labels change on the dashboard, log form, history, chart toggles and goals.
- Change your program level. Confirm `program_start_date` resets.
- **Delete a test account that has an active subscription.** Then check Stripe and confirm the subscription is actually cancelled.
- After deletion, confirm every table in Supabase is free of that user's rows.

### What could break silently

- **Deletion succeeds but the Stripe cancellation did not.** The user is gone from our database and still being billed every month, with no record connecting the charge to anyone. They dispute it with their bank. *Check: the deletion test above, verified in the Stripe dashboard.*
- **A table missing its cascade rule.** Most rows disappear, a few remain. "Deleting an account removes every row tied to that user" quietly becomes false. *Check: query each table by the deleted user id and confirm zero rows.*
- **Stealth Mode leaking into the export.** Column headers become "Measurement A" and the file is useless for its actual purpose. *Check: export with Stealth Mode on.*
- **Stealth Mode turning off when a subscription lapses.** Real labels appear on screen, possibly in public, at the exact moment the feature was meant to prevent. *Check: expire a test subscription with Stealth Mode on.*
- **Export using raw centimetres for an imperial user.** *Check: open the file.*
- **A medical claim slipping into gear or education copy.** Legal exposure, not a bug. *Check: read every line of that copy against the rule in CLAUDE.md.*

**Commit.** Working state: a complete, managed account.

---

## Phase 8: Installable, public, and fast

**Spec build order:** steps 19, 20, 21, 22, 23, 24
**Ends at:** launch-ready.
**Blocked on:** the neutral app name.

### What gets built

1. PWA manifest and icons, using the neutral name.
2. Serwist service worker, with an offline fallback.
3. Offline behaviour: reads work from cache, new writes are blocked with honest copy.
4. The iOS "Add to Home Screen" walkthrough, dismissible, with dismissal stored on the profile.
5. Landing page.
6. Legal pages.
7. Remaining empty states.
8. **Rate limiting, counted in the database rather than in memory.** 5 checkout sessions per user per hour, 20 measurement writes per user per hour. No IP limit on the Stripe webhook, because signature verification is the real protection there and an IP limit risks dropping genuine Stripe retries.
9. A seed script generating roughly 200 measurements, for the performance test.
10. Performance pass against the agreed target.

### Stop here and check

- Install the app on an iPhone from Safari. Confirm the home screen icon shows the **neutral name**, not "TheLongerGame".
- Confirm it opens without browser chrome.
- Turn on airplane mode. Confirm you can still read cached data.
- Try to log a measurement offline. Confirm the message says it will not save, and does not promise to save later.
- Run Lighthouse on mobile with slow 4G and a cold cache, against the 200-measurement seed account. Confirm dashboard content paints under 2.0 seconds.

### What could break silently

- **The service worker caching an authenticated page and serving it to a different account on the same device.** One user sees another user's measurements. This is the worst privacy failure the app can produce and it is invisible in single-account testing. *Check: sign in as user A, sign out, sign in as user B on the same device, and confirm nothing of A's remains.*
- **The real product name reaching the manifest.** It is baked in at install time and cannot be changed afterward by any setting in the app. *Check: read the installed icon label on a real phone.*
- **Offline copy that promises a save that will not happen.** Explicitly forbidden by the copy rules. *Check: read the exact string.*
- **In-memory rate limiting on Vercel.** Each serverless instance has its own memory and instances are created and destroyed constantly, so a limit of 100 becomes 100 per instance with no real ceiling. The spec's suggestion does not work on this hosting, which is why the counters live in the database. *Check: the limiter reads and writes `rate_limits`, and no counter is held in a module-level variable.*
- **A performance number measured on a warm cache.** Passes every time and means nothing. *Check: cold cache, throttled, seeded account.*

**Commit.** Working state: launch candidate.

---

## Phase 9: Before launch

Not code. These gate the launch and several have long lead times.

- Stripe's written confirmation that this product category is permitted. The PRD names this as the largest existential risk and it is not a technical one. Start it early.
- Switch Stripe from test to live keys.
- Confirm the live statement descriptor on a real card statement.
- Confirm the auth email from-name and sending domain carry the neutral name.
- Legal review of the Terms, Privacy Policy and Medical Disclaimer.
- Correct the privacy copy about deletion: we delete everything from our systems, and our payment processor retains transaction records as required by law.
- Correct the privacy copy about third-party tracking: we run none, and links to retailers are subject to those retailers' policies.
- Enable Stripe's duplicate-card blocking for trials.
- Confirm Stripe dunning cancels after the final failed retry.
- One final two-account test on production.

---

## Open questions blocking specific phases

All items from the session 2 report are resolved in `docs/decisions-session-2.md`. One thing remains open.

| Phase | Blocked on |
|---|---|
| 8 | The neutral app name |

Nothing blocks Phases 1 through 7.

## Corrections owed to the spec

`docs/spec.md` was written before the two rounds of decisions and is now wrong in several places. It sits low in the precedence order, so this is not urgent, but each of these will mislead somebody reading it directly.

- The subscription status table says `trial`. It is `trialing`.
- The pricing section lists the workout timer as Pro. It is free.
- The pricing section lists CSV export as Pro. It is available on every tier.
- The free tier is described as 5 stored entries. It is unlimited storage with the first 5 visible.
- The age gate is described as running after first sign-in. It runs during signup.
- `profiles.timezone` is shown as nullable. It is `NOT NULL`.
- Feature 4 describes a workout session saved once at completion. It syncs after every exercise.
- The Advanced preset is titled "Weeks 20+". It is weeks 21+.
- The rate limiting section recommends an in-memory counter, which does not work on Vercel.
- The gear guide copy contains a warning emoji, against the no-emoji rule.
- The landing page FAQ overstates the encryption guarantee.
