import type { LedgerEntry } from 'core';

import {
  getAcceptedProgressionCount,
  getCampaignLedger,
  getCampaignState,
  getExistingWorkoutSessionIds,
  insertLedgerEntries,
  setCampaignEnabled,
  spendOnBuilding,
  startCampaign,
  type CampaignLedgerRow,
  type CampaignStateRow,
} from './campaign';
import { getFoodLogEntriesInRange } from './foodLog';
import { createMockClient, createQueryBuilderMock } from './testSupport/mockClient';

const stateRow: CampaignStateRow = {
  user_id: 'user-1',
  enabled: true,
  hero_name: 'Aria',
  hero_class: 'knight',
  companion: null,
  started_at: '2026-11-01T00:00:00Z',
  boss_defeated_at: null,
  updated_at: '2026-11-01T00:00:00Z',
};

const ledgerRow: CampaignLedgerRow = {
  id: 'l-1',
  user_id: 'user-1',
  kind: 'award',
  resource: 'energy',
  amount: 30,
  source_type: 'session',
  source_ref: 'ws-1',
  award_date: '2026-11-10',
  workout_plan_id: 'plan-1',
  planned_session_id: 'ps-1',
  nutrition_target_id: null,
  week_start: '2026-11-09',
  building_key: null,
  target_stage: null,
  created_at: '2026-11-10T10:00:00Z',
};

const award: LedgerEntry = {
  kind: 'award',
  resource: 'energy',
  amount: 30,
  sourceType: 'session',
  sourceRef: 'ws-1',
  awardDate: '2026-11-10',
  plannedSessionId: 'ps-1',
  weekStart: '2026-11-09',
};

describe('campaign api (FR-10)', () => {
  test('reads the state, scoped to the user; null when never opted in', async () => {
    const { client, from } = createMockClient();
    const builder = createQueryBuilderMock({ data: stateRow, error: null });
    from.mockReturnValueOnce(builder);
    const result = await getCampaignState(client, 'user-1');
    expect(from).toHaveBeenCalledWith('campaign_state');
    expect(builder.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(result.data).toEqual({
      enabled: true,
      heroName: 'Aria',
      heroClass: 'knight',
      companion: null,
      startedAt: '2026-11-01T00:00:00Z',
      bossDefeatedAt: null,
    });

    from.mockReturnValueOnce(createQueryBuilderMock({ data: null, error: null }));
    expect((await getCampaignState(client, 'user-1')).data).toBeNull();
  });

  test('opting in upserts the hero with enabled = true', async () => {
    const { client, from } = createMockClient();
    const builder = createQueryBuilderMock({ data: stateRow, error: null });
    from.mockReturnValueOnce(builder);
    await startCampaign(client, 'user-1', { heroName: '  Aria ', heroClass: 'knight' });
    expect(builder.upsert).toHaveBeenCalledWith(
      { user_id: 'user-1', hero_name: 'Aria', hero_class: 'knight', enabled: true },
      { onConflict: 'user_id' },
    );
  });

  test('turning it off is an update, never a delete', async () => {
    const { client, from } = createMockClient();
    const builder = createQueryBuilderMock({ data: { ...stateRow, enabled: false }, error: null });
    from.mockReturnValueOnce(builder);
    const result = await setCampaignEnabled(client, 'user-1', false);
    expect(builder.update).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
    expect(builder.delete).not.toHaveBeenCalled();
    expect(result.data?.enabled).toBe(false);
  });

  test('maps ledger rows', async () => {
    const { client, from } = createMockClient();
    from.mockReturnValueOnce(createQueryBuilderMock({ data: [ledgerRow], error: null }));
    const result = await getCampaignLedger(client, 'user-1');
    expect(result.data).toEqual([{ ...award, buildingKey: null, targetStage: null }]);
  });

  test('insertLedgerEntries skips rows already written and records plan versions', async () => {
    const { client, from } = createMockClient();
    const first = createQueryBuilderMock({ data: null, error: null });
    const duplicate = createQueryBuilderMock({ data: null, error: { message: 'duplicate', code: '23505' } });
    from.mockReturnValueOnce(first).mockReturnValueOnce(duplicate);

    const result = await insertLedgerEntries(client, 'user-1', [award, { ...award, resource: 'hero_xp', amount: 20 }], {
      workoutPlanId: 'plan-1',
    });

    expect(first.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'user-1', workout_plan_id: 'plan-1', kind: 'award' }));
    expect(result).toEqual({ data: [award], error: null });
  });

  test('insertLedgerEntries never writes spends (those go through the RPC)', async () => {
    const { client, from } = createMockClient();
    const result = await insertLedgerEntries(client, 'user-1', [
      { ...award, kind: 'spend', amount: -40, sourceType: 'building', sourceRef: 'ember_forge', buildingKey: 'ember_forge', targetStage: 1 },
    ]);
    expect(from).not.toHaveBeenCalled();
    expect(result.data).toEqual([]);
  });

  test('spendOnBuilding calls the campaign_spend RPC', async () => {
    const { client, rpc } = createMockClient();
    rpc.mockResolvedValueOnce({ data: null, error: null });
    const result = await spendOnBuilding(client, 'ember_forge', 1, { energy: 40, stone_emberforge: 12 });
    expect(rpc).toHaveBeenCalledWith('campaign_spend', {
      p_building_key: 'ember_forge',
      p_target_stage: 1,
      p_costs: { energy: 40, stone_emberforge: 12 },
    });
    expect(result.data).toBe(true);

    rpc.mockResolvedValueOnce({ data: null, error: { message: 'not enough energy' } });
    expect((await spendOnBuilding(client, 'ember_forge', 1, { energy: 40 })).error).toBe('not enough energy');
  });

  test('getExistingWorkoutSessionIds asks only for the given ids', async () => {
    const { client, from } = createMockClient();
    expect((await getExistingWorkoutSessionIds(client, 'user-1', [])).data).toEqual(new Set());
    const builder = createQueryBuilderMock({ data: [{ id: 'ws-1' }], error: null });
    from.mockReturnValueOnce(builder);
    const result = await getExistingWorkoutSessionIds(client, 'user-1', ['ws-1', 'ws-2']);
    expect(builder.in).toHaveBeenCalledWith('id', ['ws-1', 'ws-2']);
    expect(result.data).toEqual(new Set(['ws-1']));
  });

  test('getAcceptedProgressionCount counts accepted suggestions since a time', async () => {
    const { client, from } = createMockClient();
    const builder = createQueryBuilderMock({ data: [{ id: 's-1' }, { id: 's-2' }], error: null });
    from.mockReturnValueOnce(builder);
    const result = await getAcceptedProgressionCount(client, 'user-1', '2026-11-01T00:00:00Z');
    expect(builder.eq).toHaveBeenCalledWith('status', 'accepted');
    expect(builder.gte).toHaveBeenCalledWith('created_at', '2026-11-01T00:00:00Z');
    expect(result.data).toBe(2);
  });

  test('getFoodLogEntriesInRange filters an inclusive date range and joins food items', async () => {
    const { client, from } = createMockClient();
    const entries = createQueryBuilderMock({
      data: [
        {
          id: 'f-1',
          user_id: 'user-1',
          food_item_id: 'food-1',
          nutrition_target_id: 't-1',
          meal_slot: 'lunch',
          portion_quantity: 2,
          log_date: '2026-11-10',
          logged_at: '2026-11-10T12:00:00Z',
        },
      ],
      error: null,
    });
    const foods = createQueryBuilderMock({
      data: [
        {
          id: 'food-1',
          name: 'Oats',
          portion_description: '100g',
          calories_per_portion: 389,
          protein_g_per_portion: 17,
          carbs_g_per_portion: 66,
          fat_g_per_portion: 7,
        },
      ],
      error: null,
    });
    from.mockReturnValueOnce(entries).mockReturnValueOnce(foods);
    const result = await getFoodLogEntriesInRange(client, 'user-1', '2026-11-08', '2026-11-14');
    expect(entries.gte).toHaveBeenCalledWith('log_date', '2026-11-08');
    expect(entries.lte).toHaveBeenCalledWith('log_date', '2026-11-14');
    expect(result.data?.[0]).toMatchObject({ logDate: '2026-11-10', caloriesPerPortion: 389, portionQuantity: 2 });
  });
});
