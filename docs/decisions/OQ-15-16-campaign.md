# OQ-15 / OQ-16: Campaign theme and whether it ships

**Status:** Resolved 2026-11-14.

## Decision

- **OQ-15 (theme):** the game layer is the **Campaign**, themed as *Kingdom Reborn: Rise of the Guardian*, a fantasy RPG and kingdom builder. Source design: `C:\Projects\kingdom_reborn_design\Kingdom_Reborn_Game_Design.md` (outside this repo). The user is the Guardian of a shattered kingdom with four realms: Emberforge (push muscles), Skyreach (pull muscles), Titanhold (lower body) and Everbloom (rest and food days).
- **OQ-16 (scope):** approved for V1 as an **opt-in** layer. `intent.md` In Scope now lists it. Out of Scope is unchanged: no social features, leaderboards, notifications or purchases.

## What V1 ships (spec.md FR-10.1–10.10, plan.md Phase 14)

- Capped resources from logged facts only: Energy, three realm Muscle Stones, Focus, Relics and Hero XP.
- Twelve buildings (three per realm), each with four stages from Ruined to Legendary. Costs scale with the user's plan.
- Daily and weekly quests read from the user's week schedule. Chapter 1, *The Fallen Kingdom*, has a goal set by the plan.
- A hero with a name and a class (Knight, Mage or Ranger, all equally strong), XP levels, and a Hall of Records built from the user's PRs.
- Companions (Emberling, Skywhisp, Mossling), unlocked by fixed building milestones.
- The Stone Guardian boss: a seeded turn-based battle with free retries. A win pays one Relic.
- A reward card on the session summary, a Campaign tab, and an on/off switch in Profile.

## Deferred

- Chapters 2–4, their bosses and the wider world map (**OQ-17**). V1 shows them as locked.
- Cosmetics, decoration, free building placement, guilds and other social or seasonal features (design §11). Social features stay out of scope under `intent.md`.
- AI-written story text. V1 uses fixed text; any later AI text must follow AI-5.
- ~~The design's concept images are not shipped.~~ **Changed 2026-11-21:** at the owner's request, the three concept images ship as scene banners. These are the Campaign intro, the kingdom header, a full, undimmed painting on each realm card (restoration is shown as a progress bar), the building detail header and the boss arena. The per-stage building icons are still drawn in code. See `/docs/licensing/campaign-art-license.md`.

## Guardrails (SR-7)

The design's north star is: "a completed workout should create one delightful moment in the game; the game should never create a reason to perform an unnecessary workout". It is enforced as follows:

- Only prescribed sets count, capped per exercise. One planned-session award per day, and one per planned session per week.
- Nothing extra for added exercises, freeform volume, extra sessions, or doing an upcoming session early on a rest day. A catch-up of a missed session counts.
- Focus is paid only for **finished** rest days with nothing logged, and for finished food days within ±10% of target and never below the SR-1 floor.
- The ledger is append-only. A source is awarded each resource once and reversed at most once, and both rules are enforced by unique keys in the database. Stages never go down and missing days take nothing away.
- The Chapter 1 personal check can be passed by any one of: a PR, an accepted progression step, or two full weeks on plan. It never requires a max lift.
- Battle strength comes only from hero level, buildings and the companion.

## Implementation notes

- Spends go through `campaign_spend(building, stage, costs)`. Costs are computed in `packages/core` (AI-1). The database enforces stage order, positive costs, sufficient balance, an enabled Campaign and caller-only access. Because the game is solo, a modified client could only cheat itself, so the cost table is not duplicated in SQL.
- The ledger syncs with the logs when the Campaign tab loads. Awards whose session or PR was deleted get a reversal, and finished rest and food days are collected. Session awards are written when the summary is built, on a best-effort basis.
