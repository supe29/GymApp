import type { BuildingKey, BuildingStage, CompanionKey, Cost, HeroClass, LedgerEntry } from 'core';

import type { GymSupabaseClient } from './client';
import type { ApiResult } from './profile';
import type { Database, Json } from './types/database';

export type CampaignStateRow = Database['public']['Tables']['campaign_state']['Row'];
export type CampaignLedgerRow = Database['public']['Tables']['campaign_ledger']['Row'];

/** FR-10: a user's Campaign opt-in, hero and boss result. */
export interface CampaignStateRecord {
  enabled: boolean;
  heroName: string;
  heroClass: HeroClass;
  companion: CompanionKey | null;
  startedAt: string;
  bossDefeatedAt: string | null;
}

function toState(row: CampaignStateRow): CampaignStateRecord {
  return {
    enabled: row.enabled,
    heroName: row.hero_name,
    heroClass: row.hero_class,
    companion: row.companion,
    startedAt: row.started_at,
    bossDefeatedAt: row.boss_defeated_at,
  };
}

export function toLedgerEntry(row: CampaignLedgerRow): LedgerEntry {
  return {
    kind: row.kind,
    resource: row.resource,
    amount: row.amount,
    sourceType: row.source_type,
    sourceRef: row.source_ref,
    awardDate: row.award_date,
    plannedSessionId: row.planned_session_id,
    weekStart: row.week_start,
    buildingKey: row.building_key as BuildingKey | null,
    targetStage: row.target_stage,
  };
}

/** The user's Campaign state, or null if they have never opted in. */
export async function getCampaignState(
  client: GymSupabaseClient,
  userId: string,
): Promise<ApiResult<CampaignStateRecord | null>> {
  const { data, error } = await client.from('campaign_state').select('*').eq('user_id', userId).maybeSingle();
  if (error) return { data: null, error: error.message };
  return { data: data ? toState(data) : null, error: null };
}

/** FR-10.10: opt in (or back in) with a named hero and class. */
export async function startCampaign(
  client: GymSupabaseClient,
  userId: string,
  hero: { heroName: string; heroClass: HeroClass },
): Promise<ApiResult<CampaignStateRecord>> {
  const { data, error } = await client
    .from('campaign_state')
    .upsert(
      { user_id: userId, hero_name: hero.heroName.trim(), hero_class: hero.heroClass, enabled: true },
      { onConflict: 'user_id' },
    )
    .select()
    .single();
  if (error || !data) return { data: null, error: error ? error.message : 'Could not start the Campaign.' };
  return { data: toState(data), error: null };
}

async function updateState(
  client: GymSupabaseClient,
  userId: string,
  patch: Database['public']['Tables']['campaign_state']['Update'],
): Promise<ApiResult<CampaignStateRecord>> {
  const { data, error } = await client
    .from('campaign_state')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .select()
    .single();
  if (error || !data) return { data: null, error: error ? error.message : 'Could not update the Campaign.' };
  return { data: toState(data), error: null };
}

/** UX-10/AC-25: turn the Campaign on or off. Turning it off keeps everything earned. */
export function setCampaignEnabled(client: GymSupabaseClient, userId: string, enabled: boolean) {
  return updateState(client, userId, { enabled });
}

/** FR-10.7: the companion taken into battle (null for none). */
export function setCompanion(client: GymSupabaseClient, userId: string, companion: CompanionKey | null) {
  return updateState(client, userId, { companion });
}

/** AC-26: marks the chapter boss as defeated (the Relic itself is a ledger award). */
export function recordBossVictory(client: GymSupabaseClient, userId: string) {
  return updateState(client, userId, { boss_defeated_at: new Date().toISOString() });
}

/** DR-7: every ledger entry for the user, oldest first. */
export async function getCampaignLedger(client: GymSupabaseClient, userId: string): Promise<ApiResult<LedgerEntry[]>> {
  const { data, error } = await client
    .from('campaign_ledger')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  if (error) return { data: null, error: error.message };
  return { data: (data ?? []).map(toLedgerEntry), error: null };
}

const UNIQUE_VIOLATION = '23505';

/**
 * DR-7/SR-7: writes awards or reversals, one row at a time so an entry
 * already written (the DB's unique key) is skipped instead of failing the
 * rest. Returns the entries actually written.
 */
export async function insertLedgerEntries(
  client: GymSupabaseClient,
  userId: string,
  entries: readonly LedgerEntry[],
  versions: { workoutPlanId?: string | null; nutritionTargetId?: string | null } = {},
): Promise<ApiResult<LedgerEntry[]>> {
  const written: LedgerEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === 'spend' || entry.sourceType === 'building') continue;
    const { error } = await client.from('campaign_ledger').insert({
      user_id: userId,
      kind: entry.kind,
      resource: entry.resource,
      amount: entry.amount,
      source_type: entry.sourceType,
      source_ref: entry.sourceRef,
      award_date: entry.awardDate,
      planned_session_id: entry.plannedSessionId ?? null,
      week_start: entry.weekStart ?? null,
      workout_plan_id: entry.sourceType === 'session' ? (versions.workoutPlanId ?? null) : null,
      nutrition_target_id: entry.sourceType === 'food_day' ? (versions.nutritionTargetId ?? null) : null,
    });
    if (error) {
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) continue;
      return { data: written, error: error.message };
    }
    written.push(entry);
  }
  return { data: written, error: null };
}

/** FR-10.3: buys the next stage of a building; the DB checks order and balance atomically. */
export async function spendOnBuilding(
  client: GymSupabaseClient,
  buildingKey: BuildingKey,
  targetStage: BuildingStage,
  cost: Cost,
): Promise<ApiResult<true>> {
  const { error } = await client.rpc('campaign_spend', {
    p_building_key: buildingKey,
    p_target_stage: targetStage,
    p_costs: cost as Json,
  });
  if (error) return { data: null, error: error.message };
  return { data: true, error: null };
}

/** AC-24: which of these workout session ids still exist (for reversing awards of deleted sessions). */
export async function getExistingWorkoutSessionIds(
  client: GymSupabaseClient,
  userId: string,
  ids: readonly string[],
): Promise<ApiResult<Set<string>>> {
  if (ids.length === 0) return { data: new Set(), error: null };
  const { data, error } = await client.from('workout_sessions').select('id').eq('user_id', userId).in('id', [...ids]);
  if (error) return { data: null, error: error.message };
  return { data: new Set((data ?? []).map((row) => row.id)), error: null };
}

/** FR-10.4: progression suggestions accepted since a time (one way to pass Chapter 1's personal check). */
export async function getAcceptedProgressionCount(
  client: GymSupabaseClient,
  userId: string,
  sinceIso: string,
): Promise<ApiResult<number>> {
  const { data, error } = await client
    .from('progression_suggestions')
    .select('id')
    .eq('user_id', userId)
    .eq('status', 'accepted')
    .gte('created_at', sinceIso);
  if (error) return { data: null, error: error.message };
  return { data: (data ?? []).length, error: null };
}
