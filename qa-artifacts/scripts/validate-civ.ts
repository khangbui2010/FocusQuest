import { readFileSync } from 'node:fs';
import { sanitizeCivilizationState, validateCivilizationState } from '../../src/core/civilization/civilizationState.ts';

const raw = JSON.parse(readFileSync('qa-artifacts/debug-civ.json', 'utf8'));
console.log('validate:', JSON.stringify(validateCivilizationState(raw), null, 2).slice(0, 3000));
console.log('sanitize isNull:', sanitizeCivilizationState(raw) === null);
