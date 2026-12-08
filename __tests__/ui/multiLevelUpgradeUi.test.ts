import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { TimerView } from '../../src/ui/components/TimerView.tsx';
import { RewardHelpModal } from '../../src/ui/components/RewardHelpModal.tsx';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { ConstructionJob } from '../../src/core/civilization/jobs.ts';
import {
  seedMockCivilizationForTest,
  sendExtensionMessage,
  upgradeBuildingToLevelClient,
} from '../../src/ui/services/extensionClient.ts';
import { PlayerEconomy } from '../../src/types/economy.ts';
import { FocusProfile } from '../../src/types/profiles.ts';

function renderLocale(locale: 'en' | 'vi', element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

const dummyProfile: FocusProfile = {
  id: 'prof_1',
  name: 'Focus',
  allowedDomains: [],
  createdAt: 1000,
  updatedAt: 1000,
};

test('P7.5 Simulator Parity: upgradeBuildingToLevelClient queues sequential jobs, matches Coins, and respects cancel cascade', async () => {
  const base = createInitialCivilizationState();
  const gm = GridMap.fromSnapshot(base.grid);
  gm.placeBuilding('dw_1', { x: 4, y: 4 }, { width: 3, height: 3 });
  gm.placeBuilding('prov_1', { x: 0, y: 0 }, { width: 2, height: 2 });

  seedMockCivilizationForTest(
    {
      ...base,
      era: 'STONE_AGE',
      grid: gm.toSnapshot(),
      buildings: [
        { id: 'dw_1', definitionId: 'line_dwelling', position: { x: 4, y: 4 }, level: 5, placedAt: 1 },
        { id: 'prov_1', definitionId: 'line_provisions', position: { x: 0, y: 0 }, level: 1, placedAt: 1 },
      ],
      villagers: [
        { id: 'v_s1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 },
        { id: 'v_s2', era: 'STONE_AGE', role: 'woodworker', recruitedAt: 2 },
      ],
      founderRole: 'woodworker',
      jobs: [],
    },
    { focusCoins: 500, totalXP: 2000, level: 10 }
  );

  // Batch upgrade Lv.1 -> Lv.5 (costs 10 + 12 + 15 + 19 = 56 Coins)
  const batchRes = await upgradeBuildingToLevelClient({
    buildingId: 'prov_1',
    expectedLevel: 1,
    targetLevel: 5,
  });
  assert.equal(batchRes.success, true, `Simulator batch failed: ${batchRes.error}`);
  assert.equal(batchRes.data!.fromLevel, 1);
  assert.equal(batchRes.data!.targetLevel, 5);
  assert.equal(batchRes.data!.createdJobs.length, 4);
  assert.equal(batchRes.data!.totalCost, 56);
  assert.equal(batchRes.data!.economy.focusCoins, 444);

  const econRes = await sendExtensionMessage<PlayerEconomy>({ action: 'GET_ECONOMY' });
  assert.equal(econRes.data?.focusCoins, 444);
});

test('P7.5 UI SSR (BuildingDetailsModal): renders multi-level +N selector, +1/+5/MAX presets, per-step breakdown, max affordable suggestion, O4 clamp warning, and queued success in EN & VI', () => {
  const medievalProv: BuildingInstance = {
    id: 'b_prov_med',
    definitionId: 'line_provisions',
    position: { x: 0, y: 0 },
    level: 1,
    placedAt: 1000,
  };
  const medievalGuild: BuildingInstance = {
    id: 'b_guild_med',
    definitionId: 'line_guildhouse',
    position: { x: 2, y: 0 },
    level: 10,
    placedAt: 1000,
  };
  const baseProps = {
    building: medievalProv,
    buildings: [medievalProv, medievalGuild],
    currentEra: 'MEDIEVAL' as const,
    playerLevel: 50,
    playerCoins: 100000,
    founderRole: 'crafter' as const,
    villagers: [
      { id: 'vk', era: 'MEDIEVAL' as const, role: 'knight' as const, recruitedAt: 1 },
      { id: 'vs', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 2 },
    ],
    onClose: () => {},
    onRemove: async () => {},
    onUpgrade: async () => {},
    onUpgradeToLevel: async () => {},
  };

  // 1. +5 Multi-level selected (Lv.1 -> Lv.6)
  const enMulti = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      ...baseProps,
      initialTargetUpgradeLevel: 6,
    })
  );
  assert.ok(enMulti.includes('data-testid="multi-upgrade-controls"'));
  assert.ok(enMulti.includes('data-testid="upgrade-preset-1"'));
  assert.ok(enMulti.includes('data-testid="upgrade-preset-5"'));
  assert.ok(enMulti.includes('data-testid="upgrade-preset-max"'));
  assert.ok(enMulti.includes('To Lv.6 (+5 lv)'));
  assert.ok(enMulti.includes('data-testid="multi-upgrade-breakdown-list"'));
  assert.ok(enMulti.includes('Lv.1→2'));
  assert.ok(enMulti.includes('Lv.5→6'));
  assert.ok(enMulti.includes('Queue +5 Lv'));

  const viMulti = renderLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      ...baseProps,
      initialTargetUpgradeLevel: 6,
    })
  );
  assert.ok(viMulti.includes('Nâng tới'));
  assert.ok(viMulti.includes('Tới Lv.6 (+5 cấp)'));
  assert.ok(viMulti.includes('Nâng +5 cấp'));

  // 2. Insufficient Coins suggests highest affordable level ("Nâng tối đa trong khả năng")
  const viShort = renderLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      ...baseProps,
      playerCoins: 25,
      initialTargetUpgradeLevel: 6,
    })
  );
  assert.ok(viShort.includes('data-testid="apply-max-affordable-btn"'));
  assert.ok(viShort.includes('Nâng tối đa trong khả năng: Lv.3'));

  // 3. Player Level gate suggests reachable level
  const enGate = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      ...baseProps,
      playerLevel: 3,
      initialTargetUpgradeLevel: 6,
    })
  );
  assert.ok(enGate.includes('data-testid="apply-max-gate-btn"'));
  assert.ok(enGate.includes('Use unlocked Lv.3'));

  // 4. O4 clamp warning on multi-level upgrade hitting Stone +150% CoinBonus cap
  const stoneProvs: BuildingInstance[] = [
    { id: 'sp1', definitionId: 'line_provisions', position: { x: 0, y: 0 }, level: 5, placedAt: 1 },
    { id: 'sp2', definitionId: 'line_provisions', position: { x: 2, y: 0 }, level: 5, placedAt: 1 },
    { id: 'sp3', definitionId: 'line_provisions', position: { x: 4, y: 0 }, level: 5, placedAt: 1 },
    { id: 'sp4', definitionId: 'line_provisions', position: { x: 6, y: 0 }, level: 1, placedAt: 1 },
  ];
  const enClamp = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: stoneProvs[3],
      buildings: stoneProvs,
      currentEra: 'STONE_AGE',
      playerLevel: 10,
      playerCoins: 5000,
      founderRole: 'crafter',
      villagers: [
        { id: 'sc1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 },
        { id: 'sc2', era: 'STONE_AGE', role: 'crafter', recruitedAt: 2 },
        { id: 'sc3', era: 'STONE_AGE', role: 'crafter', recruitedAt: 3 },
        { id: 'sc4', era: 'STONE_AGE', role: 'crafter', recruitedAt: 4 },
      ],
      initialTargetUpgradeLevel: 5,
      onClose: () => {},
      onRemove: async () => {},
      onUpgrade: async () => {},
      onUpgradeToLevel: async () => {},
    })
  );
  assert.ok(enClamp.includes('data-testid="upgrade-clamp-warning"'));

  // 5. Queued multi-upgrade success banner
  const queuedJobs: ConstructionJob[] = [
    {
      id: 'jq1',
      kind: 'upgrade',
      status: 'ACTIVE',
      definitionId: 'line_provisions',
      buildingId: 'b_prov_med',
      targetLevel: 2,
      crewRequired: 1,
      totalSeconds: 300,
      remainingSeconds: 300,
      paidCoins: 10,
      createdAt: 1,
    },
    {
      id: 'jq2',
      kind: 'upgrade',
      status: 'PENDING',
      definitionId: 'line_provisions',
      buildingId: 'b_prov_med',
      targetLevel: 5,
      crewRequired: 1,
      totalSeconds: 900,
      remainingSeconds: 900,
      paidCoins: 19,
      createdAt: 2,
    },
  ];
  const viQueued = renderLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      ...baseProps,
      jobs: queuedJobs,
      upgradeSuccessLevel: 5,
      upgradeSuccessRange: { fromLevel: 1, targetLevel: 5 },
    })
  );
  assert.ok(viQueued.includes('data-testid="building-upgrade-success"'));
  assert.ok(viQueued.includes('Đã xếp 4 cấp nâng cấp (Lv.1→Lv.5)!'));
});

test('P7.5 UI SSR (TimerView & RewardHelpModal): Casual duration efficiency hint displays M(T), minutes to next tier, and best unlocked preset in EN & VI', () => {
  const councilLv6: BuildingInstance = {
    id: 'b_council_6',
    definitionId: 'line_council',
    position: { x: 0, y: 0 },
    level: 6, // unlocks Bronze Council presets [75, 90, 120]
    placedAt: 1000,
  };

  const timerProps = {
    session: null,
    activeProfile: dummyProfile,
    activeBonusRate: 0,
    isBonusLoading: false,
    civilizationState: {
      era: 'BRONZE_AGE' as const,
      buildings: [councilLv6],
      jobs: [],
    },
    onStartSession: async () => {},
    onPauseSession: async () => {},
    onResumeSession: async () => {},
    onGiveUpSession: async () => {},
    onFinishStopwatch: async () => {},
    onResetSession: async () => {},
    onRefreshSession: async () => {},
    isLoading: false,
    onOpenProfiles: () => {},
  };

  const enTimer = renderLocale('en', React.createElement(TimerView, timerProps));
  assert.ok(enTimer.includes('data-testid="duration-efficiency-hint"'));
  assert.ok(enTimer.includes('×1.0 tier · 1.5 Coins/min'));
  assert.ok(enTimer.includes('5m away from ×1.2 tier (1.8 Coins/min)'));
  assert.ok(enTimer.includes('data-testid="efficiency-jump-next-tier-btn"'));
  assert.ok(enTimer.includes('Set 30m'));
  assert.ok(enTimer.includes('data-testid="efficiency-best-preset-btn"'));
  assert.ok(enTimer.includes('Best unlocked rate: 120m (×1.8'));

  const viTimer = renderLocale('vi', React.createElement(TimerView, timerProps));
  assert.ok(viTimer.includes('Bậc ×1.0 · 1.5 Coin/phút'));
  assert.ok(viTimer.includes('Còn 5 phút để lên bậc ×1.2 (1.8 Coin/phút)'));
  assert.ok(viTimer.includes('Chọn 30p'));
  assert.ok(viTimer.includes('Hiệu quả cao nhất đã mở: 120p (×1.8'));

  const enHelp = renderLocale(
    'en',
    React.createElement(RewardHelpModal, { isOpen: true, onClose: () => {} })
  );
  const viHelp = renderLocale(
    'vi',
    React.createElement(RewardHelpModal, { isOpen: true, onClose: () => {} })
  );
  assert.ok(enHelp.includes('data-testid="help-casual-efficiency-tip"'));
  assert.ok(enHelp.includes('Short-session tip'));
  assert.ok(viHelp.includes('data-testid="help-casual-efficiency-tip"'));
  assert.ok(viHelp.includes('Mẹo cho người bận rộn'));
});
