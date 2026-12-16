/**
 * Persistence helpers for `fq_tutorial` (Chrome extension storage + Web Preview localStorage fallback).
 */

import { STORAGE_KEYS } from './storageKeys.ts';
import { sanitizeTutorialState } from '../core/tutorial/tutorialStateMachine.ts';
import { TutorialPersistedState } from '../core/tutorial/tutorialTypes.ts';

export async function readTutorialStateRaw(): Promise<unknown> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const result = await chrome.storage.local.get([STORAGE_KEYS.TUTORIAL]);
      return result?.[STORAGE_KEYS.TUTORIAL] ?? null;
    }
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEYS.TUTORIAL);
      return raw ? JSON.parse(raw) : null;
    }
  } catch {
    return null;
  }
  return null;
}

export async function readTutorialState(): Promise<TutorialPersistedState | null> {
  const raw = await readTutorialStateRaw();
  return sanitizeTutorialState(raw);
}

export async function writeTutorialState(state: TutorialPersistedState): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [STORAGE_KEYS.TUTORIAL]: state });
      return;
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.TUTORIAL, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota or headless test harness errors
  }
}
