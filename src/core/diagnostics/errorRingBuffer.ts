/**
 * Sanitized error ring buffer & privacy-safe diagnostic report builder (P8.18 Part D).
 * STRICT PRIVACY: Never includes Allowlist domains, URLs, profile names, or raw save data.
 */

import type { GraphicsDiagnosticSnapshot, ShadowEffectLevel } from '../graphics/graphicsSettings.ts';
import { AMBIENCE_KINDS, type AmbienceDiagnosticSnapshot } from '../../types/ambience.ts';
import type { BlockingDiagnosticSnapshot } from '../blocking/blockedReturn.ts';

export const MAX_DIAGNOSTIC_ERRORS = 20;

export interface DiagnosticErrorEntry {
  readonly at: string;
  readonly code: string;
  readonly source: string;
}

export interface DiagnosticReportInput {
  readonly appVersion: string;
  readonly buildMode: 'production' | 'qa' | 'development';
  readonly schemaVersion: number;
  readonly civilizationSchemaVersion: number;
  readonly era: string;
  readonly buildingCount: number;
  readonly villagerCount: number;
  readonly storageBytesUsed: number;
  readonly userAgent: string;
  readonly recentErrors?: readonly DiagnosticErrorEntry[];
  readonly graphics?: GraphicsDiagnosticSnapshot;
  readonly ambience?: AmbienceDiagnosticSnapshot;
  readonly blocking?: BlockingDiagnosticSnapshot;
}

const errorBuffer: DiagnosticErrorEntry[] = [];

function sanitizeCodeToken(raw: string): string {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_.:-]/g, '_');
  return cleaned.slice(0, 64) || 'UNKNOWN_ERROR';
}

function sanitizeSourceToken(raw: string): string {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_.:-]/g, '_');
  return cleaned.slice(0, 48) || 'app';
}

/**
 * Records a privacy-safe error code + source token (never raw messages/URLs/domains).
 */
export function recordDiagnosticError(code: string, source: string, now: Date = new Date()): void {
  errorBuffer.push({
    at: now.toISOString(),
    code: sanitizeCodeToken(code),
    source: sanitizeSourceToken(source),
  });
  while (errorBuffer.length > MAX_DIAGNOSTIC_ERRORS) {
    errorBuffer.shift();
  }
}

export function getRecentDiagnosticErrors(): readonly DiagnosticErrorEntry[] {
  return [...errorBuffer];
}

export function clearDiagnosticErrors(): void {
  errorBuffer.length = 0;
}

/**
 * Formats a plain-text diagnostic summary suitable for clipboard sharing in bug reports.
 * Intentionally excludes profiles, allowlists, URLs, session logs, and save payloads.
 */
export function buildDiagnosticReportText(input: DiagnosticReportInput): string {
  const errors = (input.recentErrors ?? []).slice(-MAX_DIAGNOSTIC_ERRORS);
  const lines: string[] = [
    'Focus Quest Diagnostic Info',
    `Version: ${input.appVersion}`,
    `Build Mode: ${input.buildMode}`,
    `Schema: v${input.schemaVersion} (civilization v${input.civilizationSchemaVersion})`,
    `Era: ${input.era}`,
    `Buildings: ${Math.max(0, Math.floor(input.buildingCount))}`,
    `Villagers: ${Math.max(0, Math.floor(input.villagerCount))}`,
    `Storage Used: ${Math.max(0, Math.floor(input.storageBytesUsed))} bytes`,
    `Browser/OS: ${input.userAgent || 'unknown'}`,
  ];

  if (input.graphics) {
    const g = input.graphics;
    const safeLevel: ShadowEffectLevel =
      g.shadowLevel === 'off' || g.shadowLevel === 'simple' || g.shadowLevel === 'full'
        ? g.shadowLevel
        : 'full';
    const safeSkyLevel =
      g.skyLevel === 'off' || g.skyLevel === 'simple' || g.skyLevel === 'full'
        ? g.skyLevel
        : undefined;
    const safeSkyBackend =
      g.skyBackend === 'webgl2' || g.skyBackend === 'canvas2d' || g.skyBackend === 'css'
        ? g.skyBackend
        : undefined;
    const num = (v: number): number => (Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 0);
    const int = (v: number): number => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    lines.push('graphics:');
    lines.push(`  shadowLevel: ${safeLevel}`);
    lines.push(`  autoQuality: ${g.autoQuality ? 'true' : 'false'}`);
    lines.push(`  autoReduced: ${g.autoReduced ? 'true' : 'false'}`);
    lines.push(`  budgetMs: ${num(g.budgetMs)}`);
    lines.push(`  sampleCount: ${int(g.sampleCount)}`);
    lines.push(`  buildingMedianMs: ${num(g.buildingMedianMs)}`);
    lines.push(`  treeMedianMs: ${num(g.treeMedianMs)}`);
    lines.push(`  totalMedianMs: ${num(g.totalMedianMs)}`);
    lines.push(`  redrawsPerMin: ${int(g.redrawsPerMin)}`);
    lines.push(`  longTaskCount: ${int(g.longTaskCount)}`);
    if (safeSkyLevel !== undefined) {
      lines.push(`  sky: ${safeSkyLevel}`);
    }
    if (safeSkyBackend !== undefined) {
      lines.push(`  skyBackend: ${safeSkyBackend}`);
    }
    if (g.skyAvgMs !== undefined) {
      lines.push(`  skyAvgMs: ${num(g.skyAvgMs)}`);
    }
    if (g.skyFps !== undefined) {
      lines.push(`  skyFps: ${num(g.skyFps)}`);
    }
    if (g.skyContextLost !== undefined) {
      lines.push(`  skyContextLost: ${int(g.skyContextLost)}`);
    }
    if (g.webgl2Available !== undefined) {
      lines.push(`  webgl2Available: ${g.webgl2Available ? 'yes' : 'no'}`);
    }
    const safeAtmoLevel =
      g.mapAtmosphereLevel === 'off' ||
      g.mapAtmosphereLevel === 'simple' ||
      g.mapAtmosphereLevel === 'full'
        ? g.mapAtmosphereLevel
        : undefined;
    const safeAtmoBackend =
      g.mapAtmosphereBackend === 'canvas2d' || g.mapAtmosphereBackend === 'off'
        ? g.mapAtmosphereBackend
        : undefined;
    if (safeAtmoLevel !== undefined) {
      lines.push(`  mapAtmosphere: ${safeAtmoLevel}`);
    }
    if (safeAtmoBackend !== undefined) {
      lines.push(`  mapAtmosphereBackend: ${safeAtmoBackend}`);
    }
    if (g.mapAtmosphereAvgMs !== undefined) {
      lines.push(`  mapAtmosphereAvgMs: ${num(g.mapAtmosphereAvgMs)}`);
    }
    if (g.mapAtmosphereFps !== undefined) {
      lines.push(`  mapAtmosphereFps: ${num(g.mapAtmosphereFps)}`);
    }
    if (g.skyClockSpeed !== undefined) {
      const safeSpeed =
        g.skyClockSpeed === 0.5 ||
        g.skyClockSpeed === 1 ||
        g.skyClockSpeed === 2 ||
        g.skyClockSpeed === 4 ||
        g.skyClockSpeed === 8
          ? g.skyClockSpeed
          : 1;
      lines.push(`  skyClockSpeed: ${safeSpeed}`);
    }
    const safeBuildAnimLevel =
      g.buildingAnimationLevel === 'off' ||
      g.buildingAnimationLevel === 'simple' ||
      g.buildingAnimationLevel === 'full'
        ? g.buildingAnimationLevel
        : undefined;
    if (safeBuildAnimLevel !== undefined) {
      lines.push(`  buildingAnimation: ${safeBuildAnimLevel}`);
    }
    if (g.buildingAnimationFps !== undefined) {
      lines.push(`  buildingAnimationFps: ${num(g.buildingAnimationFps)}`);
    }
    if (g.buildingAnimationAvgMs !== undefined) {
      lines.push(`  buildingAnimationAvgMs: ${num(g.buildingAnimationAvgMs)}`);
    }
    if (g.buildingAnimationActiveCount !== undefined) {
      lines.push(`  buildingAnimationActiveCount: ${int(g.buildingAnimationActiveCount)}`);
    }
  }

  if (input.ambience) {
    const a = input.ambience;
    const allowedKinds = new Set<string>(AMBIENCE_KINDS);
    const safeKinds = a.activeKinds.filter((k) => allowedKinds.has(k));
    const safeVol = Number.isFinite(a.masterVolume)
      ? Math.max(0, Math.min(1, Math.round(a.masterVolume * 100) / 100))
      : 0;
    const safeCtx =
      a.contextState === 'running' ||
      a.contextState === 'suspended' ||
      a.contextState === 'closed' ||
      a.contextState === 'unavailable'
        ? a.contextState
        : 'unavailable';
    const safeMem = Number.isFinite(a.bufferMemoryKB) && a.bufferMemoryKB >= 0 ? Math.round(a.bufferMemoryKB) : 0;
    const safeGen = Number.isFinite(a.genMsMax) && a.genMsMax >= 0 ? Math.round(a.genMsMax * 100) / 100 : 0;
    lines.push('ambience:');
    lines.push(`  enabled: ${a.enabled ? 'true' : 'false'}`);
    lines.push(`  activeCount: ${safeKinds.length}`);
    lines.push(`  activeKinds: ${safeKinds.length > 0 ? safeKinds.join(',') : 'none'}`);
    lines.push(`  masterVolume: ${safeVol.toFixed(2)}`);
    lines.push(`  contextState: ${safeCtx}`);
    lines.push(`  bufferMemoryKB: ${safeMem}`);
    lines.push(`  genMsMax: ${safeGen}`);
    lines.push(`  lastErrorCode: ${a.lastErrorCode ? sanitizeCodeToken(a.lastErrorCode) : 'none'}`);
    if (a.assetManifest !== undefined) {
      const safeManifest =
        a.assetManifest === 'ok' || a.assetManifest === 'cached' || a.assetManifest === 'unavailable'
          ? a.assetManifest
          : 'unavailable';
      lines.push(`  assetManifest: ${safeManifest}`);
    }
    if (a.assetVersion !== undefined) {
      lines.push(`  assetVersion: ${a.assetVersion ? sanitizeCodeToken(a.assetVersion) : 'none'}`);
    }
    if (a.decodedBytes !== undefined) {
      const safeDecoded =
        Number.isFinite(a.decodedBytes) && a.decodedBytes >= 0 ? Math.round(a.decodedBytes) : 0;
      lines.push(`  decodedBytes: ${safeDecoded}`);
    }
    if (a.channelSources) {
      const pairs: string[] = [];
      for (const kind of AMBIENCE_KINDS) {
        const src = a.channelSources[kind];
        if (src === 'stream' || src === 'synth' || src === 'synth_fallback') {
          pairs.push(`${kind}:${src}`);
        }
      }
      if (pairs.length > 0) {
        lines.push(`  channelSources: ${pairs.join(',')}`);
      }
    }
    if (a.channelErrors) {
      const allowedErrs = new Set([
        'asset_fetch_failed',
        'asset_hash_mismatch',
        'asset_decode_failed',
        'asset_too_large',
        'manifest_invalid',
      ]);
      const pairs: string[] = [];
      for (const kind of AMBIENCE_KINDS) {
        const err = a.channelErrors[kind];
        if (err && allowedErrs.has(err)) {
          pairs.push(`${kind}:${err}`);
        }
      }
      if (pairs.length > 0) {
        lines.push(`  channelErrors: ${pairs.join(',')}`);
      }
    }
  }

  if (input.blocking) {
    const b = input.blocking;
    const safeMode =
      b.redirectMode === 'regex_substitution' ||
      b.redirectMode === 'extension_path' ||
      b.redirectMode === 'none'
        ? b.redirectMode
        : 'none';
    const int = (v: number): number => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    const lastRestoreAt =
      typeof b.lastRestoreAt === 'number' && Number.isFinite(b.lastRestoreAt) && b.lastRestoreAt >= 0
        ? String(Math.floor(b.lastRestoreAt))
        : 'none';
    lines.push('blocking:');
    lines.push(`  redirectMode: ${safeMode}`);
    lines.push(
      `  lastRestore: restored=${int(b.lastRestore.restored)} skipped=${int(b.lastRestore.skipped)} failed=${int(b.lastRestore.failed)}`
    );
    lines.push(`  lastRestoreAt: ${lastRestoreAt}`);
  }

  lines.push(`Recent Errors (${errors.length}/${MAX_DIAGNOSTIC_ERRORS}):`);

  if (errors.length === 0) {
    lines.push('  (none)');
  } else {
    for (const entry of errors) {
      lines.push(`  - [${entry.at}] ${sanitizeSourceToken(entry.source)}: ${sanitizeCodeToken(entry.code)}`);
    }
  }

  return lines.join('\n');
}
