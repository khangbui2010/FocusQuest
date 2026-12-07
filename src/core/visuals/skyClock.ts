/**
 * Visible-Only Sky Clock Controller with Multi-Popup Single-Leader Lease (Milestone P8.1).
 *
 * Counts elapsed time ONLY while the popup is visible (`isVisible() === true`),
 * never adds offline closed gaps, and prevents double-counting when 2 popups are open.
 * Pure TypeScript + injected storage adapter (no chrome.* dependency inside core).
 */

export interface SkyClockRecord {
  accumulatedMs: number;
  lastSeenAt: number;
  activeOwnerId?: string;
  ownerHeartbeatAt?: number;
}

export interface SkyClockStorage {
  load(): Promise<unknown>;
  save(next: SkyClockRecord): Promise<void>;
}

export interface SkyClockControllerOptions {
  readonly storage: SkyClockStorage;
  readonly now?: () => number;
  readonly isVisible?: () => boolean;
  readonly instanceId: string;
  readonly saveIntervalMs?: number;
  readonly leaseTtlMs?: number;
  readonly maxStepMs?: number;
}

export const SKY_CLOCK_SAVE_INTERVAL_MS = 8_000;
export const SKY_CLOCK_LEASE_TTL_MS = 12_000;
export const MAX_SKY_CLOCK_STEP_MS = 15_000;

export function sanitizeSkyClockRecord(raw: unknown): SkyClockRecord {
  if (!raw || typeof raw !== 'object') {
    return { accumulatedMs: 0, lastSeenAt: 0 };
  }
  const obj = raw as Record<string, unknown>;
  const accRaw = obj.accumulatedMs;
  const seenRaw = obj.lastSeenAt;
  const accumulatedMs =
    typeof accRaw === 'number' && Number.isFinite(accRaw) && accRaw >= 0 ? Math.floor(accRaw) : 0;
  const lastSeenAt =
    typeof seenRaw === 'number' && Number.isFinite(seenRaw) && seenRaw >= 0 ? Math.floor(seenRaw) : 0;
  const activeOwnerId =
    typeof obj.activeOwnerId === 'string' && obj.activeOwnerId.trim().length > 0
      ? obj.activeOwnerId
      : undefined;
  const hbRaw = obj.ownerHeartbeatAt;
  const ownerHeartbeatAt =
    typeof hbRaw === 'number' && Number.isFinite(hbRaw) && hbRaw >= 0 ? Math.floor(hbRaw) : undefined;

  return {
    accumulatedMs,
    lastSeenAt,
    ...(activeOwnerId ? { activeOwnerId } : {}),
    ...(ownerHeartbeatAt !== undefined ? { ownerHeartbeatAt } : {}),
  };
}

function isLeaseOwnedByOther(
  record: SkyClockRecord,
  instanceId: string,
  nowMs: number,
  leaseTtlMs: number
): boolean {
  if (!record.activeOwnerId || record.activeOwnerId === instanceId) {
    return false;
  }
  if (record.ownerHeartbeatAt === undefined) {
    return false;
  }
  return nowMs - record.ownerHeartbeatAt <= leaseTtlMs;
}

export class SkyClockController {
  private readonly storage: SkyClockStorage;
  private readonly now: () => number;
  private readonly isVisible: () => boolean;
  private readonly instanceId: string;
  private readonly saveIntervalMs: number;
  private readonly leaseTtlMs: number;
  private readonly maxStepMs: number;

  private accumulatedMs = 0;
  private lastTickWallAt: number | null = null;
  private lastSaveAt = 0;
  private isOwner = false;
  private dirty = false;
  private disposed = false;

  constructor(options: SkyClockControllerOptions) {
    this.storage = options.storage;
    this.now = options.now ?? (() => Date.now());
    this.isVisible = options.isVisible ?? (() => true);
    this.instanceId = options.instanceId;
    this.saveIntervalMs = options.saveIntervalMs ?? SKY_CLOCK_SAVE_INTERVAL_MS;
    this.leaseTtlMs = options.leaseTtlMs ?? SKY_CLOCK_LEASE_TTL_MS;
    this.maxStepMs = options.maxStepMs ?? MAX_SKY_CLOCK_STEP_MS;
  }

  getAccumulatedMs(): number {
    return this.accumulatedMs;
  }

  async init(): Promise<number> {
    const currentNow = this.now();
    const record = sanitizeSkyClockRecord(await this.storage.load());
    this.accumulatedMs = record.accumulatedMs;
    this.dirty = false;

    if (this.isVisible()) {
      this.lastTickWallAt = currentNow;
      if (!isLeaseOwnedByOther(record, this.instanceId, currentNow, this.leaseTtlMs)) {
        this.isOwner = true;
        this.lastSaveAt = currentNow;
        await this.storage.save({
          accumulatedMs: this.accumulatedMs,
          lastSeenAt: currentNow,
          activeOwnerId: this.instanceId,
          ownerHeartbeatAt: currentNow,
        });
      } else {
        this.isOwner = false;
      }
    } else {
      this.lastTickWallAt = null;
      this.isOwner = false;
    }

    return this.accumulatedMs;
  }

  async syncFromStorage(): Promise<number> {
    if (this.disposed) return this.accumulatedMs;
    const record = sanitizeSkyClockRecord(await this.storage.load());
    if (!this.isOwner || record.accumulatedMs > this.accumulatedMs) {
      this.accumulatedMs = record.accumulatedMs;
    }
    return this.accumulatedMs;
  }

  async tick(): Promise<number> {
    if (this.disposed) return this.accumulatedMs;
    const currentNow = this.now();

    if (!this.isVisible()) {
      this.lastTickWallAt = null;
      return this.accumulatedMs;
    }

    const latest = sanitizeSkyClockRecord(await this.storage.load());
    const ownedByOther = isLeaseOwnedByOther(latest, this.instanceId, currentNow, this.leaseTtlMs);

    if (ownedByOther) {
      this.isOwner = false;
      this.dirty = false;
      this.accumulatedMs = latest.accumulatedMs;
      this.lastTickWallAt = currentNow;
      return this.accumulatedMs;
    }

    // Either we already own the lease or previous owner expired/released it
    if (!this.isOwner) {
      this.isOwner = true;
      this.accumulatedMs = latest.accumulatedMs;
      this.lastTickWallAt = currentNow;
      this.lastSaveAt = currentNow;
      await this.storage.save({
        accumulatedMs: this.accumulatedMs,
        lastSeenAt: currentNow,
        activeOwnerId: this.instanceId,
        ownerHeartbeatAt: currentNow,
      });
      return this.accumulatedMs;
    }

    if (this.lastTickWallAt === null) {
      this.lastTickWallAt = currentNow;
      return this.accumulatedMs;
    }

    const rawDelta = Math.max(0, currentNow - this.lastTickWallAt);
    const clampedDelta = Math.min(this.maxStepMs, rawDelta);
    this.lastTickWallAt = currentNow;

    if (clampedDelta > 0) {
      this.accumulatedMs += clampedDelta;
      this.dirty = true;
    }

    if (currentNow - this.lastSaveAt >= this.saveIntervalMs) {
      await this.flush(false);
    }

    return this.accumulatedMs;
  }

  async handleVisibilityChange(): Promise<void> {
    if (this.disposed) return;
    const currentNow = this.now();
    if (!this.isVisible()) {
      this.lastTickWallAt = null;
      await this.flush(true);
      this.isOwner = false;
      return;
    }

    const latest = sanitizeSkyClockRecord(await this.storage.load());
    this.accumulatedMs = Math.max(this.accumulatedMs, latest.accumulatedMs);
    this.lastTickWallAt = currentNow;
    this.dirty = false;

    if (!isLeaseOwnedByOther(latest, this.instanceId, currentNow, this.leaseTtlMs)) {
      this.isOwner = true;
      this.lastSaveAt = currentNow;
      await this.storage.save({
        accumulatedMs: this.accumulatedMs,
        lastSeenAt: currentNow,
        activeOwnerId: this.instanceId,
        ownerHeartbeatAt: currentNow,
      });
    } else {
      this.isOwner = false;
    }
  }

  async flush(releaseLock = false): Promise<void> {
    if (this.disposed) return;
    const currentNow = this.now();
    const latest = sanitizeSkyClockRecord(await this.storage.load());

    if (isLeaseOwnedByOther(latest, this.instanceId, currentNow, this.leaseTtlMs)) {
      this.isOwner = false;
      this.dirty = false;
      this.accumulatedMs = latest.accumulatedMs;
      return;
    }

    const ownsStorageLock = latest.activeOwnerId === this.instanceId;
    if (!this.isOwner && !this.dirty && !(releaseLock && ownsStorageLock)) {
      return;
    }

    const finalAccumulated = Math.max(this.accumulatedMs, latest.accumulatedMs);
    this.accumulatedMs = finalAccumulated;
    this.lastSaveAt = currentNow;
    this.dirty = false;

    if (releaseLock) {
      this.isOwner = false;
      await this.storage.save({
        accumulatedMs: finalAccumulated,
        lastSeenAt: currentNow,
      });
      return;
    }

    await this.storage.save({
      accumulatedMs: finalAccumulated,
      lastSeenAt: currentNow,
      activeOwnerId: this.instanceId,
      ownerHeartbeatAt: currentNow,
    });
  }

  async setAccumulatedMs(nextMs: number): Promise<number> {
    const currentNow = this.now();
    const safeMs =
      typeof nextMs === 'number' && Number.isFinite(nextMs) && nextMs >= 0
        ? Math.floor(nextMs)
        : 0;
    this.accumulatedMs = safeMs;
    this.lastTickWallAt = this.isVisible() ? currentNow : null;
    this.lastSaveAt = currentNow;
    this.dirty = false;
    this.isOwner = this.isVisible();
    await this.storage.save({
      accumulatedMs: safeMs,
      lastSeenAt: currentNow,
      ...(this.isOwner
        ? { activeOwnerId: this.instanceId, ownerHeartbeatAt: currentNow }
        : {}),
    });
    return safeMs;
  }

  async advanceByMs(deltaMs: number): Promise<number> {
    const safeDelta = typeof deltaMs === 'number' && Number.isFinite(deltaMs) ? deltaMs : 0;
    return this.setAccumulatedMs(Math.max(0, this.accumulatedMs + safeDelta));
  }

  dispose(): void {
    this.disposed = true;
    this.isOwner = false;
    this.dirty = false;
    this.lastTickWallAt = null;
  }
}
