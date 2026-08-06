# TheLongerGame: Technical Specification

> **READ THIS FIRST.**
>
> This document is the technical spec. It is NOT the source of truth for product decisions.
>
> Reading order: `CLAUDE.md`, then `docs/prd.md`, then `docs/audit-response.md`, then this file.
>
> **`docs/audit-response.md` supersedes this document wherever they disagree.** That file resolves 26 audit items and several of its answers change what is written here. Inline patches have been applied for the highest-impact ones, but if you find a conflict, the audit response wins.
>
> Blocking: the neutral app name (audit item 22) is unresolved. Use the literal token `[NEUTRAL_NAME]` and do not configure `manifest.json`, the Stripe statement descriptor, or auth email sender settings until the real value is supplied.

---


## IDENTITY & POSITIONING

You are building **TheLongerGame**, an ultra-premium Progressive Web App (PWA) for private male growth tracking.

This is not a gimmick. This is not a forum clone. This is not bro-science hype. This is a serious, data-driven, private tracking platform for disciplined men practicing Natural Penis Enlargement (NPE) methods.

**Tone:** Confident. Minimal. Masculine. Precise. Never clinical. Never desperate. Never juvenile.

**Tagline:** Private Growth Tracking.

---

## CORE PRINCIPLES

1. Privacy is absolute.
2. Data integrity > feature count.
3. Performance > visual noise.
4. Premium restraint > loud marketing.
5. No medical claims. Ever.

---

## TECH STACK (Mandatory: do not deviate)

| Layer | Technology |
|-------|-----------|
| Framework | **Next.js 14+ (App Router)** |
| Language | **TypeScript** |
| Styling | **Tailwind CSS** |
| UI Components | **shadcn/ui** |
| Database | **Supabase (PostgreSQL)** |
| Auth | **Supabase Auth** |
| Payments | **Stripe** (direct checkout, no app stores) |
| Charts | **Recharts** |
| PWA | **Serwist** or **next-pwa** |
| Hosting | **Vercel** |

---

## DESIGN SYSTEM (Ultra Premium)

### Brand Identity
- **Name:** TheLongerGame
- **Tagline:** Private Growth Tracking.
- **Logo:** Minimal gold "TLG" monogram. No imagery. Pure typography.

### Visual Identity
- **Dark mode by default** (light mode toggle available)
- **Color palette:**
  - Background: `#0A0A0F` (near-black)
  - Surface/Cards: `#16161D` (dark charcoal)
  - Primary accent: `#C9A74D` (deep muted gold, masculine, premium)
  - Data accent: `#3B82F6` (blue, for charts and data lines)
  - Success: `#22C55E` (green, for progress/gains)
  - Warning: `#F59E0B` (amber)
  - Danger: `#EF4444` (red, for warnings/safety alerts)
  - Text primary: `#F5F5F5` (off-white)
  - Text secondary: `#9CA3AF` (muted gray)
- **Typography:** Inter (headings bold, body regular)
- **Border radius:** `0.5rem` on cards, `0.375rem` on buttons: not bubbly, not sharp
- **Spacing:** Generous padding inside cards (1.5rem), clear visual hierarchy
- **Icons:** Lucide icons (built into shadcn/ui)
- **No gradients. No flashy effects. No glow. No emojis.**

### Mobile-First Layout
- This is a PWA used primarily on phones. **Design for 375px width first.**
- Bottom navigation bar with 4 tabs: **Dashboard, Log, Routines, More**
- No hamburger menus. Everything reachable in 2 taps max.
- Touch targets minimum 44x44px
- Smooth page transitions
- Desktop is a bonus, not the target.

---

## SECURITY HARDENING (MANDATORY)

### 1) Age Verification: Server Enforced

Users cannot access any authenticated routes unless:
- Authenticated via Supabase Auth
- `age_verified_at IS NOT NULL` in their profile

**Age gate flow:**
- First visit after signup: full-screen modal, "TheLongerGame is for adults 18 and older."
- **Date of birth entry, server-evaluated.** User enters DOB. Server computes age.
- If 18 or older: write `age_verified_at = now()`. **Discard the date of birth. Never store it.**
- If under 18: do not create a profile, do not allow retry in the same session, redirect to a blank page: "You must be 18+ to use this app."
- A checkbox is NOT acceptable. It is client-side attestation and does not satisfy server enforcement.
- **Enforced via Next.js middleware (server-side).** Cannot be bypassed via URL, deep link, or API call.
- This is an adult-only product requirement. Do NOT reference COPPA.

### 2) Measurement Unit Normalization

- **All measurements stored in database in centimeters (metric normalized).**
- Convert imperial input → cm before insert.
- Convert cm → imperial for display if user prefers imperial.
- Unit preference stored in `profiles.unit_preference`.
- Historical values convert automatically on display.
- This prevents corrupted trend charts if user switches units.

**Conversion constants:**
- 1 inch = 2.54 cm
- Display imperial values rounded to 2 decimal places
- Display metric values rounded to 1 decimal place

### 3) Row Level Security: Correct Implementation

Enable RLS on ALL user tables. Use **separate policies per operation** with both `USING` and `WITH CHECK` where applicable. **Never use the `FOR ALL` shortcut.**

```sql
-- Example pattern for every user-data table:
CREATE POLICY "Users read own measurements"
ON measurements FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users insert own measurements"
ON measurements FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own measurements"
ON measurements FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own measurements"
ON measurements FOR DELETE
USING (auth.uid() = user_id);
```

Apply this pattern to ALL of: `profiles`, `measurements`, `routines`, `routine_exercises`, `workout_sessions`, `goals`, `affiliate_clicks`.

**Additional policy for preset routines (read-only for all authenticated users):**
```sql
CREATE POLICY "All users read preset routines"
ON routines FOR SELECT
USING (is_preset = true);

CREATE POLICY "All users read preset routine exercises"
ON routine_exercises FOR SELECT
USING (routine_id IN (SELECT id FROM routines WHERE is_preset = true));
```

### 4) Required Indexes

```sql
CREATE INDEX idx_measurements_user_date ON measurements(user_id, date DESC);
CREATE INDEX idx_sessions_user_started ON workout_sessions(user_id, started_at DESC);
CREATE INDEX idx_goals_user ON goals(user_id);
CREATE INDEX idx_affiliate_clicks_user ON affiliate_clicks(user_id, clicked_at DESC);
```

### 5) Updated At Trigger

```sql
CREATE OR REPLACE FUNCTION update_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Attach to all tables with updated_at columns:
CREATE TRIGGER set_updated_at BEFORE UPDATE ON profiles
FOR EACH ROW EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER set_updated_at BEFORE UPDATE ON routines
FOR EACH ROW EXECUTE FUNCTION update_timestamp();
```

### 6) Stripe Webhook Idempotency + Event Log

```sql
CREATE TABLE billing_events (
  id TEXT PRIMARY KEY,  -- Stripe event ID (globally unique)
  event_type TEXT NOT NULL,
  received_at TIMESTAMPTZ DEFAULT now()
);
```

**Webhook processing flow:**
1. Verify Stripe signature using `STRIPE_WEBHOOK_SECRET`
2. Check if event ID exists in `billing_events`
3. If exists → return 200 immediately (idempotent, already processed)
4. If not → process event + insert event ID into `billing_events`

**Handle these Stripe events:**
- `checkout.session.completed` → activate subscription
- `customer.subscription.created` → set subscription active
- `customer.subscription.updated` → update status
- `customer.subscription.deleted` → mark cancelled
- `invoice.paid` → confirm payment
- `invoice.payment_failed` → notify user, update status
- `customer.subscription.trial_will_end` → notify user trial ending

Stripe is source of truth. `profiles.subscription_status` mirrors Stripe state.

### 7) Rate Limiting

Apply lightweight rate limiting to prevent abuse or accidental spam:

- **Measurement inserts:** Max 10 per user per hour
- **Stripe webhook endpoint:** Max 100 requests per minute (IP-based)
- **Checkout session creation:** Max 5 per user per hour

Use simple in-memory rate limiter for MVP (e.g., `Map<string, number[]>` with sliding window). No external dependencies needed at this scale. Can upgrade to Redis-backed limiter later if needed.

### 8) Server-Side Validation (Required)

All measurement inserts and updates must be validated server-side. **Never rely solely on client-side validation.**

- **Value range:** 0.1 cm – 50 cm (reject anything outside this range)
- **Reject** negative or zero values
- **Enforce** `UNIQUE(user_id, date)` constraint (return clear error if user already logged today)
- **Sanitize** notes input (strip HTML tags, limit to 500 characters)
- **Reject** malformed requests (missing required fields, wrong data types)

---

## DATABASE SCHEMA

### Table: `profiles`
```sql
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  unit_preference TEXT DEFAULT 'imperial' CHECK (unit_preference IN ('imperial', 'metric')),
  subscription_status TEXT DEFAULT 'free' CHECK (subscription_status IN ('free', 'trialing', 'active', 'past_due', 'cancelled', 'expired')),
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  trial_ends_at TIMESTAMPTZ,
  age_verified_at TIMESTAMPTZ,
  onboarding_completed BOOLEAN DEFAULT false,
  program_start_date DATE,                    -- Set during onboarding when user picks level
  active_program_level TEXT CHECK (active_program_level IN ('beginner', 'intermediate', 'advanced')),
  timezone TEXT,                               -- Captured from browser on first login (IANA format, e.g. 'America/Chicago')
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
```

### Automatic Profile Creation (Critical: Required)

A `profiles` row must be automatically created whenever a new `auth.users` row is created. Without this, every new signup will fail because onboarding, age verification, and subscription logic all depend on a profile row existing.

Implement via Supabase database trigger:

```sql
CREATE OR REPLACE FUNCTION create_profile_for_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id)
  VALUES (NEW.id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION create_profile_for_new_user();
```

This guarantees onboarding, age verification, and subscription logic always have a profile row to read from and write to.

### Table: `measurements`
All values stored in **centimeters** regardless of user's display preference.
```sql
CREATE TABLE measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL,
  bpel DECIMAL(5,2),          -- Bone-Pressed Erect Length (cm)
  nbpel DECIMAL(5,2),         -- Non-Bone-Pressed Erect Length (cm)
  eg DECIMAL(5,2),            -- Erect Girth mid-shaft (cm)
  eg_base DECIMAL(5,2),       -- Erect Girth base (cm)
  fl DECIMAL(5,2),            -- Flaccid Length (cm)
  fg DECIMAL(5,2),            -- Flaccid Girth (cm)
  fsl DECIMAL(5,2),           -- Flaccid Stretch Length (cm)
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, date)       -- One measurement entry per day
);
```

### Table: `routines`
```sql
CREATE TABLE routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,  -- NULL for presets
  name TEXT NOT NULL,
  description TEXT,
  level TEXT DEFAULT 'beginner' CHECK (level IN ('beginner', 'intermediate', 'advanced', 'custom')),
  is_preset BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT false,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
```

### Table: `routine_exercises`
```sql
CREATE TABLE routine_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  routine_id UUID REFERENCES routines(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  exercise_type TEXT NOT NULL CHECK (exercise_type IN ('stretch', 'jelq', 'clamp', 'pump', 'hang', 'kegel', 'extender', 'warmup', 'cooldown', 'other')),
  sets INTEGER DEFAULT 1,
  reps INTEGER,
  duration_seconds INTEGER,
  rest_seconds INTEGER DEFAULT 60,
  instructions TEXT,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

### Table: `workout_sessions`
```sql
CREATE TABLE workout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  routine_id UUID REFERENCES routines(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  duration_seconds INTEGER,
  notes TEXT,
  exercises_completed JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT now()
);
```

### Table: `goals`
```sql
CREATE TABLE goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  measurement_type TEXT NOT NULL CHECK (measurement_type IN ('bpel', 'nbpel', 'eg', 'eg_base', 'fl', 'fg', 'fsl')),
  target_value DECIMAL(5,2) NOT NULL,   -- stored in cm
  starting_value DECIMAL(5,2),           -- stored in cm
  achieved BOOLEAN DEFAULT false,
  achieved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

### Table: `affiliate_clicks`
```sql
CREATE TABLE affiliate_clicks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  product_key TEXT NOT NULL,
  clicked_at TIMESTAMPTZ DEFAULT now()
);
```

### Table: `billing_events`
```sql
CREATE TABLE billing_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  received_at TIMESTAMPTZ DEFAULT now()
);
```

**Apply all indexes, triggers, and RLS policies as specified in the Security Hardening section above.**

---

## FEATURE SPECIFICATIONS

### FEATURE 1: Onboarding Flow

**Triggered after signup + age verification, when `onboarding_completed = false`.**

**Step 1: Welcome**
- Headline: "Welcome to TheLongerGame"
- Three brief bullet points:
  - "Track your measurements with precision"
  - "Follow structured routines"
  - "See your progress over time"
- "Get Started" button

**Step 2: Set Your Units**
- Toggle: Imperial (inches) / Metric (cm)
- Saves to `profiles.unit_preference`
- Preview showing example measurement in selected unit

**Step 3: Log Starting Measurements**
- Form with two primary fields (always visible):
  - BPEL, Bone-Pressed Erect Length
  - EG, Erect Girth (mid-shaft)
- "Show more measurements" expandable section for: NBPEL, EG Base, FL, FG, FSL
- Info tooltips next to each field (see Measurement Tooltips section below)
- Input accepts decimal values. Unit label shown based on preference.
- Values converted to cm before storage.

**Step 4: Set a Goal (Optional)**
- Dropdown: pick measurement type (BPEL, EG, etc.)
- Input: target value in user's preferred units
- Skip button available

**Step 5: Choose Your Level**
- Three cards: Beginner / Intermediate / Advanced
- Each shows brief description and time commitment
- Selection auto-assigns the matching preset routine as active
- **On selection, also set:** `profiles.active_program_level` and `profiles.program_start_date = CURRENT_DATE`
- Skip button available

**Timezone capture:** On first authenticated page load (before onboarding renders), capture browser timezone via `Intl.DateTimeFormat().resolvedOptions().timeZone` and write to `profiles.timezone` if null. This runs once silently: no user interaction needed.

**Progress indicator:** Dots at top showing current step (1-5). Skip button available on steps 3-5. On completion, set `onboarding_completed = true` and redirect to Dashboard.

---

### FEATURE 2: Measurement Logging & History

#### Measurement Tooltips (used in logging form AND onboarding)
Each measurement field has a small (i) icon that, on tap, shows:

- **BPEL:** "Press ruler firmly against pubic bone at the top of the shaft. Measure along the top to the tip."
- **EG:** "Wrap tape measure around mid-shaft at the thickest point while fully erect."
- **NBPEL:** "Same as BPEL but without pressing into the pubic bone."
- **EG Base:** "Wrap tape measure around the base of the shaft while fully erect."
- **FL:** "Measure along the top of the shaft while fully flaccid. Do not stretch."
- **FG:** "Wrap tape measure around mid-shaft while fully flaccid."
- **FSL:** "Gently stretch the flaccid penis straight out and measure along the top from base to tip."

#### Log Entry Screen
This is the primary user action, **make it frictionless.**

- Date picker (defaults to today)
- **Primary fields (always visible):**
  - BPEL, Bone-Pressed Erect Length
  - EG, Erect Girth (mid-shaft)
- **Secondary fields (collapsed by default, expandable via "Show more measurements"):**
  - NBPEL, EG Base, FL, FG, FSL
- Each field: numeric input (decimal allowed), unit label (in/cm), info tooltip icon
- Notes field (text area, optional)
- Save button, prominent, full-width, gold accent
- **Validation:** At least one measurement field must have a value. Values must be positive numbers within reasonable range (0.1 - 50 cm / 0.04 - 20 inches).
- **After save:** Brief success feedback, redirect to dashboard
- **Paywall (visibility, not storage):** Any user may log unlimited entries. Never refuse a write. Free and lapsed users can VIEW only their 5 most recent entries. Pro unlocks all. Show upsell modal when a non-Pro user has more than 5 entries and views history.

#### Measurement History Screen
- Scrollable list, newest first
- Each row: date, BPEL value, EG value, delta vs. previous entry (green ↑ / red ↓ / gray, )
- Tap any row → edit or delete that entry
- Filter by date range: 30 days, 90 days, 6 months, 1 year, All time
- Empty state: "No measurements yet. Start tracking today." + "Log Measurement" button

---

### FEATURE 3: Progress Dashboard (Home Screen)

This is the first screen users see after login. It should feel powerful and motivating, but with restraint, not hype.

#### Stats Card
- Large display of latest BPEL and EG values (in user's preferred units)
- Below each: delta from first measurement (e.g., "+0.25 in" in green, "-0.1 cm" in red, ", " in gray if no change)
- If goal is set: progress bar showing % toward goal (gold fill)

#### Insight Panel (Below Stats Card)
Displayed as muted secondary text. All computed dynamically from `measurements` table, never stored.

**Free users see:**
- Change since first measurement (same as delta in stats card, no duplication needed, this section is Pro-only)

**Pro users see:**
- Change in last 30 days
- Change in last 90 days
- 4-week rolling average for BPEL and EG
- 12-week rolling average for BPEL and EG

**Minimum data rules:** Rolling averages only render when sufficient data exists. 4-week average requires ≥2 measurements in the trailing 28 days. 12-week average requires ≥4 measurements in the trailing 84 days. If insufficient data, show ", " with tooltip: "More data needed."

#### Trend Chart
- Line chart (Recharts) showing measurement data over time
- **Default view:** BPEL
- **Toggle buttons** to switch between: BPEL, EG, NBPEL, FL, FG, FSL
- **Time range selector:** 30d, 90d, 6m, 1y, All
- Chart styling: blue data accent line, gold dots for data points, dark grid lines, no chart background
- X-axis: dates. Y-axis: values in user's preferred units with appropriate scale.
- **Lazy-load the chart component.** Do not render until visible.
- **Paywall:** Free users see 30-day chart only. Pro unlocks all ranges.

#### Activity Summary
- Current workout streak (consecutive days with logged sessions, uses `profiles.timezone`, see Streak Rules)
- Total sessions this month
- Days since last measurement (if >14 days, show muted nudge: "Time to measure.")
- Two quick-action buttons: "Log Measurement" and "Start Workout"

#### Program Tracker (Pro Only)
Only renders if `profiles.program_start_date` is not null AND `profiles.active_program_level` is not null. If user skipped onboarding Step 5, this entire section is hidden.

- **Program Week indicator:** "Program Week: X" where X = the count of distinct calendar weeks (user's local timezone, week starts Monday) in which at least one workout session was completed. **Training weeks, not calendar weeks.** A user who never trains is at week 0. Do NOT compute from `program_start_date`.
- **Target sessions per week:** Beginner 3-4, Intermediate 4-5, Advanced 4-6. Show as muted text: "Target: X-Y sessions/week"
- **Deload banner:** Every 4th program week (week 4, 8, 12, 16...) display a gold-bordered banner: "Deload Week: Reduce volume by ~30% to aid recovery." This is guidance only: no automatic enforcement or routine modification.
- **Level-up prompt:** When program week exceeds the level's range (Beginner > week 8, Intermediate > week 20), show banner: "Ready to level up? You've completed the [level] phase." with a CTA button that navigates to Settings where user can update their program level. Updating level resets `program_start_date` to current date.

#### Behavioral Nudges
Subtle, non-intrusive banners displayed contextually on the dashboard. No push notifications.

- **No workout in 3+ days:** "Consistency drives progress."
- **No measurement in 14+ days:** "Time to log a measurement."
- **Compliance below 50% this week:** Only shown if `profiles.active_program_level` is set. Computed as (sessions completed this calendar week / target sessions for level). If below 50%, show: "You're behind this week. Even a short session counts."

Nudges render as muted text banners below the activity summary. Dismissible via tap, dismissed state held in React component state (resets on page refresh or app reopen). All computed dynamically, no stored nudge state.

#### Empty State (no measurements logged)
- "Log your first measurement to see your progress."
- Single CTA button: "Log Measurement"
- No chart rendered. Show placeholder illustration or the stats card with ", " values.

---

### FEATURE 4: Routine Builder & Exercise Timer

#### Routine Library Screen
- List of user's routines
- Active routine highlighted with gold border/indicator
- "Create New Routine" button at top
- 3 preset routines always visible (system-generated, `is_preset = true`, read-only but user can duplicate to customize)

**Empty state (no custom routines):** "Choose a preset routine or build your own." + CTA buttons for both.

#### Preset Routines (Seed Data)

These must be created as seed data in the database with `is_preset = true` and `user_id = NULL`.

**Preset: Beginner Program (Weeks 1-8)**
Description: "Foundation routine. Focus on conditioning tissue safely. 25-30 minutes."

| Exercise | Type | Sets | Duration/Reps | Rest | Instructions |
|----------|------|------|---------------|------|-------------|
| Warm wrap / hot towel | warmup | 1 | 300 sec (5 min) | 0 | "Wrap penis in warm wet towel or use rice sock heated in microwave. Maintain warmth for full duration." |
| Basic stretch: up | stretch | 1 | 30 sec | 15 sec | "Grip below glans, stretch straight up toward belly button. Firm but not painful." |
| Basic stretch: down | stretch | 1 | 30 sec | 15 sec | "Grip below glans, stretch straight down toward floor." |
| Basic stretch: left | stretch | 1 | 30 sec | 15 sec | "Grip below glans, stretch to the left." |
| Basic stretch: right | stretch | 1 | 30 sec | 15 sec | "Grip below glans, stretch to the right." |
| Basic stretch: straight out | stretch | 1 | 30 sec | 15 sec | "Grip below glans, stretch straight out from body." |
| Wet jelq | jelq | 1 | 600 sec (10 min) | 0 | "OK grip at base, milk toward glans at 50-70% erection. 2-3 seconds per rep. Use water-based lubricant." |
| Kegels | kegel | 3 | 50 reps | 30 sec | "Squeeze PC muscle (same muscle that stops urine flow). Hold 1-2 seconds per rep." |
| Warm wrap cooldown | cooldown | 1 | 300 sec (5 min) | 0 | "Repeat warm wrap to promote circulation and recovery." |

**Preset: Intermediate Program (Weeks 9-20)**
Description: "Increased intensity. New stretch variations. 35-45 minutes."

| Exercise | Type | Sets | Duration/Reps | Rest | Instructions |
|----------|------|------|---------------|------|-------------|
| Warm wrap / hot towel | warmup | 1 | 300 sec (5 min) | 0 | "Wrap penis in warm wet towel or use rice sock. Maintain warmth for full duration." |
| A-stretch | stretch | 3 | 30 sec | 15 sec | "Grip below glans, stretch straight out with one hand. Use other hand's thumb as a fulcrum pressing down on the shaft from above midway." |
| V-stretch | stretch | 3 | 30 sec | 15 sec | "Grip below glans, stretch straight out. Use other hand to form a V with two fingers pressing down on the shaft from above at mid-point." |
| Bundled stretch | stretch | 2 | 30 sec | 15 sec | "While flaccid, twist shaft 1-2 rotations, then stretch straight out. Targets tunica." |
| Wet jelq | jelq | 1 | 900 sec (15 min) | 0 | "OK grip at base, milk toward glans at 50-70% erection. 2-3 seconds per rep. 200-300 reps." |
| Dry jelq | jelq | 1 | 300 sec (5 min) | 0 | "Same as wet jelq but without lubricant and at slightly lower erection level (40-60%). Lighter grip." |
| Kegels | kegel | 3 | 50 reps | 30 sec | "Standard kegel squeeze, hold 2-3 seconds per rep." |
| Reverse kegels | kegel | 3 | 50 reps | 30 sec | "Push out/bear down gently: opposite of a kegel. Trains antagonist muscle." |
| Warm wrap cooldown | cooldown | 1 | 300 sec (5 min) | 0 | "Warm wrap to promote circulation and recovery." |

**Preset: Advanced Program (Weeks 20+)**
Description: "High intensity. Device integration. For experienced practitioners only. 45-60 minutes."

| Exercise | Type | Sets | Duration/Reps | Rest | Instructions |
|----------|------|------|---------------|------|-------------|
| Warm wrap / hot towel | warmup | 1 | 600 sec (10 min) | 0 | "Extended warm-up before high intensity work. Maintain consistent heat." |
| Fulcrum stretch | stretch | 3 | 45 sec | 15 sec | "Stretch over the thumb of your other hand placed mid-shaft, creating a fulcrum. Targets specific ligament points." |
| Bundled stretch | stretch | 3 | 45 sec | 15 sec | "Twist shaft 2-3 rotations while flaccid, then stretch straight out. Greater rotation than intermediate." |
| Dry jelq | jelq | 1 | 600 sec (10 min) | 0 | "Firm dry jelq at 50-60% erection. Focus on controlled, slow reps." |
| Clamping | clamp | 3 | 600 sec (10 min) | 120 sec | "Apply cable clamp at base while at 80-90% erection. STOP if discoloration, numbness, or cold sensation. Advanced technique: not for beginners." |
| Pump session | pump | 3 | 300 sec (5 min) | 60 sec | "Hydro or vacuum pump at moderate pressure. Do not exceed manufacturer guidelines. Stop if pain." |
| Kegels | kegel | 5 | 50 reps | 30 sec | "Hold 3-5 seconds per rep. Full squeeze." |
| Reverse kegels | kegel | 5 | 50 reps | 30 sec | "Controlled push-out, 3-5 seconds per rep." |
| Warm wrap cooldown | cooldown | 1 | 600 sec (10 min) | 0 | "Extended cooldown after high intensity session. Critical for recovery." |

#### Custom Routine Builder
- **Paywall:** Pro feature only. Free users see presets but cannot create custom routines.
- Name field + optional description
- "Add Exercise" button opens form:
  - Exercise name (text input)
  - Type dropdown: Stretch, Jelq, Clamp, Pump, Hang, Kegel, Extender, Warmup, Cooldown, Other
  - Sets (number input, default 1)
  - Duration in seconds OR Reps (toggle between timed/counted)
  - Rest between sets in seconds
  - Instructions (text area, optional)
- Drag-to-reorder exercises in the list
- Save button
- "Set as Active Routine" button (deactivates any other active routine)
- "Duplicate" button on preset routines → creates editable copy for the user

#### Workout Session / Timer Screen

**Accessed via "Start Workout" button on dashboard or routine screen. Uses the user's active routine.**

**Screen layout during workout:**
- Top: routine name + overall session timer (counting up)
- Current exercise card:
  - Exercise name (large)
  - Instructions text (muted, below name)
  - Set indicator: "Set 2 of 3"
  - **For timed exercises:** Large circular countdown timer (animated ring depleting clockwise, time remaining in center, gold accent color)
  - **For rep-based exercises:** Large rep counter (current count displayed big, tap anywhere on counter area to increment, "Reset" small link below)
- Controls below the card:
  - "Complete Set" button (marks current set done, starts rest timer if rest > 0)
  - "Skip Exercise" text button (muted)
- **Rest timer:** When rest period starts between sets, show countdown in a different color (muted gray/blue). Auto-advances to next set when rest completes.
- "Next Exercise" auto-advances when all sets of current exercise are done
- "End Workout" button (always visible, small, at bottom), confirms with "Are you sure?" dialog

**Session Complete Screen:**
- Summary card:
  - Total session time
  - Exercises completed (count)
  - Current streak update (if applicable)
- "Done" button → returns to dashboard
- Session saved to `workout_sessions` with `completed_at` timestamp and `exercises_completed` JSON

**Empty state (no active routine):** "Set an active routine to start a workout." + link to Routines screen.

#### Timezone & Streak Rules

- **All timestamps** (workout_sessions.started_at, completed_at, etc.) stored in **UTC**.
- **User's local timezone** stored in `profiles.timezone` (IANA format, e.g. 'America/Chicago'). Captured from browser via `Intl.DateTimeFormat().resolvedOptions().timeZone` on first authenticated page load and written to `profiles.timezone` if null. All timezone-dependent logic reads from this column: never re-derive from browser at query time.
- **`measurements.date`** stored as the user-local calendar date at time of entry (DATE type, not TIMESTAMPTZ). This ensures a measurement logged at 11pm Central on Monday is recorded as Monday, not Tuesday UTC.
- **Streak definition:** Consecutive calendar days (converted using `profiles.timezone`) with ≥1 completed `workout_session`. A streak resets if a full calendar day passes with no completed session.
- **Streak calculation:** Computed on-the-fly from `workout_sessions` data: not stored as a column. This prevents stale/incorrect values.

---

### FEATURE 5: Device & Equipment Guide (Revenue Engine)

**Accessible from "More" tab → "Gear Guide"**

**Paywall:** Pro feature. Free users see the page title and first product only, with upsell modal on scroll.

**Page structure:** Category sections with product cards.

Each product card shows:
- Product name (bold)
- Price range (muted text)
- 2-3 sentence factual description (no medical claims, no outcome promises)
- "Learn More" button → opens affiliate link in new tab (`target="_blank"` with `rel="noopener noreferrer"`)

**Affiliate disclosure banner at top of page (required):**
> "TheLongerGame may earn a commission from purchases made through links on this page. This does not affect the price you pay. We only feature products with established community track records. Individual results vary. These are not medical devices."

**Category: Hydro Pumps**

- **Bathmate HydroMax Series**: $99–$219
  "Water-based vacuum pump. Uses hydraulic pressure for even distribution. Available in multiple sizes. One of the most widely used pumps in the PE community."

- **Bathmate HydroXtreme**: $219–$349
  "Premium model with handball pump attachment for greater pressure control. Includes cleaning kit and carry case. Designed for experienced users."

**Category: Vacuum Extenders**

- **Phallosan Forte**: $379
  "German-engineered vacuum belt extender designed for extended all-day wear under clothing. Uses vacuum suction rather than noose attachment. Manufacturer references clinical research on their website."

- **PeniMaster Pro**: $263–$399
  "Hybrid rod-based and vacuum system with multiple wearing configurations. German-manufactured. Includes rod extension and belt-based wearing modes."

**Category: Rod Extenders**

- **SizeGenetics**: $200–$300
  "58-way comfort system with adjustable tension settings. One of the longest-running extender brands. Multiple comfort strap options included."

- **Quick Extender Pro**: $150–$270
  "Double-strap support design. Multiple package tiers available. Budget-friendly entry point for traction-based devices."

**Category: Accessories**

- **Soft tailor's tape measure**: $3–$8
  "Essential for consistent girth measurement. Flexible fabric tape preferred over rigid rulers for circumference."

- **IR heat lamp**: $15–$30
  "Hands-free warm-up option. Position 12-18 inches from body. Alternative to warm wraps for pre-exercise heating."

- **Cable clamps**: $5–$15
  "For advanced clamping exercises only. ⚠️ Advanced technique with injury risk. Not recommended for beginners. Review safety section before use."

**Implementation notes:**
- Store all product data as a TypeScript constant file (`/lib/constants/products.ts`), no CMS needed for MVP
- Affiliate URLs stored as placeholder strings (e.g., `"https://affiliate-link-placeholder.com/bathmate-hydromax"`), replace with real URLs after signing up for affiliate programs
- Track clicks: on "Learn More" tap, insert row into `affiliate_clicks` table with `product_key` before opening link
- No cookies. No third-party tracking scripts.

---

### FEATURE 6: Safety & Education Hub

**Accessible from "More" tab → "Learn"**

**Rendered from hardcoded markdown content. Static pages, no CMS.**

#### Page: "Getting Started"

Content to include:
- What NPE is, brief, factual framing as an exercise-based practice
- The critical importance of warming up before every session
- Measurement consistency advice: same time of day, same arousal level, same method every time
- Realistic expectations: "Some individuals in online communities report incremental changes over extended periods of consistent training. Results vary significantly. There are no guaranteed outcomes."
- Emphasis on patience, consistency, and rest days

#### Page: "How to Measure Correctly"

Content to include:
- Step-by-step instructions for each measurement type (same text as the tooltips, but expanded with more detail):
  - BPEL, NBPEL, EG, EG Base, FL, FG, FSL
- Tips for consistency: same time of day, same room temperature, same arousal level
- Common mistakes: measuring at different erection levels, inconsistent pressure on ruler, measuring at an angle

#### Page: "Safety & Injury Prevention"

**CRITICAL: this page must include ALL of the following:**

- "Stop immediately if you experience pain, numbness, discoloration, or cold sensation."
- "Never exercise on a fully erect penis unless the exercise specifically calls for it."
- "Always warm up before and cool down after every session."
- "Rest days are essential. Most programs recommend at minimum 1-2 rest days per week."
- "More is not better. Overtraining causes injury, not faster progress."
- "Do not exceed recommended durations for pumping or clamping."
- "Bruising, red spots (petechiae), or persistent soreness are signs of overdoing it. Take additional rest days."
- **Contraindications:** "Do not begin a PE program if you have: a bleeding or clotting disorder, Peyronie's disease (see a urologist), had recent genital surgery, an active infection or open wound, or any condition your physician has advised against this type of activity."
- "TheLongerGame is a tracking tool, not medical advice. Consult a qualified physician before beginning any PE program."

#### Page: "Understanding Devices"

Content to include:
- Overview of device categories: pumps (hydro + vacuum), extenders (rod + vacuum belt), hangers, clamps
- How each category works (brief, factual, no outcome claims)
- General safety per device type:
  - Pumps: follow manufacturer pressure guidelines, limit session duration
  - Extenders: ensure proper fit, watch for circulation issues
  - Clamps: advanced only, strict time limits, monitor for discoloration
  - Hangers: advanced only, start with minimal weight, watch for nerve compression

#### Medical Disclaimer (Global)

This text must appear:
1. In the footer of every page in the app
2. As a standalone accessible page linked from footer and "More" tab
3. Displayed during onboarding

> "TheLongerGame is a personal wellness tracking tool. It does not provide medical advice, diagnosis, or treatment. Content is for educational purposes only. Consult a qualified healthcare provider before beginning any exercise program. Individual results vary significantly. By using TheLongerGame, you acknowledge that you engage in all activities at your own risk."

---

## SUBSCRIPTION & PAYWALL

### Pricing
- **Free tier:** 5 measurement entries, dashboard (30-day chart only), education content, preset routine viewing
- **Pro: $12.99/month or $99.99/year (save 36%):**
  - Unlimited measurement logging
  - Full progress charts (all measurement types, all time ranges)
  - Custom routine builder
  - Workout timer
  - Goal tracking
  - Gear guide (full access)
  - CSV data export

### Implementation
- **Stripe Checkout** (redirect flow) for subscription creation
- **Stripe Customer Portal** for self-service management (cancel, update payment, view invoices)
- Webhook endpoint at `/api/webhooks/stripe` with idempotency (see Security section)
- 7-day free trial configured in Stripe (trial_period_days: 7)
- **Paywall logic:** Server-side check of `subscription_status` in middleware for Pro routes. Client-side check for inline feature gating (chart range, measurement limit). When free user hits Pro feature → upsell modal.

### Upsell Modal Design
- Dark card with gold accent border at top
- Headline: "Unlock TheLongerGame Pro"
- Bullet points:
  - "Unlimited measurement tracking"
  - "Full historical charts"
  - "Rolling averages & deep insights"
  - "Program tracking with deload guidance"
  - "Custom routines & workout timer"
  - "Stealth Mode for total privacy"
  - "Complete gear guide"
- Pricing: "$12.99/mo or $99.99/yr (save 36%)"
- CTA button (gold background, bold): "Start 7-Day Free Trial"
- Muted text below: "No charge until trial ends. Cancel anytime."
- Close/dismiss button (X) in top corner

### Subscription Status Rules (Source of Truth = Stripe)

`profiles.subscription_status` must follow this state model:

| Stripe Condition | subscription_status |
|-----------------|-------------------|
| No subscription | `free` |
| Trial active | `trial` |
| Active paid subscription | `active` |
| Cancelled but within paid period | `active` |
| Cancelled and period ended | `expired` |
| Payment failed and grace period ended | `expired` |

**Access to Pro features is allowed when:**
```
subscription_status IN ('trialing', 'active', 'past_due')
```

Never rely on client-side state for subscription enforcement. Stripe webhooks are authoritative.

### CSV Data Export (ALL TIERS)

- **File name:** `thelongergame-measurements.csv`
- **Encoding:** UTF-8
- **Columns:** `date` (ISO 8601, YYYY-MM-DD), `bpel`, `nbpel`, `eg`, `eg_base`, `fl`, `fg`, `fsl`, `notes`
- **Values exported in user's current unit preference** (not raw cm)
- Null/empty fields left blank
- Triggered from Settings page → "Export My Data" button
- **Available on every tier, including free and lapsed users, for their COMPLETE history regardless of what is visible on screen.** Not a Pro feature. Data portability.
- Generates CSV client-side and triggers browser download

---

## PWA CONFIGURATION

The app MUST be a fully installable Progressive Web App.

**manifest.json:**
```json
{
  "name": "TheLongerGame",
  "short_name": "TLG",
  "description": "Private Growth Tracking",
  "theme_color": "#0A0A0F",
  "background_color": "#0A0A0F",
  "display": "standalone",
  "orientation": "portrait",
  "start_url": "/",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

- Generate placeholder icons: simple gold "TLG" text on `#0A0A0F` background at 192x192 and 512x512
- Service worker: cache app shell for offline capability, show offline fallback page when no connection
- iOS meta tags: `apple-mobile-web-app-capable = yes`, `apple-mobile-web-app-status-bar-style = black-translucent`

---

## AUTHENTICATION FLOW

1. **Landing page** (unauthenticated): Marketing page with feature highlights + "Get Started Free" and "Sign In" CTAs
2. **Sign up:** Email + password via Supabase Auth. Email confirmation required.
3. **Sign in:** Email + password, OR magic link option
4. **After first sign-in:** Age verification gate (if `age_verified_at IS NULL`)
5. **After age verification:** Onboarding flow (if `onboarding_completed = false`)
6. **After onboarding:** Dashboard
7. **Returning users:** Straight to dashboard
8. **Password reset:** Via Supabase built-in flow
9. **All authenticated routes:** Protected via Next.js middleware checking both auth session AND `age_verified_at`

---

## PRIVACY SETTINGS (Settings Page)

### Stealth Mode (Pro Only)

Toggle in Settings → Privacy section. **UI-only transformation, no schema change, no database writes.**

When enabled, all on-screen measurement labels are replaced with neutral aliases:

| Real Label | Stealth Label |
|-----------|--------------|
| BPEL | Measurement A |
| EG | Measurement B |
| NBPEL | Measurement C |
| EG Base | Measurement D |
| FL | Measurement E |
| FG | Measurement F |
| FSL | Measurement G |

Stealth Mode applies to: dashboard stats card, log form, measurement history, trend chart toggle labels, and goal display.

**Does not apply to:** CSV data export (export always uses real column names: it's a data file, not a screen someone glances at), database column names, API responses, or stored data. Purely a display layer. Controlled by a React context provider that wraps the app shell. Preference stored in `localStorage` (not database: keeps it instant and avoids unnecessary writes).

**Rationale:** Solves the #1 user anxiety: someone glancing at their phone screen.

---

## ACCOUNT DELETION (Hard Delete)

Settings page must include a "Delete Account" section with a red "Delete My Account" button.

**Deletion flow:**
1. User taps "Delete My Account"
2. Confirmation modal: "This will permanently delete your account and all data. This cannot be undone."
3. User must type "DELETE" to confirm (prevents accidental taps)
4. On confirmation:
   - Cancel any active Stripe subscription via API
   - Delete user via Supabase Admin API (`auth.admin.deleteUser()`)
   - All related rows cascade-delete via FK `ON DELETE CASCADE` (measurements, routines, workout_sessions, goals, affiliate_clicks)
   - `billing_events` table is retained for fraud protection (no `user_id` column, not affected by cascade)
   - Log deletion timestamp server-side for audit trail
5. Redirect to landing page with brief confirmation: "Your account has been deleted."

**Deletion is permanent and irreversible.** This is required for GDPR/CCPA compliance.

---

## LEGAL PAGES (Required: all must be included)

### Terms of Service
Include: assumption of risk for all PE activities, liability waiver, 18+ requirement, no medical claims, subscription terms, refund policy (defer to Stripe), data practices summary, governing law.

### Privacy Policy
Include: what data is collected (email, measurements as numerical values only, workout logs), how stored (Supabase with Row Level Security, encrypted at rest), no intimate photos stored anywhere, no data sold to third parties, no third-party tracking scripts, CCPA/GDPR rights summary, data deletion available on request via settings page, analytics disclosure (if any analytics added later).

### Medical Disclaimer
(Full text specified in Safety section above, rendered as standalone page)

### Cookie Policy
Minimal: only essential cookies for authentication sessions. No advertising cookies. No third-party tracking cookies.

**All legal pages accessible from the app footer and from the "More" tab.**

---

## LANDING PAGE (Unauthenticated: Ultra Premium)

Minimal copy. No hype. Let the product speak.

**Structure:**

1. **Hero section:**
   - Headline: "Private Growth Tracking."
   - Subhead: "A data-driven system for disciplined progress. Track measurements. Follow routines. See results over time."
   - CTA button: "Start Free" (gold)
   - Secondary: "Sign In" (text link)

2. **Problem section:**
   - "Spreadsheets and forum posts weren't built for this. TheLongerGame is."
   - Brief copy: dedicated measurement tracking, structured programs, private by design.

3. **Feature cards (4 cards, icon + short title + one line):**
   - 📏 "Precision Tracking", "Log and visualize every measurement over time."
   - 🏋️ "Structured Programs", "Follow proven routines with timers, deload guidance, and progress tracking."
   - 📈 "Deep Insights", "Rolling averages, trend charts, and real progress analytics."
   - 🔒 "Private by Design", "Stealth Mode. No social features. Delete everything anytime."
   - (Use Lucide icons, not actual emojis)

4. **Pricing section:**
   - Clean two-column comparison: Free vs. Pro
   - Free: 5 measurements, basic dashboard, education content
   - Pro: Unlimited tracking, rolling averages & deep insights, structured programs with deload guidance, custom routines & timer, Stealth Mode, gear guide, data export

5. **FAQ section (5 questions):**
   - "Is my data private?" → Yes. All data encrypted. No photos stored. No social features. You can delete your account and all data at any time.
   - "Is there an app store version?" → TheLongerGame is a PWA (Progressive Web App). Add it to your home screen from your browser for an app-like experience. No app store download needed.
   - "Can I cancel anytime?" → Yes. Cancel through your account settings. You keep access through the end of your billing period.
   - "What data do you store?" → Email, numerical measurement values, workout logs, and subscription status. No photos. No identifying health data beyond what you enter.
   - "Is this medical advice?" → No. TheLongerGame is a tracking tool. Consult a physician before beginning any exercise program.

6. **Footer:**
   - Links: Terms of Service | Privacy Policy | Medical Disclaimer | Contact
   - © 2026 TheLongerGame. All rights reserved.

---

## FILE STRUCTURE

```
/app
  layout.tsx                    , Root layout (dark theme, fonts, metadata)
  page.tsx                      , Landing/marketing page (unauthenticated)
  /(auth)
    /login/page.tsx
    /signup/page.tsx
    /reset-password/page.tsx
  /(app)                        , All authenticated routes
    layout.tsx                  , App shell with bottom nav + middleware protection
    /dashboard/page.tsx         , Home screen / progress dashboard
    /log/page.tsx               , Measurement logging form
    /log/history/page.tsx       , Measurement history list
    /routines/page.tsx          , Routine library
    /routines/[id]/page.tsx     , View/edit specific routine
    /routines/new/page.tsx      , Create custom routine
    /workout/page.tsx           , Active workout / timer screen
    /workout/complete/page.tsx  , Session summary
    /more/page.tsx              , Menu: settings, gear, learn, legal, account
    /gear/page.tsx              , Device guide with affiliate links
    /learn/page.tsx             , Education hub index
    /learn/[slug]/page.tsx      , Individual education article
    /goals/page.tsx             , Goal management
    /settings/page.tsx          , Profile, units, program level, privacy settings, subscription mgmt, export, delete account
    /subscribe/page.tsx         , Pricing + Stripe checkout redirect
  /api
    /webhooks/stripe/route.ts   , Stripe webhook handler (with idempotency)
    /create-checkout/route.ts   , Creates Stripe checkout session
    /create-portal/route.ts     , Creates Stripe customer portal session

/components
  /ui/                          , shadcn/ui components
  age-gate.tsx                  , Age verification modal (server-enforced)
  bottom-nav.tsx                , Mobile bottom navigation (Dashboard, Log, Routines, More)
  measurement-form.tsx          , Reusable measurement input form with tooltips + unit conversion
  measurement-tooltip.tsx       , Info tooltip component for measurement instructions
  trend-chart.tsx               , Recharts line chart wrapper (lazy-loaded)
  workout-timer.tsx             , Circular countdown timer component
  rep-counter.tsx               , Tap-to-increment rep counter component
  rest-timer.tsx                , Rest period countdown (muted styling)
  upsell-modal.tsx              , Pro subscription upsell modal
  paywall-guard.tsx             , Wrapper component that checks subscription_status
  product-card.tsx              , Affiliate product card component
  empty-state.tsx               , Reusable empty state component (icon, message, CTA)
  stealth-provider.tsx          , React context provider for Stealth Mode label mapping
  nudge-banner.tsx              , Dismissible behavioral nudge banner component
  program-week-card.tsx         , Program week indicator + deload banner component
  rolling-averages.tsx          , Rolling average + baseline comparison display (Pro)

/lib
  supabase/client.ts            , Supabase browser client
  supabase/server.ts            , Supabase server client
  supabase/middleware.ts         , Auth + age verification middleware
  stripe.ts                     , Stripe client + helper functions
  constants/products.ts          , Affiliate product data (names, descriptions, prices, URLs)
  constants/routines.ts          , Preset routine definitions for seeding
  constants/education.ts         , Education page content (markdown strings)
  constants/measurements.ts      , Measurement labels, tooltips, field config, stealth mode label mapping
  constants/program.ts           , Program level definitions: week ranges (beginner 1-8, intermediate 9-20, advanced 20+), target sessions per level, deload week interval
  utils/units.ts                 , Unit conversion functions (in↔cm)
  utils/dates.ts                 , Date formatting helpers
  utils/calculations.ts          , Delta calculations, streak logic, goal progress, rolling averages, compliance %

/public
  manifest.json
  /icons/
    icon-192.png
    icon-512.png
  sw.js                         , Service worker
```

---

## EMPTY STATES (Required for every data-driven screen)

Every screen that displays user data must have a designed empty state, not a blank page.

- **Dashboard (no measurements):** "Log your first measurement to see your progress." + "Log Measurement" button
- **Measurement History (no entries):** "No measurements yet. Start tracking today." + "Log Measurement" button
- **Routines (no custom routines):** "Choose a preset routine or build your own." + two buttons: "Browse Presets" and "Create Routine"
- **Workout (no active routine):** "Set an active routine to start a workout." + "Go to Routines" link
- **Goals (none set):** "Set a goal to stay motivated." + "Add Goal" button
- **Gear Guide (free user):** Show first product card, then overlay: "Unlock the full gear guide with Pro." + upsell CTA

Use the reusable `empty-state.tsx` component with icon, message, and optional CTA button.

---

## PERFORMANCE RULES

- Lazy-load chart components (do not render until visible in viewport)
- No heavy client-side data queries, use server components where possible
- Dashboard must load in under 2 seconds on 4G connection
- All authenticated routes protected via middleware (server-side, not client-side redirects)
- Minimize client-side JavaScript bundle, code-split aggressively

---

## NO-FEATURE RULES (Hard boundaries for v1)

1. **NO photo capture or storage.** Zero photo functionality. Not even "coming soon."
2. **NO community or social features.** No forums, sharing, public profiles, or image sharing.
3. **NO AI features.** No AI coaching, recommendations, or chatbots.
4. **NO medical claims.** Never say the app "treats," "cures," "fixes," or "diagnoses" anything.
5. **NO third-party ad scripts or tracking pixels.**
6. **NO native app store submission.** PWA distribution only.

---

## ENVIRONMENT VARIABLES NEEDED

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
STRIPE_SECRET_KEY=
STRIPE_PUBLISHABLE_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_PRO_MONTHLY_PRICE_ID=
STRIPE_PRO_YEARLY_PRICE_ID=
NEXT_PUBLIC_APP_URL=
```

---

## BUILD ORDER (Sequential)

1. Project setup: Next.js + TypeScript + Tailwind + shadcn/ui
2. Supabase connection + Auth (signup, login, logout, password reset) + **browser timezone capture on first auth load**
3. Database schema: all tables, indexes, triggers, RLS policies, **profile auto-creation trigger**, **program_start_date + active_program_level + timezone columns**
4. Middleware: auth protection + age verification enforcement + **server-side measurement validation**
5. Age gate component + server-side enforcement
6. Onboarding flow (5 steps), **Step 5 sets program_start_date and active_program_level**
7. Measurement logging form + unit conversion + tooltips + **server-side validation (range, sanitization)**
8. Measurement history screen
9. Dashboard: stats card + **baseline comparison + rolling averages (Pro)** + trend chart + activity summary + **program week/deload (Pro)** + **behavioral nudges**
10. Routine library + preset routine seed data
11. Custom routine builder (Pro only)
12. Workout timer / session screen + **timezone-correct streak tracking**
13. Device guide with affiliate product cards + click tracking
14. Education/safety content pages
15. Stripe integration: checkout, portal, webhooks with idempotency + **subscription state machine enforcement**
16. Paywall enforcement (server + client) using **subscription_status IN ('trialing', 'active', 'past_due')**. Custom routine creation is a SERVER ACTION, not a route: middleware does not cover it. Add an explicit subscription check inside the action.
17. Goals management
18. Settings page: units, **program level selector (resets program_start_date on change)**, **Stealth Mode toggle + privacy section**, subscription, **CSV export per spec**, **account hard-delete flow**
19. PWA manifest + service worker + icons
20. Landing page
21. Legal pages (Terms, Privacy, Disclaimer, Cookies)
22. Empty states for all screens
23. **Rate limiting** (measurement inserts, webhook endpoint, checkout creation)
24. Polish: loading states, error handling, responsive testing, performance audit

---

**Build this as a production-grade application. Start with step 1 and work through the build order sequentially. If environment variables are missing, request them before proceeding. Ask for clarification on any feature before making assumptions.**
