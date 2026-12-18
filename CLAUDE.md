# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Current state of this repository

There is no application code yet. This repository currently contains only three planning documents:

- `intent.md` — product intent: problem, target users, core UX, in/out of scope, constraints, success criteria.
- `spec.md` — the functional/non-functional specification derived from `intent.md`: numbered requirements (FR-, NFR-, DR-, UX-, PR-, SR-), user flows, acceptance criteria (AC-), and explicitly tracked assumptions/open questions (A-, OQ-).
- `plan.md` — the phased implementation plan derived from both, sequencing the build into numbered phases (Phase 0 through Phase 13) with per-phase goals, files, implementation notes, tests, acceptance criteria, and dependencies.

**Read order matters**: `plan.md` only makes sense in light of `spec.md`, and `spec.md` only makes sense in light of `intent.md`. Each document states which requirement/section of its predecessor it is satisfying (e.g. a phase in `plan.md` will cite `FR-2.x`, `SR-6`, `AC-2`). When changing one of these documents, check whether the change is consistent with the other two — `plan.md` in particular cross-references `spec.md` requirement IDs extensively, and those references break silently if either document is edited without checking the other.

There is no package manager, build tool, linter, or test runner configured yet — there is nothing to build/lint/test until implementation begins per `plan.md` Phase 0. Do not invent or assume commands for this repo; if asked to run a build/lint/test, check whether Phase 0 scaffolding has actually happened yet.

## Working in this repo right now

Most work in this repo today is **editing the planning documents themselves**, not writing application code. When asked to review, revise, or extend `plan.md`/`spec.md`/`intent.md`:

- Treat requirement IDs (`FR-`, `NFR-`, `DR-`, `UX-`, `PR-`, `SR-`, `AC-`, `OQ-`, `A-`) as stable identifiers — preserve them across edits, and add new ones with the next unused number in their series rather than renumbering existing ones (renumbering breaks every cross-reference to that ID elsewhere in the three documents).
- `plan.md`'s **Architecture Decisions** section records the pre-decided technical direction (React Native/Expo + React Native Web, Supabase, dual web/native 3D renderers behind a shared contract, external exercise/food datasets) as lightweight ADRs with alternatives, trade-offs, and fallbacks. Don't re-litigate these choices or propose alternatives unless there's a clear conflict with `spec.md` — that discussion already happened and is recorded there.
- `plan.md`'s **Requirements Traceability** section maps every `spec.md` requirement ID to an owning phase. If you add or change a requirement in `spec.md`, check whether it needs a corresponding row/owner in that table and in the phase(s) it affects.
- `plan.md`'s **Unresolved Questions Blocking Specific Phases** table and the `OQ-`/`A-` entries in `spec.md`/`intent.md` are the canonical list of open decisions. Don't silently resolve one while editing — either resolve it explicitly (and remove/update the entry) or leave it flagged.

## Architecture the plan commits to (once implementation starts)

This is the intended structure recorded in `plan.md`, not yet built:

```
/apps/app/                  - Expo app (iOS, Android, Web)
/packages/core/             - Deterministic business logic (planning, nutrition, progression, PRs, units)
/packages/api-client/       - Supabase client + typed data access
/packages/three-model/      - Shared 3D muscle model component (web + native implementations behind one contract)
/packages/ui/                - Shared UI components
/supabase/                  - Migrations, RLS policies, edge functions, seed data
/data/                       - Source datasets + import/tagging scripts for exercises/food
/docs/                       - Checklists, licensing records, and supporting docs
/e2e/                        - Cross-platform end-to-end tests
```

Key structural decisions to be aware of before writing any code against this plan:

- **Deterministic business logic is isolated from UI and from Supabase.** Plan generation, nutrition calculation, progressive overload, PR derivation, and unit conversion live in framework-agnostic `packages/core` TypeScript, unit-testable without a UI or a live backend. Per `intent.md`/`spec.md` AI-1–AI-4, no AI/LLM component may ever produce these numeric outputs directly — they must come from this deterministic layer.
- **The 3D muscle model is two renderer implementations behind one shared interaction contract** (`packages/three-model/src/interactionContract.ts`): `@react-three/fiber` on web, `expo-gl` on native. Normalized region IDs and selection/camera semantics are defined once in the contract; both renderers must conform to it, and a cross-renderer parity test suite is required — this is the plan's highest technical-risk area (see `plan.md` R-7).
- **Barcode/food scanning is intentionally platform-split** (`BarcodeScanScreen.native.tsx` vs `.web.tsx`), because browser camera/barcode APIs are materially less reliable than native ones. Manual barcode entry is a required fallback on web, not an afterthought.
- **Workout plans and nutrition targets are versioned, not mutated.** Regenerating a plan or targets inserts a new `plan_version`/`target_version` row (with `effective_from`/`superseded_at`) rather than overwriting the existing one, so historical logs stay attributable to the plan/targets active when they were logged (DR-5). Any code that reads "the current plan" for a user must be careful to distinguish that from "the plan version a given historical log was created against."
- **RLS (row-level security) is the access-control boundary**, not application-layer checks — every user-scoped table must reject cross-user reads/writes/deletes at the database level, verified by adversarial tests run through the real API starting in Phase 1, not just checked once at the end.
- **External assets/datasets (3D mesh, exercise dataset, food/barcode sources) are gated behind a licensing go/no-go checkpoint (Phase 0.5)** before any phase builds content on top of them. Don't assume a dataset's license is fine just because it's referenced in the plan — check `/docs/licensing/` (once it exists) for the actual sign-off.

Phase sequencing and dependencies between phases are laid out in `plan.md`'s "Phase Dependency Overview" — consult it before assuming a feature can be built independently of another.

## Avatar world (`plan.md` Phase 18, built; real assets are Phase 19)

Source of the plan: `Gym avatar app plan.xlsx` (sheets: Build plan, Tab behaviour, World & camera). Requirements are `spec.md` FR-11.1–FR-11.5, NFR-9, DR-9, UX-14, SR-8, AC-38–AC-44, A-9 and OQ-19. The build is `plan.md` Phase 18; loading the real `world.glb`/`avatar.glb` is Phase 19, gated by OQ-19.

### What it is

One persistent 3D world, mounted once with the signed-in tab navigator and shown as a **180 px strip** across the top of each zone tab, below the status bar and above the tab's UI. Each tab maps to a zone. On a tab change, the camera eases to that zone's `Cam_*` empty over about 1 s. The avatar teleports to the zone's `Spot_*` empty, fades in over about 0.2 s and plays the zone's clip. Its `Fat` and `Muscular` shape keys come from data the app already stores. When a screen scrolls its content up, the strip **collapses** to the status-bar area (and draws nothing); it opens again near the top, and whenever that screen regains focus (AC-44).

### How it maps onto this codebase

- **Framework**: Expo 58 / React Native 0.88 + react-native-web, monorepo (`apps/app`, `packages/*`). Three.js r186 + `@react-three/fiber` 9 (web `Canvas`, native `@react-three/fiber/native` on expo-gl). One shared scene plus `web/` and `native/` Canvas adapters picked with `Platform.OS`, like `packages/three-model/src/KingdomWorld.tsx`.
- **Navigation**: React Navigation 7. `apps/app/navigation/MainTabs.tsx` passes `renderAvatarWorldLayout` as the bottom-tab navigator's `layout`, so the layer renders once for the navigator's life and reads its state (with nested stack states) to pick the zone and render mode. Dashboard, Nutrition and Progress are nested native-stacks.
- **State**: React context plus local state only; no Redux, Zustand or Jotai. Screens talk to the layer through tiny `useSyncExternalStore` stores in `features/avatar-world/pauseStore.ts`: `usePauseAvatarWorld` and `useCollapseAvatarWorldOnScroll`.
- **Tab → zone mapping** (the app has no "Workout" tab; workouts run in the Dashboard stack's `Session` screen):

  | App tab (route name) | Zone | Avatar clip |
  |---|---|---|
  | `Dashboard` (home screen only) | Workout | Squat |
  | `Plan` | Planning | Write |
  | `Nutrition` | Nutrition | Eat |
  | `Progress` | Progress | Idle, slow turntable on the podium |
  | `Campaign`, `Profile` | none (strip removed, nothing drawn) | — |

  Under reduced motion the camera cuts and the avatar plays Idle (UX-14).
- **Per-tab config** lives in `features/avatar-world/tabWorldConfig.ts`: zone, which screens show the strip (Dashboard: `DashboardHome` only, so a Session gets the full screen), the strip height (`WORLD_HEADER_HEIGHT` = 180, overridable per tab) and the collapse thresholds (collapse past 48 px, open within 8 px of the top).
- **Render modes** (`live` / `paused` / `hidden` → R3F `frameloop` `always` / `demand` / `never`): hidden on Campaign, Profile, non-strip screens, while collapsed and when the app is backgrounded; paused on `BodyProgress` and `MuscleExplorer` and while Plan's exercise demo is open (they have their own 3D view).
- **Data reuse (no new tables)**: `features/avatar-world/bodyShapeData.ts` reads:
  - weigh-ins: `getWeightEntries`
  - calories in: `getFoodLogEntriesInRange` (only full days after the latest weigh-in or the baseline)
  - calories out: TDEE from `calculateBmr` + `calculateTdee`, using the profile and the latest weight
  - workouts: `getCompletedSessionsInRange` (completed sessions in the last 30 days)

  It then calls core `computeBodyShape`. `AvatarBodyShapeContext.tsx` recomputes on app foreground and when a logging screen calls `notifyAvatarDataChanged()`.
- **Shape math is deterministic business logic** in `packages/core/src/avatar/bodyShape.ts` (pure, unit-tested). The full rules are in FR-11.4; in brief:
  - Fat starts at 0.5, with the baseline weight stored the first time the world shows.
  - Fat = 0.5 + (latest weight − baseline) / (2 × `FAT_WEIGHT_RANGE_KG` = 8), clamped to 0–1.
  - Between weigh-ins, Fat is nudged by the calorie balance at 7,700 kcal/kg, counting only full days with food logged; days below the SR-1 floor count as the floor.
  - Muscular = Σ 0.1 × (1 − age/30) over completed sessions in the last 30 days, clamped to 0–1.
- **Weight-change visuals setting** (FR-11.5): `WeightVisualsToggle.tsx` in Profile's `extraSettings`; baseline and setting live in AsyncStorage per user (`avatarSettings.ts`), cleared on account deletion. Turning it back on resets the baseline ("Your avatar starts fresh from today's weight").
- **Development only**: `DevShapePanel.tsx` (the "DEV shape" chip in the strip) overrides Fat/Muscular and can count today's food. It needs a dev bundle: `expo start --no-dev` builds production JS, where `__DEV__` is false and the chip does not render.

### Files

```
packages/core/src/avatar/bodyShape.ts (+ test)              Fat/Muscular from weigh-ins, daily kcal balance, sessions
packages/three-model/src/world/worldTypes.ts                zone ids, Cam_/Spot_ names, clips, render modes, props contract
packages/three-model/src/world/worldLayout.ts               placeholder room, spots, framing, camera easing, culling, fade-in, turntable
packages/three-model/src/world/avatarClips.ts               Idle/Squat/Write/Eat clips, cross-fades, shape-key blending
packages/three-model/src/world/PlaceholderWorld.tsx         one room, a zone per corner, the same named empties as world.glb
packages/three-model/src/world/PlaceholderAvatar.tsx        jointed capsule figure with the avatar.glb clip/shape-key API
packages/three-model/src/world/useAvatarController.ts       drives clips and shape keys each frame
packages/three-model/src/world/WorldScene.tsx               shared scene: empties by name, camera, culling, avatar placement
packages/three-model/src/world/{web,native}/AvatarWorld.*   Canvas adapters; src/AvatarWorld.tsx picks one
apps/app/features/avatar-world/tabWorldConfig.ts            tab → zone, strip screens and height, collapse thresholds, render mode
apps/app/features/avatar-world/AvatarWorldLayer.tsx         the strip, mounted once as the tab navigator's layout
apps/app/features/avatar-world/pauseStore.ts                usePauseAvatarWorld, useCollapseAvatarWorldOnScroll
apps/app/features/avatar-world/bodyShapeData.ts             loads the inputs, calls computeBodyShape, baseline
apps/app/features/avatar-world/AvatarBodyShapeContext.tsx   the computed shape, recomputed on foreground and on "data changed"
apps/app/features/avatar-world/avatarSettings.ts            AsyncStorage baseline + setting, "data changed" signal
apps/app/features/avatar-world/WeightVisualsToggle.tsx      the Profile setting row
apps/app/features/avatar-world/DevShapePanel.tsx            __DEV__ sliders
```

Screens that collapse the strip on scroll: Dashboard home, Plan, the Nutrition diary, Body progress, Weight trend, Personal records. Screens that signal "data changed": the Nutrition diary, Weight trend, Session and Freeform session.

### Performance rules

- No shadows; no real-time shadow lights.
- `dpr={[1, 2]}` on web.
- Zones other than the active one and its neighbours are `visible=false`.
- `frameloop` is `"never"` when the world is hidden (see render modes above) and `"demand"` while paused, so only one GL context draws at a time.
- Phase 19: meshopt decoder on GLTFLoader for the real assets. Draco is deferred because it needs hosted decoder wasm files.

### Gates

- `assets/world.glb` / `assets/avatar.glb` (Mixamo / MPFB origin) need a licensing record under `docs/licensing/` before they ship (OQ-19, Phase 0.5 rule). The code placeholders need none.
- The native Canvas is UNVERIFIED until it runs on a device, like the other native renderers (`docs/deferred-production-checks.md`).
