# Spec: AI Fitness Coach

Derived from `intent.md`. This document specifies *what* the V1 product must do and how it must behave. It does not select technologies, frameworks, or infrastructure, and it does not describe implementation — that belongs to a later architecture/implementation stage.

---

## 1. Functional Requirements

### 1.1 User Profile & Onboarding
- FR-1.1: A new user must create a profile capturing: age, height, weight, biological sex (needed for calorie-formula accuracy — see Assumptions), fitness level (beginner / intermediate / advanced), a single primary goal (fat loss, muscle gain, strength improvement, or general fitness), training days per week, and available equipment.
- FR-1.2: Available equipment must be captured as a granular checklist of individual items, grouped by category (e.g., Free weights, Machines, Bodyweight/other), with one-tap presets ("Full gym," "Bodyweight only") that pre-check the underlying items.
- FR-1.3: Profile fields must be editable after account creation at any time.
- FR-1.4: Editing any field that affects plan generation (weight, goal, equipment, training days, fitness level) must prompt the user to regenerate their workout and/or nutrition plan; regeneration is not automatic/silent.

### 1.2 Workout Plan Generation
- FR-2.1: On profile completion, the system must generate a workout plan consisting of a training split (e.g., full-body, upper/lower, push/pull/legs) selected deterministically from goal, fitness level, and training days per week. Once training weekdays are chosen, this remains the base split that FR-2.7 adapts per day.
- FR-2.2: Each planned session must be filled with exercises drawn from the exercise library, filtered to only exercises compatible with the user's declared equipment.
- FR-2.3: Each prescribed exercise must specify target sets, reps, and (where applicable) starting weight/intensity guidance appropriate to the user's fitness level.
- FR-2.4: The plan must be re-generatable on demand by the user, and automatically proposed for regeneration when a plan-affecting profile field changes (FR-1.4).
- FR-2.5: The user must be able to choose the weekdays they train on (exactly as many as their training days per week). The plan is then shown week by week, day by day (and as a month calendar, FR-2.8): plan day N falls on the Nth chosen weekday, with rest days in between, and each session shows its exercises and its status (done, today, upcoming, missed, skipped, merged). A session counts as done if it was completed on any day of that week. Until weekdays are chosen, the plan is shown as its day-ordered list.
- FR-2.6: When a scheduled session's day has passed without it being done, the system must flag it as missed and suggest what to do, ranked by fixed rules with a plain-language reason: do it on a free day (today if possible, moving today's session to a later free day if needed), merge it into the next session if the combined session stays at 8 exercises or fewer, or skip it. The user chooses; nothing is moved automatically, and any choice can be undone. A missed session the user never resolves stays missed for that week only.
- FR-2.7: Each training day's focus (which muscle groups, and so which exercises) must suit the user's chosen weekdays. By default the system recommends it deterministically from the base split (FR-2.1) and the weekday spacing: a day with a rest day on each side may be full body, and back-to-back days get different focuses (e.g. Upper then Lower) so muscle groups get a rest day; each recommended day states why. The user may instead pick a named split (full body, upper/lower, push/pull/legs) or set each day's focus (one or two of Full Body, Upper, Lower, Push, Pull, Legs, e.g. "Pull + Legs"), and may add a core finisher (dedicated ab exercises at the end) to any day; by default it is on for about every other day that does not already train abs. Back-to-back days that share most muscles get a non-blocking warning. Any change is previewed and applied through FR-2.4 regeneration as a new plan version (DR-5); exercise selection, beginner safety (SR-3) and equipment rules (SR-6) are unchanged.
- FR-2.8: Once training weekdays are chosen, the user must be able to switch the plan between a week view (the FR-2.5 day-by-day list) and a month view, and move to earlier and later weeks and months. The month view is a Monday-first calendar: each training day shows its focus (the session name) and its status (done, today, upcoming, missed, skipped), rest days are blank, and tapping a day opens its week. Past weeks show the sessions completed in them as done, whatever their age, and a workout logged on a day with no scheduled session is still marked. Days before the current plan version took effect are not attributed to it (DR-5): they show no planned session, only workouts logged then. Only the current week offers missed-session options, undo and starting a session (FR-2.6); other weeks are read-only.
- FR-2.9: Each generated session must aim for the best stimulus-to-fatigue ratio, by fixed rules (AI-1): (a) exercises are ordered compound before isolation, and the day's priority muscles come first while the user is fresh (the first focus of a two-focus day, otherwise the first muscle of the day's list); core finishers stay last; (b) an exercise that repeats a movement already in the session (same compound/isolation type and same primary muscles) is avoided when another exercise fits the slot; (c) at most one compound lift that loads the lower back per session when an alternative exists, so the target muscle, not the lower back, limits the set; (d) every exercise states its target reps in reserve (RIR): 1–2 on compounds and 0–1 on isolations, one rep more for beginners (SR-4). Rest between sets follows FR-5.4. The order, RIR and any pairing are explained in the exercise's "why" (NFR-7).
- FR-2.10: The generator must pair exercises into supersets (A1/A2) when they interfere little: same compound/isolation type, neither exercise's primary muscle worked by the other, not both loading the lower back, and a low weighted muscle overlap. Opposing muscle groups (e.g. chest with back, biceps with triceps, quadriceps with hamstrings) are preferred, and unrelated groups are the fallback. Exercises that cannot be paired are done as straight sets, and core finishers are never paired. The plan shows each pair together, labelled A1/A2, B1/B2 and so on.

### 1.3 Nutrition Plan Generation
- FR-3.1: On profile completion, the system must generate daily calorie and macronutrient (protein/carbs/fat) targets, computed deterministically from the user's profile and goal.
- FR-3.2: Generated calorie targets must never fall below a defined safe minimum threshold (see Safety Requirements, SR-1).
- FR-3.3: Daily numeric targets are the only required nutrition output. The system must not generate recipes, or meals invented per user. Fixed, curated starter meal plans are allowed (FR-7.6), but only if they are built from Food Items in the food database and their portions are scaled by deterministic rules (FR-7.7, AI-1–AI-4). *(Amended 2026-12-14; previously "no specific meals or recipes".)*

### 1.4 3D Muscle Model
- FR-4.1: The app must render an interactive 3D human body model with distinct, selectable regions corresponding to major muscle groups.
- FR-4.2: Selecting a muscle group must display a list of exercises in the library that target it (primary or secondary).
- FR-4.3: Viewing an exercise (from any part of the app) must indicate which muscle group(s) it targets, consistent with the 3D model's taxonomy.
- FR-4.4: The model must be usable on both web and mobile with equivalent functionality (rotate/zoom, select region, view exercise list).
- FR-4.5: The 3D model and the exercise demo figure must show a male or a female body. By default the body follows the profile's biological sex (`female` → female body; `male` and `prefer_not_to_say` → male body), and the user can choose either body in their profile. Both bodies have the same selectable regions, behaviour and demo clips (see A-8).

### 1.5 Workout Logging
- FR-5.1: A user must be able to log a workout session: for each exercise, log one or more sets with weight and reps (and optionally RPE).
- FR-5.2: A logged session may be attached to a planned session (pre-filled with prescribed exercises, editable) or created freeform with no plan attached.
- FR-5.3: Within a session, the user must be able to add exercises not in the prescribed plan, skip a prescribed exercise, or substitute one exercise for another. Wherever exercises are added (plan-attached and freeform sessions), the user picks them by searching the available exercises by name or by the muscles they work.
- FR-5.4: The app must offer a rest timer between logged sets. Each exercise has its own rest, set deterministically from the user's goal and whether the exercise is compound or isolation (2–4 minutes for compound lifts and 1–2 minutes for isolation moves for every goal, longest for strength; FR-2.9), shown with the exercise and its reason; logging a set starts that rest counting down, and the user is alerted when it is over. No rest is counted after the last prescribed set.
- FR-5.5: Completed sessions must be persisted and viewable in a workout history.
- FR-5.6: In a plan-attached session, superset exercises (FR-2.10) are done alternately. After a set of one, the partner is marked "Up next" (and scrolled into view) while it still has sets left, and the rest is half the FR-5.4 rest, so each muscle still gets at least its full rest between its own sets. Once the partner has no sets left, or it is skipped, the remaining exercise goes back to straight sets with the full rest. A swapped-in exercise keeps its slot's pairing. Added exercises and exercises merged in from a missed session (FR-2.6) are done as straight sets.

### 1.6 Progressive Overload / Plan Adaptation
- FR-6.1: After a logged session, the system must evaluate performance per exercise against its prescription and, for the next scheduled occurrence of that exercise, propose an adjustment (weight increase, rep increase, or hold) using a defined, deterministic rule (see Assumptions for the specific rule).
- FR-6.2: Adjustment suggestions must be visible to the user before the next session, and the user must be able to accept, decline, or manually override the suggested value.
- FR-6.3: The rationale for a suggested adjustment must be shown in plain language (e.g., "You hit all reps last time, so we increased the weight").

### 1.7 Food Logging
- FR-7.1: A user must be able to log a food entry by searching a food database, scanning a barcode, or entering a custom food manually.
- FR-7.2: Each food entry must record calories and macros for the logged portion, attributed to a specific day and meal (breakfast/lunch/dinner/snack).
- FR-7.3: The app must display running daily totals against the user's calorie/macro targets.
- FR-7.4: If a scanned barcode is not found in the data source, the user must be able to fall back to manual search or manual entry.
- FR-7.5: A user must be able to save the meals logged on a day as their own meal template, and follow it on every day of the week.
- FR-7.6: A user must be able to browse curated starter meal plans, filtered by plan style (lean for fat loss, balanced for strength and general fitness, mass for muscle gain) and cuisine (Indian veg, Indian non-veg, Western), and choose one to follow.
- FR-7.7: When a user follows a curated plan, its portions must be scaled to the user's current calorie target by one deterministic factor, so the plan's daily calories are within ±5% of the target. A user's own template is followed with its portions as saved. The factor is stored with the plan the user follows, so later target changes do not rewrite past days.
- FR-7.8: While a plan is followed, the diary must show today's planned meals and let the user log a whole meal slot with one tap, or change the portion or swap the food first. Planned meals are never logged automatically.

### 1.8 Progress Tracking
- FR-8.1: A user must be able to log body weight entries over time and view them as a trend chart.
- FR-8.2: The system must automatically derive and surface personal records (heaviest weight for a given rep count, or estimated one-rep max) per exercise from workout logs, without manual entry.
- FR-8.3: Progress views must be accessible from a dedicated section of the app, not buried in workout/nutrition logging screens.
- FR-8.4: After every completed session (plan-attached or freeform), the system must show a session summary: what was done (sets, reps, top weight and volume per exercise, with the change vs the previous session), which muscles it worked, how it fits the user's goal (sets inside the goal's prescribed rep range, targets met), new PRs, and the next planned session with its progression changes. All facts in the summary are computed deterministically; any explanatory prose is subject to AI-5.
- FR-8.5: The progress section must include a per-day body progress view, opening on today, where the user can step back to earlier days.
  - For the chosen day it shows, for each muscle group, the work done against the work planned, as weighted sets. The weighting is the same as FR-8.4: a set counts 1 for each primary muscle and 0.5 for each secondary muscle.
  - Each muscle shows its done and planned sets, the sets left, and a percent capped at 100. The view also shows an overall percent of the day's planned work done; work beyond a muscle's target doesn't raise it.
  - The day's plan is the plan-attached session(s) logged that day, using the plan version actually followed (DR-5). If none were logged, it is the session(s) the weekly schedule puts on that date (FR-2.5).
  - Muscles worked outside the plan are listed separately as extra work. On a day with no plan, only the work done is shown, with no percent.
  - The 3D model (FR-4.x) is tinted per region in proportion to these values. The same data is shown as a list, which is also the non-visual fallback.
  - Every value is computed deterministically (AI-1).
- FR-8.6: The body progress view must also offer a weekly view (Monday to Sunday, matching the plan's week, FR-2.5), chosen with a Day/Week toggle, where the user can step back to earlier weeks.
  - The week's plan is the sum of each day's plan as defined in FR-8.5, including days still ahead in the current week, so the view shows what is left to do this week. Done work is every set logged that week, weighted as in FR-8.5.
  - Per muscle, overall percent, extra work, 3D tinting and the list fallback all follow FR-8.5, applied to the week.
  - The view also shows each day of the week with its own overall percent (or rest); choosing a day opens the per-day view for that date.
  - Every value is computed deterministically (AI-1).

### 1.9 Authentication & Account Management
- FR-9.1: A user must be able to create an account and sign in via email/password, Google, or Apple.
- FR-9.2: A user must be able to reset a forgotten password.
- FR-9.3: A user must be able to delete their account, which deletes their personal data (see Privacy Requirements, PR-4).
- FR-9.4: No guest/anonymous mode is provided; all app functionality requires a signed-in account.

### 1.10 Campaign (Kingdom Reborn)
An optional, solo fantasy game layer called **Campaign**, themed as *Kingdom Reborn* (design: `kingdom_reborn_design/Kingdom_Reborn_Game_Design.md`; decision: `/docs/decisions/OQ-15-16-campaign.md`). A corruption has shattered the kingdom's Heart Crystal; the user is its Guardian. Real planned workouts and planned rest earn capped resources that restore four realms, level a hero, unlock companions and open a turn-based boss fight. The game celebrates the plan the user already has: it never asks for extra training. There are no social features, leaderboards, notifications or purchases (intent.md Out of Scope).
- FR-10.1: The system must award Campaign resources only from logged facts, using deterministic rules (AI-1):
  - **Energy**: for each completed plan-attached session, scaled by the share of the prescription completed (the same weighted sets as FR-8.5), not by raw volume or weight lifted.
  - **Muscle Stones**: one type per **realm** (FR-10.9), earned from the weighted sets (FR-8.5 weighting) of that realm's muscles in planned work.
  - **Focus**: for a scheduled rest day with no training logged, and for a day whose food log lands inside the nutrition targets.
  - **Relics** (rare): for each new PR (FR-8.2) and each boss victory (FR-10.8).
  - **Hero XP**: for each completed daily quest (planned session or planned rest day).
- FR-10.2: Resources are limited. Each resource has a daily earning cap, and work beyond the day's plan (extra sets, extra sessions, training on a scheduled rest day) earns nothing more. Freeform sessions earn only Relics from PRs.
- FR-10.3: The player spends resources to restore **buildings** in the four realms (three per realm). Each building moves through four stages — Ruined → Restored → Flourishing → Legendary — and each stage costs more than the last. Costs scale with the user's planned training days per week, so a smaller plan progresses at the same pace as a larger one. If no planned session is logged for a while the kingdom looks quiet and greets the user with "Welcome back, Guardian", but no stage, resource, hero level or companion is ever taken away. A session skipped, moved or merged through FR-2.6 counts as on plan.
- FR-10.4: The story is told in **chapters**, each lasting one plan block (4 weeks). Each chapter has deterministic targets taken from the user's own plan: a daily quest (today's planned session or planned rest, FR-2.5), a weekly quest (planned sessions completed that week), and a chapter goal. Chapter 1, *The Fallen Kingdom*, asks for three quarters of the block's planned sessions, the Ember Forge restored, and one personal check (any new PR, an accepted progression suggestion from FR-6, or two full weeks on plan); meeting it opens the boss. Chapters 2–4 are shown as locked (OQ-17). Story text is fixed text in V1; if AI-written later, it follows AI-5 (game facts only, no added numbers, labelled, fixed-text fallback).
- FR-10.5: The session summary (FR-8.4) must show the resources earned by that session and progress toward this week's quest. Spending resources happens on the Campaign screens, never during a workout.
- FR-10.6: **Hero**. At first entry the user names a hero and picks a class — Knight, Mage or Ranger. Classes are play styles with equal power and equal access to content. The hero levels up from Hero XP. A **Hall of Records** lists the user's PRs (FR-8.2) with their context (exercise, reps, weight), never compared with other people.
- FR-10.7: **Companions**. Emberling (Emberforge), Skywhisp (Skyreach) and Mossling (Titanhold/Everbloom) are unlocked by fixed building milestones, never by random drops and never by extra training. One companion can be taken into battle.
- FR-10.8: **Boss battle**. When the chapter goal is met, the Stone Guardian can be fought: a short (about 30–90 s) turn-based battle with 3 hero abilities, an optional companion ability and shield phases. Battle strength comes only from hero level, restored buildings and companions — never from a workout done on the spot. Losing costs nothing and can be retried at once; winning grants a Relic and completes the chapter.
- FR-10.9: **Realms**. Muscle groups (OQ-2 taxonomy) map to realms: **Emberforge** — chest, shoulders, triceps; **Skyreach** — lats, middle back, traps, biceps, forearms; **Titanhold** — quadriceps, hamstrings, glutes, calves, adductors, abductors, lower back. Abdominals and neck are credited to the realm with the most weighted sets in that session. **Everbloom** is fed by Focus (rest and food days), not by muscles.
- FR-10.10: The Campaign is off until the user opts in on its first screen; opting in, naming the hero and choosing a class happen there, outside onboarding.

### 1.11 Avatar World
An animated 3D avatar in a small low-poly world shown behind the main tabs. Each main tab has a zone of the world; switching tabs moves the camera there and the avatar does that zone's activity. The avatar's body shape follows the user's logged weight, food and workouts. It is a visual layer only: it never changes a training, nutrition or Campaign number (AI-1, NFR-8), and it needs no new database data (DR-9).
- FR-11.1: The signed-in app must show one persistent 3D world behind the main tabs. It is created once per sign-in and never rebuilt when the user changes tab. Zones map to tabs: **Workout** (Dashboard tab, where sessions run), **Planning** (Plan), **Nutrition** (Nutrition), **Progress** (Progress). Campaign and Profile have no zone: there the world is hidden and stops rendering.
- FR-11.2: On a tab change, the camera must ease to that zone's camera mark (`Cam_<Zone>`) over about 1 s, and the avatar must be placed at the zone's spot (`Spot_<Zone>`), fading in over about 0.2 s instead of popping in. In V1 the avatar teleports; a walk can replace it later without changing this behaviour. Every zone tab, Dashboard included, shows the world as a header strip of 180 px below the status bar and above the tab's UI; the height is set per tab in one configuration object. On Dashboard the strip shows on the home screen only, so a workout Session gets the full screen. When a tab's screen scrolls its content up, the strip collapses to the status-bar area, and it opens again when the screen is scrolled back near the top. While collapsed, the world draws no frames.
- FR-11.3: The avatar must play one animation per zone, cross-fading between them: Workout → Squat, Planning → Write, Nutrition → Eat, Progress → Idle.
- FR-11.4: The avatar's body shape is set by two values from 0 to 1, **Fat** and **Muscular**. They are computed deterministically from logged data (AI-1), and the avatar blends to new values over about 1.5 s.
  - **Baseline**: when the avatar world is first shown (and again whenever weight-change visuals are turned back on, FR-11.5), Fat is 0.5 and the user's latest weight entry (FR-8.1) is stored as the baseline weight with its date. If there is no weight entry, the profile weight is used.
  - **Weight**: Fat = 0.5 + (latest weight − baseline weight) / (2 × 8 kg), clamped to 0–1. So −8 kg gives 0 and +8 kg gives 1. The ±8 kg range is one named constant.
  - **Between weigh-ins**: for each full day after the latest weight entry (or after the baseline date, if there has been no entry since) that has at least one food log entry, (calories eaten − TDEE) / 7,700 kg is added to that weight before it is mapped. TDEE is the FR-3.1 value. Days with no food logged, and today, are skipped. A day eaten below the SR-1 floor counts as the floor (SR-8). A new weight entry replaces the estimate.
  - **Muscular**: each completed session in the last 30 days adds 0.1 × (1 − its age in days / 30), clamped to 0–1. So the value fades to 0 over 30 days once training stops.
- FR-11.5: A setting in Profile must let the user turn weight-change visuals off. While they are off, Fat is held at 0.5 and only Muscular changes. Turning them back on sets a new baseline (FR-11.4) and shows a short confirmation: "Your avatar starts fresh from today's weight". The setting is on by default.

---

## 2. User Flows

### 2.1 Sign Up & Onboarding
1. User opens app → chooses "Sign up" → signs up via email/password, Google, or Apple.
2. User is guided through profile creation: basic info → fitness level → goal → training days/week → equipment checklist.
3. System generates initial workout plan and nutrition targets.
4. User is shown a summary of their plan and targets, and lands on the home/dashboard screen.

### 2.2 First Workout Session (Plan-Attached)
1. User opens today's planned session from the dashboard.
2. For each prescribed exercise, user logs sets (weight, reps), optionally using the rest timer between sets.
3. User may add, skip, or substitute exercises mid-session.
4. User marks session complete.
5. System evaluates performance and stores progression suggestions for next occurrence of each exercise; any new PRs are surfaced.

### 2.3 Freeform Workout Session
1. User selects "Start freeform workout" (no plan attached).
2. User adds exercises and logs sets as in 2.2.
3. User marks session complete; session is stored in history but not evaluated against a prescribed plan.

### 2.4 Muscle Exploration
1. User opens the 3D model view.
2. User rotates/zooms the model and taps a muscle region.
3. System displays a list of exercises targeting that muscle group, filtered by the user's available equipment.
4. User may view exercise detail (instructions, targeted muscles) or add it to a session.

### 2.5 Food Logging
1. User opens the nutrition/diary screen for the current day.
2. User selects a meal slot and chooses to search, scan a barcode, or add a custom food.
3. User confirms portion size; entry is added to the day's log.
4. Daily totals update against calorie/macro targets.

### 2.6 Progress Review
1. User opens the progress section, which opens on today's body progress (FR-8.5): the 3D model tinted by how much of each muscle's planned work is done, the overall percent, and what is left. They can step back to earlier days, or switch to the week view (FR-8.6) to see the week's progress per muscle and each day's percent.
2. User views weight trend chart (with ability to log a new weight entry).
3. User views a list of exercises with current PRs and PR history.

### 2.7 Plan Update (Profile Change)
1. User edits a plan-affecting profile field (e.g., changes goal from "muscle gain" to "fat loss").
2. System prompts: "This affects your plan — regenerate now?"
3. If accepted, system regenerates workout plan and/or nutrition targets and shows a summary of what changed.

### 2.8 Follow a Meal Plan
1. From the diary, the user opens Meal plans and filters starter plans by style and cuisine, or picks one of their own templates (a template is saved from any logged day).
2. Each plan shows its daily calories and macros already scaled to the user's targets (FR-7.7); the user chooses "Follow this plan".
3. Each day, the diary's "Today's plan" card lists the planned meals. The user logs a slot with one tap, or changes the portion or swaps the food first (FR-7.8).
4. The user can stop following the plan at any time; logged days are unchanged.

---

## 3. Non-Functional Requirements

- NFR-1 (Consistency): Core functionality (profile, plan generation, logging, 3D model, progress) must be available with equivalent behavior on both web and mobile — no feature exclusive to one platform in V1.
- NFR-2 (Performance): The 3D muscle model must load and become interactive within a few seconds on a typical modern phone or laptop; muscle selection must respond without perceptible lag.
- NFR-3 (Connectivity): The app requires an active connection for core functionality; brief connectivity drops during workout logging must not silently discard already-entered sets.
- NFR-4 (Data integrity): Progressive-overload suggestions and PRs must be computed consistently from the same underlying log data — no divergent calculations across screens.
- NFR-5 (Accessibility): Screens must meet baseline accessibility practice (adequate contrast, readable text sizes, screen-reader-friendly labels on non-3D UI); the 3D model itself may rely on visual interaction but must have a non-visual fallback (e.g., a plain list of muscle groups) for users who cannot use it.
- NFR-6 (Content maintainability): The exercise and food data must be structured so the underlying content (exercise list, muscle tagging, food entries) can be corrected or extended without a full app release.
- NFR-7 (Auditability): Generated plans and nutrition targets must be explainable — the system must be able to show which inputs (profile fields) produced a given number, for user trust and for debugging.
- NFR-8 (3D visual quality): Every 3D view must look the same on web and native, apart from optional image-based reflections on web. Every 3D view must support a lower quality tier with no glow, contact shadow or extra lights for devices that can't meet NFR-2. Decorative 3D effects (glow, particles, fly-arounds, idle motion) must never delay or hide data the screen shows, and must never change any training or Campaign number (AI-1, SR-7).
- NFR-9 (Avatar world performance): The avatar world (FR-11) must not slow the app or hide its UI.
  - It uses no real-time shadows, a pixel ratio of at most 2, and meshopt-compressed models.
  - Only the active zone and its neighbours are drawn.
  - It stops rendering while the app is in the background, on tabs with no zone, and while a screen with its own 3D view is open (Body progress, Plan, Muscle Explorer, the session's exercise demo), so only one 3D view renders at a time.
  - A tab's UI never waits for the world to load. If the world fails to load, the tab shows its normal UI.

---

## 4. Data Requirements

### 4.1 Core Entities (conceptual, not a schema)
- **User Profile**: identity, age, height, weight (current), biological sex, fitness level, goal, training days/week, equipment list, unit preference.
- **Equipment Item**: a single piece of equipment a user may own; grouped by category.
- **Muscle Group**: one of the fixed set of selectable regions in the 3D model.
- **Exercise**: name, instructions, primary/secondary muscle group(s), required equipment, difficulty.
- **Workout Plan**: a generated split, containing one or more **Planned Sessions**, each with prescribed exercises, sets, reps, and target weight/intensity guidance.
- **Workout Session (log)**: a completed or in-progress logged session, optionally linked to a Planned Session; contains **Set Logs** (exercise, weight, reps, RPE, timestamp).
- **Progression Suggestion**: per exercise, the system's next-prescription recommendation and the rule/rationale that produced it.
- **Personal Record**: per exercise, the best logged performance to date (and its history), derived from Set Logs.
- **Nutrition Target**: daily calorie/macro targets tied to a profile state (recalculated when the profile changes).
- **Food Item**: a food/product with calorie and macro values per unit portion, sourced from an external dataset or user-created.
- **Food Log Entry**: a Food Item, portion, meal slot, and day, linked to a user; optionally linked to the Meal Template Item it was logged from (FR-7.8).
- **Meal Template** (FR-7.5/FR-7.6): a named list of Meal Template Items (Food Item, base portion, meal slot, and optionally a weekday); either curated (shared, read-only) or created by one user (private).
- **Active Meal Plan** (FR-7.7): the template a user is following, its scale factor, and the dates it was followed.
- **Weight Entry**: a user's logged body weight at a point in time.
- **Campaign State** (FR-10): whether the Campaign is on, the equipped companion and the boss result; building stages, chapter progress and resource balances are derived from the ledger.
- **Resource Ledger Entry** (FR-10): one award, reversal or spend of a resource, linked to the session, rest day, food day, PR or battle that caused it.
- **Hero** (FR-10.6): a user's hero name and class; level is derived from Hero XP in the ledger.

### 4.2 Data Provenance
- DR-1: The exercise library is seeded from an external open dataset and re-tagged to the app's own muscle-group taxonomy; the app does not depend on that dataset being queried live at runtime.
- DR-2: The food database is composed of external food data sources (generic foods and barcode-scannable packaged products) supplemented by user-created custom foods; user-created foods are private to the user who created them unless a later feature decides otherwise (open question).
- DR-3: All user-generated data (logs, profile, weight entries) is owned by and scoped to the individual user; no cross-user visibility exists in V1 (no social features).

### 4.3 Data Lifecycle
- DR-4: Deleting an account must delete or irreversibly anonymize all personal data (profile, logs, weight entries) associated with it, excluding aggregate data that cannot be traced back to the user, if any is kept.
- DR-5: Editing a profile field that feeds nutrition/workout generation must version or timestamp the resulting targets/plan so historical logs remain attributable to the plan that was active when they were logged.
- DR-6: Chosen training weekdays are part of the user's profile and are cleared when the number of training days per week changes. Missed-session choices (skip, move to a date, merge into another session) are user-owned records tied to the plan version and week they were made in, and are removed with the account (DR-4).
- DR-7: The resource ledger (FR-10) is append-only. Each award records the source log and the plan/target version active when it was logged (DR-5), so balances can be recomputed from logs alone. Editing or deleting a log reverses its awards with a new ledger entry rather than editing the old one. The same source (session, day, PR, battle) can be awarded each resource only once, enforced by a unique key. Game data is user-scoped (DR-3, RLS) and removed with the account (DR-4).
- DR-8: Meal templates are versioned like plans (DR-5): editing a template inserts a new version instead of changing the old one, and each Food Log Entry logged from a plan keeps pointing at the template item it came from. Curated templates are read-only to every user. User templates and active meal plans are private to the user (DR-3, RLS) and removed with the account (DR-4).
- DR-9: The avatar world (FR-11) adds no database tables. Its baseline (weight and date) and the weight-change visuals setting are stored on the device only, keyed by user id, and are removed when the account is deleted (PR-4). Every other input is read from the existing weight, food and session logs.

---

## 5. UX Requirements

- UX-1: Onboarding must be completable in one sitting, in a linear guided flow, with progress indication (e.g., step X of Y).
- UX-2: The equipment checklist must support fast entry via presets, with granular editing available without extra navigation depth.
- UX-3: The dashboard/home screen must surface, at a glance: today's planned session (if any), progress toward today's nutrition targets, and quick access to logging.
- UX-4: Workout logging must be usable one-handed / glanceable, since it is used mid-workout in a gym context (large tap targets, minimal text entry, numeric steppers over typing where practical).
- UX-5: The 3D model must be discoverable from both the exercise browser (muscle context on any exercise) and as its own explorable section, not hidden behind an unrelated flow.
- UX-6: Progression suggestions and PR achievements must be surfaced proactively at the moment they're relevant (e.g., end of session, or start of the next session for that exercise), not only on a stats screen the user must remember to check.
- UX-7: Food logging must minimize manual entry friction — barcode scan and search must be the primary paths, manual macro entry the fallback.
- UX-8: All numeric health inputs/outputs (weight, calories, macros) must respect the user's chosen unit system consistently across the app.
- UX-9: Empty states (no workouts logged yet, no weight entries yet, etc.) must guide the user to the first action rather than showing a blank screen.
- UX-10: The Campaign (FR-10) must be optional: a user can turn it off in their profile, which hides it everywhere. It must never block or slow the core loop (profile → plan → log → track), and has no in-session mini-games — the boss battle is played on the Campaign screens, never inside a workout.
- UX-11: The session summary (FR-8.4) shows the worked muscles on the 3D body. Each muscle is lit in proportion to its share of the session's weighted sets, and the body opens with a short fly-around that any touch cancels. When the session set new PRs, a one-off celebration (particle burst, "N new PRs" badge, success haptic on native) follows the fly-around. Under reduced motion, the fly-around and particles are skipped and the badge shows at once (NFR-5).
- UX-12: The Campaign home shows the kingdom as an interactive 3D diorama:
  - each realm is an island, and each building's look follows its current stage;
  - a realm's ground and trees reflect how far it is restored, and the Heart Crystal brightens as the whole kingdom is restored;
  - dragging sideways turns the view and tapping a building opens it;
  - a building rises when its stage goes up.
  Under reduced motion, or if 3D can't start, the painted kingdom banner is shown instead. The realm cards remain the screen-reader path to every building (NFR-5).
- UX-13: The food diary shows:
  - calories as a ring (eaten vs. target, with what is left);
  - protein, carbs and fat as progress bars;
  - a card for every meal slot, even when it is empty, with an add button that opens search for that slot;
  - a "Today's plan" card while a meal plan is followed, with one-tap logging and a tick on each slot already logged.
  Progress values are also given as text, so screen readers get them (NFR-5).
- UX-14: The avatar world never takes touches; every control on a tab works exactly as it does without the world. It is decorative and hidden from screen readers: everything it reflects is also shown as text elsewhere (weight trend, diary, history). Under reduced motion the camera cuts to the zone instead of easing, and the avatar plays Idle.

---

## 6. Privacy & Security Requirements

- PR-1: The app collects health-adjacent personal data (age, height, weight, fitness goal, body-related logs). This data must be accessible only to the account owner; no other user or unauthenticated request may read it.
- PR-2: Authentication must use secure, industry-standard practices for credential storage and session handling (no plaintext password storage; secure session/token handling for social login).
- PR-3: The app must have a privacy policy disclosing what data is collected, why, and how it is used, presented to the user before or during account creation.
- PR-4: Users must be able to request account and data deletion from within the app (see DR-4); deletion requests must be honored, not merely deactivated/hidden.
- PR-5: The app must not sell or share personal user data with third parties for advertising or unrelated purposes. External data lookups (e.g., barcode/food lookups) must not transmit personally identifying user information as part of the lookup where avoidable.
- PR-6: Data-in-transit must be encrypted (HTTPS/TLS) for all client-server communication.
- PR-7: The specific regulatory compliance posture (e.g., GDPR data-subject rights, data residency) is dependent on target market and is an open question (carried from `intent.md`); PR-1 through PR-6 represent the baseline regardless of that decision.

---

## 7. AI Behavior Requirements

*(Applies to any AI/LLM component; V1 has none in the plan-generation path, but this section constrains any future addition per the intent's constraint that plan numbers stay deterministic.)*

- AI-1: No AI/LLM component may generate, alter, or directly output the numeric contents of a workout prescription (sets/reps/weight) or nutrition target (calories/macros) in V1. These values are produced exclusively by the deterministic rule/formula engine (FR-2, FR-3, FR-6).
- AI-2: If a future AI coaching/chat layer is added, it may explain, contextualize, or motivate around plan data, but any change it proposes to actual numbers must route through the same deterministic rules and require explicit user confirmation — it cannot silently overwrite a plan.
- AI-3: Any future AI-generated text must not make medical, diagnostic, or treatment claims, and must not contradict the Safety Requirements below.
- AI-4: Any future AI-generated content must be identifiable to the user as AI-generated where it is user-facing advice (transparency).
- AI-5: The post-session summary's explanatory text (FR-8.4) may be AI-written. The AI receives only the deterministic session facts (no name, email, age, or body measurements), must not introduce numbers absent from those facts (replies that do are discarded), and is labelled as AI-generated with a not-medical-advice note. Whenever the AI text is unavailable or rejected, rule-based text derived from the same facts is shown instead, so the summary never depends on the AI.

---

## 8. Safety Requirements

- SR-1: Generated calorie targets must never be set below an established safe minimum floor (a widely-accepted baseline, e.g., not below ~1200 kcal/day for women or ~1500 kcal/day for men, subject to confirmation — see Open Questions), regardless of how aggressive the user's stated goal is.
- SR-2: The system must not permit a nutrition or training goal configuration that is generally recognized as unsafe (e.g., extreme simultaneous aggressive deficit + high training volume) without at minimum surfacing a warning to the user.
- SR-3: Exercise selection for beginners must favor safer, lower-technical-complexity movements; higher-skill compound lifts (e.g., barbell snatch-type movements) should be gated behind fitness level or accompanied by clear form guidance.
- SR-4: Progressive overload suggestions (FR-6) must use conservative increments and must never suggest an increase after a missed/failed set — only after the full prescription was met.
- SR-5: The app must present a clear, visible disclaimer that it is a fitness/wellness tool, not a medical device, and that users with pre-existing health conditions or injuries should consult a qualified professional before starting a program. This disclaimer must be shown during onboarding, not buried in terms of service.
- SR-6: The app must never recommend an exercise requiring equipment the user has not declared as available (reiterating FR-2.2 as a safety-relevant, not just convenience, requirement — using unfamiliar/unavailable equipment improvised is a real injury risk).
- SR-7: The Campaign (FR-10) must never reward unsafe behaviour. It must not give more for work beyond the plan, training on scheduled rest days, or eating below the SR-1 floor, and the same session is never rewarded twice. No chapter goal or battle unlock may require a maximum lift or a PR attempt. Missing days must never cost progress already earned (FR-10.3).
- SR-8: The avatar (FR-11) must never shame or pressure the user. It shows no text, score or comparison about body shape, and it is never used to suggest eating less or training more. Undereating must not look like faster progress: for the between-weigh-ins estimate, a day eaten below the SR-1 floor counts as the floor. The user can turn weight-change visuals off at any time (FR-11.5).

---

## 9. Acceptance Criteria

**Profile & Plan Generation**
- AC-1: Given a completed profile, when the user finishes onboarding, then a workout plan and nutrition targets are generated and displayed without further input.
- AC-2: Given a user has no equipment beyond bodyweight, when their plan is generated, then no prescribed exercise requires equipment outside their declared list.
- AC-3: Given a user edits their goal, when they save the change, then they are prompted to regenerate affected plans, and declining leaves the existing plan/targets unchanged.

**3D Muscle Model**
- AC-4: Given the 3D model is loaded, when the user selects a muscle region, then only exercises tagged with that muscle group (as primary or secondary) are shown.
- AC-5: Given a user cannot interact with the 3D view, when they use the non-visual fallback, then they can still reach the same muscle-to-exercise browsing capability.

**Workout Logging**
- AC-6: Given a planned session, when the user logs all prescribed sets meeting the prescription, then on completion a progression suggestion is generated for that exercise's next occurrence.
- AC-7: Given a user fails to complete a prescribed set (fewer reps than prescribed), when the session is evaluated, then no weight increase is suggested for that exercise.
- AC-8: Given a freeform session with exercises not in the plan, when it is saved, then it appears correctly in workout history and contributes to PR calculations.

**Food Logging**
- AC-9: Given a barcode is scanned and found in the data source, when the user confirms portion size, then the entry is added with correct calorie/macro values and daily totals update.
- AC-10: Given a barcode is scanned and not found, when the lookup fails, then the user is offered manual search/entry instead of a dead end.

**Progress Tracking**
- AC-11: Given a user logs a new heaviest set for an exercise, when the session is saved, then the PR for that exercise updates and is visibly flagged as a new record.
- AC-12: Given a user has logged at least two weight entries, when they open the progress section, then a trend chart renders reflecting both entries in the correct unit system.

**Account & Privacy**
- AC-13: Given a signed-in user requests account deletion, when the request is confirmed, then their profile, logs, and weight entries are no longer accessible through the app.
- AC-14: Given a new user has not yet accepted the disclaimer (SR-5), when they attempt to complete onboarding, then they must acknowledge it before a plan is generated.

**Weekly Schedule**
- AC-16: Given a user has chosen their training weekdays, when they open the plan, then they see the current week day by day with each session on its weekday, rest days marked, and each session's status; a session completed on a different day of the same week shows as done.
- AC-17: Given a scheduled session's day has passed without it being done, when the user opens the plan, then it is shown as missed with a recommended option and its reason, plus the alternatives (always including skip); choosing an option updates the week, and the choice can be undone.
- AC-18: Given a user has chosen back-to-back training days and the recommended split, when their plan is generated, then no two consecutive days are both full body or share the same focus.
- AC-19: Given a user sets a day to "Pull + Legs + Core" and accepts the preview, when the new plan version is created, then that day's exercises target both pull and leg muscle groups and end with ab exercises, and the choice is kept for future regenerations.
- AC-21: Given a user has chosen their training weekdays, when they open the month view, then they see the month Monday first with each training day showing its focus and status and rest days blank, can move to the previous and next month, and tapping a day opens the week view at that week.
- AC-22: Given a user completed a session in a week more than 20 sessions ago, when they move back to that week in the plan, then that session shows as done; and given the current plan version took effect mid-week, days before then are not shown as missed.

**Session Summary**
- AC-15: Given a user completes any workout session, when the session is saved, then a summary of the work done, muscles worked, goal fit, and next session is shown before they leave; if AI text is shown it is labelled as AI-generated and contains only numbers present in the session facts, and if AI text is unavailable the rule-based summary is shown instead.

**Body Progress**
- AC-20: Given a planned day on which some of the prescribed sets have been logged, when the user opens body progress for that date, then:
  - each targeted muscle shows its done, planned and remaining weighted sets and its percent (capped at 100);
  - the overall percent equals the planned work done divided by the planned work;
  - muscles worked outside the plan are listed as extra;
  - the 3D model tints each muscle in proportion to its value;
  - the 3D model labels each targeted muscle on the side facing the user with its percent (a tick once done), and each extra muscle with its set count, matching the list;
  - the same data is available in the list.
- AC-31: Given a week with planned sessions on several days, some of whose sets have been logged, when the user opens body progress in week view for that week, then:
  - each targeted muscle shows the week's done, planned and remaining weighted sets, summed over the week's days, and its percent (capped at 100);
  - the overall percent equals the week's planned work done divided by the week's planned work, with days still ahead in the current week counted as planned;
  - each day of the week shows its own overall percent, or rest, and choosing a day opens the per-day view for that date;
  - the user can step back to earlier weeks but not past the current week.

**Campaign (FR-10)**
- AC-23: Given a user has completed the day's planned session, when they log extra sets or a second session that day, or train on a scheduled rest day, then no further resources are awarded, and the session summary shows only the resources the planned work earned.
- AC-24: Given a user's resource ledger, when balances are recomputed from their logs alone, then they match the stored balances; and when a logged session is deleted, its awards are reversed by a new ledger entry and no structure level drops below what the user had already built.
- AC-25: Given a user has opted into the Campaign, when they turn it off in their profile, then the Campaign tab and the session-summary reward card disappear, and plan, logging, nutrition and progress behave exactly as for a user who never opted in.
- AC-26: Given the Chapter 1 goal is met, when the user loses the Stone Guardian battle, then nothing is taken away and they can retry at once; when they win, then a Relic is awarded once and Chapter 2 is shown as next (locked until its content exists).
- AC-27: Given two users who each complete every planned session, one on a 2-day plan and one on a 4-day plan, then both can meet the Chapter 1 goal and afford the Ember Forge restoration within the same 4-week block.

**Training efficiency (FR-2.9, FR-2.10, FR-5.6)**
- AC-28: Given a generated session, then every compound exercise comes before every isolation exercise (core finishers last), the first exercise targets the day's priority muscle, no two exercises repeat the same movement when the library offers an alternative, at most one lower-back-loading compound appears when an alternative exists, and every exercise shows its target RIR.
- AC-29: Given a generated session with superset pairs, then each pair is two adjacent exercises of the same compound/isolation type, neither works the other's primary muscle, and the plan shows them together as A1/A2 with a reason in "why".
- AC-30: Given a plan-attached session with a superset, when the user logs a set of A1, then A2 is marked up next and the rest shown is half the FR-5.4 rest; when A2 is skipped, then A1 shows its full FR-5.4 rest as straight sets.

**3D visuals (NFR-8, UX-11, UX-12)**
- AC-32: Given a completed session that set two new PRs, when the summary opens, then:
  - the most-worked muscle is lit at full strength and every other worked muscle in proportion to its weighted sets;
  - the body plays its fly-around, and a "2 new PRs" badge and particle burst follow it;
  - with reduced motion on, there is no fly-around or burst and the badge is shown immediately;
  - the summary's numbers are identical in both cases.
- AC-33: Given a Campaign user whose Armory is at stage 2 and whose other buildings are ruined, when they open the Campaign home, then:
  - the 3D kingdom shows the Armory as a grown building and the rest as ruins;
  - tapping the Armory opens its detail screen;
  - after an upgrade, the building rises when the user returns;
  - with reduced motion on, the painted banner is shown instead and every building is still reachable from the realm cards.

**Meal Plans**
- AC-34: Given a user has logged breakfast and lunch today, when they save today as a template and follow it, then tomorrow's diary shows the same foods and portions as planned meals.
- AC-35: Given targets of 2000 kcal and a curated plan of any style and cuisine, when the user follows it, then the scaled plan's daily calories are within ±5% of 2000 kcal.
- AC-36: Given a user filters starter plans by "Indian veg", then every plan shown has the Indian veg cuisine and contains no meat, fish or egg Food Item.
- AC-37: Given a followed plan, when the user taps "Log" on the breakfast slot, then one Food Log Entry per planned breakfast food is added with the scaled portion and linked to its template item, the totals update, and the slot shows a tick. Nothing is logged without that tap.

**Avatar World (FR-11, NFR-9, UX-14, SR-8)**
- AC-38: Given a signed-in user on Dashboard, when they switch to Plan and back, then:
  - the world is created only once;
  - after about 1 s the camera rests at `Cam_Planning`, and the avatar stands at `Spot_Planning` playing Write;
  - on Campaign or Profile the world is hidden and no frames are rendered.
- AC-39: Given a baseline weight of 80 kg, when the latest weight entry is 84 kg, then Fat is 0.75. At 88 kg or more it is 1, and at 72 kg or less it is 0.
- AC-40: Given a baseline and latest entry of 80 kg and a TDEE of 2,500 kcal, when the next two full days have 3,270 kcal logged each and the day after has nothing logged, then Fat is 0.5 + (1,540 / 7,700) / 16 = 0.5125. A new 80 kg entry returns Fat to 0.5. A logged day below the SR-1 floor counts as the floor.
- AC-41: Given one completed session today, Muscular is 0.1. With no newer session, it is 0.05 after 15 days and 0 after 30 days.
- AC-42: Given weight-change visuals are turned off, then Fat stays 0.5 whatever is logged, and Muscular still changes. When they are turned back on, the confirmation "Your avatar starts fresh from today's weight" is shown, the baseline is reset to the current weight and Fat is 0.5.
- AC-43: Given the app goes to the background, or Body progress is opened, then the world renders no frames until the app is active again or the user leaves that screen.
- AC-44: Given a tab screen whose content scrolls well past the strip (Dashboard home, Plan, the Nutrition diary, the Progress screens), when the user scrolls down more than about 48 px, then the strip collapses to the status-bar area and the world draws no frames; when they scroll back to within about 8 px of the top, it opens again. When the user comes back to that screen (from a workout Session, another screen in the stack, or another tab), the strip is open whatever the screen's scroll position was.

---

## 10. Assumptions

- A-1: Biological sex is required as a profile input because standard BMR formulas (e.g., Mifflin-St Jeor) require it for accuracy; `intent.md` did not explicitly list it, so it is added here as a necessary field.
- A-2: "Fitness level" is a three-tier self-reported field (beginner/intermediate/advanced); no objective fitness assessment is performed in V1.
- A-3: A user has exactly one active goal at a time in V1 (no multi-goal or goal-sequencing support).
- A-4: The muscle-group taxonomy for the 3D model is a fixed, app-defined list (~15-20 groups) decided during design, not user-configurable.
- A-5: "Today's planned session" maps plan days onto the weekdays the user chooses (FR-2.5). A missed session does not push the remaining sessions automatically; the user chooses to do it on a free day, merge it into the next session, or skip it (FR-2.6, resolving OQ-5).
- A-6: PR calculation uses estimated one-rep-max or straightforward heaviest-weight-for-reps logic; exact formula choice is an open question.
- A-7: Custom user-created foods are private per-user in V1 (not shared into a global database).
- A-8: The female body (FR-4.5) is a female-proportioned version of the same Z-Anatomy anatomy (thinner upper-body muscles, narrower waist, wider hips), not a separate female anatomical dataset, because no free female muscle atlas of comparable quality was found. Replacing it with a true female model later needs only a new asset that keeps the same region mesh names. See `/docs/licensing/female-anatomical-mesh-license.md`.
- A-9: The avatar's weight estimate between weigh-ins (FR-11.4) uses 7,700 kcal ≈ 1 kg of body mass and the FR-3.1 TDEE as calories out, because workouts are not measured for energy. Both are rough, so a weight entry always overrides the estimate. The avatar's shape is a motivational visual, not a body-composition measurement. Its baseline is per device, so a second device starts its own baseline.

## 11. Unresolved Concerns / Open Questions

Carried forward from `intent.md`:
- Primary target market/region and resulting default unit system.
- Data-privacy/compliance posture (e.g., GDPR) pending target market.
- Long-term notification strategy (deferred entirely for V1).
- Future monetization model.
- Whether/how an AI coaching/chat layer is introduced later (constrained by AI-1–AI-4 above, but not designed). **Partly resolved**: an explanation-only AI layer now exists for the post-session summary (FR-8.4, AI-5), via the `session-insights` edge function. A conversational/chat layer remains undecided.

New, surfaced while writing this spec:
- ~~OQ-1: Exact safe-minimum calorie floor values (SR-1) need confirmation against a credible nutritional-safety reference before implementation.~~ **Resolved in Phase 6**: 1200 kcal/day (`female`), 1500 kcal/day (`male`); `prefer_not_to_say` uses the higher (safer) floor, 1500 kcal/day, not an average. See `/docs/decisions/OQ-1-safe-calorie-floor.md` for full rationale and alternatives considered.
- ~~OQ-2: Exact muscle-group taxonomy (which ~15-20 regions) is not yet defined.~~ **Resolved in Phase 3**: fixed 17-entry list (abdominals, abductors, adductors, biceps, calves, chest, forearms, glutes, hamstrings, lats, lower_back, middle_back, neck, quadriceps, shoulders, traps, triceps), derived from the licensed exercise dataset's own vocabulary. See `/docs/decisions/OQ-2-muscle-group-taxonomy.md`.
- ~~OQ-3: Exact progressive-overload rule (increment size, e.g., fixed +2.5kg vs. percentage-based) is not yet defined.~~ **Resolved in Phase 8**: double progression — fixed +2.5kg weight increment (resetting reps to the floor) on full success with a tracked weight; +1 rep on full success for bodyweight exercises or on partial success (floor met, ceiling not reached); hold on any missed set. See `/docs/decisions/OQ-3-progression-increment-rule.md` for full rationale and alternatives considered.
- ~~OQ-4: PR calculation method (raw heaviest set vs. estimated 1RM formula) is not yet decided.~~ **Resolved in Phase 10**: heaviest weight per `(exercise, rep count)` bucket is the primary PR metric; estimated 1RM (Epley) is stored as supplementary context only. See `/docs/decisions/OQ-4-pr-calculation-method.md`.
- ~~OQ-5: Rescheduling behavior when a user misses or skips a planned session day is not yet defined.~~ **Resolved after Phase 13** (previously deferred past V1): the user picks their training weekdays (FR-2.5), and a missed session gets ranked options the user chooses between (do it on a free day, merge, or skip; FR-2.6). See `/docs/decisions/OQ-5-session-rescheduling.md`.
- ~~OQ-6: Whether biological sex is a fixed binary field or supports a non-binary/"prefer not to say" option (and, if so, which BMR formula path applies) is not yet decided.~~ **Resolved in Phase 2**: three-value field (`male`/`female`/`prefer_not_to_say`), not binary and not free text; `prefer_not_to_say` uses the arithmetic mean of the male/female Mifflin-St Jeor constant terms in Phase 6. See `/docs/decisions/OQ-6-biological-sex.md` for full rationale and alternatives considered.
- OQ-7: Whether custom user-created foods should ever be promoted into a shared/global food database (data quality vs. privacy tradeoff) is undecided.
- ~~OQ-8: Extent of the "unsafe configuration" warning in SR-2 — what specific thresholds trigger it, and whether it blocks plan generation or only warns, is undecided.~~ **Resolved in Phase 6**: non-blocking (generation always proceeds; the SR-1 floor still clamps the number); warning triggers on `goal === 'fat_loss'` combined with `trainingDaysPerWeek >= 6`, or a pre-floor-clamp target more than 300 kcal below the applicable SR-1 floor. See `/docs/decisions/OQ-1-safe-calorie-floor.md` for full rationale.
- ~~OQ-9: Data export (not just deletion) — whether users can export their own data (a common privacy-rights expectation) is not yet addressed.~~ **Explicitly deferred past V1 in Phase 13** (missed at Phase 12 sign-off, closed retroactively): no export feature ships; format/scope should be derived from PR-7's eventual compliance resolution rather than guessed at now. See `/docs/decisions/OQ-9-data-export.md`.

Surfaced by the gamification proposal (FR-10):
- ~~OQ-15: Game theme and story (e.g. rebuild a city, hero RPG, space colony). The mechanics in FR-10 do not depend on it; it decides names, art and chapter text.~~ **Resolved 2026-11-14**: the *Kingdom Reborn* fantasy RPG, shipped as the **Campaign**. See `/docs/decisions/OQ-15-16-campaign.md`.
- ~~OQ-16: Whether gamification ships in V1 or after it. `intent.md` does not list it and asks for scope discipline on the core loop, so if approved, `intent.md` must be updated to include it.~~ **Resolved 2026-11-14**: approved for V1 as an opt-in layer; `intent.md` In Scope updated. See `/docs/decisions/OQ-15-16-campaign.md`.
- OQ-17: Content for Campaign chapters 2–4 (Secrets of the Forest, Wrath of the Fire Titan, The Sky Citadel), their bosses, and the world map beyond Chapter 1. Deferred; V1 shows them as locked.

Surfaced by meal plans (FR-7.5–FR-7.8):
- OQ-18: Whether curated starter meal plans (FR-7.6) need a review by a dietitian, and an in-app "not medical advice" note, before public release. Until it is resolved, curated plans ship with that note and use only whole foods from the USDA data.

Surfaced by the avatar world (FR-11):
- OQ-19: Final avatar and world assets: the base body source (MPFB/MakeHuman or Ready Player Me), the Mixamo rig and clips, and the Blender-made world. Each needs a Phase 0.5-style licensing go/no-go before it replaces the code-built placeholders. This does not block building FR-11 against the placeholders.
