import { CoinBonus } from '../../types/economy.ts';

/**
 * Pure aggregation of civilization coin bonuses.
 *
 * The final base rate is:
 *   finalBaseRate = baseRateByMode * (1 + totalCoinBonus)
 *   totalCoinBonus = sum(all applicable coin bonuses)
 *
 * Bonuses are strictly additive. They are never multiplied together, and a
 * bonus that appears more than once (same stable id) is only counted once.
 */

/** A bonus rate must be a finite, non-negative fraction. Anything else is ignored. */
export function normalizeCoinBonusRate(rate: unknown): number {
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
    return 0;
  }
  return rate;
}

/**
 * Sum every valid, unique coin bonus, optionally clamped to `maxCap` when provided.
 * Returns 0 for empty/undefined input and silently skips malformed entries.
 */
export function aggregateCoinBonus(
  bonuses: readonly CoinBonus[] | null | undefined,
  maxCap?: number
): number {
  if (!bonuses || bonuses.length === 0) {
    return 0;
  }

  const seenIds = new Set<string>();
  let total = 0;

  for (const bonus of bonuses) {
    if (!bonus || typeof bonus.id !== 'string' || bonus.id.length === 0) {
      continue;
    }
    if (seenIds.has(bonus.id)) {
      continue; // Same source bonus supplied twice: apply exactly once.
    }
    seenIds.add(bonus.id);
    total += normalizeCoinBonusRate(bonus.rate);
  }

  if (typeof maxCap === 'number' && Number.isFinite(maxCap) && maxCap >= 0) {
    return Math.min(total, maxCap);
  }

  return total;
}

/**
 * Returns a deduplicated list of CoinBonus items whose cumulative rate does not exceed `maxCap`,
 * preserving original entry IDs and sources when clamping.
 */
export function capCoinBonuses(
  bonuses: readonly CoinBonus[] | null | undefined,
  maxCap: number
): readonly CoinBonus[] {
  if (!bonuses || bonuses.length === 0) {
    return [];
  }
  const safeCap =
    typeof maxCap === 'number' && Number.isFinite(maxCap) && maxCap >= 0 ? maxCap : 0;

  const seenIds = new Set<string>();
  const capped: CoinBonus[] = [];
  let running = 0;

  for (const bonus of bonuses) {
    if (!bonus || typeof bonus.id !== 'string' || bonus.id.length === 0) {
      continue;
    }
    if (seenIds.has(bonus.id)) {
      continue;
    }
    seenIds.add(bonus.id);
    const rate = normalizeCoinBonusRate(bonus.rate);
    if (rate <= 0) {
      continue;
    }
    const remainingBudget = safeCap - running;
    if (remainingBudget <= 0) {
      break;
    }
    const clampedRate = Math.min(rate, remainingBudget);
    capped.push({
      id: bonus.id,
      source: bonus.source,
      rate: clampedRate,
    });
    running += clampedRate;
  }

  return capped;
}

/**
 * Convert coin bonuses into the multiplier applied to the base coin rate.
 * No bonus => exactly 1.0 (so existing rewards are bit-for-bit unchanged).
 */
export function getCoinBonusMultiplier(
  bonuses: readonly CoinBonus[] | null | undefined,
  maxCap?: number
): number {
  return 1 + aggregateCoinBonus(bonuses, maxCap);
}
