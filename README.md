# TheLongerGame

Private Growth Tracking. A Progressive Web App for tracking NPE practice: measurements, structured routines, and adherence.

Adults only. No photos, no community, no medical claims.

## Repository documents

| File | Purpose |
|---|---|
| `CLAUDE.md` | Standing rules. Read at the start of every Claude Code session. |
| `docs/prd.md` | Product requirements. What and why. Decisions with rationale. |
| `docs/decisions-session-2.md` | 11 later decisions. Supersedes everything below it. |
| `docs/audit-response.md` | 26 resolved decisions from the session 1 spec audit. Supersedes the spec on conflict. |
| `docs/spec.md` | Technical specification. Schema, validation, features, build order. |
| `docs/build-plan.md` | Phased build sequence with verification checkpoints. |

Precedence runs top to bottom. If two documents disagree, the higher one wins.

## Status

Scaffolded. No feature code exists yet. The app builds, serves a default page, and every check passes.

## Getting it running

```bash
npm install
cp .env.example .env.local   # then fill in the values, see comments in that file
npm run dev                  # http://localhost:3000
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run typecheck` | Type checking |
| `npm run lint` | ESLint |
| `npm test` | Vitest |
| `npm run build` | Production build |
| `npm run verify` | All of the above in sequence |

## Stack

Next.js 16 (App Router), React 19, TypeScript 5.9, Tailwind CSS 4, shadcn/ui, Supabase, Stripe, Recharts, Serwist, Vercel.

Reasons for each choice are in `CLAUDE.md`.

## Open items

**The neutral app name is not chosen.** It appears in the documents and in code as `[NEUTRAL_NAME]`.

It goes on the PWA manifest, the browser tab title, the Stripe statement descriptor, the email from-name, and the sending domain. "TheLongerGame" appears only inside the app after sign-in.

Manifest configuration, Stripe descriptor setup, and auth email configuration are blocked until it is supplied. It is the only open blocker.

**shadcn/ui is not yet initialised.** It downloads components from `ui.shadcn.com`, which was unreachable from the environment this repo was scaffolded in. Run this once from a normal internet connection:

```bash
npx shadcn@latest init -y --base base --preset nova --css-variables
```

## Accounts needed before the build gets far

- Supabase project
- Stripe account with two prices configured: Pro Monthly $12.99, Pro Yearly $99.99, 7-day trial on both
- Vercel account connected to this repository

Confirm Stripe's policy on this product category in writing before launch. It is the largest non-technical risk to the project.
