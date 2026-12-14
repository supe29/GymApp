import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { applyAction, createBattle, heroStats, suggestedAction, type LedgerEntry } from 'core';

import BossArenaScreen from './BossArenaScreen';
import BuildingDetailScreen from './BuildingDetailScreen';
import CampaignIntroScreen from './CampaignIntroScreen';
import CampaignRewardCard from './CampaignRewardCard';
import HeroScreen from './HeroScreen';
import KingdomScreen from './KingdomScreen';
import { award, makeView } from './testFixtures';

const spend = (resource: LedgerEntry['resource'], amount: number): LedgerEntry => ({
  kind: 'spend',
  resource,
  amount: -amount,
  sourceType: 'building',
  sourceRef: 'ember_forge',
  awardDate: '2026-11-11',
  buildingKey: 'ember_forge',
  targetStage: 1,
});

describe('CampaignIntroScreen (FR-10.10)', () => {
  test('needs a hero name, then starts with the chosen class', async () => {
    const onStart = jest.fn().mockResolvedValue(null);
    const { getByTestId } = render(<CampaignIntroScreen onStart={onStart} />);
    expect(getByTestId('campaign-banner-intro')).toBeTruthy();
    expect(getByTestId('campaign-banner-realms')).toBeTruthy();
    fireEvent.press(getByTestId('campaign-start'));
    expect(onStart).not.toHaveBeenCalled();

    fireEvent.changeText(getByTestId('campaign-hero-name'), ' Aria ');
    fireEvent.press(getByTestId('campaign-class-mage'));
    fireEvent.press(getByTestId('campaign-start'));
    await waitFor(() => expect(onStart).toHaveBeenCalledWith('Aria', 'mage'));
  });

  test('shows an error from starting', async () => {
    const onStart = jest.fn().mockResolvedValue('Network down');
    const { getByTestId } = render(<CampaignIntroScreen onStart={onStart} returning={{ heroName: 'Aria', heroClass: 'ranger' }} />);
    fireEvent.press(getByTestId('campaign-start'));
    await waitFor(() => expect(getByTestId('campaign-intro-error')).toBeTruthy());
  });
});

describe('KingdomScreen (FR-10.3/FR-10.4)', () => {
  test('shows resources, quests and a building ready to restore', () => {
    const view = makeView([award('energy', 40), award('stone_emberforge', 12)]);
    const onOpenBuilding = jest.fn();
    const onStart = jest.fn();
    const { getByTestId, queryByTestId, getByText } = render(
      <KingdomScreen view={view} onOpenBuilding={onOpenBuilding} onOpenHero={jest.fn()} onEnterArena={jest.fn()} onStartTodaysSession={onStart} />,
    );
    expect(getByText('Rekindle the Ember Forge')).toBeTruthy();
    expect(getByTestId('campaign-resource-energy')).toBeTruthy();
    expect(getByTestId('campaign-building-ready-ember_forge')).toBeTruthy();
    expect(queryByTestId('campaign-building-ready-armory')).toBeNull();

    fireEvent.press(getByTestId('campaign-building-ember_forge'));
    expect(onOpenBuilding).toHaveBeenCalledWith('ember_forge');
    fireEvent.press(getByTestId('campaign-start-session'));
    expect(onStart).toHaveBeenCalledWith('ps-1');
  });

  test('the arena stays sealed until the chapter goal is met', () => {
    const onEnterArena = jest.fn();
    const { getByTestId } = render(
      <KingdomScreen view={makeView()} onOpenBuilding={jest.fn()} onOpenHero={jest.fn()} onEnterArena={onEnterArena} />,
    );
    fireEvent.press(getByTestId('campaign-enter-arena'));
    expect(onEnterArena).not.toHaveBeenCalled();
  });

  test('shows every realm painting clearly, with restoration as a progress count', () => {
    const restored: LedgerEntry[] = (['ember_forge', 'armory', 'fire_watchtower'] as const).flatMap((key) =>
      ([1, 2, 3] as const).map((targetStage) => ({ ...spend('energy', 1), sourceRef: `${key}-${targetStage}`, buildingKey: key, targetStage })),
    );
    const { getByTestId, queryByTestId } = render(
      <KingdomScreen view={makeView(restored)} onOpenBuilding={jest.fn()} onOpenHero={jest.fn()} onEnterArena={jest.fn()} />,
    );
    expect(getByTestId('campaign-kingdom-3d')).toBeTruthy();
    expect(getByTestId('campaign-realm-banner-emberforge')).toBeTruthy();
    expect(queryByTestId('campaign-realm-banner-emberforge-dim')).toBeNull();
    expect(getByTestId('campaign-realm-progress-emberforge').props.children).toBe('Restored 9/9');
    expect(getByTestId('campaign-realm-progress-skyreach').props.children).toBe('Restored 0/9');
  });

  test('the 3D kingdom shows each building at its ledger stage and opens it on tap', () => {
    const restored: LedgerEntry[] = ([1, 2] as const).map((targetStage) => ({
      ...spend('energy', 1),
      sourceRef: `armory-${targetStage}`,
      buildingKey: 'armory',
      targetStage,
    }));
    const onOpenBuilding = jest.fn();
    const { getByTestId, queryByTestId } = render(
      <KingdomScreen view={makeView(restored)} onOpenBuilding={onOpenBuilding} onOpenHero={jest.fn()} onEnterArena={jest.fn()} />,
    );
    // The canvas is hidden from screen readers (the realm cards cover it), so opt in to hidden elements.
    const world = getByTestId('mock-kingdom-world', { includeHiddenElements: true });
    expect(queryByTestId('campaign-banner-kingdom')).toBeNull();
    expect(world.props.realms).toHaveLength(4);
    const ember = world.props.realms.find((r: { key: string }) => r.key === 'emberforge');
    expect(ember.buildings.find((b: { key: string }) => b.key === 'armory').stage).toBe(2);
    expect(ember.buildings.find((b: { key: string }) => b.key === 'ember_forge').stage).toBe(0);

    act(() => world.props.onSelectBuilding('armory'));
    expect(onOpenBuilding).toHaveBeenCalledWith('armory');
    act(() => world.props.onSelectBuilding('not-a-building'));
    expect(onOpenBuilding).toHaveBeenCalledTimes(1);
  });

  test('under reduced motion the still painting replaces the 3D kingdom', () => {
    (useReducedMotion as jest.Mock).mockReturnValue(true);
    try {
      const { getByTestId, queryByTestId } = render(
        <KingdomScreen view={makeView()} onOpenBuilding={jest.fn()} onOpenHero={jest.fn()} onEnterArena={jest.fn()} />,
      );
      expect(getByTestId('campaign-banner-kingdom')).toBeTruthy();
      expect(queryByTestId('campaign-kingdom-3d')).toBeNull();
    } finally {
      (useReducedMotion as jest.Mock).mockReturnValue(false);
    }
  });

  test('a quiet kingdom says welcome back, never a penalty', () => {
    const { getByTestId } = render(
      <KingdomScreen view={makeView([], { quiet: true })} onOpenBuilding={jest.fn()} onOpenHero={jest.fn()} onEnterArena={jest.fn()} />,
    );
    expect(getByTestId('campaign-welcome-back')).toBeTruthy();
  });
});

describe('BuildingDetailScreen (FR-10.3)', () => {
  test('upgrades when affordable, and shows the companion it unlocks', async () => {
    const onUpgrade = jest.fn().mockResolvedValue(null);
    const view = makeView([award('energy', 40), award('stone_emberforge', 12)]);
    const { getByTestId } = render(<BuildingDetailScreen view={view} buildingKey="ember_forge" onUpgrade={onUpgrade} />);
    expect(getByTestId('campaign-building-banner')).toBeTruthy();
    expect(getByTestId('campaign-building-unlocks')).toBeTruthy();
    fireEvent.press(getByTestId('campaign-upgrade'));
    await waitFor(() => expect(onUpgrade).toHaveBeenCalledWith('ember_forge', 1));
  });

  test('is disabled when resources are short', () => {
    const onUpgrade = jest.fn();
    const { getByTestId } = render(<BuildingDetailScreen view={makeView([award('energy', 10)])} buildingKey="ember_forge" onUpgrade={onUpgrade} />);
    fireEvent.press(getByTestId('campaign-upgrade'));
    expect(onUpgrade).not.toHaveBeenCalled();
  });

  test('a reversal never undoes a stage already bought', () => {
    const ledger = [award('energy', 40), award('stone_emberforge', 12), spend('energy', 40), spend('stone_emberforge', 12)];
    const reversed: LedgerEntry = { ...ledger[0], kind: 'reversal', amount: -40 };
    const { getByTestId } = render(<BuildingDetailScreen view={makeView([...ledger, reversed])} buildingKey="ember_forge" onUpgrade={jest.fn()} />);
    expect(getByTestId('campaign-building-current-art').props.accessibilityLabel).toBe('stage 1');
  });
});

describe('HeroScreen (FR-10.6/FR-10.7)', () => {
  test('locked companions cannot be chosen; unlocked ones can', () => {
    const onChoose = jest.fn();
    const ledger = [award('energy', 40), award('stone_emberforge', 12), spend('energy', 40), spend('stone_emberforge', 12)];
    const { getByTestId } = render(<HeroScreen view={makeView(ledger)} unitPreference="metric" onChooseCompanion={onChoose} />);
    fireEvent.press(getByTestId('campaign-companion-skywhisp'));
    expect(onChoose).not.toHaveBeenCalled();
    fireEvent.press(getByTestId('campaign-companion-emberling'));
    expect(onChoose).toHaveBeenCalledWith('emberling');
  });

  test('the Hall of Records lists the user’s own PRs', () => {
    const view = makeView([], {
      records: [
        { id: 'pr-1', exerciseId: 'ex', exerciseName: 'Squat', setLogId: 'l', repCount: 5, weightKg: 100, estimatedOneRm: 116, achievedAt: '2026-11-10T00:00:00Z' },
      ],
    });
    const { getByTestId } = render(<HeroScreen view={view} unitPreference="metric" onChooseCompanion={jest.fn()} />);
    expect(getByTestId('campaign-record-pr-1')).toBeTruthy();
  });
});

describe('BossArenaScreen (FR-10.8/AC-26)', () => {
  const unlocked = makeView([], { hero: { level: 3, intoLevel: 0, levelSpan: 150 }, stages: { ember_forge: 1 } });

  test('winning records the victory once', async () => {
    const onVictory = jest.fn().mockResolvedValue(undefined);
    // Replay the same seeded fight the screen will run to know the winning moves.
    let sim = createBattle({ heroClass: 'knight', hero: heroStats(3, { ember_forge: 1 }), companion: null, seed: 5 });
    const moves: string[] = [];
    while (sim.outcome === 'ongoing') {
      const move = suggestedAction(sim);
      moves.push(move);
      sim = applyAction(sim, move);
    }
    expect(sim.outcome).toBe('won');

    const { getByTestId } = render(<BossArenaScreen view={unlocked} seed={5} onVictory={onVictory} onLeave={jest.fn()} />);
    for (const move of moves) fireEvent.press(getByTestId(`campaign-action-${move}`));
    expect(getByTestId('campaign-arena-banner')).toBeTruthy();
    await waitFor(() => expect(getByTestId('campaign-victory')).toBeTruthy());
    expect(onVictory).toHaveBeenCalledTimes(1);
  });

  test('losing costs nothing and offers a retry', () => {
    const onVictory = jest.fn();
    const { getByTestId, queryByTestId } = render(<BossArenaScreen view={unlocked} seed={5} onVictory={onVictory} onLeave={jest.fn()} />);
    for (let i = 0; i < 40 && !queryByTestId('campaign-defeat'); i += 1) fireEvent.press(getByTestId('campaign-action-attack'));
    expect(getByTestId('campaign-defeat')).toBeTruthy();
    fireEvent.press(getByTestId('campaign-arena-retry'));
    expect(getByTestId('campaign-action-attack')).toBeTruthy();
    expect(onVictory).not.toHaveBeenCalled();
  });
});

describe('CampaignRewardCard (FR-10.5/AC-23)', () => {
  test('shows what the planned session earned and the week', () => {
    const { getByTestId } = render(
      <CampaignRewardCard
        reward={{ awards: [award('energy', 30), award('stone_emberforge', 6)], reason: 'planned', completion: 1, weekly: { title: '', done: 2, total: 4, complete: false } }}
      />,
    );
    expect(getByTestId('campaign-reward-earned').props.children).toBe('+30 Energy · +6 Ember Stone');
    expect(getByTestId('campaign-reward-weekly')).toBeTruthy();
  });

  test('explains why extra work earned nothing', () => {
    const { queryByTestId, getByText } = render(
      <CampaignRewardCard reward={{ awards: [], reason: 'already_awarded_today', completion: 0, weekly: null }} />,
    );
    expect(queryByTestId('campaign-reward-earned')).toBeNull();
    expect(getByText(/Extra sessions earn nothing more/)).toBeTruthy();
  });
});
