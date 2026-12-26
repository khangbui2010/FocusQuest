import { SessionMode, SessionSnapshot, PomodoroConfig } from './session.ts';
import { FocusProfile } from './profiles.ts';
import { PlayerEconomy } from './economy.ts';
import { DailyStatRecord, UserSettings } from './storageSchema.ts';
import { GridCoordinate } from '../core/civilization/types.ts';
import {
  BuildingInstance,
  CivilizationEra,
  InventoryItemStack,
  PathConnectionEdgeSpec,
  PathPlacementSpec,
} from '../core/civilization/buildingTypes.ts';
import { CivilizationState } from '../core/civilization/civilizationState.ts';
import { EraAdvanceCheckItem } from '../core/civilization/eraRules.ts';
import { SupportedLocale } from '../i18n/types.ts';
import { MusicPlayerState, MusicTrack, RepeatMode } from './music.ts';
import { AmbienceState, AmbienceStateResponseData } from './ambience.ts';
import { QuestPeriod, QuestResetCountdown, QuestState } from './quests.ts';
import {
  GetAwardsStateResponseData,
  MarkAwardsSeenPayload,
  MarkAwardsSeenResponseData,
} from './awards.ts';
import { ErrorParams } from './errors.ts';
import { AnyVillager } from '../core/civilization/villager.ts';
import { ConstructionJob } from '../core/civilization/jobs.ts';
import { AnyVillagerRole, VillagerRole } from '../ui/components/civilization/spriteRegistry.ts';
import { ThemeMode } from '../core/theme/themeMode.ts';
import { GraphicsSettings } from '../core/graphics/graphicsSettings.ts';

export type MessageAction =
  | 'START_SESSION'
  | 'PAUSE_SESSION'
  | 'RESUME_SESSION'
  | 'GIVE_UP_SESSION'
  | 'FINISH_STOPWATCH'
  | 'ADVANCE_POMODORO_STAGE'
  | 'SKIP_POMODORO_BREAK'
  | 'GET_SESSION_STATE'
  | 'GET_PROFILES'
  | 'GET_ACTIVE_PROFILE'
  | 'SWITCH_PROFILE'
  | 'CREATE_PROFILE'
  | 'RENAME_PROFILE'
  | 'DELETE_PROFILE'
  | 'ADD_DOMAIN'
  | 'REMOVE_DOMAIN'
  | 'GET_ECONOMY'
  | 'GET_DAILY_STATS'
  | 'HEARTBEAT'
  | 'RESET_SESSION'
  | 'GET_CIVILIZATION_STATE'
  | 'PLACE_BUILDING'
  | 'PURCHASE_BUILDINGS'
  | 'CONFIRM_PLACEMENTS'
  | 'REMOVE_PATHS'
  | 'UPDATE_PATH_CONNECTIONS'
  | 'REMOVE_BUILDING'
  | 'UPGRADE_BUILDING'
  | 'UPGRADE_BUILDING_TO_LEVEL'
  | 'EXPAND_LAND'
  | 'RECRUIT_VILLAGER'
  | 'CANCEL_CONSTRUCTION_JOB'
  | 'SELECT_FOUNDER'
  | 'GET_ERA_ADVANCE_STATUS'
  | 'ADVANCE_ERA'
  | 'GET_QUEST_STATE'
  | 'CLAIM_QUEST_REWARD'
  | 'GET_AWARDS_STATE'
  | 'MARK_AWARDS_SEEN'
  | 'SET_LANGUAGE'
  | 'SET_CHIME_ENABLED'
  | 'SET_MUSIC_PLAYER_EXPANDED'
  | 'SET_THEME_MODE'
  | 'SET_GRAPHICS_SETTINGS'
  | 'MUSIC_GET_STATE'
  | 'MUSIC_PLAY'
  | 'MUSIC_PAUSE'
  | 'MUSIC_RESUME'
  | 'MUSIC_STOP'
  | 'MUSIC_NEXT'
  | 'MUSIC_PREVIOUS'
  | 'MUSIC_SEEK'
  | 'MUSIC_SET_VOLUME'
  | 'MUSIC_SET_SHUFFLE'
  | 'MUSIC_SET_REPEAT'
  | 'MUSIC_REFRESH_CATALOG'
  | 'AMBIENCE_GET_STATE'
  | 'AMBIENCE_SET_STATE'
  | 'AMBIENCE_STOP'
  | 'EXPORT_SAVE'
  | 'IMPORT_SAVE'
  | 'UNDO_IMPORT_SAVE'
  | 'GET_BACKUP_INFO'
  | 'GET_BLOCKING_DIAGNOSTICS';

export interface StartSessionPayload {
  mode: SessionMode;
  targetMinutes: number; // 0 for Stopwatch
  profileId: string;
  pomodoroConfig?: PomodoroConfig;
  assignedJobIds?: readonly string[];
  autoContinueJobs?: boolean;
}

export interface SwitchProfilePayload {
  profileId: string;
}

export interface CreateProfilePayload {
  name: string;
  initialDomains?: string[];
}

export interface RenameProfilePayload {
  profileId: string;
  newName: string;
}

export interface DeleteProfilePayload {
  profileId: string;
  replacementActiveProfileId?: string;
}

export interface DomainModificationPayload {
  profileId: string;
  domainPattern: string;
}

export interface PlaceBuildingPayload {
  buildingDefinitionId: string;
  position: GridCoordinate;
}

export interface PurchaseBuildingsPayload {
  definitionId: string;
  quantity: number;
  expectedEra: CivilizationEra;
  clientTxId: string;
}

export interface ConfirmPlacementItem {
  definitionId: string;
  position: GridCoordinate;
}

export interface ConfirmPlacementsPayload {
  placements: readonly ConfirmPlacementItem[];
  paths?: readonly PathPlacementSpec[];
  expectedEra: CivilizationEra;
  clientTxId: string;
}

export interface RemovePathsPayload {
  coords: readonly GridCoordinate[];
  expectedEra: CivilizationEra;
  clientTxId: string;
}

export interface UpdatePathConnectionsPayload {
  edges: readonly PathConnectionEdgeSpec[];
  expectedEra: CivilizationEra;
  clientTxId: string;
}

export interface RemoveBuildingPayload {
  buildingInstanceId: string;
}

export interface UpgradeBuildingPayload {
  buildingId: string;
  expectedLevel: number;
}

export interface UpgradeBuildingToLevelPayload {
  buildingId: string;
  expectedLevel: number;
  targetLevel: number;
}

export interface ExpandLandPayload {
  origin: GridCoordinate;
}

export interface RecruitVillagerPayload {
  role: AnyVillagerRole;
}

export interface CancelConstructionJobPayload {
  jobId: string;
}

export interface SelectFounderPayload {
  role: VillagerRole;
}

export interface ClaimQuestRewardPayload {
  period: QuestPeriod;
  questId: string;
}

export interface SetLanguagePayload {
  language: SupportedLocale;
}

export interface SetChimeEnabledPayload {
  enabled: boolean;
}

export interface SetMusicPlayerExpandedPayload {
  expanded: boolean;
}

export interface SetThemeModePayload {
  themeMode: ThemeMode;
}

export interface SetGraphicsSettingsPayload {
  graphics: GraphicsSettings;
}

export interface MusicPlayPayload {
  trackId?: string;
}

export interface MusicSeekPayload {
  positionSec: number;
}

export interface MusicSetVolumePayload {
  volume: number;
  muted?: boolean;
}

export interface MusicSetShufflePayload {
  enabled: boolean;
}

export interface MusicSetRepeatPayload {
  mode: RepeatMode;
}

export interface MusicStateResponseData {
  state: MusicPlayerState;
  catalog: readonly MusicTrack[];
}

export interface AmbienceSetStatePayload {
  state: AmbienceState;
}

export type { AmbienceStateResponseData };

export interface PlaceBuildingResponseData {
  building: BuildingInstance;
  civilizationState: CivilizationState;
  economy: PlayerEconomy;
  job?: ConstructionJob;
}

export interface PurchaseBuildingsResponseData {
  civilizationState: CivilizationState;
  economy: PlayerEconomy;
  purchasedCount: number;
  totalCoinsSpent: number;
  item: InventoryItemStack;
}

export interface ConfirmPlacementsResponseData {
  civilizationState: CivilizationState;
  placedBuildings: readonly BuildingInstance[];
  createdJobs: readonly ConstructionJob[];
  placedPathsCount?: number;
  overwrittenPathCount?: number;
  returnedPathCount?: number;
}

export interface RemovePathsResponseData {
  civilizationState: CivilizationState;
  removedCount: number;
  returnedPathCount: number;
}

export interface UpdatePathConnectionsResponseData {
  civilizationState: CivilizationState;
  updatedEdgeCount: number;
  updatedTileCount: number;
}

export interface RemoveBuildingResponseData {
  removedBuildingId: string;
  civilizationState: CivilizationState;
  economy?: PlayerEconomy;
  refundedCoins?: number;
}

export interface UpgradeBuildingResponseData {
  civilizationState: CivilizationState;
  economy: PlayerEconomy;
  building: BuildingInstance;
  newLevel: number;
  cost: number;
  job?: ConstructionJob;
}

export interface UpgradeBuildingToLevelResponseData {
  civilizationState: CivilizationState;
  economy: PlayerEconomy;
  building: BuildingInstance;
  fromLevel: number;
  targetLevel: number;
  totalCost: number;
  createdJobs: readonly ConstructionJob[];
}

export interface ExpandLandResponseData {
  newChunk: GridCoordinate;
  civilizationState: CivilizationState;
  economy: PlayerEconomy;
  cost: number;
  job?: ConstructionJob;
}

export interface RecruitVillagerResponseData {
  villager: AnyVillager;
  civilizationState: CivilizationState;
  economy: PlayerEconomy;
  cost: number;
}

export interface CancelConstructionJobResponseData {
  cancelledJobIds: readonly string[];
  refundedCoins: number;
  civilizationState: CivilizationState;
  economy: PlayerEconomy;
}

export interface SelectFounderResponseData {
  founderRole: VillagerRole;
  civilizationState: CivilizationState;
}

export interface AdvanceEraPayload {
  fromEra: CivilizationEra;
  targetEra: CivilizationEra;
}

export interface EraAdvanceStatusResponseData {
  enabled: boolean;
  currentEra: CivilizationEra;
  nextEra: CivilizationEra | null;
  eligible: boolean;
  feeCoins: number;
  checks: readonly EraAdvanceCheckItem[];
  inventoryRefundCoins?: number;
  refundedItemCount?: number;
  cappedByRelease?: boolean;
  releaseMaxEra?: CivilizationEra;
}

export interface AdvanceEraResponseData {
  previousEra: CivilizationEra;
  newEra: CivilizationEra;
  civilizationState: CivilizationState;
  economy: PlayerEconomy;
  cost: number;
  inventoryRefundCoins?: number;
  refundedItemCount?: number;
}

export interface GetQuestStateResponseData {
  questState: QuestState;
  resetCountdown: QuestResetCountdown;
  unclaimedCount: number;
}

export interface ClaimQuestRewardResponseData {
  questState: QuestState;
  economy: PlayerEconomy;
  claimedCoins: number;
  claimedXp: number;
}

export interface ExportSaveResponseData {
  filename: string;
  json: string;
  byteSize: number;
  exportedAt: string;
  schemaVersion: number;
  civilizationSchemaVersion: number | null;
  exportedKeys: readonly string[];
}

export interface ImportSavePayload {
  rawJson: string;
}

export interface ImportSaveResponseData {
  migratedFromVersion: number;
  currentSchemaVersion: number;
  importedKeys: readonly string[];
  tutorialAutoCompleted: boolean;
  hasUndoSnapshot: boolean;
}

export interface UndoImportSaveResponseData {
  restoredKeys: readonly string[];
}

export interface BackupInfoResponseData {
  hasActiveSession: boolean;
  hasUndoSnapshot: boolean;
  undoSavedAt: string | null;
  schemaVersion: number;
  civilizationSchemaVersion: number;
  era: CivilizationEra;
  buildingCount: number;
  villagerCount: number;
  storageBytesUsed: number;
  exportableKeys: readonly string[];
  excludedKeys: readonly string[];
}

export type ExtensionMessage =
  | { action: 'START_SESSION'; payload: StartSessionPayload }
  | { action: 'PAUSE_SESSION' }
  | { action: 'RESUME_SESSION' }
  | { action: 'GIVE_UP_SESSION' }
  | { action: 'FINISH_STOPWATCH' }
  | { action: 'ADVANCE_POMODORO_STAGE' }
  | { action: 'SKIP_POMODORO_BREAK' }
  | { action: 'GET_SESSION_STATE' }
  | { action: 'GET_PROFILES' }
  | { action: 'GET_ACTIVE_PROFILE' }
  | { action: 'SWITCH_PROFILE'; payload: SwitchProfilePayload }
  | { action: 'CREATE_PROFILE'; payload: CreateProfilePayload }
  | { action: 'RENAME_PROFILE'; payload: RenameProfilePayload }
  | { action: 'DELETE_PROFILE'; payload: DeleteProfilePayload }
  | { action: 'ADD_DOMAIN'; payload: DomainModificationPayload }
  | { action: 'REMOVE_DOMAIN'; payload: DomainModificationPayload }
  | { action: 'GET_ECONOMY' }
  | { action: 'GET_DAILY_STATS' }
  | { action: 'HEARTBEAT' }
  | { action: 'RESET_SESSION' }
  | { action: 'GET_CIVILIZATION_STATE' }
  | { action: 'PLACE_BUILDING'; payload: PlaceBuildingPayload }
  | { action: 'PURCHASE_BUILDINGS'; payload: PurchaseBuildingsPayload }
  | { action: 'CONFIRM_PLACEMENTS'; payload: ConfirmPlacementsPayload }
  | { action: 'REMOVE_PATHS'; payload: RemovePathsPayload }
  | { action: 'UPDATE_PATH_CONNECTIONS'; payload: UpdatePathConnectionsPayload }
  | { action: 'REMOVE_BUILDING'; payload: RemoveBuildingPayload }
  | { action: 'UPGRADE_BUILDING'; payload: UpgradeBuildingPayload }
  | { action: 'UPGRADE_BUILDING_TO_LEVEL'; payload: UpgradeBuildingToLevelPayload }
  | { action: 'EXPAND_LAND'; payload: ExpandLandPayload }
  | { action: 'RECRUIT_VILLAGER'; payload: RecruitVillagerPayload }
  | { action: 'CANCEL_CONSTRUCTION_JOB'; payload: CancelConstructionJobPayload }
  | { action: 'SELECT_FOUNDER'; payload: SelectFounderPayload }
  | { action: 'GET_ERA_ADVANCE_STATUS' }
  | { action: 'ADVANCE_ERA'; payload: AdvanceEraPayload }
  | { action: 'GET_QUEST_STATE' }
  | { action: 'CLAIM_QUEST_REWARD'; payload: ClaimQuestRewardPayload }
  | { action: 'GET_AWARDS_STATE' }
  | { action: 'MARK_AWARDS_SEEN'; payload?: MarkAwardsSeenPayload }
  | { action: 'SET_LANGUAGE'; payload: SetLanguagePayload }
  | { action: 'SET_CHIME_ENABLED'; payload: SetChimeEnabledPayload }
  | { action: 'SET_MUSIC_PLAYER_EXPANDED'; payload: SetMusicPlayerExpandedPayload }
  | { action: 'SET_THEME_MODE'; payload: SetThemeModePayload }
  | { action: 'SET_GRAPHICS_SETTINGS'; payload: SetGraphicsSettingsPayload }
  | { action: 'MUSIC_GET_STATE' }
  | { action: 'MUSIC_PLAY'; payload?: MusicPlayPayload }
  | { action: 'MUSIC_PAUSE' }
  | { action: 'MUSIC_RESUME' }
  | { action: 'MUSIC_STOP' }
  | { action: 'MUSIC_NEXT' }
  | { action: 'MUSIC_PREVIOUS' }
  | { action: 'MUSIC_SEEK'; payload: MusicSeekPayload }
  | { action: 'MUSIC_SET_VOLUME'; payload: MusicSetVolumePayload }
  | { action: 'MUSIC_SET_SHUFFLE'; payload: MusicSetShufflePayload }
  | { action: 'MUSIC_SET_REPEAT'; payload: MusicSetRepeatPayload }
  | { action: 'MUSIC_REFRESH_CATALOG' }
  | { action: 'AMBIENCE_GET_STATE' }
  | { action: 'AMBIENCE_SET_STATE'; payload: AmbienceSetStatePayload }
  | { action: 'AMBIENCE_STOP' }
  | { action: 'EXPORT_SAVE' }
  | { action: 'IMPORT_SAVE'; payload: ImportSavePayload }
  | { action: 'UNDO_IMPORT_SAVE' }
  | { action: 'GET_BACKUP_INFO' }
  | { action: 'GET_BLOCKING_DIAGNOSTICS' };

export type { GetAwardsStateResponseData, MarkAwardsSeenPayload, MarkAwardsSeenResponseData };

export interface MessageResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  errorCode?: string;
  errorParams?: ErrorParams;
}

export interface FullSessionStateResponse {
  currentSession: SessionSnapshot | null;
  activeProfile: FocusProfile | null;
  economy: PlayerEconomy;
  todayStats: DailyStatRecord | null;
  isBlockingActive: boolean;
  lifetimeFocusMinutes?: number;
  settings?: UserSettings;
}
