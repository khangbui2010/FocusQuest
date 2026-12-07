import { SkyPhaseId, SkyState } from '../../core/visuals/dayNightCycle.ts';
import { TranslationKey, TranslationParams } from '../../i18n/types.ts';

export type TranslateFn = (key: TranslationKey, params?: TranslationParams) => string;

export function getSkyPhaseLabel(phase: SkyPhaseId, t: TranslateFn): string {
  switch (phase) {
    case 'morning':
      return t('sky.phase.morning');
    case 'afternoon':
      return t('sky.phase.afternoon');
    case 'dusk':
      return t('sky.phase.dusk');
    case 'evening':
      return t('sky.phase.evening');
    case 'night':
      return t('sky.phase.night');
    case 'dawn':
      return t('sky.phase.dawn');
    default:
      return t('sky.phase.morning');
  }
}

export function getSkyHudLabel(skyState: SkyState, t: TranslateFn): string {
  if (skyState.isAlwaysDay) {
    return t('sky.mode.alwaysDayShort');
  }
  return getSkyPhaseLabel(skyState.phase, t);
}
