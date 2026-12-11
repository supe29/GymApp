// FR-10.4: daily and weekly quests, read straight from the user's own week
// schedule (FR-2.5). A session skipped, moved or merged through FR-2.6
// counts as on plan.

import type { WeekSchedule } from '../planning/weekSchedule';
import type { StoneRealmKey } from './realms';

export type DailyQuestKind = 'workout' | 'rest' | 'no_plan';

export interface DailyQuest {
  kind: DailyQuestKind;
  title: string;
  description: string;
  realms: StoneRealmKey[];
  done: boolean;
  plannedSessionId: string | null;
  sessionName: string | null;
}

const REALM_QUEST_TITLES: Record<StoneRealmKey, string> = {
  emberforge: 'Rekindle the Ember Forge',
  skyreach: 'Repair the Sky Bridge',
  titanhold: 'Reinforce Titanhold',
};

export function workoutQuestTitle(realms: readonly StoneRealmKey[]): string {
  if (realms.length === 1) return REALM_QUEST_TITLES[realms[0]];
  return "Guardian's Training";
}

/**
 * Today's quest: today's planned session (named after the realms it
 * trains), or the Spirit Garden on a planned rest day. `realmsFor` maps a
 * planned session id to the realms its exercises mainly train.
 */
export function dailyQuest(args: {
  schedule: WeekSchedule | null;
  today: string;
  realmsFor: (plannedSessionId: string) => StoneRealmKey[];
}): DailyQuest {
  if (!args.schedule) {
    return {
      kind: 'no_plan',
      title: 'Choose your path',
      description: 'Pick your training days on the Plan tab and your quests will follow your plan.',
      realms: [],
      done: false,
      plannedSessionId: null,
      sessionName: null,
    };
  }
  const day = args.schedule.days.find((d) => d.date === args.today);
  const entry = day?.entries[0];
  if (!entry) {
    return {
      kind: 'rest',
      title: 'Tend the Spirit Garden',
      description: 'Today is a planned rest day. Rest well — Everbloom grows with it, and its Focus arrives tomorrow.',
      realms: [],
      done: false,
      plannedSessionId: null,
      sessionName: null,
    };
  }
  const realms = args.realmsFor(entry.session.id);
  return {
    kind: 'workout',
    title: workoutQuestTitle(realms),
    description: `Complete today's planned session, ${entry.session.name}. Nothing extra is needed.`,
    realms,
    done: entry.status === 'done',
    plannedSessionId: entry.session.id,
    sessionName: entry.session.name,
  };
}

export interface WeeklyQuest {
  title: string;
  /** Planned sessions done (or skipped/merged through FR-2.6). */
  done: number;
  total: number;
  complete: boolean;
}

export function weeklyQuest(schedule: WeekSchedule | null): WeeklyQuest {
  const entries = schedule ? schedule.days.flatMap((d) => d.entries) : [];
  // Merged sessions are not listed on their own day; the one they merged into stands for both.
  const total = entries.length + entries.reduce((n, e) => n + e.mergedFrom.length, 0);
  const done = entries
    .filter((e) => e.status === 'done' || e.status === 'skipped')
    .reduce((n, e) => n + 1 + (e.status === 'done' ? e.mergedFrom.length : 0), 0);
  return { title: 'Follow the week’s plan', done, total, complete: total > 0 && done >= total };
}

/** Planned rest days in a week schedule: days with no session on them. */
export function restDaysOf(schedule: WeekSchedule): string[] {
  return schedule.days.filter((d) => d.entries.length === 0).map((d) => d.date);
}
