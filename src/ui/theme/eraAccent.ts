import { CivilizationEra } from '../../core/civilization/buildingTypes.ts';

export type EraAccentId =
  | 'STONE_AGE'
  | 'BRONZE_AGE'
  | 'IRON_AGE'
  | 'CLASSICAL'
  | 'MEDIEVAL'
  | 'RENAISSANCE'
  | 'INDUSTRIAL'
  | 'NEUTRAL';

export interface EraAccentContrastSpec {
  readonly lightBgHex: string;
  readonly lightTextHex: string;
  readonly darkBgHex: string;
  readonly darkTextHex: string;
  readonly baseHex: string;
}

export interface EraAccentTheme {
  readonly id: EraAccentId;
  readonly headerBorderClass: string;
  readonly badgeClass: string;
  readonly levelBadgeClass: string;
  readonly levelIconClass: string;
  readonly xpBarClass: string;
  readonly contrast: EraAccentContrastSpec;
}

export const ERA_ACCENT_THEMES: Readonly<Record<EraAccentId, EraAccentTheme>> = Object.freeze({
  STONE_AGE: Object.freeze({
    id: 'STONE_AGE',
    headerBorderClass: 'border-emerald-300/80 dark:border-emerald-800/70',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300/80 dark:border-emerald-700/70 text-emerald-800 dark:text-emerald-200',
    levelBadgeClass:
      'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200/90 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200',
    levelIconClass: 'text-emerald-700 dark:text-emerald-300',
    xpBarClass: 'bg-emerald-600 dark:bg-emerald-400',
    contrast: Object.freeze({
      lightBgHex: '#ecfdf5',
      lightTextHex: '#065f46',
      darkBgHex: '#022c22',
      darkTextHex: '#a7f3d0',
      baseHex: '#5f8f4e',
    }),
  }),
  BRONZE_AGE: Object.freeze({
    id: 'BRONZE_AGE',
    headerBorderClass: 'border-orange-300/80 dark:border-orange-800/70',
    badgeClass:
      'bg-orange-50 dark:bg-orange-950/70 border-orange-300/80 dark:border-orange-700/70 text-orange-900 dark:text-orange-200',
    levelBadgeClass:
      'bg-orange-50 dark:bg-orange-950/60 border-orange-200/90 dark:border-orange-800/60 text-orange-900 dark:text-orange-200',
    levelIconClass: 'text-orange-700 dark:text-orange-300',
    xpBarClass: 'bg-orange-700 dark:bg-orange-400',
    contrast: Object.freeze({
      lightBgHex: '#fff7ed',
      lightTextHex: '#7c2d12',
      darkBgHex: '#431407',
      darkTextHex: '#fed7aa',
      baseHex: '#b8693a',
    }),
  }),
  IRON_AGE: Object.freeze({
    id: 'IRON_AGE',
    headerBorderClass: 'border-slate-300 dark:border-slate-700',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100',
    levelBadgeClass:
      'bg-slate-100 dark:bg-slate-800 border-slate-300/90 dark:border-slate-700 text-slate-800 dark:text-slate-100',
    levelIconClass: 'text-slate-700 dark:text-slate-300',
    xpBarClass: 'bg-slate-700 dark:bg-slate-400',
    contrast: Object.freeze({
      lightBgHex: '#f1f5f9',
      lightTextHex: '#1e293b',
      darkBgHex: '#1e293b',
      darkTextHex: '#f1f5f9',
      baseHex: '#6b7a8c',
    }),
  }),
  CLASSICAL: Object.freeze({
    id: 'CLASSICAL',
    headerBorderClass: 'border-amber-300/85 dark:border-amber-800/70',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/70 border-amber-300/80 dark:border-amber-700/70 text-amber-900 dark:text-amber-200',
    levelBadgeClass:
      'bg-amber-50 dark:bg-amber-950/60 border-amber-200/90 dark:border-amber-800/60 text-amber-900 dark:text-amber-200',
    levelIconClass: 'text-amber-700 dark:text-amber-300',
    xpBarClass: 'bg-amber-600 dark:bg-amber-400',
    contrast: Object.freeze({
      lightBgHex: '#fffbeb',
      lightTextHex: '#78350f',
      darkBgHex: '#451a03',
      darkTextHex: '#fde68a',
      baseHex: '#b89a3e',
    }),
  }),
  MEDIEVAL: Object.freeze({
    id: 'MEDIEVAL',
    headerBorderClass: 'border-rose-300/80 dark:border-rose-800/70',
    badgeClass:
      'bg-rose-50 dark:bg-rose-950/70 border-rose-300/80 dark:border-rose-700/70 text-rose-900 dark:text-rose-200',
    levelBadgeClass:
      'bg-rose-50 dark:bg-rose-950/60 border-rose-200/90 dark:border-rose-800/60 text-rose-900 dark:text-rose-200',
    levelIconClass: 'text-rose-700 dark:text-rose-300',
    xpBarClass: 'bg-rose-700 dark:bg-rose-400',
    contrast: Object.freeze({
      lightBgHex: '#fff1f2',
      lightTextHex: '#881337',
      darkBgHex: '#4c0519',
      darkTextHex: '#fecdd3',
      baseHex: '#7a2f3a',
    }),
  }),
  RENAISSANCE: Object.freeze({
    id: 'RENAISSANCE',
    headerBorderClass: 'border-violet-300/80 dark:border-violet-800/70',
    badgeClass:
      'bg-violet-50 dark:bg-violet-950/70 border-violet-300/80 dark:border-violet-700/70 text-violet-900 dark:text-violet-200',
    levelBadgeClass:
      'bg-violet-50 dark:bg-violet-950/60 border-violet-200/90 dark:border-violet-800/60 text-violet-900 dark:text-violet-200',
    levelIconClass: 'text-violet-700 dark:text-violet-300',
    xpBarClass: 'bg-violet-700 dark:bg-violet-400',
    contrast: Object.freeze({
      lightBgHex: '#f5f3ff',
      lightTextHex: '#4c1d95',
      darkBgHex: '#2e1065',
      darkTextHex: '#ddd6fe',
      baseHex: '#6d4aa0',
    }),
  }),
  INDUSTRIAL: Object.freeze({
    id: 'INDUSTRIAL',
    headerBorderClass: 'border-red-300/80 dark:border-red-800/70',
    badgeClass:
      'bg-[#fdf2f0] dark:bg-[#2e1410] border-[#d69f92] dark:border-[#7c3b2e] text-[#7c2d12] dark:text-[#fed7aa]',
    levelBadgeClass:
      'bg-[#fdf2f0] dark:bg-[#2e1410] border-[#e2b4a8] dark:border-[#6e3428] text-[#7c2d12] dark:text-[#fed7aa]',
    levelIconClass: 'text-[#9a4a3a] dark:text-[#fdba74]',
    xpBarClass: 'bg-[#9a4a3a] dark:bg-[#ea8c6b]',
    contrast: Object.freeze({
      lightBgHex: '#fdf2f0',
      lightTextHex: '#7c2d12',
      darkBgHex: '#2e1410',
      darkTextHex: '#fed7aa',
      baseHex: '#9a4a3a',
    }),
  }),
  NEUTRAL: Object.freeze({
    id: 'NEUTRAL',
    headerBorderClass: 'border-slate-200 dark:border-slate-800',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/80 dark:border-indigo-800/60 text-indigo-800 dark:text-indigo-200',
    levelBadgeClass:
      'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200/80 dark:border-indigo-800/60 text-indigo-900 dark:text-indigo-200',
    levelIconClass: 'text-indigo-600 dark:text-indigo-400',
    xpBarClass: 'bg-indigo-600 dark:bg-indigo-500',
    contrast: Object.freeze({
      lightBgHex: '#eef2ff',
      lightTextHex: '#3730a3',
      darkBgHex: '#1e1b4b',
      darkTextHex: '#c7d2fe',
      baseHex: '#4f46e5',
    }),
  }),
});

export function getEraAccent(era: CivilizationEra | string | unknown): EraAccentTheme {
  switch (era) {
    case 'STONE_AGE':
      return ERA_ACCENT_THEMES.STONE_AGE;
    case 'BRONZE_AGE':
      return ERA_ACCENT_THEMES.BRONZE_AGE;
    case 'IRON_AGE':
      return ERA_ACCENT_THEMES.IRON_AGE;
    case 'CLASSICAL':
      return ERA_ACCENT_THEMES.CLASSICAL;
    case 'MEDIEVAL':
      return ERA_ACCENT_THEMES.MEDIEVAL;
    case 'RENAISSANCE':
      return ERA_ACCENT_THEMES.RENAISSANCE;
    case 'INDUSTRIAL':
      return ERA_ACCENT_THEMES.INDUSTRIAL;
    default:
      return ERA_ACCENT_THEMES.NEUTRAL;
  }
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const toLinear = (channel: number): number => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };
  const relativeLuminance = (hex: string): number => {
    const normalized = hex.replace('#', '');
    const r = parseInt(normalized.slice(0, 2), 16);
    const g = parseInt(normalized.slice(2, 4), 16);
    const b = parseInt(normalized.slice(4, 6), 16);
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  };

  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}
