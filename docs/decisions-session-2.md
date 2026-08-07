# Decisions, Session 2

**Date:** 2026-08-06
**Responding to:** the session 2 setup report, which raised 4 runtime bugs, 3 tier contradictions, and 6 smaller items.
**Status:** All resolved except two open questions on the training schedule, at the bottom.

**Precedence:** this file sits directly below `docs/audit-response.md` and above `docs/spec.md`. Where it disagrees with the spec, this file wins. Where it disagrees with the audit response, this file wins, because it is later and Clint made the calls deliberately.

---

## A. Subscription status is `trialing`

Confirmed. The spec's status table saying `trial` is a typo. The database constraint and the access check are correct.

`profiles.subscription_status` is one of: `free`, `trialing`, `active`, `past_due`, `cancelled`, `expired`.

Pro access is `subscription_status IN ('trialing', 'active', 'past_due')`.

**Never write the string `trial`.** The database will reject it, and if that error is swallowed the user pays and silently stays on the free tier.

---

## B. The age gate runs before an account exists

**Decided: date of birth is collected and evaluated as part of signup, before the account is created.**

This changes the spec, which put the gate after first sign-in. It resolves the contradiction where a database trigger created the profile row before the user was ever asked their age.

Order of operations:

1. The signup form collects email, password, date of birth, and the browser timezone.
2. The server evaluates the date of birth.
3. If under 18, no account is created, no profile is created, and a block is recorded. See C.
4. If 18 or older, the account is created. The existing trigger creates the profile row.
5. The server immediately writes `age_verified_at` and `timezone` to that row.
6. **The date of birth is discarded and never stored.**

The middleware still checks `age_verified_at IS NOT NULL` on every authenticated route. That is deliberate redundancy: if step 5 ever fails, the user is locked out rather than let through.

**The profile auto-creation trigger stays.** Since nobody reaches account creation without passing the gate, the trigger now only ever fires for verified adults. The spec marks that trigger as critical and it remains so.

---

## C. A failed age check blocks that email permanently

**Decided: record a permanent block on a failed attempt.**

Because we correctly refuse to store dates of birth, we have nothing to remember a failure by unless we store something. A new table holds it:

```
blocked_signups (
  email_hash  TEXT PRIMARY KEY,   -- a one-way hash, not the address itself
  blocked_at  TIMESTAMPTZ
)
```

Every signup attempt checks this table first.

**Stated plainly, because it should not be oversold:** this blocks an email address, not a person. Anyone refused can sign up again with a different address. No self-attested age gate can do better than that. What it does deliver is a genuine server-side check that cannot be bypassed from the browser, applied consistently, with a record that we applied it. That is the legal point of the gate, and it is met.

**Privacy note for Clint:** this stores a scrambled version of the email address of somebody who never became a user. It is hashed, so it cannot be read back or used to contact anyone, and it holds nothing else. It is the minimum needed to honour a permanent block. Flagging it because retaining anything about a non-user deserves to be a conscious choice.

---

## D. Rate limiting uses the database, not memory

Clint delegated this one.

**Decided: a small table in Supabase, not an in-memory counter, and not a new paid service.**

The spec suggested keeping counts in memory. That does not work on Vercel, where each request may land on a different short-lived server with its own memory, so a limit of 100 becomes 100 per server with no real ceiling.

Rejected alternatives: Vercel KV or Upstash Redis both work correctly, but each adds a service to run, a bill to pay, and another secret to manage, for a solo operator whose traffic will not need the speed.

**The recommendation, and what it protects:**

| Endpoint | Limit | Why |
|---|---|---|
| Checkout session creation | 5 per user per hour | The one that matters. Stops somebody hammering our Stripe account. |
| Measurement writes | 20 per user per hour | Mostly redundant, since one entry per day is already enforced by the database. Catches a runaway client looping on edits. |
| Stripe webhook | No IP limit | The real protection is signature verification, which rejects anything not genuinely from Stripe. An IP limit adds little and risks dropping real Stripe traffic during a burst of retries. |

Counts live in one table keyed by user and action, with old rows cleared by the nightly job that already runs for Stripe reconciliation.

---

## E. The workout timer is free

Confirmed. The PRD was right and the spec's pricing section was wrong.

The timer, preset routines, and completing sessions are all free. Copy in the spec's pricing block, the upsell modal, and the landing page pricing table all need correcting to match.

---

## F. Goals are Pro

**Decided: goal tracking is a Pro feature.** Trial users have Pro access, so they get goals during a trial. Free users do not.

**Onboarding keeps the goal step and shows an upsell.** Onboarding stays at 5 steps. A free user reaching step 4 sees the Pro upsell rather than a goal form, and can skip past it.

**Raised, and overruled by Clint, recorded so it is not relitigated:** the PRD's success criteria say a new user should get from signup to their first measurement "without hitting a dead end or a confusing error." Putting a paywall inside signup, before the user has any reason to want the feature, works against that. Clint chose it deliberately. The skip button on step 4 must be obvious so nobody gets stuck.

**On lapse:** a goal set during a trial or paid period is something the user created, so under the audit response's own rule it survives as read-only. They can see the goal and its progress. They cannot edit it or add new ones without Pro.

---

## G. Free users see their FIRST 5 entries, with a live headline number

**Decided, and this reverses audit response item 6, which chose most-recent-5.**

- Any user may log unlimited measurements. Writes are never refused and data is never deleted. Unchanged.
- Non-Pro users see their **first 5 entries**, meaning their five oldest, in history and on the chart.
- **The dashboard headline number always shows the user's true latest measurement**, even when that entry is not itself visible in the history list.
- "Change since first measurement" is computed from the true first entry to the true latest entry.

So a free user always knows where they stand right now, and can see the first few days they logged, but cannot see the run of entries in between or the shape of the trend. Those are the Pro purchase.

**What this means for the free chart.** The spec gives free users a 30-day chart range. With only the first 5 entries visible, that range stops meaning anything once a user is more than a month past signup, because their visible entries fall outside the window. **The visibility rule wins: the free chart plots the first 5 entries and the 30-day range selector is not shown to free users.** Recorded as an inference by Claude from the two rules combined, not something Clint stated.

**Consequence, stated once.** A free user who logs daily for six months sees a live current number, and a history list showing their first week. That gap is the sales pitch. It is a harder free tier than the audit response designed, and Clint chose it with the trade-off in front of him.

---

## H. Streaks depend on a training schedule, which does not exist yet

Clint's answer: "We need to create an actual schedule."

**This is new scope.** Nothing in the spec or the PRD has one. Routines are ordered lists of exercises with no concept of which days of the week they happen on, which is why a streak currently has no way to tell a rest day from a missed day.

### The design

Add a weekly schedule to routines. A routine gains a set of weekdays on which it is meant to be performed.

```
routines.scheduled_days   -- e.g. {mon, wed, fri}
```

- **A rest day is simply a day not on the schedule.** No new user action, no separate table, no daily check-in.
- **Streak becomes: consecutive scheduled training days on which a session was completed.** Days off the schedule are skipped entirely and can never break a streak.
- Missing a day that IS on the schedule breaks the streak.
- **Compliance** stops being a guess against a range and becomes sessions completed divided by scheduled days in that week.
- The "target sessions per week" range from the spec becomes redundant once a routine has real scheduled days, and should be replaced by the schedule count.

This delivers exactly what Clint asked for. Rest days do not count against you, because the app finally knows which days they are.

### Preset defaults, confirmed by Clint

| Preset | Spec target | Scheduled days | Count |
|---|---|---|---|
| Beginner | 3 to 4 per week | Mon, Wed, Fri | 3 |
| Intermediate | 4 to 5 per week | Mon, Tue, Thu, Fri | 4 |
| Advanced | 4 to 6 per week | Mon, Tue, Thu, Fri, Sat | 5 |

Each sits inside the spec's existing target range, so the schedule replaces the range without contradicting it.

### Adjusting the schedule is a Pro feature

**Decided: Pro users can change the scheduled days. Free users use the preset defaults as shipped.**

**The adjustment is stored per user and never written to the preset row.** Preset routines are a single shared record with no owner, used by every account. Editing one in place would change the schedule for every user in the system. A separate table holds the personal override:

```
user_routine_schedules (
  user_id, routine_id, scheduled_days, changed_at
)
```

The schedule the app actually uses is the user's override if one exists, otherwise the routine's own days. Presets stay pristine for everyone else.

**Rejected alternative:** silently duplicating the preset into a custom routine when a Pro user changes the days. It reuses the existing duplicate path, but it clutters the routine list with near-identical copies and breaks the link between a preset and the program level it represents. Adjusting a schedule should not fork a routine.

**On lapse:** the override survives, read-only, under the existing rule that anything a user created is their data. A lapsed user keeps training on their adjusted schedule. They cannot change it again without Pro.

### Changing a schedule does not rewrite history

**Decided: the streak restarts from the date the schedule changed. It is never recalculated backwards.**

Streaks are computed on read, per hard rule 3, so without this rule a user who adds a training day would find their past weeks suddenly contain missed days, and a 40 day streak would collapse to 3 the moment they touched the setting. That is a bad surprise caused by nothing the user did wrong.

Counting only from `changed_at` avoids it, needs no stored streak, and requires no history of past schedules. The user is told plainly at the point of saving that their streak starts again from today.

**Claude's decision, flagged for veto.** The alternative is to keep a full history of schedule changes and evaluate each past day against whichever schedule was in force at the time. It is more truthful and materially more work, and it is not worth it at this scale.

---

## I. What `exercises_completed` holds

Clint asked what this means. In plain language: when a user finishes a workout, we save a record of that session. This field is the part of that record that says which exercises they actually got through, so the summary screen can say "7 of 9 completed" and so a session interrupted halfway is not lost.

It is a technical detail, not a product decision, so Claude is deciding it. Each entry records one exercise:

```json
[
  { "exercise_id": "...", "name": "Wet jelq", "sets_completed": 1,
    "duration_seconds": 600, "skipped": false, "completed_at": "..." }
]
```

The list is appended to after each exercise finishes, which is also what makes the incremental sync from audit item 5 work: the row is written when the session starts and updated as it goes, so a crash costs at most one exercise.

---

## J. Timezone can never be empty

**Decided: `profiles.timezone` is `NOT NULL`.**

The spec had it nullable, captured on first authenticated page load. That left a window where a measurement could be written with no timezone and silently land on the wrong day.

It is now captured on the signup form and written when the profile row is created. Every browser that can run this app supports reading it, so a failure here is close to impossible, but if it ever does fail the user is stopped and asked to retry rather than let through with a guess.

Users can still change it later in Settings. Historical entries keep the date they were logged under, per audit item 12.

---

## K. Smaller items

**Em dashes.** Permitted as the "no value" placeholder on screen, for example an empty stats card. Still banned in prose, headings, and any sentence. This narrows the copy rule rather than removing it.

**Deload banner timing.** The banner shows whenever the current program week is a multiple of 4, for the whole of that training week. Since program week only advances when a session is completed, the banner first appears on the user's first session of that week. Claude's decision, since Clint had no preference.

**Advanced preset title.** "Weeks 20+" becomes "Weeks 21+". Intermediate covers weeks 9 to 20, so Advanced starts at 21. Off-by-one in copy the user sees.

**Emoji in the gear guide.** The warning emoji on the cable clamps entry is removed, replaced with the words "Advanced technique. Injury risk." The design system says no emojis and that applies to product copy too.

**Landing page FAQ, privacy answer.** The current text claims "All data encrypted", which implies more protection than we provide, and "No identifying health data", which is arguable given measurements are health-adjacent. Replace with:

> Yes. Your data is encrypted in transit and stored encrypted, and database rules make it unreadable to any account but yours. No photos are stored. There are no social features. You can delete your account and everything in it at any time.

**This one needs Clint's sign-off, because it is legal-adjacent copy rather than a technical fix.**

---

## Open

The neutral app name, carried over from audit item 22. Nothing else.

The landing page FAQ rewrite in section K is drafted and waiting on Clint's sign-off, but it does not block any build work.
