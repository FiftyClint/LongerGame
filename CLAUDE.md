# CLAUDE.md

Standing rules for this repository. Read at the start of every session.

## Project

TheLongerGame. A private Progressive Web App for tracking Natural Penis Enlargement practice: measurements over time, structured routines, and adherence. Solo-operator product. Adults only.

## Document precedence

1. `CLAUDE.md` (this file): rules that always apply
2. `docs/prd.md`: product truth. What and why.
3. `docs/decisions-session-2.md`: 11 later decisions. **Supersedes everything below it.**
4. `docs/audit-response.md`: 26 resolved decisions. **Supersedes the spec on conflict.**
5. `docs/spec.md`: schema, validation, component detail. How.
6. `docs/build-plan.md`: sequencing and verification checkpoints.

If two documents disagree, the higher one wins. Raise the conflict. Do not resolve it silently.

If something is not covered anywhere, it is not decided. Ask. Do not fill the gap with a reasonable guess.

## Commands

Run from the repository root.

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Dev server on http://localhost:3000 |
| `npm run typecheck` | Generate Next route types, then check every type |
| `npm run lint` | ESLint |
| `npm test` | Vitest, single run |
| `npm run build` | Production build |
| `npm run verify` | typecheck, lint, test, build in sequence |

**`npm run verify` is the gate. Never mark a step complete without running it and confirming it passes.** Compiling is not working. A green build says the code parses, not that the feature behaves. For anything with runtime behavior, start the app and exercise the path.

`npm run typecheck` runs `next typegen` first on purpose. Next 16 generates route and layout types into `.next/`, so a bare `tsc --noEmit` fails on a clean clone.

## Stack, and why each piece

Versions verified against the npm registry on 2026-08-06. Verify again before adding anything new. Do not trust training data for version numbers, package names, or API signatures.

| Piece | Version | Why this one |
|---|---|---|
| Next.js, App Router | 16.3.0 | Spec mandates 14+. Server components and middleware let the age gate and paywall run on the server, where a user cannot bypass them. |
| React | 19.2.8 | Required by Next 16. |
| TypeScript | 5.9.3 | Catches unit and null errors before they reach a user. **Deliberately not TypeScript 7**, which npm reports as `latest`. TS 7 is the new native compiler rewrite and `create-next-app` still ships 5.x, so 5.9.3 is the combination Next actually tests. |
| Tailwind CSS | 4.3.3 | Utility CSS with no runtime cost, which serves the two second dashboard target. |
| shadcn/ui | CLI 4.16.2 | Components are copied into the repo rather than imported, so there is no vendor to break us. Lucide icons included. Base UI primitives, which became the shadcn default in July 2026. |
| Supabase | js 2.112.2, ssr 0.12.4 | Postgres and Auth in one service. Row Level Security enforces user isolation in the database itself, which is the only place it cannot be bypassed. `@supabase/ssr` is the current package for App Router; the old auth-helpers packages are deprecated. |
| Stripe | node 22.4.0 | Mandated. Sole source of truth for subscription state. |
| Recharts | 3.10.1 | React charting that lazy-loads cleanly. |
| Serwist | 9.5.12 | Service worker for the PWA. **Chosen over next-pwa**, which the spec also allowed: next-pwa has not been published since August 2022. Serwist is its maintained successor. |
| Vercel | hosting | First-party Next hosting, and cron for the nightly Stripe reconciliation job. |
| Zod | 4.4.3 | Server-side validation, which the spec requires. Not named in the spec's stack table. Added by Claude, flagged for approval. |
| date-fns + @date-fns/tz | 4.4.0 / 1.5.0 | IANA timezone maths for local calendar dates, streaks, and training weeks. Not named in the spec's stack table. Added by Claude, flagged for approval. |
| Vitest | 4.1.10 | Test runner. No framework named in the spec. Added by Claude, flagged for approval. |

## Hard architectural rules

These are not preferences. Violating one produces a correctness bug.

1. **All measurements stored in centimeters.** `DECIMAL(5,2)`. Convert on display only. Never round-trip a converted value back into storage.
2. **Stripe is the only source of truth for subscription state.** Webhooks are authoritative. Client state is never trusted for access control.
3. **Derived values are computed on read, never stored.** Streaks, rolling averages, program week, compliance. No stale columns.
4. **RLS on every user table.** Separate policies per operation with both `USING` and `WITH CHECK` where applicable. Never use the `FOR ALL` shortcut.
5. **Measurement dates are the user's local calendar date, stored at write time, never recalculated.** A measurement logged at 11pm Central on Monday is Monday, not Tuesday UTC.
6. **Program week counts training weeks, not calendar weeks.** Distinct calendar weeks in which at least one session was completed. A user who never trains is at week 0.
7. **Free tier is a visibility limit, not a storage limit.** Any user may log unlimited entries. Never refuse a write. Never delete user data to enforce a tier. Non-Pro users see their **first 5 entries** in history and on the chart, and the dashboard headline number always shows their **true latest** measurement even when that entry is not in the visible list.
8. **Middleware does not cover server actions.** Any Pro-gated mutation needs an explicit subscription check inside the action itself.
9. **Subscription status is spelled `trialing`, never `trial`.** The database CHECK constraint permits `free`, `trialing`, `active`, `past_due`, `cancelled`, `expired`. Pro access is `subscription_status IN ('trialing', 'active', 'past_due')`.
10. **A rest day is a day not on the routine's schedule.** Streaks count consecutive scheduled training days with a completed session. Days off the schedule are skipped and can never break a streak. Pro users may adjust their schedule, stored per user in `user_routine_schedules`. **Never write a user's schedule onto a shared preset row**, which every account reads. Changing a schedule restarts the streak from that date and never re-evaluates history.
11. **`profiles.timezone` is `NOT NULL`.** Captured at signup. Never guess a timezone and never write a measurement date without one.
12. **The age gate runs before the account is created.** Date of birth is evaluated on the server during signup, then discarded. A failed check writes a hashed email to `blocked_signups`.

## Privacy rules

Privacy is the top-ranked principle and it constrains everything below it, including monetization.

- No photo capture or storage. Ever. Not even a placeholder.
- No social features, sharing, or public profiles. Ever.
- No third-party tracking scripts or ad pixels. Next.js telemetry is disabled.
- No social sign-in. Email and password or magic link only. Google OAuth creates a permanent, visible entry in the user's connected-apps list.
- The neutral app name `[NEUTRAL_NAME]` is used on every external surface: PWA manifest, browser tab title, Stripe statement descriptor, email from-name, sending domain. "TheLongerGame" appears only inside the app after sign-in.
- Once a user enables Stealth Mode it never turns off, including on lapse or expiry.
- CSV export is available on every tier for the user's complete history. We gate analysis, never access to their own data.
- Date of birth is evaluated on the server and immediately discarded. Only `age_verified_at` is stored.

## Copy rules, all user-facing text

- No em dashes in prose, headings, or any sentence. The one exception: an em dash is the placeholder glyph for "no value" on screen, such as an empty stats card.
- No exclamation points.
- Direct and plain. No corporate gloss, no hype.
- **Never claim the product treats, cures, fixes, improves, or diagnoses anything.** Legal line, not a style preference.
- Never imply a specific outcome or timeline.
- Never write a message that is factually false about system behavior. If a write is blocked, do not say it will save later.

## No-feature rules

Reproduced verbatim from `docs/spec.md`.

> 1. **NO photo capture or storage.** Zero photo functionality. Not even "coming soon."
> 2. **NO community or social features.** No forums, sharing, public profiles, or image sharing.
> 3. **NO AI features.** No AI coaching, recommendations, or chatbots.
> 4. **NO medical claims.** Never say the app "treats," "cures," "fixes," or "diagnoses" anything.
> 5. **NO third-party ad scripts or tracking pixels.**
> 6. **NO native app store submission.** PWA distribution only.

Also decided against for v1, from `docs/prd.md` section 7: push notifications, best-of-3 averaged measurement mode, full bidirectional offline sync.

If a task seems to require one of these, stop and raise it.

## Blocked

**The neutral app name is not chosen.** Use the literal token `[NEUTRAL_NAME]`. Do not configure `manifest.json`, the Stripe statement descriptor, or auth email sender settings until the real value is supplied.

This is the only blocker. Everything else is decided.

## How to work

**Ask before assuming.** If a spec is silent on something that matters, that is a question, not a gap for you to fill.

**State confidence in the sentence.** When you are inferring rather than reading directly from a document, say so inline. Not in a trailing hedge.

**Never claim something works because it compiles.** Run it.

**If a plan turns out to be wrong mid-implementation, stop and say so.** Do not quietly build the different thing.

**Commit at working states.** Each build-plan phase ends somewhere committable and runnable.

**Report format at the end of a session:** what you did, what you skipped, what you need next. Nothing else.

## Owner context

Clint Morris is the product owner and is not a developer. Explain decisions in plain language. Do not assume he will catch an error you introduce. When walking through anything he has to do himself, use one action per line and say what he should see.
