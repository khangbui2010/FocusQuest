/**
 * Static offline credits for streamed Tier B ambience recordings (P9.2).
 * Stored locally so mandatory attribution (e.g. CC BY 3.0 Wind) always displays
 * in Settings -> Credits even when offline or before any manifest fetch.
 */

import type { AmbienceAssetLicense, AmbienceKind } from '../types/ambience.ts';

export interface AmbienceCreditEntry {
  readonly id: AmbienceKind;
  readonly title: string;
  readonly creator: string;
  readonly loopAuthor?: string;
  readonly license: AmbienceAssetLicense;
  readonly licenseUrl: string;
  readonly sourceUrl: string;
  readonly loopSourceUrl?: string;
  readonly modified: boolean;
  readonly attributionRequired: boolean;
  readonly attribution: string;
}

export const AMBIENCE_CREDITS: readonly AmbienceCreditEntry[] = Object.freeze([
  {
    id: 'rain',
    title: 'Rain on Window Loop',
    creator: 'alxl',
    license: 'CC0-1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl: 'https://opengameart.org/content/rain-on-window-loop',
    modified: true,
    attributionRequired: false,
    attribution:
      '"Rain on Window Loop" by alxl — CC0-1.0 (https://opengameart.org/content/rain-on-window-loop). Modified (high-pass filtered, loop crossfaded, Opus encoded).',
  },
  {
    id: 'wind',
    title: 'Wind, Synthesized, A',
    creator: 'Jonathan Shaw (InspectorJ)',
    loopAuthor: 'AntumDeluge ("Wind Loop")',
    license: 'CC-BY-3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    sourceUrl: 'https://freesound.org/people/InspectorJ/sounds/376415/',
    loopSourceUrl: 'https://opengameart.org/content/wind-loop',
    modified: true,
    attributionRequired: true,
    attribution:
      '"Wind, Synthesized, A" by Jonathan Shaw (InspectorJ) (https://freesound.org/people/InspectorJ/sounds/376415/), loop edited by AntumDeluge ("Wind Loop", https://opengameart.org/content/wind-loop) — Licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Modified (high-pass filtered, seamless loop crossfade, Opus encoded).',
  },
  {
    id: 'campfire',
    title: 'Ambiance_Campfire_Loop_Stereo',
    creator: 'Nox_Sound',
    license: 'CC0-1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl: 'https://freesound.org/s/558967/',
    modified: true,
    attributionRequired: false,
    attribution:
      '"Ambiance_Campfire_Loop_Stereo" by Nox_Sound — CC0-1.0 (https://freesound.org/s/558967/). Modified (mono downmix, high-pass filtered, loop crossfaded, Opus encoded).',
  },
]);
