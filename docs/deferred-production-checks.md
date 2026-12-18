# Deferred Integration Checks — Blockers for Production, Not for Development Phases

These items were verified only against mocks/static analysis in this development
environment (no Docker, no Deno runtime, no device/simulator, no real Supabase
project). They are **not blockers for proceeding to the next implementation
phase**, but every one of them **must** be executed and pass before a
production sign-off.

Recorded 2026 (Phase 2 acceptance). Owner: whoever performs production
readiness review — see plan.md Phase 12/13.

- [ ] **Real Google OAuth verification** — exercise `signInWithGoogle` against an
      actual configured Google OAuth client and Supabase project, not the
      mocked `performOAuthSignIn`.
- [ ] **Real Apple OAuth verification** — same, for Sign in with Apple.
- [ ] **Real OAuth redirect verification on device** — confirm the
      `expo-web-browser` / `expo-linking` redirect round-trip actually
      completes on a real iOS and Android device (deep link handling can't be
      verified by a component test).
- [ ] **Execute the session-insights Edge Function itself**
      (`supabase/functions/session-insights/index.ts`, FR-8.4/AI-5) — written
      but never run as a Deno function. Set the secret
      (`supabase secrets set ANTHROPIC_API_KEY=...`), deploy
      (`supabase functions deploy session-insights`), then complete a real
      session and confirm: the AI text appears with its AI label; a request
      without a valid session gets 401; with the secret unset the app shows
      the rule-based text (`{ fallback: true }`). Its pure guards (number
      check, reply parsing, input validation) are unit-tested in
      `supabase/functions/_shared/sessionInsights.test.ts`.
- [ ] **Execute the delete-account Edge Function itself**
      (`supabase/functions/delete-account/index.ts`) — written to match
      Supabase's documented pattern but never run as a Deno function; verify
      with `supabase functions serve` / a deployed function once Docker/Deno
      are available (auth-header handling, the two-client pattern, HTTP
      status codes). The cascade-completeness part of this item (that
      deleting `auth.users` actually leaves zero residual rows across every
      table, including superseded `plan_version`/`target_version` history)
      is now verified — see Phase 12's `AC-13` test in
      `supabase/tests/adversarial.test.mjs` and `docs/security-checklist.md`.
- [x] **Real Supabase Auth/PostgREST integration** — **Done** against a real
      hosted project (`utkvjdhfrmvklppgyrws.supabase.co`), not a mock: all 9
      migrations applied via `supabase db push --db-url`, both seed files
      applied directly, `database.ts` regenerated and diffed against the
      hand-authored version (zero field-name/nullability mismatches across
      all 18 tables — the only differences are the hand-authored file's more
      precise CHECK-constraint-derived union types, which the generator
      can't produce; expected, not a bug). A real-auth smoke test (real
      `signUp`, real session, real cross-user RLS attempts on `profiles`,
      real shared-table reads on `food_items`/`muscle_groups`, real anon
      rejection) passed 13/13 against the live project. **Residue**: two
      real test accounts remain in the project (emails `e2e-a+*@example.test`
      / `e2e-b+*@example.test`) — no `service_role` key was available in
      this environment to clean them up; delete them from the dashboard if
      wanted. "Confirm email" was also disabled on this project to make the
      test possible — re-enable it in Authentication → Providers → Email if
      that's not the production posture you want. OAuth (Google/Apple) is
      still unconfigured on this project and untested — see the items above.
- [x] **Regenerate and diff `database.ts`** — **Done**, see the "Real
      Supabase Auth/PostgREST integration" item above: regenerated via
      `supabase gen types typescript --db-url` against the real project and
      diffed field-by-field against `packages/api-client/src/types/database.ts`.
      Zero mismatches found.
- [ ] **Android runtime verification** — no Android SDK/emulator has been
      available in this environment since Phase 0; only `expo export` bundling
      has been verified, never an actual running app.
- [ ] **iOS runtime verification** — same, for iOS Simulator/device (no
      Xcode/macOS available in this environment).
- [ ] **Acquire and vendor the real 3D body mesh** — download the Mixamo
      "Y Bot"/"X Bot" base character (requires a free Adobe account — not
      available in this environment), convert to `.glb`, and replace the
      placeholder geometry in `packages/three-model/src/{web,native}/` per
      `docs/licensing/3d-mesh-license.md`. Phase 4's interaction
      contract/adapters/parity tests do not depend on the final art, so this
      can happen in parallel without blocking further phases.
- [ ] **3D model performance verification on reference devices** — NFR-2's
      "loads and becomes interactive within a few seconds" and "no
      perceptible lag" targets have not been measured on any real device
      (folds into the existing Android/iOS runtime verification items above).
- [ ] **Native barcode scanning verification (Phase 9)** — `apps/app/features/nutrition/BarcodeScanScreen.native.tsx` (expo-camera) has not been executed on a real iOS/Android device, same gap as the three-model native adapter above. The web adapter's real camera/`BarcodeDetector` logic IS exercised by `BarcodeScanScreen.web.test.tsx` (mocked `getUserMedia`/`BarcodeDetector`), but that is still not a real-browser verification.
- [ ] **Food dataset sign-off and barcode source (Phase 9)** — Generic foods are now a real import of USDA FoodData Central SR Legacy (7,448 foods, CC0; `data/food/scripts/importUsdaFoods.ts` → `supabase/seed/food_items_seed.sql`), with its licensing review recorded in `docs/licensing/food-dataset-licenses.md`. Still open before production: (1) the owner's go/no-go sign-off for that entry in `docs/licensing/go-no-go-checklist.md`; (2) apply the new seed to the hosted project and decide whether to delete the 20 old placeholder generic foods there; (3) barcode/packaged-product data still has no real source — only custom foods and 5 fictional demo rows (`supabase/seed/food_items_barcode_demo_seed.sql`); a real source needs its own licensing review and the deferred OQ-12 decision first.
- [ ] **Real on-device web/mobile parity verification (Phase 11, NFR-1)** — `docs/qa/web-mobile-parity-checklist.md`'s "required line items" (the 3D muscle model's native adapter, and native barcode scanning) are verified structurally/by-code-review only, same gap as their individual Phase 4/Phase 9 entries above. The full screen-by-screen review in that checklist found no other platform-exclusive code path, but none of it has been exercised on a real iOS/Android device.
- [ ] **SR-5 legal review, if required before production** — the disclaimer
      copy in `apps/app/features/legal/DisclaimerScreen.tsx` is a reasonable
      draft, not a legally reviewed text. Confirm with whoever owns
      compliance/legal risk whether a formal review is required before
      release, given the target market decision still outstanding (see
      spec.md/intent.md open questions on target market and PR-7).
- [ ] **Execute the native (iOS/Android) Detox e2e suite (Phase 13)** —
      `/e2e/native/specs/*.e2e.ts` cover all seven `spec.md` §2 user flows
      against real `testID`s and Detox's documented API, but have never run:
      no Xcode/Android SDK, no Detox CLI, and no native build artifact exist
      in this environment (folds into the existing Android/iOS runtime
      verification items above). Additionally requires a real Supabase
      project (same "Real Supabase Auth/PostgREST integration" gap above),
      since unlike the web Playwright suite there is no UI-only-safe subset
      once past sign-up. See `/e2e/native/README.md`.
- [ ] **Real app icon, splash screen, and store listing graphics** —
      `apps/app/assets/icon.png` and the other asset files are still the
      default Expo-scaffold placeholder artwork (a generic blue "A" mark on
      a blueprint grid), not real branded assets. `apps/app/app.json` now has
      real store metadata (name "AI Fitness Coach", slug, description,
      provisional bundle identifier/package `com.aifitnesscoach.app`), but
      ships with placeholder imagery — design real icon/splash/adaptive-icon
      assets, and screenshots for each store's listing requirements, before
      submission.
- [ ] **Reserve real bundle identifier / package name and developer
      accounts** — `com.aifitnesscoach.app` (`apps/app/app.json`'s
      `ios.bundleIdentifier`/`android.package`) is a provisional placeholder,
      not registered with an Apple Developer or Google Play Console account
      (neither exists in this environment). Confirm availability and
      register before any real build/submission.
- [ ] **Real-device accessibility (NFR-5) pass** — `docs/qa/accessibility-audit.md`
      (Phase 13) is a structural/code-level pass (accessibility labels,
      roles, contrast values reviewed in source); it has not been verified
      with an actual screen reader (VoiceOver/TalkBack) on a real device,
      same category of gap as the Android/iOS runtime verification items
      above.
- [ ] **NFR-2 performance spot checks on reference devices** — Phase 13's
      "load/performance spot checks" requirement is not separately
      verifiable here beyond the existing "3D model performance verification
      on reference devices" item above, which already covers it; no other
      performance-sensitive surface (list rendering, chart rendering) has
      been profiled on real hardware either.
- [ ] **Phase 16 3D visuals on native** — the high-tier rig, emissive glow,
      contact shadow, summary intro orbit, PR particle burst
      (`THREE.Points` size on expo-gl) and the Campaign kingdom diorama
      (`kingdom/native/KingdomWorld.native.tsx`: horizontal-only pan
      claiming inside the Campaign scroll view, taps reaching the canvas)
      have only been type-checked and unit/parity-tested here. Run them on
      a real iOS and Android device, check NFR-2 load time with the `high`
      tier, and fall back to `quality="low"` where it isn't met (NFR-8).
- [ ] **Phase 17 meal plans on the hosted project** — apply migration
      `0016_meal_templates.sql`, then `supabase/seed/meal_templates_seed.sql`
      (after the USDA food seed, which it references). The RLS cases ran
      against PGlite (`supabase/tests/adversarial.test.mjs`), not a live
      Supabase stack. Before public release, settle OQ-18 (dietitian review
      of the 9 curated plans); until then the app shows a "not medical or
      dietetic advice" note on them.

- [ ] **Avatar world on device (Phase 18, FR-11, NFR-9, AC-38–AC-44)**: the
      native adapter (`packages/three-model/src/world/native/AvatarWorld.native.tsx`)
      is UNVERIFIED. So far it has been seen in Expo Go on an iPhone (the
      strip, zones and clips, and the Session exercise demo rendering with
      the world mounted) and checked on web in Chrome. Not yet run on Android.
      On a real iOS and a mid-range Android device, check the following:
      - Every zone tab shows the 180 px strip below the status bar, with
        nothing cut off under the clock and no gap above the stack header.
      - Scrolling Dashboard home, Plan, the Nutrition diary and the Progress
        screens collapses the strip smoothly (60 fps), and scrolling back to
        the top opens it. Coming back from a workout Session opens it again.
      - Touches and scrolling are unchanged; the world never takes a touch.
      - The camera eases between zones in about 1 s; the avatar fades in and
        plays Squat / Write / Eat / Idle; Idle only under reduced motion.
      - No frames are drawn on Campaign/Profile, in a Session, while the strip
        is collapsed, in the background, or while Body progress, Muscle
        Explorer or Plan's exercise demo is open.
      - The Profile "Avatar weight changes" switch persists across restarts,
        and turning it back on shows "Your avatar starts fresh from today's
        weight".
      - NFR-2 still holds with the world mounted.

## How to use this list

- Do not check an item off without actually performing the verification it
  describes.
- If a later phase (5, 6, 9, 12, 13) happens to perform one of these checks as
  part of its own work, mark it done here with a pointer to where it was
  verified, so this list stays authoritative for production sign-off.
