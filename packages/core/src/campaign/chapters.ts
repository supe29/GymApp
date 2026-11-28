// FR-10.4/AC-27: story chapters. Chapter 1's goal comes from the user's
// own plan (three quarters of a 4-week block of their planned sessions),
// so a 2-day plan can finish it as surely as a 6-day one. No goal ever
// needs a max lift or PR attempt (SR-7): a PR is one of three ways to
// pass the personal check.

import { activeAwards, stageOf, type BuildingStages, type LedgerEntry, type NewAward } from './ledger';

export interface Chapter {
  number: number;
  title: string;
  hook: string;
  boss: string;
  /** Chapters 2–4 have no content yet (OQ-17). */
  available: boolean;
}

export const CHAPTERS: readonly Chapter[] = [
  {
    number: 1,
    title: 'The Fallen Kingdom',
    hook: 'Recover the Heart Crystal’s first fragment. Relight the forge, find an ally, and face the corrupted Stone Guardian.',
    boss: 'Stone Guardian',
    available: true,
  },
  { number: 2, title: 'Secrets of the Forest', hook: 'Discover the cause of the corruption.', boss: 'Unknown', available: false },
  { number: 3, title: 'Wrath of the Fire Titan', hook: 'The volcanic realm awakens.', boss: 'Fire Titan', available: false },
  { number: 4, title: 'The Sky Citadel', hook: 'Reach the floating kingdom.', boss: 'Storm Lord', available: false },
];

export const CHAPTER_WEEKS = 4;
export const CHAPTER_SESSION_SHARE = 0.75;
export const FULL_WEEKS_FOR_PERSONAL_CHECK = 2;

export function sessionsRequired(trainingDaysPerWeek: number): number {
  const days = Math.min(7, Math.max(1, Math.round(trainingDaysPerWeek)));
  return Math.ceil(days * CHAPTER_WEEKS * CHAPTER_SESSION_SHARE);
}

export interface ChapterOneProgress {
  sessionsDone: number;
  sessionsRequired: number;
  forgeRestored: boolean;
  personalCheck: boolean;
  personalCheckLabel: string;
  bossUnlocked: boolean;
  bossDefeated: boolean;
}

/** Weeks in which every planned session was rewarded (from the ledger). */
export function fullWeeksOnPlan(ledger: readonly LedgerEntry[], trainingDaysPerWeek: number): number {
  const perWeek = new Map<string, Set<string>>();
  for (const e of activeAwards(ledger)) {
    if (e.sourceType !== 'session' || !e.weekStart || !e.plannedSessionId) continue;
    const set = perWeek.get(e.weekStart) ?? new Set<string>();
    set.add(e.plannedSessionId);
    perWeek.set(e.weekStart, set);
  }
  return [...perWeek.values()].filter((s) => s.size >= trainingDaysPerWeek).length;
}

export function chapterOneProgress(args: {
  ledger: readonly LedgerEntry[];
  stages: BuildingStages;
  trainingDaysPerWeek: number;
  acceptedProgressionCount: number;
  bossDefeated: boolean;
}): ChapterOneProgress {
  const active = activeAwards(args.ledger);
  const sessionsDone = new Set(active.filter((e) => e.sourceType === 'session').map((e) => e.sourceRef)).size;
  const required = sessionsRequired(args.trainingDaysPerWeek);
  const forgeRestored = stageOf(args.stages, 'ember_forge') >= 1;

  const hasPr = active.some((e) => e.sourceType === 'pr');
  const accepted = args.acceptedProgressionCount > 0;
  const fullWeeks = fullWeeksOnPlan(args.ledger, args.trainingDaysPerWeek);
  const personalCheck = hasPr || accepted || fullWeeks >= FULL_WEEKS_FOR_PERSONAL_CHECK;
  const personalCheckLabel = hasPr
    ? 'A new personal record'
    : accepted
      ? 'You accepted a progression step'
      : fullWeeks >= FULL_WEEKS_FOR_PERSONAL_CHECK
        ? 'Two full weeks on plan'
        : `Any one of: a new personal record, accepting a progression step, or ${FULL_WEEKS_FOR_PERSONAL_CHECK} full weeks on plan (${fullWeeks}/${FULL_WEEKS_FOR_PERSONAL_CHECK})`;

  return {
    sessionsDone,
    sessionsRequired: required,
    forgeRestored,
    personalCheck,
    personalCheckLabel,
    bossUnlocked: args.bossDefeated || (sessionsDone >= required && forgeRestored && personalCheck),
    bossDefeated: args.bossDefeated,
  };
}

/** The chapter the user is on: 1 until the Stone Guardian falls, then 2 (shown locked). */
export function currentChapter(bossDefeated: boolean): Chapter {
  return bossDefeated ? CHAPTERS[1] : CHAPTERS[0];
}

export const BOSS_VICTORY_RELICS = 1;
export const BOSS_VICTORY_XP = 50;

/** AC-26: a boss win pays once — the DB's unique key on (battle, boss) blocks repeats. */
export function bossVictoryAwards(bossKey: string, awardDate: string): NewAward[] {
  const base = { kind: 'award' as const, sourceType: 'battle' as const, sourceRef: bossKey, awardDate };
  return [
    { ...base, resource: 'relic', amount: BOSS_VICTORY_RELICS },
    { ...base, resource: 'hero_xp', amount: BOSS_VICTORY_XP },
  ];
}
