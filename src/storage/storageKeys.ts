/**
 * Storage keys constant mapping for chrome.storage.local
 */

export const STORAGE_KEYS = {
  SCHEMA_VERSION: 'fq_schema_version',
  CURRENT_SESSION: 'fq_current_session',
  PROFILES: 'fq_profiles',
  ACTIVE_PROFILE_ID: 'fq_active_profile_id',
  ECONOMY: 'fq_economy',
  DAILY_STATS: 'fq_daily_stats',
  SETTINGS: 'fq_settings',
  SESSION_MARKER: 'fq_session_active_marker',
  CIVILIZATION: 'fq_civilization',
  CIVILIZATION_BACKUP: 'fq_civilization_backup',
  MUSIC_STATE: 'fq_music_state',
  MUSIC_CATALOG_CACHE: 'fq_music_catalog_cache',
  AMBIENCE_STATE: 'fq_ambience_state',
  QUESTS: 'fq_quests',
  AWARDS: 'fq_awards',
  SKY_CLOCK: 'fq_sky_clock',
  BUILD_DRAFT: 'fq_build_draft',
  TUTORIAL: 'fq_tutorial',
  PRE_IMPORT_BACKUP: 'fq_pre_import_backup',
} as const;

export type StorageKey = typeof STORAGE_KEYS[keyof typeof STORAGE_KEYS];
