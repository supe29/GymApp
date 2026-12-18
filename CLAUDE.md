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

## Avatar world integration (approved; built step by step as `plan.md` Phase 18)

Source of the plan: `Gym avatar app plan.xlsx` at the repo root (sheets: Build plan, Tab behaviour, World & camera). Requirements are `spec.md` FR-11.1–FR-11.5, NFR-9, DR-9, UX-14, SR-8, AC-38–AC-43, A-9 and OQ-19. The build is `plan.md` Phase 18.

### What it is

One persistent 3D world, mounted once behind the signed-in tab navigator. Each tab maps to a zone. On a tab change, the camera eases to that zone's `Cam_*` empty over about 1 s. The avatar moves to the zone's `Spot_*` empty and plays the zone's clip. The avatar's `Fat` and `Muscular` morph targets come from data the app already stores.

### How it maps onto this codebase

- **Framework**: Expo 58 / React Native 0.88 + react-native-web, monorepo (`apps/app`, `packages/*`). Three.js r186 + `@react-three/fiber` 9 (web `Canvas`, native `@react-three/fiber/native` on expo-gl). The established pattern is one shared scene plus `web/` and `native/` Canvas adapters picked with `Platform.OS` (see `packages/three-model/src/KingdomWorld.tsx`).
- **Navigation**: React Navigation 7. `apps/app/navigation/AppNavigator.tsx` contains `NavigationContainer` → `AuthGate` → `SignedInRouter` → `MainTabs`. Tabs are defined in `apps/app/navigation/MainTabs.tsx` with `createBottomTabNavigator`. Dashboard, Nutrition and Progress are nested native-stacks.
- **State**: React context plus local state only (e.g. `features/profile/BodyVariantContext.tsx`). There is no Redux, Zustand or Jotai. `activeZone` will be a tiny `useSyncExternalStore` store, so no new dependency is needed.
- **Tab → zone mapping** (the app has no "Workout" tab; workouts run in the Dashboard stack's `Session` screen):

  | App tab (route name) | Zone | Avatar clip |
  |---|---|---|
  | `Dashboard` | Workout | Squat |
  | `Plan` | Planning | Write |
  | `Nutrition` | Nutrition | Eat |
  | `Progress` | Progress | Idle (+ morph blend) |
  | `Campaign`, `Profile` | none (world hidden, rendering paused) | — |

- **Display mode per tab** lives in one config object in `features/avatar-world/tabZones.ts`: `full` (transparent screen, world behind) or `header` (about 200 px strip above the UI). V1: Dashboard `full`; Plan, Nutrition and Progress `header`. Progress keeps Body progress's own 3D body.
- **Mount point**: inside `MainTabs`, as a sibling *behind* `Tabs.Navigator` (absolute-fill `View`, `pointerEvents="none"`). It is never inside a tab screen. `Tabs.Navigator`'s `screenListeners.state` (or `focus`) writes the focused route name to the zone store.
- **Data reuse (no new tables)**:
  - calories_in: `getFoodLogEntriesInRange` (api-client `foodLog.ts`)
  - calories_out: TDEE from `calculateBmr` + `calculateTdee` (core `nutrition/bmrCalculator.ts`), using the profile and the latest weight entry
  - workouts: `getCompletedSessionsInRange` (api-client `workoutSessions.ts`)
  - Days with no food logged are skipped, so an unlogged day does not count as a full-TDEE deficit.
- **Morph math is deterministic business logic** → `packages/core/src/avatar/bodyShape.ts` (pure, unit-tested), per this repo's rule that numeric outputs live in `core`. The full rules are in FR-11.4; in brief:
  - Fat starts at 0.5, with the baseline weight stored when the feature turns on.
  - Fat = 0.5 + (latest weight − baseline) / (2 × `FAT_WEIGHT_RANGE_KG` = 8), clamped to 0–1.
  - Between weigh-ins, Fat is nudged by the calorie balance at 7,700 kcal/kg, counting only full days with food logged; days below the SR-1 floor count as the floor.
  - Muscular = Σ 0.1 × (1 − age/30) over sessions in the last 30 days, clamped to 0–1.
- **Weight-gain visuals setting**: device-local via AsyncStorage (already a dependency), so no migration is needed. It is surfaced through `EditProfileScreen`'s existing `extraSettings` slot, the same way `CampaignToggle` is.

### Planned new files

```
packages/core/src/avatar/bodyShape.ts (+ .test.ts)        Fat/Muscular from daily kcal balance + workouts
packages/three-model/src/world/worldTypes.ts              Zone ids, Cam_/Spot_ names, clip names, props contract
packages/three-model/src/world/PlaceholderWorld.tsx       4 coloured box zones + the same empties, built in code
packages/three-model/src/world/PlaceholderAvatar.tsx      capsule figure exposing the same morph/clip API as avatar.glb
packages/three-model/src/world/WorldScene.tsx             loads world.glb/avatar.glb if present, else placeholders; camera easing; zone culling
packages/three-model/src/world/useAvatarController.ts     clip switching (crossfade) + morph blending over ~1.5 s
packages/three-model/src/world/loadGltf.ts                GLTFLoader + meshopt decoder (from three/examples, no new dep)
packages/three-model/src/world/web/AvatarWorld.web.tsx    Canvas adapter: dpr [1,2], shadows off
packages/three-model/src/world/native/AvatarWorld.native.tsx   Canvas adapter; frameloop paused on AppState background
packages/three-model/src/AvatarWorld.tsx                  Platform switch (like KingdomWorld.tsx)
apps/app/features/avatar-world/activeZoneStore.ts         tiny external store + useActiveZone()
apps/app/features/avatar-world/tabZones.ts                route name → zone map
apps/app/features/avatar-world/AvatarWorldLayer.tsx       the absolute-fill layer mounted once in MainTabs
apps/app/features/avatar-world/useBodyShapeInputs.ts      fetches kcal/workout data → core bodyShape
apps/app/features/avatar-world/WeightVisualsToggle.tsx    setting row (AsyncStorage)
```

### Existing files expected to change

- `apps/app/navigation/MainTabs.tsx`: mount `AvatarWorldLayer` once, add `screenListeners` → zone store, set a transparent `sceneStyle`/`contentStyle` on the tabs chosen to show the world, and pass `WeightVisualsToggle` into Profile's `extraSettings`.
- `packages/three-model/src/index.ts` and `packages/core/src/index.ts`: export lines.
- Per tab that shows the world full-bleed, that screen's root `backgroundColor: colors.bg` becomes transparent (`DiaryScreen.tsx`, `WorkoutPlanScreen.tsx`, `BodyProgressScreen.tsx`, `DashboardScreen.tsx`), depending on the per-tab answer.

### Performance rules

- No shadows; no real-time shadow lights.
- `dpr={[1, 2]}`.
- meshopt decoder on GLTFLoader. Draco is deferred because it needs hosted decoder wasm files.
- Zones other than the active one and its neighbours are `visible=false`.
- `frameloop` is `"never"` when AppState is not `active`, and when the focused tab is Campaign or Profile.
- The world also pauses while a screen that mounts its own Canvas is focused (`BodyProgressScreen`, `WorkoutPlanScreen`, `MuscleExplorer`, the Session `ExerciseDemoPanel`), so only one GL context renders at a time.

### Gates

- `assets/world.glb` / `assets/avatar.glb` (Mixamo / MPFB origin) need a licensing record under `docs/licensing/` before they ship (Phase 0.5 rule). The code placeholders need none.
- The native Canvas is UNVERIFIED until it runs on a device, like the other native renderers (`docs/deferred-production-checks.md`).
