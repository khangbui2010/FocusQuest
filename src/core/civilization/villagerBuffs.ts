/**
 * Pure Villager Role Buff Engine for Focus Quest Civilization.
 * Milestone Villager V5.2 + 5C-2c-2:
 * - Stone Age:
 *   - Crafter: +5% additive CoinBonus per villager (cap +40% at 8). Focus Coins only.
 *   - Woodworker: -5% land expansion Coin cost per villager (cap -40% at 8). Level gate unchanged.
 *   - Elder: -6% building upgrade Coin cost per villager (cap -30% at 5). Upgrades only.
 *   - Complete Tribe Synergy: >= 1 elder, >= 1 crafter, >= 1 woodworker -> flat +10% CoinBonus.
 * - Bronze Age (5C-2c-2):
 *   - Smith: -5% PLACE_BUILDING Coin cost per villager (cap -20% at 4). Placements only.
 *   - Merchant: +5% additive CoinBonus per villager (cap +20% at 4). Focus Coins only.
 *   - Mason: -5% Focus construction time on 'place' & 'upgrade' jobs (cap -20% at 4, floor >= 60s; expand unchanged).
 *   - Bronze Guild Synergy: >= 1 smith, >= 1 merchant, >= 1 mason -> flat +10% CoinBonus.
 * - Strictly pure, deterministic, non-mutating, defensive against malformed inputs.
 */

import { CoinBonus } from '../../types/economy.ts';
import {
  VillagerRole,
  isBronzeVillagerRole,
  isIronVillagerRole,
  isVillagerRole,
} from '../../ui/components/civilization/spriteRegistry.ts';
import {
  BRONZE_VILLAGER_GUILD_COIN_BONUS,
  BRONZE_VILLAGER_MASON_MIN_DURATION_SECONDS,
  BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP,
  BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE,
  BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP,
  BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE,
  BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP,
  BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE,
  IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP,
  IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_RATE,
  IRON_VILLAGER_BROKER_COIN_BONUS_CAP,
  IRON_VILLAGER_BROKER_COIN_BONUS_RATE,
  IRON_VILLAGER_GUILD_COIN_BONUS,
  IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP,
  IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_RATE,
  VILLAGER_COMPLETE_TRIBE_COIN_BONUS,
  VILLAGER_CRAFTER_COIN_BONUS_CAP,
  VILLAGER_CRAFTER_COIN_BONUS_RATE,
  VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP,
  VILLAGER_ELDER_UPGRADE_DISCOUNT_RATE,
  VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP,
  VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_RATE,
} from './constants.ts';
import { BronzeVillager, IronVillager, Villager } from './villager.ts';

export interface VillagerRoleCounts {
  readonly elder: number;
  readonly crafter: number;
  readonly woodworker: number;
  readonly total: number;
}

export interface BronzeVillagerRoleCounts {
  readonly smith: number;
  readonly merchant: number;
  readonly mason: number;
  readonly total: number;
}

export interface IronVillagerRoleCounts {
  readonly metallurgist: number;
  readonly broker: number;
  readonly architect: number;
  readonly total: number;
}

export interface VillagerBuffSummary {
  readonly counts: VillagerRoleCounts;
  readonly bronzeCounts: BronzeVillagerRoleCounts;
  readonly ironCounts: IronVillagerRoleCounts;
  readonly crafterCoinBonus: number;
  readonly crafterAtCap: boolean;
  readonly tribeCoinBonus: number;
  readonly hasCompleteTribe: boolean;
  readonly merchantCoinBonus: number;
  readonly merchantAtCap: boolean;
  readonly bronzeGuildCoinBonus: number;
  readonly hasBronzeGuild: boolean;
  readonly brokerCoinBonus: number;
  readonly brokerAtCap: boolean;
  readonly ironGuildCoinBonus: number;
  readonly hasIronGuild: boolean;
  readonly totalCoinBonus: number;
  readonly expansionDiscountRate: number;
  readonly expansionAtCap: boolean;
  readonly upgradeDiscountRate: number;
  readonly upgradeAtCap: boolean;
  readonly placeDiscountRate: number;
  readonly placeAtCap: boolean;
  readonly constructionTimeDiscountRate: number;
  readonly constructionTimeAtCap: boolean;
  readonly recruitDiscountRate: number;
  readonly recruitAtCap: boolean;
  readonly expandTimeDiscountRate: number;
  readonly expandTimeAtCap: boolean;
}

function roundRate(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Counts valid Stone Age villagers by role without mutating or throwing on malformed inputs.
 * Optional `founderRole` contributes +1 to that role (permanent Founder villager).
 */
export function getVillagerRoleCounts(
  villagers: readonly Villager[] | null | undefined,
  founderRole?: VillagerRole | null,
  founderRetired?: boolean | null
): VillagerRoleCounts {
  let elder = 0;
  let crafter = 0;
  let woodworker = 0;

  if (!founderRetired && founderRole && isVillagerRole(founderRole)) {
    if (founderRole === 'elder') {
      elder += 1;
    } else if (founderRole === 'crafter') {
      crafter += 1;
    } else if (founderRole === 'woodworker') {
      woodworker += 1;
    }
  }

  if (Array.isArray(villagers)) {
    for (const v of villagers) {
      if (!v || typeof v !== 'object') {
        continue;
      }
      if (!isVillagerRole(v.role)) {
        continue;
      }
      if (v.role === 'elder') {
        elder += 1;
      } else if (v.role === 'crafter') {
        crafter += 1;
      } else if (v.role === 'woodworker') {
        woodworker += 1;
      }
    }
  }

  return {
    elder,
    crafter,
    woodworker,
    total: elder + crafter + woodworker,
  };
}

/**
 * Counts valid Bronze Age villagers by role without mutating or throwing on malformed inputs.
 */
export function getBronzeVillagerRoleCounts(
  bronzeVillagers: readonly BronzeVillager[] | null | undefined
): BronzeVillagerRoleCounts {
  let smith = 0;
  let merchant = 0;
  let mason = 0;

  if (Array.isArray(bronzeVillagers)) {
    for (const v of bronzeVillagers) {
      if (!v || typeof v !== 'object') {
        continue;
      }
      if (!isBronzeVillagerRole(v.role)) {
        continue;
      }
      if (v.role === 'smith') {
        smith += 1;
      } else if (v.role === 'merchant') {
        merchant += 1;
      } else if (v.role === 'mason') {
        mason += 1;
      }
    }
  }

  return {
    smith,
    merchant,
    mason,
    total: smith + merchant + mason,
  };
}

/**
 * Counts valid Iron Age villagers by role without mutating or throwing on malformed inputs.
 */
export function getIronVillagerRoleCounts(
  ironVillagers: readonly IronVillager[] | null | undefined
): IronVillagerRoleCounts {
  let metallurgist = 0;
  let broker = 0;
  let architect = 0;

  if (Array.isArray(ironVillagers)) {
    for (const v of ironVillagers) {
      if (!v || typeof v !== 'object') {
        continue;
      }
      if (!isIronVillagerRole(v.role)) {
        continue;
      }
      if (v.role === 'metallurgist') {
        metallurgist += 1;
      } else if (v.role === 'broker') {
        broker += 1;
      } else if (v.role === 'architect') {
        architect += 1;
      }
    }
  }

  return {
    metallurgist,
    broker,
    architect,
    total: metallurgist + broker + architect,
  };
}

/**
 * Checks whether the village has at least 1 elder, 1 crafter, and 1 woodworker.
 */
export function hasCompleteTribeSynergy(
  villagers: readonly Villager[] | null | undefined,
  founderRole?: VillagerRole | null,
  founderRetired?: boolean | null
): boolean {
  const counts = getVillagerRoleCounts(villagers, founderRole, founderRetired);
  return counts.elder >= 1 && counts.crafter >= 1 && counts.woodworker >= 1;
}

/**
 * Checks whether the village has at least 1 smith, 1 merchant, and 1 mason.
 */
export function hasBronzeGuildSynergy(
  bronzeVillagers: readonly BronzeVillager[] | null | undefined
): boolean {
  const bronzeCounts = getBronzeVillagerRoleCounts(bronzeVillagers);
  return bronzeCounts.smith >= 1 && bronzeCounts.merchant >= 1 && bronzeCounts.mason >= 1;
}

/**
 * Checks whether the village has at least 1 metallurgist, 1 broker, and 1 architect.
 */
export function hasIronGuildSynergy(
  ironVillagers: readonly IronVillager[] | null | undefined
): boolean {
  const ironCounts = getIronVillagerRoleCounts(ironVillagers);
  return ironCounts.metallurgist >= 1 && ironCounts.broker >= 1 && ironCounts.architect >= 1;
}

/**
 * Computes the complete, capped villager buff summary from Stone villagers (+ optional Founder),
 * Bronze Age villagers, and Iron Age villagers.
 */
export function getVillagerBuffSummary(
  villagers: readonly Villager[] | null | undefined,
  founderRole?: VillagerRole | null,
  bronzeVillagers?: readonly BronzeVillager[] | null,
  ironVillagers?: readonly IronVillager[] | null,
  founderRetired?: boolean | null
): VillagerBuffSummary {
  const counts = getVillagerRoleCounts(villagers, founderRole, founderRetired);
  const bronzeCounts = getBronzeVillagerRoleCounts(bronzeVillagers);
  const ironCounts = getIronVillagerRoleCounts(ironVillagers);

  const crafterCoinBonus = Math.min(
    VILLAGER_CRAFTER_COIN_BONUS_CAP,
    roundRate(counts.crafter * VILLAGER_CRAFTER_COIN_BONUS_RATE)
  );
  const hasCompleteTribe = counts.elder >= 1 && counts.crafter >= 1 && counts.woodworker >= 1;
  const tribeCoinBonus = hasCompleteTribe ? VILLAGER_COMPLETE_TRIBE_COIN_BONUS : 0;

  const merchantCoinBonus = Math.min(
    BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP,
    roundRate(bronzeCounts.merchant * BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE)
  );
  const hasBronzeGuild =
    bronzeCounts.smith >= 1 && bronzeCounts.merchant >= 1 && bronzeCounts.mason >= 1;
  const bronzeGuildCoinBonus = hasBronzeGuild ? BRONZE_VILLAGER_GUILD_COIN_BONUS : 0;

  const brokerCoinBonus = Math.min(
    IRON_VILLAGER_BROKER_COIN_BONUS_CAP,
    roundRate(ironCounts.broker * IRON_VILLAGER_BROKER_COIN_BONUS_RATE)
  );
  const hasIronGuild =
    ironCounts.metallurgist >= 1 && ironCounts.broker >= 1 && ironCounts.architect >= 1;
  const ironGuildCoinBonus = hasIronGuild ? IRON_VILLAGER_GUILD_COIN_BONUS : 0;

  const totalCoinBonus = roundRate(
    crafterCoinBonus +
      tribeCoinBonus +
      merchantCoinBonus +
      bronzeGuildCoinBonus +
      brokerCoinBonus +
      ironGuildCoinBonus
  );

  const expansionDiscountRate = Math.min(
    VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP,
    roundRate(counts.woodworker * VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_RATE)
  );
  const upgradeDiscountRate = Math.min(
    VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP,
    roundRate(counts.elder * VILLAGER_ELDER_UPGRADE_DISCOUNT_RATE)
  );
  const placeDiscountRate = Math.min(
    BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP,
    roundRate(bronzeCounts.smith * BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE)
  );
  const constructionTimeDiscountRate = Math.min(
    BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP,
    roundRate(bronzeCounts.mason * BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE)
  );
  const recruitDiscountRate = Math.min(
    IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP,
    roundRate(ironCounts.metallurgist * IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_RATE)
  );
  const expandTimeDiscountRate = Math.min(
    IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP,
    roundRate(ironCounts.architect * IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_RATE)
  );

  return {
    counts,
    bronzeCounts,
    ironCounts,
    crafterCoinBonus,
    crafterAtCap: crafterCoinBonus >= VILLAGER_CRAFTER_COIN_BONUS_CAP,
    tribeCoinBonus,
    hasCompleteTribe,
    merchantCoinBonus,
    merchantAtCap: merchantCoinBonus >= BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP,
    bronzeGuildCoinBonus,
    hasBronzeGuild,
    brokerCoinBonus,
    brokerAtCap: brokerCoinBonus >= IRON_VILLAGER_BROKER_COIN_BONUS_CAP,
    ironGuildCoinBonus,
    hasIronGuild,
    totalCoinBonus,
    expansionDiscountRate,
    expansionAtCap: expansionDiscountRate >= VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP,
    upgradeDiscountRate,
    upgradeAtCap: upgradeDiscountRate >= VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP,
    placeDiscountRate,
    placeAtCap: placeDiscountRate >= BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP,
    constructionTimeDiscountRate,
    constructionTimeAtCap:
      constructionTimeDiscountRate >= BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP,
    recruitDiscountRate,
    recruitAtCap: recruitDiscountRate >= IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP,
    expandTimeDiscountRate,
    expandTimeAtCap: expandTimeDiscountRate >= IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP,
  };
}

/**
 * Extracts additive CoinBonus descriptors from Stone + Bronze + Iron villagers
 * (crafters + complete tribe + merchants + bronze guild + brokers + iron guild).
 * Applied strictly to Coins on valid completed Focus sessions via RewardEngine / aggregateCoinBonus.
 */
export function extractVillagerCoinBonuses(
  villagers: readonly Villager[] | null | undefined,
  founderRole?: VillagerRole | null,
  bronzeVillagers?: readonly BronzeVillager[] | null,
  ironVillagers?: readonly IronVillager[] | null,
  founderRetired?: boolean | null
): readonly CoinBonus[] {
  const summary = getVillagerBuffSummary(
    villagers,
    founderRole,
    bronzeVillagers,
    ironVillagers,
    founderRetired
  );
  const bonuses: CoinBonus[] = [];

  if (summary.crafterCoinBonus > 0) {
    bonuses.push({
      id: 'villager:crafter',
      source: 'OTHER',
      rate: summary.crafterCoinBonus,
    });
  }

  if (summary.tribeCoinBonus > 0) {
    bonuses.push({
      id: 'villager:tribe',
      source: 'OTHER',
      rate: summary.tribeCoinBonus,
    });
  }

  if (summary.merchantCoinBonus > 0) {
    bonuses.push({
      id: 'villager:merchant',
      source: 'OTHER',
      rate: summary.merchantCoinBonus,
    });
  }

  if (summary.bronzeGuildCoinBonus > 0) {
    bonuses.push({
      id: 'villager:bronzeGuild',
      source: 'OTHER',
      rate: summary.bronzeGuildCoinBonus,
    });
  }

  if (summary.brokerCoinBonus > 0) {
    bonuses.push({
      id: 'villager:broker',
      source: 'OTHER',
      rate: summary.brokerCoinBonus,
    });
  }

  if (summary.ironGuildCoinBonus > 0) {
    bonuses.push({
      id: 'villager:ironGuild',
      source: 'OTHER',
      rate: summary.ironGuildCoinBonus,
    });
  }

  return bonuses;
}

/**
 * Applies a Coin discount rate in [0, 1] to a positive base cost.
 * Formula: Math.max(1, Math.round(baseCost * (1 - clampedRate))).
 * Returns 0 if baseCost is not a positive finite number.
 */
export function applyCostDiscount(baseCost: number, discountRate: number): number {
  if (typeof baseCost !== 'number' || !Number.isFinite(baseCost) || baseCost <= 0) {
    return 0;
  }
  const safeRate =
    typeof discountRate === 'number' && Number.isFinite(discountRate)
      ? Math.min(1, Math.max(0, discountRate))
      : 0;

  return Math.max(1, Math.round(baseCost * (1 - safeRate)));
}

/**
 * Applies a Mason construction duration discount rate in [0, 1] to a positive Focus duration (in seconds).
 * Preserves 0s (e.g. Campfire instant place) and enforces `minSeconds` floor (default 60s, or `baseSeconds` if already < minSeconds).
 */
export function applyDurationDiscount(
  baseSeconds: number,
  discountRate: number,
  minSeconds = BRONZE_VILLAGER_MASON_MIN_DURATION_SECONDS
): number {
  if (typeof baseSeconds !== 'number' || !Number.isFinite(baseSeconds) || baseSeconds <= 0) {
    return 0;
  }
  const safeBase = Math.round(baseSeconds);
  const safeRate =
    typeof discountRate === 'number' && Number.isFinite(discountRate)
      ? Math.min(1, Math.max(0, discountRate))
      : 0;
  const effectiveFloor =
    typeof minSeconds === 'number' && Number.isFinite(minSeconds) && minSeconds > 0
      ? Math.min(safeBase, Math.round(minSeconds))
      : 1;
  return Math.max(effectiveFloor, Math.round(safeBase * (1 - safeRate)));
}
