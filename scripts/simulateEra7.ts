/**
 * P-Era7-1: Industrial Era (Era 7) economy & pacing diagnostic script.
 *
 * Imports real `src/core/` definitions directly to summarize and compare
 * Medieval (Era 5), Renaissance (Era 6), and Industrial (Era 7) progression:
 * - Total band upgrade Coin cost across all lines unlocked in each Era
 * - New line placement + max-band upgrade cost (including line_rail_depot & line_conservatory)
 * - Villager pool capacity, max-role recruitment cost, and Guild synergy bonus
 * - Era advance fee, focus gate, CoinBonus cap headroom, and estimated completion days @ 2h/day
 * - Numeric safety checks (finite, positive, <= Number.MAX_SAFE_INTEGER, step ratio)
 *
 * Run: `npx tsx scripts/simulateEra7.ts`
 */

import {
  UNIFIED_BUILDING_LINES,
  calculateUpgradeCost,
  getLineEffectRateAtLevel,
} from '../src/core/civilization/buildingCatalog.ts';
import {
  ERA_ADVANCE_FEE_DATA,
  getEraCoinBonusCap,
} from '../src/core/civilization/eraRules.ts';
import {
  ERA_BAND_WIDTHS,
  ERA_O4_LANE_CAPS,
  INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS,
  MEDIEVAL_VILLAGER_GUILD_COIN_BONUS,
  RENAISSANCE_VILLAGER_GUILD_COIN_BONUS,
} from '../src/core/civilization/constants.ts';
import {
  VILLAGER_ERA_REGISTRY,
  getVillagerRecruitCostForEra,
} from '../src/core/civilization/villager.ts';
import { getUpgradeJobSpec } from '../src/core/civilization/jobs.ts';
import { RewardEngine } from '../src/core/reward/rewardEngine.ts';
import type { CivilizationEra } from '../src/core/civilization/buildingTypes.ts';

type FocusEra = 'MEDIEVAL' | 'RENAISSANCE' | 'INDUSTRIAL';
const ERAS: readonly FocusEra[] = ['MEDIEVAL', 'RENAISSANCE', 'INDUSTRIAL'] as const;

const GUILD_BONUS_BY_ERA: Record<FocusEra, number> = {
  MEDIEVAL: MEDIEVAL_VILLAGER_GUILD_COIN_BONUS,
  RENAISSANCE: RENAISSANCE_VILLAGER_GUILD_COIN_BONUS,
  INDUSTRIAL: INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS,
};

interface EraSummary {
  era: FocusEra;
  bandWidth: number;
  lineCount: number;
  newLines: string[];
  bandUpgradeCoinsGross: number;
  newLinesPlaceCoinsGross: number;
  villagerSlots: number;
  villagerFullRecruitCoinsGross: number;
  guildBonusPct: number;
  coinBonusCapPct: number;
  maxRawCoinBonusPct: number;
  eraAdvanceFeeIn: number;
  eraAdvanceMinFocusIn: number;
  eraAdvanceFeeOut: number;
  eraAdvanceMinFocusOut: number;
  maxStepRatio: number;
  maxUpgradeJobMinutes: number;
  estimatedCoinsPerDayAt2hMidEra: number;
  estimatedNetCoinsNeeded: number;
  estimatedDaysAt2h: number;
}

function summarizeEra(era: FocusEra): EraSummary {
  const bandWidth = ERA_BAND_WIDTHS[era];
  const prevEra: CivilizationEra =
    era === 'MEDIEVAL' ? 'CLASSICAL' : era === 'RENAISSANCE' ? 'MEDIEVAL' : 'RENAISSANCE';
  const advanceIn = ERA_ADVANCE_FEE_DATA[prevEra]!;
  const advanceOut = ERA_ADVANCE_FEE_DATA[era]!;

  let lineCount = 0;
  const newLines: string[] = [];
  let bandUpgradeCoinsGross = 0;
  let newLinesPlaceCoinsGross = 0;
  let maxRawCoinBonus = 0;
  let maxStepRatio = 1;
  let maxUpgradeJobMinutes = 0;

  for (const def of UNIFIED_BUILDING_LINES) {
    const limit = def.buildLimitByEra?.[era] ?? 0;
    const maxLv = def.maxLevelByEra?.[era] ?? 0;
    if (limit <= 0 || maxLv <= 0) continue;
    lineCount += 1;

    const prevMaxLv = def.maxLevelByEra?.[prevEra] ?? 0;
    const isNew = prevMaxLv === 0;
    if (isNew) {
      newLines.push(def.id);
      newLinesPlaceCoinsGross += def.baseCost * limit;
    }

    const startLv = isNew ? 1 : prevMaxLv;
    let prevStepCost = 0;
    for (let lv = startLv; lv < maxLv; lv += 1) {
      const stepCost = calculateUpgradeCost(def, lv);
      if (!Number.isFinite(stepCost) || stepCost <= 0 || stepCost > Number.MAX_SAFE_INTEGER) {
        throw new Error(`Unsafe upgrade cost for ${def.id} Lv.${lv}: ${stepCost}`);
      }
      bandUpgradeCoinsGross += stepCost * limit;
      if (prevStepCost > 0) {
        maxStepRatio = Math.max(maxStepRatio, stepCost / prevStepCost);
      }
      prevStepCost = stepCost;

      const job = getUpgradeJobSpec(lv, def);
      maxUpgradeJobMinutes = Math.max(maxUpgradeJobMinutes, Math.round(job.durationSeconds / 60));
    }

    const coinEffect = def.lineEffects?.find((e) => e.lane === 'COIN_BONUS');
    if (coinEffect) {
      let lineCumulative = 0;
      for (let lv = 1; lv <= maxLv; lv += 1) {
        lineCumulative += getLineEffectRateAtLevel(coinEffect, lv);
      }
      maxRawCoinBonus += lineCumulative * limit;
    }
  }

  const vSpec = VILLAGER_ERA_REGISTRY[era]!;
  const villagerSlots = vSpec.slotsPerLevelSchedule
    ? vSpec.slotsPerLevelSchedule.reduce((acc, n) => acc + n, 0)
    : 0;
  let villagerFullRecruitCoinsGross = 0;
  for (let i = 0; i < villagerSlots; i += 1) {
    villagerFullRecruitCoinsGross += getVillagerRecruitCostForEra(era, i);
  }

  const guildBonus = GUILD_BONUS_BY_ERA[era];
  const coinBonusCap = getEraCoinBonusCap(era);
  // Rough 2h/d estimate using RewardEngine base Coins for 2x 60m sessions at mid-band CoinBonus (~80% of cap)
  const effectiveBonus = Math.min(coinBonusCap, (maxRawCoinBonus + guildBonus) * 0.8);
  const rewardEngine = new RewardEngine();
  const rewardPer60m = rewardEngine.calculateReward({
    mode: 'COUNTDOWN',
    status: 'COMPLETED',
    targetMinutes: 60,
    actualFocusMinutes: 60,
    coinBonuses: [
      { id: 'sim:mid-era', source: 'BUILDING', rate: effectiveBonus },
    ],
  }).coinsEarned;
  // Daily 2x60m sessions + modest quest/streak allowance (~22% overhead)
  const estimatedCoinsPerDayAt2hMidEra = Math.round(rewardPer60m * 2 * 1.22);

  // Typical player discount across mid-era (upgrade/build/recruit blended ~38%–48%)
  const blendedDiscount =
    era === 'MEDIEVAL' ? 0.36 : era === 'RENAISSANCE' ? 0.42 : 0.47;
  const totalGrossBand =
    bandUpgradeCoinsGross + newLinesPlaceCoinsGross + villagerFullRecruitCoinsGross;
  const estimatedNetCoinsNeeded = Math.round(
    totalGrossBand * (1 - blendedDiscount) + advanceOut.feeCoins
  );
  const estimatedDaysAt2h = Number(
    (estimatedNetCoinsNeeded / Math.max(1, estimatedCoinsPerDayAt2hMidEra)).toFixed(1)
  );

  return {
    era,
    bandWidth,
    lineCount,
    newLines,
    bandUpgradeCoinsGross,
    newLinesPlaceCoinsGross,
    villagerSlots,
    villagerFullRecruitCoinsGross,
    guildBonusPct: Math.round(guildBonus * 100),
    coinBonusCapPct: Math.round(coinBonusCap * 100),
    maxRawCoinBonusPct: Math.round(maxRawCoinBonus * 100),
    eraAdvanceFeeIn: advanceIn.feeCoins,
    eraAdvanceMinFocusIn: advanceIn.minTotalFocusMinutes,
    eraAdvanceFeeOut: advanceOut.feeCoins,
    eraAdvanceMinFocusOut: advanceOut.minTotalFocusMinutes,
    maxStepRatio: Number(maxStepRatio.toFixed(3)),
    maxUpgradeJobMinutes,
    estimatedCoinsPerDayAt2hMidEra,
    estimatedNetCoinsNeeded,
    estimatedDaysAt2h,
  };
}

function main(): void {
  const summaries = ERAS.map(summarizeEra);
  console.log('=== FocusQuest Era 5 / Era 6 / Era 7 Economy Comparison ===');
  console.log(
    [
      'Era'.padEnd(12),
      'Width'.padStart(5),
      'Lines'.padStart(5),
      'UpgrGross'.padStart(10),
      'NewPlace'.padStart(9),
      'VillSlots'.padStart(9),
      'VillCost'.padStart(9),
      'CoinCap'.padStart(8),
      'RawCoin'.padStart(8),
      'FeeOut'.padStart(8),
      'MaxJobM'.padStart(8),
      'EstDays@2h'.padStart(10),
    ].join(' | ')
  );
  console.log('-'.repeat(132));
  for (const s of summaries) {
    console.log(
      [
        s.era.padEnd(12),
        String(s.bandWidth).padStart(5),
        String(s.lineCount).padStart(5),
        s.bandUpgradeCoinsGross.toLocaleString('en-US').padStart(10),
        s.newLinesPlaceCoinsGross.toLocaleString('en-US').padStart(9),
        String(s.villagerSlots).padStart(9),
        s.villagerFullRecruitCoinsGross.toLocaleString('en-US').padStart(9),
        `+${s.coinBonusCapPct}%`.padStart(8),
        `+${s.maxRawCoinBonusPct}%`.padStart(8),
        s.eraAdvanceFeeOut.toLocaleString('en-US').padStart(8),
        `${s.maxUpgradeJobMinutes}m`.padStart(8),
        `${s.estimatedDaysAt2h}d`.padStart(10),
      ].join(' | ')
    );
  }

  const ind = summaries.find((s) => s.era === 'INDUSTRIAL')!;
  console.log('\nIndustrial O4 lane caps:', ERA_O4_LANE_CAPS.INDUSTRIAL);
  console.log('Industrial new lines:', ind.newLines.join(', '));
  console.log(
    `Industrial advance in: ${ind.eraAdvanceFeeIn.toLocaleString('en-US')}C / ${ind.eraAdvanceMinFocusIn}m | out (to Electric): ${ind.eraAdvanceFeeOut.toLocaleString('en-US')}C / ${ind.eraAdvanceMinFocusOut}m`
  );
  console.log(`Industrial max single-level step ratio: ${ind.maxStepRatio}x`);
  console.log(
    `Industrial est. Coins/day @ 2h (mid-era): ${ind.estimatedCoinsPerDayAt2hMidEra.toLocaleString('en-US')}C | net needed: ${ind.estimatedNetCoinsNeeded.toLocaleString('en-US')}C | est days: ${ind.estimatedDaysAt2h}d`
  );

  // Also print Industrial-specific new line comparison
  console.log('\n--- Era 7 New Lines Breakdown ---');
  for (const id of ['line_rail_depot', 'line_conservatory']) {
    const def = UNIFIED_BUILDING_LINES.find((d) => d.id === id)!;
    let sum = 0;
    for (let lv = 1; lv < def.maxLevel; lv += 1) {
      sum += calculateUpgradeCost(def, lv);
    }
    const lanes = (def.lineEffects ?? [])
      .map((e) => `${e.lane}=${(getLineEffectRateAtLevel(e, def.maxLevel) * 100).toFixed(1)}%`)
      .join(', ');
    console.log(
      `${id}: ${def.footprint.width}x${def.footprint.height}, lim=${def.buildLimitByEra?.INDUSTRIAL}, maxLv=${def.maxLevel}, base=${def.baseCost}, mult=${def.upgradeCostMultiplier}, sum(Lv1->${def.maxLevel})=${sum.toLocaleString('en-US')}C | maxEffects: ${lanes}`
    );
  }
}

main();
