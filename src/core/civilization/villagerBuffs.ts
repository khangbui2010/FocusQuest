/**
 * Pure Villager Role Buff Engine for Focus Quest Civilization.
 * Milestone ERA-5b: Operates on unified `villagers[]` array (each carrying `era` or inferred via role)
 * plus optional Stone Founder, preserving 100% of Stone / Bronze / Iron buffs & synergies.
 */

import { CoinBonus } from '../../types/economy.ts';
import {
  VillagerRole,
  isBronzeVillagerRole,
  isClassicalVillagerRole,
  isIronVillagerRole,
  isMedievalVillagerRole,
  isRenaissanceVillagerRole,
  isIndustrialVillagerRole,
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
  CLASSICAL_VILLAGER_GUILD_COIN_BONUS,
  CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_CAP,
  CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_RATE,
  CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_CAP,
  CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_RATE,
  CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_CAP,
  CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_RATE,
  IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP,
  IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_RATE,
  IRON_VILLAGER_BROKER_COIN_BONUS_CAP,
  IRON_VILLAGER_BROKER_COIN_BONUS_RATE,
  IRON_VILLAGER_GUILD_COIN_BONUS,
  IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP,
  IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_RATE,
  MEDIEVAL_VILLAGER_GUILD_COIN_BONUS,
  MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_CAP,
  MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_RATE,
  MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_CAP,
  MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_RATE,
  MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_CAP,
  MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_RATE,
  RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_CAP,
  RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_RATE,
  RENAISSANCE_VILLAGER_GUILD_COIN_BONUS,
  RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_CAP,
  RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_RATE,
  RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_CAP,
  RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_RATE,
  INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_CAP,
  INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_RATE,
  INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_CAP,
  INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_RATE,
  INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS,
  INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_CAP,
  INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_RATE,
  VILLAGER_COMPLETE_TRIBE_COIN_BONUS,
  VILLAGER_CRAFTER_COIN_BONUS_CAP,
  VILLAGER_CRAFTER_COIN_BONUS_RATE,
  VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP,
  VILLAGER_ELDER_UPGRADE_DISCOUNT_RATE,
  VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP,
  VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_RATE,
} from './constants.ts';
import {
  VillagerLifecycleTimestamps,
  VillagerLike,
  resolveVillagerEra,
} from './villager.ts';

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

export interface ClassicalVillagerRoleCounts {
  readonly philosopher: number;
  readonly orator: number;
  readonly legion_engineer: number;
  readonly total: number;
}

export interface ClassicalVillagerBuffSummary {
  readonly classicalCounts: ClassicalVillagerRoleCounts;
  readonly philosopherCoinBonus: number;
  readonly philosopherAtCap: boolean;
  readonly hasClassicalGuild: boolean;
  readonly classicalGuildCoinBonus: number;
  readonly totalCoinBonus: number;
  readonly oratorUpgradeDiscountRate: number;
  readonly oratorAtCap: boolean;
  readonly legionAllJobTimeDiscountRate: number;
  readonly legionAtCap: boolean;
}

export interface MedievalVillagerRoleCounts {
  readonly knight: number;
  readonly scribe: number;
  readonly master_carpenter: number;
  readonly total: number;
}

export interface MedievalVillagerBuffSummary {
  readonly medievalCounts: MedievalVillagerRoleCounts;
  readonly knightCoinBonus: number;
  readonly knightAtCap: boolean;
  readonly hasMedievalGuild: boolean;
  readonly medievalGuildCoinBonus: number;
  readonly totalCoinBonus: number;
  readonly scribeBuildDiscountRate: number;
  readonly scribeAtCap: boolean;
  readonly masterCarpenterUpgradeTimeDiscountRate: number;
  readonly masterCarpenterAtCap: boolean;
}

export interface RenaissanceVillagerRoleCounts {
  readonly banker: number;
  readonly humanist: number;
  readonly inventor: number;
  readonly total: number;
}

export interface RenaissanceVillagerBuffSummary {
  readonly renaissanceCounts: RenaissanceVillagerRoleCounts;
  readonly bankerCoinBonus: number;
  readonly bankerAtCap: boolean;
  readonly hasRenaissanceGuild: boolean;
  readonly renaissanceGuildCoinBonus: number;
  readonly totalCoinBonus: number;
  readonly humanistRecruitDiscountRate: number;
  readonly humanistAtCap: boolean;
  readonly inventorAllJobTimeDiscountRate: number;
  readonly inventorAtCap: boolean;
}

export interface IndustrialVillagerRoleCounts {
  readonly engineer: number;
  readonly foreman: number;
  readonly industrialist: number;
  readonly total: number;
}

export interface IndustrialVillagerBuffSummary {
  readonly industrialCounts: IndustrialVillagerRoleCounts;
  readonly industrialistCoinBonus: number;
  readonly industrialistAtCap: boolean;
  readonly hasIndustrialGuild: boolean;
  readonly industrialGuildCoinBonus: number;
  readonly totalCoinBonus: number;
  readonly foremanRecruitDiscountRate: number;
  readonly foremanAtCap: boolean;
  readonly engineerAllJobTimeDiscountRate: number;
  readonly engineerAtCap: boolean;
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

type VillagerCountInput = Pick<
  VillagerLike,
  'role' | 'era' | 'buffExpiresAtFocusMinutes' | 'retiresAtFocusMinutes'
>;

export function isVillagerBuffActive(
  ts: VillagerLifecycleTimestamps | null | undefined,
  completedFocusMinutes?: number
): boolean {
  if (
    typeof completedFocusMinutes !== 'number' ||
    !Number.isFinite(completedFocusMinutes) ||
    completedFocusMinutes < 0
  ) {
    return true;
  }
  const nowMinutes = Math.floor(completedFocusMinutes);
  if (
    ts &&
    typeof ts.buffExpiresAtFocusMinutes === 'number' &&
    Number.isFinite(ts.buffExpiresAtFocusMinutes)
  ) {
    return nowMinutes < ts.buffExpiresAtFocusMinutes;
  }
  if (
    ts &&
    typeof ts.retiresAtFocusMinutes === 'number' &&
    Number.isFinite(ts.retiresAtFocusMinutes)
  ) {
    return nowMinutes < ts.retiresAtFocusMinutes;
  }
  return true;
}

/**
 * Counts valid Stone Age villagers with active buffs by role from unified `villagers[]` (plus optional Founder).
 */
export function getVillagerRoleCounts(
  villagers: readonly VillagerCountInput[] | null | undefined,
  founderRole?: VillagerRole | null,
  founderRetired?: boolean | null,
  completedFocusMinutes?: number,
  founderLifecycle?: VillagerLifecycleTimestamps | null
): VillagerRoleCounts {
  let elder = 0;
  let crafter = 0;
  let woodworker = 0;

  if (
    !founderRetired &&
    founderRole &&
    isVillagerRole(founderRole) &&
    isVillagerBuffActive(founderLifecycle, completedFocusMinutes)
  ) {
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
      if (!v || typeof v !== 'object') continue;
      if (resolveVillagerEra(v) !== 'STONE_AGE' || !isVillagerRole(v.role)) continue;
      if (!isVillagerBuffActive(v, completedFocusMinutes)) continue;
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
 * Counts valid Bronze Age villagers with active buffs by role from unified `villagers[]`.
 */
export function getBronzeVillagerRoleCounts(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): BronzeVillagerRoleCounts {
  let smith = 0;
  let merchant = 0;
  let mason = 0;

  if (Array.isArray(villagers)) {
    for (const v of villagers) {
      if (!v || typeof v !== 'object') continue;
      if (resolveVillagerEra(v) !== 'BRONZE_AGE' || !isBronzeVillagerRole(v.role)) continue;
      if (!isVillagerBuffActive(v, completedFocusMinutes)) continue;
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
 * Counts valid Iron Age villagers with active buffs by role from unified `villagers[]`.
 */
export function getIronVillagerRoleCounts(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): IronVillagerRoleCounts {
  let metallurgist = 0;
  let broker = 0;
  let architect = 0;

  if (Array.isArray(villagers)) {
    for (const v of villagers) {
      if (!v || typeof v !== 'object') continue;
      if (resolveVillagerEra(v) !== 'IRON_AGE' || !isIronVillagerRole(v.role)) continue;
      if (!isVillagerBuffActive(v, completedFocusMinutes)) continue;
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
 * Counts valid Classical Era villagers with active buffs by role from unified `villagers[]`.
 */
export function getClassicalVillagerRoleCounts(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): ClassicalVillagerRoleCounts {
  let philosopher = 0;
  let orator = 0;
  let legion_engineer = 0;

  if (Array.isArray(villagers)) {
    for (const v of villagers) {
      if (!v || typeof v !== 'object') continue;
      if (resolveVillagerEra(v) !== 'CLASSICAL' || !isClassicalVillagerRole(v.role)) continue;
      if (!isVillagerBuffActive(v, completedFocusMinutes)) continue;
      if (v.role === 'philosopher') {
        philosopher += 1;
      } else if (v.role === 'orator') {
        orator += 1;
      } else if (v.role === 'legion_engineer') {
        legion_engineer += 1;
      }
    }
  }

  return {
    philosopher,
    orator,
    legion_engineer,
    total: philosopher + orator + legion_engineer,
  };
}

/**
 * Counts valid Medieval Era villagers with active buffs by role from unified `villagers[]`.
 */
export function getMedievalVillagerRoleCounts(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): MedievalVillagerRoleCounts {
  let knight = 0;
  let scribe = 0;
  let master_carpenter = 0;

  if (Array.isArray(villagers)) {
    for (const v of villagers) {
      if (!v || typeof v !== 'object') continue;
      if (resolveVillagerEra(v) !== 'MEDIEVAL' || !isMedievalVillagerRole(v.role)) continue;
      if (!isVillagerBuffActive(v, completedFocusMinutes)) continue;
      if (v.role === 'knight') {
        knight += 1;
      } else if (v.role === 'scribe') {
        scribe += 1;
      } else if (v.role === 'master_carpenter') {
        master_carpenter += 1;
      }
    }
  }

  return {
    knight,
    scribe,
    master_carpenter,
    total: knight + scribe + master_carpenter,
  };
}

/**
 * Counts valid Renaissance Era villagers with active buffs by role from unified `villagers[]`.
 */
export function getRenaissanceVillagerRoleCounts(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): RenaissanceVillagerRoleCounts {
  let banker = 0;
  let humanist = 0;
  let inventor = 0;

  if (Array.isArray(villagers)) {
    for (const v of villagers) {
      if (!v || typeof v !== 'object') continue;
      if (resolveVillagerEra(v) !== 'RENAISSANCE' || !isRenaissanceVillagerRole(v.role)) continue;
      if (!isVillagerBuffActive(v, completedFocusMinutes)) continue;
      if (v.role === 'banker') {
        banker += 1;
      } else if (v.role === 'humanist') {
        humanist += 1;
      } else if (v.role === 'inventor') {
        inventor += 1;
      }
    }
  }

  return {
    banker,
    humanist,
    inventor,
    total: banker + humanist + inventor,
  };
}

/**
 * Counts valid Industrial Era villagers with active buffs by role from unified `villagers[]`.
 */
export function getIndustrialVillagerRoleCounts(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): IndustrialVillagerRoleCounts {
  let engineer = 0;
  let foreman = 0;
  let industrialist = 0;

  if (Array.isArray(villagers)) {
    for (const v of villagers) {
      if (!v || typeof v !== 'object') continue;
      if (resolveVillagerEra(v) !== 'INDUSTRIAL' || !isIndustrialVillagerRole(v.role)) continue;
      if (!isVillagerBuffActive(v, completedFocusMinutes)) continue;
      if (v.role === 'engineer') {
        engineer += 1;
      } else if (v.role === 'foreman') {
        foreman += 1;
      } else if (v.role === 'industrialist') {
        industrialist += 1;
      }
    }
  }

  return {
    engineer,
    foreman,
    industrialist,
    total: engineer + foreman + industrialist,
  };
}

/**
 * Checks whether the village has at least 1 elder, 1 crafter, and 1 woodworker with active buffs.
 */
export function hasCompleteTribeSynergy(
  villagers: readonly VillagerCountInput[] | null | undefined,
  founderRole?: VillagerRole | null,
  founderRetired?: boolean | null,
  completedFocusMinutes?: number,
  founderLifecycle?: VillagerLifecycleTimestamps | null
): boolean {
  const counts = getVillagerRoleCounts(
    villagers,
    founderRole,
    founderRetired,
    completedFocusMinutes,
    founderLifecycle
  );
  return counts.elder >= 1 && counts.crafter >= 1 && counts.woodworker >= 1;
}

/**
 * Checks whether the village has at least 1 smith, 1 merchant, and 1 mason with active buffs.
 */
export function hasBronzeGuildSynergy(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): boolean {
  const bronzeCounts = getBronzeVillagerRoleCounts(villagers, completedFocusMinutes);
  return bronzeCounts.smith >= 1 && bronzeCounts.merchant >= 1 && bronzeCounts.mason >= 1;
}

/**
 * Checks whether the village has at least 1 metallurgist, 1 broker, and 1 architect with active buffs.
 */
export function hasIronGuildSynergy(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): boolean {
  const ironCounts = getIronVillagerRoleCounts(villagers, completedFocusMinutes);
  return ironCounts.metallurgist >= 1 && ironCounts.broker >= 1 && ironCounts.architect >= 1;
}

/**
 * Checks whether the settlement has at least 1 philosopher, 1 orator, and 1 legion_engineer with active buffs.
 */
export function hasClassicalGuildSynergy(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): boolean {
  const classicalCounts = getClassicalVillagerRoleCounts(villagers, completedFocusMinutes);
  return (
    classicalCounts.philosopher >= 1 &&
    classicalCounts.orator >= 1 &&
    classicalCounts.legion_engineer >= 1
  );
}

/**
 * Checks whether the settlement has at least 1 knight, 1 scribe, and 1 master_carpenter with active buffs.
 */
export function hasMedievalGuildSynergy(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): boolean {
  const medievalCounts = getMedievalVillagerRoleCounts(villagers, completedFocusMinutes);
  return (
    medievalCounts.knight >= 1 &&
    medievalCounts.scribe >= 1 &&
    medievalCounts.master_carpenter >= 1
  );
}

/**
 * Checks whether the settlement has at least 1 banker, 1 humanist, and 1 inventor with active buffs.
 */
export function hasRenaissanceGuildSynergy(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): boolean {
  const renaissanceCounts = getRenaissanceVillagerRoleCounts(villagers, completedFocusMinutes);
  return (
    renaissanceCounts.banker >= 1 &&
    renaissanceCounts.humanist >= 1 &&
    renaissanceCounts.inventor >= 1
  );
}

/**
 * Checks whether the settlement has at least 1 engineer, 1 foreman, and 1 industrialist with active buffs.
 */
export function hasIndustrialGuildSynergy(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): boolean {
  const industrialCounts = getIndustrialVillagerRoleCounts(villagers, completedFocusMinutes);
  return (
    industrialCounts.engineer >= 1 &&
    industrialCounts.foreman >= 1 &&
    industrialCounts.industrialist >= 1
  );
}

/**
 * Computes the complete, capped villager buff summary from unified `villagers[]` (+ optional Founder).
 */
export function getVillagerBuffSummary(
  villagers: readonly VillagerCountInput[] | null | undefined,
  founderRole?: VillagerRole | null,
  founderRetired?: boolean | null,
  completedFocusMinutes?: number,
  founderLifecycle?: VillagerLifecycleTimestamps | null
): VillagerBuffSummary {
  const counts = getVillagerRoleCounts(
    villagers,
    founderRole,
    founderRetired,
    completedFocusMinutes,
    founderLifecycle
  );
  const bronzeCounts = getBronzeVillagerRoleCounts(villagers, completedFocusMinutes);
  const ironCounts = getIronVillagerRoleCounts(villagers, completedFocusMinutes);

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
 * Computes Classical Era villager buffs & Guild (+15%) cleanly without altering VillagerBuffSummary keys.
 */
export function getClassicalVillagerBuffSummary(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): ClassicalVillagerBuffSummary {
  const classicalCounts = getClassicalVillagerRoleCounts(villagers, completedFocusMinutes);
  const philosopherCoinBonus = Math.min(
    CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_CAP,
    roundRate(classicalCounts.philosopher * CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_RATE)
  );
  const hasClassicalGuild =
    classicalCounts.philosopher >= 1 &&
    classicalCounts.orator >= 1 &&
    classicalCounts.legion_engineer >= 1;
  const classicalGuildCoinBonus = hasClassicalGuild ? CLASSICAL_VILLAGER_GUILD_COIN_BONUS : 0;
  const oratorUpgradeDiscountRate = Math.min(
    CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_CAP,
    roundRate(classicalCounts.orator * CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_RATE)
  );
  const legionAllJobTimeDiscountRate = Math.min(
    CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_CAP,
    roundRate(
      classicalCounts.legion_engineer * CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_RATE
    )
  );

  return {
    classicalCounts,
    philosopherCoinBonus,
    philosopherAtCap: philosopherCoinBonus >= CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_CAP,
    hasClassicalGuild,
    classicalGuildCoinBonus,
    totalCoinBonus: roundRate(philosopherCoinBonus + classicalGuildCoinBonus),
    oratorUpgradeDiscountRate,
    oratorAtCap: oratorUpgradeDiscountRate >= CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_CAP,
    legionAllJobTimeDiscountRate,
    legionAtCap: legionAllJobTimeDiscountRate >= CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_CAP,
  };
}

/**
 * Computes Medieval Era villager buffs & Guild (+15%) cleanly without altering VillagerBuffSummary keys.
 * NOTE: master_carpenter reduces ONLY upgrade job duration (UPGRADE_TIME_REDUCTION), NEVER build or expand time.
 */
export function getMedievalVillagerBuffSummary(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): MedievalVillagerBuffSummary {
  const medievalCounts = getMedievalVillagerRoleCounts(villagers, completedFocusMinutes);
  const knightCoinBonus = Math.min(
    MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_CAP,
    roundRate(medievalCounts.knight * MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_RATE)
  );
  const hasMedievalGuild =
    medievalCounts.knight >= 1 &&
    medievalCounts.scribe >= 1 &&
    medievalCounts.master_carpenter >= 1;
  const medievalGuildCoinBonus = hasMedievalGuild ? MEDIEVAL_VILLAGER_GUILD_COIN_BONUS : 0;
  const scribeBuildDiscountRate = Math.min(
    MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_CAP,
    roundRate(medievalCounts.scribe * MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_RATE)
  );
  const masterCarpenterUpgradeTimeDiscountRate = Math.min(
    MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_CAP,
    roundRate(
      medievalCounts.master_carpenter *
        MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_RATE
    )
  );

  return {
    medievalCounts,
    knightCoinBonus,
    knightAtCap: knightCoinBonus >= MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_CAP,
    hasMedievalGuild,
    medievalGuildCoinBonus,
    totalCoinBonus: roundRate(knightCoinBonus + medievalGuildCoinBonus),
    scribeBuildDiscountRate,
    scribeAtCap: scribeBuildDiscountRate >= MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_CAP,
    masterCarpenterUpgradeTimeDiscountRate,
    masterCarpenterAtCap:
      masterCarpenterUpgradeTimeDiscountRate >=
      MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_CAP,
  };
}

/**
 * Computes Renaissance Era villager buffs & Guild (+20%) cleanly without altering VillagerBuffSummary keys.
 * NOTE: inventor reduces all job durations (ALL_JOB_TIME_REDUCTION).
 */
export function getRenaissanceVillagerBuffSummary(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): RenaissanceVillagerBuffSummary {
  const renaissanceCounts = getRenaissanceVillagerRoleCounts(villagers, completedFocusMinutes);
  const bankerCoinBonus = Math.min(
    RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_CAP,
    roundRate(renaissanceCounts.banker * RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_RATE)
  );
  const hasRenaissanceGuild =
    renaissanceCounts.banker >= 1 &&
    renaissanceCounts.humanist >= 1 &&
    renaissanceCounts.inventor >= 1;
  const renaissanceGuildCoinBonus = hasRenaissanceGuild
    ? RENAISSANCE_VILLAGER_GUILD_COIN_BONUS
    : 0;
  const humanistRecruitDiscountRate = Math.min(
    RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_CAP,
    roundRate(renaissanceCounts.humanist * RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_RATE)
  );
  const inventorAllJobTimeDiscountRate = Math.min(
    RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_CAP,
    roundRate(renaissanceCounts.inventor * RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_RATE)
  );

  return {
    renaissanceCounts,
    bankerCoinBonus,
    bankerAtCap: bankerCoinBonus >= RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_CAP,
    hasRenaissanceGuild,
    renaissanceGuildCoinBonus,
    totalCoinBonus: roundRate(bankerCoinBonus + renaissanceGuildCoinBonus),
    humanistRecruitDiscountRate,
    humanistAtCap: humanistRecruitDiscountRate >= RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_CAP,
    inventorAllJobTimeDiscountRate,
    inventorAtCap:
      inventorAllJobTimeDiscountRate >= RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_CAP,
  };
}

/**
 * Computes Industrial Era villager buffs & Guild (+25%) cleanly without altering VillagerBuffSummary keys.
 * NOTE: engineer reduces all job durations (ALL_JOB_TIME_REDUCTION).
 */
export function getIndustrialVillagerBuffSummary(
  villagers: readonly VillagerCountInput[] | null | undefined,
  completedFocusMinutes?: number
): IndustrialVillagerBuffSummary {
  const industrialCounts = getIndustrialVillagerRoleCounts(villagers, completedFocusMinutes);
  const industrialistCoinBonus = Math.min(
    INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_CAP,
    roundRate(industrialCounts.industrialist * INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_RATE)
  );
  const hasIndustrialGuild =
    industrialCounts.engineer >= 1 &&
    industrialCounts.foreman >= 1 &&
    industrialCounts.industrialist >= 1;
  const industrialGuildCoinBonus = hasIndustrialGuild
    ? INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS
    : 0;
  const foremanRecruitDiscountRate = Math.min(
    INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_CAP,
    roundRate(industrialCounts.foreman * INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_RATE)
  );
  const engineerAllJobTimeDiscountRate = Math.min(
    INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_CAP,
    roundRate(industrialCounts.engineer * INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_RATE)
  );

  return {
    industrialCounts,
    industrialistCoinBonus,
    industrialistAtCap:
      industrialistCoinBonus >= INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_CAP,
    hasIndustrialGuild,
    industrialGuildCoinBonus,
    totalCoinBonus: roundRate(industrialistCoinBonus + industrialGuildCoinBonus),
    foremanRecruitDiscountRate,
    foremanAtCap: foremanRecruitDiscountRate >= INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_CAP,
    engineerAllJobTimeDiscountRate,
    engineerAtCap:
      engineerAllJobTimeDiscountRate >= INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_CAP,
  };
}

/**
 * Extracts additive CoinBonus descriptors from unified `villagers[]` (+ optional Founder).
 */
export function extractVillagerCoinBonuses(
  villagers: readonly VillagerCountInput[] | null | undefined,
  founderRole?: VillagerRole | null,
  founderRetired?: boolean | null,
  completedFocusMinutes?: number,
  founderLifecycle?: VillagerLifecycleTimestamps | null
): readonly CoinBonus[] {
  const summary = getVillagerBuffSummary(
    villagers,
    founderRole,
    founderRetired,
    completedFocusMinutes,
    founderLifecycle
  );
  const classicalSummary = getClassicalVillagerBuffSummary(villagers, completedFocusMinutes);
  const medievalSummary = getMedievalVillagerBuffSummary(villagers, completedFocusMinutes);
  const renaissanceSummary = getRenaissanceVillagerBuffSummary(villagers, completedFocusMinutes);
  const industrialSummary = getIndustrialVillagerBuffSummary(villagers, completedFocusMinutes);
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

  if (classicalSummary.philosopherCoinBonus > 0) {
    bonuses.push({
      id: 'villager:philosopher',
      source: 'OTHER',
      rate: classicalSummary.philosopherCoinBonus,
    });
  }

  if (classicalSummary.classicalGuildCoinBonus > 0) {
    bonuses.push({
      id: 'villager:classicalGuild',
      source: 'OTHER',
      rate: classicalSummary.classicalGuildCoinBonus,
    });
  }

  if (medievalSummary.knightCoinBonus > 0) {
    bonuses.push({
      id: 'villager:knight',
      source: 'OTHER',
      rate: medievalSummary.knightCoinBonus,
    });
  }

  if (medievalSummary.medievalGuildCoinBonus > 0) {
    bonuses.push({
      id: 'villager:medievalGuild',
      source: 'OTHER',
      rate: medievalSummary.medievalGuildCoinBonus,
    });
  }

  if (renaissanceSummary.bankerCoinBonus > 0) {
    bonuses.push({
      id: 'villager:banker',
      source: 'OTHER',
      rate: renaissanceSummary.bankerCoinBonus,
    });
  }

  if (renaissanceSummary.renaissanceGuildCoinBonus > 0) {
    bonuses.push({
      id: 'villager:renaissanceGuild',
      source: 'OTHER',
      rate: renaissanceSummary.renaissanceGuildCoinBonus,
    });
  }

  if (industrialSummary.industrialistCoinBonus > 0) {
    bonuses.push({
      id: 'villager:industrialist',
      source: 'OTHER',
      rate: industrialSummary.industrialistCoinBonus,
    });
  }

  if (industrialSummary.industrialGuildCoinBonus > 0) {
    bonuses.push({
      id: 'villager:industrialGuild',
      source: 'OTHER',
      rate: industrialSummary.industrialGuildCoinBonus,
    });
  }

  return bonuses;
}

/**
 * Applies a Coin discount rate in [0, 1] to a positive base cost.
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
