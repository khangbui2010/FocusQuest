import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { X } from 'lucide-react';
import { Header } from './ui/components/Header.tsx';
import { Navbar, ActiveTab } from './ui/components/Navbar.tsx';
import { TimerView } from './ui/components/TimerView.tsx';
import { ProfileBottomSheet } from './ui/components/ProfileBottomSheet.tsx';
import { StatsView } from './ui/components/StatsView.tsx';
import { QuestView } from './ui/components/quests/QuestView.tsx';
import { AwardsView, AwardIcon } from './ui/components/awards/index.ts';
import { RewardHelpModal } from './ui/components/RewardHelpModal.tsx';
import { MusicPlayerSheet } from './ui/components/MusicPlayerSheet.tsx';
import { CivilizationScreen } from './ui/components/civilization/CivilizationScreen.tsx';
import { SpriteGallery } from './ui/components/civilization/SpriteGallery.tsx';
import { ErrorBoundary } from './ui/components/ErrorBoundary.tsx';
import {
  isChromeExtension,
  sendExtensionMessage,
  onStorageChange,
  getCivilizationStateClient,
  getMusicStateClient,
  getAmbienceStateClient,
  setAmbienceStateClient,
  stopAmbienceClient,
  getQuestStateClient,
  getAwardsStateClient,
} from './ui/services/extensionClient.ts';
import {
  executeSessionControlAction,
  skipPomodoroBreakAction,
} from './ui/services/sessionActions.ts';
import {
  isInFocusSession,
  resolveEffectiveTab,
  executeExitSessionAction,
} from './ui/utils/sessionNavigation.ts';
import {
  ClaimQuestRewardResponseData,
  FullSessionStateResponse,
  MusicStateResponseData,
} from './types/messages.ts';
import { SessionSnapshot, SessionMode, PomodoroConfig } from './types/session.ts';
import { FocusProfile } from './types/profiles.ts';
import { PlayerEconomy } from './types/economy.ts';
import { DailyStatRecord, UserSettings } from './types/storageSchema.ts';
import { BuildingInstance, CivilizationEra } from './core/civilization/buildingTypes.ts';
import { CivilizationState } from './core/civilization/civilizationState.ts';
import {
  getCappedCivilizationCoinBonusRate,
  getCivilizationEffectSummary,
} from './core/civilization/civilizationBonusHelper.ts';
import { MusicPlayerState, MusicTrack, RepeatMode } from './types/music.ts';
import {
  AmbienceDiagnosticSnapshot,
  AmbienceState,
  AmbienceStatusSnapshot,
} from './types/ambience.ts';
import { createDefaultAmbienceState } from './core/audio/ambience/presets.ts';
import { I18nProvider, useTranslation } from './i18n/I18nContext.tsx';
import { SupportedLocale, TranslationKey } from './i18n/types.ts';
import { resolveLocale, translate } from './i18n/translator.ts';
import { AwardIconSpec } from './types/awards.ts';
import { AppError, ErrorCode } from './types/errors.ts';
import { DEFAULT_SKY_CLOCK_MS, SkyState, resolveSkyState } from './core/visuals/dayNightCycle.ts';
import { useSkyClock } from './ui/hooks/useSkyClock.ts';
import { SettingsModal, SettingsModalSection } from './ui/components/SettingsModal.tsx';
import {
  CivilizationTutorialSignals,
} from './ui/components/civilization/CivilizationScreen.tsx';
import { TutorialOverlay } from './ui/components/TutorialOverlay.tsx';
import {
  TUTORIAL_CAMPFIRE_DEF_ID,
  getTutorialDynamicValues,
} from './core/tutorial/tutorialCatalog.ts';
import {
  advanceTutorialStep,
  deferTutorial,
  reconcileTutorialWithSignals,
  resolveInitialTutorialState,
  resolveTutorialPresentation,
  resumeDeferredTutorial,
  retreatTutorialStep,
  skipTutorial,
  startTutorialReplay,
} from './core/tutorial/tutorialStateMachine.ts';
import {
  TutorialPersistedState,
  TutorialRuntimeSignals,
} from './core/tutorial/tutorialTypes.ts';
import {
  readTutorialStateRaw,
  writeTutorialState,
} from './storage/tutorialStorage.ts';
import {
  ThemeMode,
  applyThemeToDocument,
  readCachedThemeMode,
  sanitizeThemeMode,
  subscribeSystemDarkPreference,
  writeCachedThemeMode,
} from './core/theme/themeMode.ts';
import {
  BuildingAnimationEffectLevel,
  DEFAULT_GRAPHICS_SETTINGS,
  DEFAULT_SKY_CLOCK_SPEED,
  GraphicsDiagnosticSnapshot,
  GraphicsSettings,
  MapAtmosphereEffectLevel,
  SHADOW_BUDGET_MS,
  ShadowEffectLevel,
  ShadowPerformanceMonitor,
  ShadowUpdateMetrics,
  SkyEffectLevel,
  sanitizeGraphicsSettings,
} from './core/graphics/graphicsSettings.ts';
import {
  SkyBackendKind,
  SkyPerformanceMonitor,
} from './core/graphics/shader/skyPerformanceMonitor.ts';
import {
  MapAtmosphereBackendKind,
  MapAtmospherePerformanceMonitor,
} from './core/graphics/shader/mapAtmospherePerformanceMonitor.ts';
import { BuildingAnimationPerformanceMonitor } from './core/graphics/shader/buildingAnimationPerformanceMonitor.ts';
import { isWebGL2Supported } from './core/graphics/shader/webglContext.ts';

interface AwardUnlockToastData {
  readonly key: string;
  readonly titleKey: string;
  readonly level: number;
  readonly isSingleLevel: boolean;
  readonly icon: AwardIconSpec;
}

const DEFAULT_ECONOMY: PlayerEconomy = {
  focusCoins: 120,
  totalXP: 450,
  level: 3,
};

const DEFAULT_PROFILE: FocusProfile = {
  id: 'profile-study-research',
  name: 'Study & Research',
  allowedDomains: [],
  isDefault: true,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

interface ProfilesResponseData {
  profiles: FocusProfile[];
  activeProfileId?: string;
  activeProfile?: FocusProfile | null;
}

const DEFAULT_MUSIC_STATE: MusicPlayerState = {
  status: 'IDLE',
  currentTrackId: null,
  positionSec: 0,
  durationSec: null,
  volume: 0.7,
  muted: false,
  shuffle: false,
  repeatMode: 'off',
  shuffledOrder: [],
  musicEnabled: false,
  catalogUpdatedAt: null,
  lastUpdatedAt: 0,
  lastError: null,
  lastErrorCode: null,
};

interface PopupShellProps {
  onToggleLanguage: (language: SupportedLocale) => Promise<void>;
  themeMode?: ThemeMode;
  onChangeThemeMode?: (themeMode: ThemeMode) => Promise<void>;
  graphicsSettings?: GraphicsSettings;
  onChangeGraphicsSettings?: (next: GraphicsSettings) => Promise<void>;
  autoReducedShadowLevel?: ShadowEffectLevel | null;
  onShadowRenderDuration?: (durationMs: number, level: ShadowEffectLevel) => void;
  onShadowUpdateMetrics?: (metrics: ShadowUpdateMetrics) => void;
  autoReducedSkyLevel?: SkyEffectLevel | null;
  onSkyBackendChange?: (backend: SkyBackendKind) => void;
  onSkyFrameRendered?: (durationMs: number, atMs: number) => void;
  onSkyContextLost?: () => void;
  onRestoreAutoReducedSky?: () => void;
  autoReducedAtmosphereLevel?: MapAtmosphereEffectLevel | null;
  onMapAtmosphereFrameRendered?: (durationMs: number, atMs: number) => void;
  onMapAtmosphereBackendChange?: (backend: MapAtmosphereBackendKind) => void;
  onRestoreAutoReducedAtmosphere?: () => void;
  autoReducedBuildingAnimationLevel?: BuildingAnimationEffectLevel | null;
  onBuildingAnimationTick?: (durationMs: number, atMs: number, activeCount: number) => void;
  onRestoreAutoReducedBuildingAnimation?: () => void;
  getGraphicsDiagnostics?: () => GraphicsDiagnosticSnapshot;
  getAmbienceDiagnostics?: () => AmbienceDiagnosticSnapshot;
  onRestoreAutoReducedShadows?: () => void;
  session: SessionSnapshot | null;
  economy: PlayerEconomy;
  activeProfile: FocusProfile | null;
  profiles: FocusProfile[];
  todayStats: DailyStatRecord | null;
  lifetimeFocusMinutes: number;
  isBlockingActive: boolean;
  isSessionActive: boolean;
  civEra: CivilizationEra;
  civBonusRate?: number;
  civBuildings?: readonly BuildingInstance[];
  civState?: CivilizationState | null;
  civStateVersion?: number;
  unclaimedQuestCount?: number;
  questStateVersion?: number;
  onUnclaimedQuestCountChange?: (count: number) => void;
  onQuestClaimed?: (result: ClaimQuestRewardResponseData) => void | Promise<void>;
  unseenAwardCount?: number;
  awardsStateVersion?: number;
  onUnseenAwardCountChange?: (count: number) => void;
  awardToast?: AwardUnlockToastData | null;
  onDismissAwardToast?: () => void;
  settings: UserSettings | null;
  isLoading: boolean;
  activeTab: ActiveTab;
  setActiveTab: React.Dispatch<React.SetStateAction<ActiveTab>>;
  isHelpOpen: boolean;
  setIsHelpOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isSettingsOpen?: boolean;
  setIsSettingsOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  settingsInitialSection?: SettingsModalSection;
  skyState?: SkyState;
  isProfileSheetOpen: boolean;
  setIsProfileSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isMusicExpanded: boolean;
  onToggleMusicExpanded: (expanded: boolean) => Promise<void>;
  musicState: MusicPlayerState;
  musicCatalog: readonly MusicTrack[];
  refreshState: () => Promise<void>;
  handleStartSession: (
    mode: SessionMode,
    targetMinutes: number,
    pomodoroConfig?: PomodoroConfig,
    jobAssignment?: {
      readonly assignedJobIds?: readonly string[];
      readonly autoContinueJobs?: boolean;
    }
  ) => Promise<void>;
  handlePauseSession: () => Promise<void>;
  handleResumeSession: () => Promise<void>;
  handleGiveUpSession: () => Promise<void>;
  handleFinishStopwatch: () => Promise<void>;
  handleSkipBreak: () => Promise<void>;
  handleResetSession: () => Promise<void>;
  handleSwitchProfile: (profileId: string) => Promise<void>;
  handleCreateProfile: (name: string) => Promise<void>;
  handleRenameProfile: (profileId: string, newName: string) => Promise<void>;
  handleDeleteProfile: (profileId: string) => Promise<void>;
  handleAddDomain: (profileId: string, domain: string) => Promise<void>;
  handleRemoveDomain: (profileId: string, domain: string) => Promise<void>;
  handleToggleChime: (enabled: boolean) => Promise<void>;
  handlePlayMusicTrack: (trackId?: string) => Promise<void>;
  handlePauseMusic: () => Promise<void>;
  handleResumeMusic: () => Promise<void>;
  handleStopMusic: () => Promise<void>;
  handleNextMusic: () => Promise<void>;
  handlePreviousMusic: () => Promise<void>;
  handleSeekMusic: (positionSec: number) => Promise<void>;
  handleSetMusicVolume: (volume: number, muted?: boolean) => Promise<void>;
  handleToggleMusicShuffle: (enabled: boolean) => Promise<void>;
  handleCycleMusicRepeat: (mode: RepeatMode) => Promise<void>;
  handleRefreshMusicCatalog: () => Promise<void>;
  ambienceState?: AmbienceState;
  ambienceStatus?: AmbienceStatusSnapshot | null;
  handleChangeAmbienceState?: (next: AmbienceState) => Promise<void>;
  handleStopAmbience?: () => Promise<void>;
  tutorialState?: TutorialPersistedState | null;
  tutorialSignals?: CivilizationTutorialSignals;
  onTutorialSignalsChange?: (signals: CivilizationTutorialSignals) => void;
  civCloseModalsSignal?: number;
  onTutorialNext?: () => void;
  onTutorialBack?: () => void;
  onTutorialSkip?: () => void;
  onTutorialLater?: () => void;
  onTutorialGoToFocus?: () => void;
  onTutorialExitAbandonedSession?: () => void;
  onReplayTutorial?: () => void;
  onResumeTutorial?: () => void;
}

export const PopupShell: React.FC<PopupShellProps> = ({
  onToggleLanguage,
  themeMode = 'system',
  onChangeThemeMode,
  graphicsSettings = DEFAULT_GRAPHICS_SETTINGS,
  onChangeGraphicsSettings,
  autoReducedShadowLevel = null,
  onShadowRenderDuration,
  onShadowUpdateMetrics,
  autoReducedSkyLevel = null,
  onSkyBackendChange,
  onSkyFrameRendered,
  onSkyContextLost,
  onRestoreAutoReducedSky,
  autoReducedAtmosphereLevel = null,
  onMapAtmosphereFrameRendered,
  onMapAtmosphereBackendChange,
  onRestoreAutoReducedAtmosphere,
  autoReducedBuildingAnimationLevel = null,
  onBuildingAnimationTick,
  onRestoreAutoReducedBuildingAnimation,
  getGraphicsDiagnostics,
  getAmbienceDiagnostics,
  onRestoreAutoReducedShadows,
  session,
  economy,
  activeProfile,
  profiles,
  todayStats,
  lifetimeFocusMinutes,
  isBlockingActive,
  isSessionActive,
  civEra,
  civBonusRate = 0,
  civBuildings,
  civState = null,
  civStateVersion = 0,
  unclaimedQuestCount = 0,
  questStateVersion = 0,
  onUnclaimedQuestCountChange,
  onQuestClaimed,
  unseenAwardCount = 0,
  awardsStateVersion = 0,
  onUnseenAwardCountChange,
  awardToast = null,
  onDismissAwardToast,
  settings,
  isLoading,
  activeTab,
  setActiveTab,
  isHelpOpen,
  setIsHelpOpen,
  isSettingsOpen,
  setIsSettingsOpen,
  settingsInitialSection,
  skyState = resolveSkyState(DEFAULT_SKY_CLOCK_MS),
  isProfileSheetOpen,
  setIsProfileSheetOpen,
  isMusicExpanded,
  onToggleMusicExpanded,
  musicState,
  musicCatalog,
  refreshState,
  handleStartSession,
  handlePauseSession,
  handleResumeSession,
  handleGiveUpSession,
  handleFinishStopwatch,
  handleSkipBreak,
  handleResetSession,
  handleSwitchProfile,
  handleCreateProfile,
  handleRenameProfile,
  handleDeleteProfile,
  handleAddDomain,
  handleRemoveDomain,
  handleToggleChime,
  handlePlayMusicTrack,
  handlePauseMusic,
  handleResumeMusic,
  handleStopMusic,
  handleNextMusic,
  handlePreviousMusic,
  handleSeekMusic,
  handleSetMusicVolume,
  handleToggleMusicShuffle,
  handleCycleMusicRepeat,
  handleRefreshMusicCatalog,
  ambienceState,
  ambienceStatus,
  handleChangeAmbienceState,
  handleStopAmbience,
  tutorialState = null,
  tutorialSignals,
  onTutorialSignalsChange,
  civCloseModalsSignal = 0,
  onTutorialNext,
  onTutorialBack,
  onTutorialSkip,
  onTutorialLater,
  onTutorialGoToFocus,
  onTutorialExitAbandonedSession,
  onReplayTutorial,
  onResumeTutorial,
}) => {
  const { locale, t } = useTranslation();
  const [internalSettingsOpen, setInternalSettingsOpen] = useState(false);
  const [internalSettingsSection, setInternalSettingsSection] =
    useState<SettingsModalSection>('main');
  const resolvedSettingsOpen =
    isSettingsOpen !== undefined ? isSettingsOpen : internalSettingsOpen;
  const resolvedSettingsSection = settingsInitialSection ?? internalSettingsSection;

  const openSettingsModal = (section: SettingsModalSection) => {
    setInternalSettingsSection(section);
    if (setIsSettingsOpen) {
      setIsSettingsOpen(true);
    } else {
      setInternalSettingsOpen(true);
    }
  };

  const closeSettingsModal = () => {
    setInternalSettingsSection('main');
    if (setIsSettingsOpen) {
      setIsSettingsOpen(false);
    } else {
      setInternalSettingsOpen(false);
    }
  };

  const inFocusSession = isInFocusSession(session);
  const effectiveTab = resolveEffectiveTab(activeTab, session);
  const showMusicPlayer = Boolean(
    session &&
      (session.status === 'RUNNING' || session.status === 'PAUSED') &&
      effectiveTab === 'focus'
  );

  const handleChangeTab = (nextTab: ActiveTab) => {
    if (inFocusSession && nextTab !== 'focus') return;
    setActiveTab(nextTab);
  };

  const civBuildCostDiscountRate = civState
    ? getCivilizationEffectSummary(civState).buildCostDiscount
    : 0;

  const fullTutorialSignals: TutorialRuntimeSignals = {
    activeTab: effectiveTab,
    sessionStatus: session?.status ?? null,
    sessionMode: session?.mode ?? null,
    focusCoins: economy.focusCoins,
    totalXP: economy.totalXP,
    lifetimeFocusMinutes,
    coinBonusRate: civBonusRate,
    buildCostDiscountRate: civBuildCostDiscountRate,
    playerLevel: economy.level,
    era: civEra,
    buildings: civState?.buildings,
    inventory: civState?.inventory,
    jobs: civState?.jobs,
    villagers: civState?.villagers,
    founderRole: civState?.founderRole,
    founderRetired: Boolean(civState?.founderRetired),
    grid: civState?.grid ?? null,
    hasCampfirePlaced: Boolean(
      civState?.buildings?.some((b) => b.definitionId === TUTORIAL_CAMPFIRE_DEF_ID)
    ),
    hasCampfireInInventory: Boolean(
      civState?.inventory?.some(
        (i) =>
          i.definitionId === TUTORIAL_CAMPFIRE_DEF_ID &&
          Array.isArray(i.paidUnitCoins) &&
          i.paidUnitCoins.length > 0
      )
    ),
    placedBuildingCount: civState?.buildings?.length ?? 0,
    isCatalogOpen: tutorialSignals?.isCatalogOpen ?? false,
    isShopBannerPlaceNowVisible: tutorialSignals?.isShopBannerPlaceNowVisible ?? false,
    isBuildBarOpen: tutorialSignals?.isBuildBarOpen ?? false,
    buildBarSelectedItemKey: tutorialSignals?.buildBarSelectedItemKey ?? null,
    buildBarDraftCount: tutorialSignals?.buildBarDraftCount ?? 0,
    inspectedBuildingDefId: tutorialSignals?.inspectedBuildingDefId ?? null,
    isFounderModalOpen: tutorialSignals?.isFounderModalOpen ?? false,
    isSettingsOpen: resolvedSettingsOpen,
    isHelpOpen,
    isProfileSheetOpen,
    isEraModalOpen: tutorialSignals?.isEraModalOpen ?? false,
  };

  const tutorialPresentation = tutorialState
    ? resolveTutorialPresentation(tutorialState, fullTutorialSignals)
    : null;

  const suggestedFocusMinutesForTutorial =
    tutorialState?.status === 'active' && tutorialState.stepId === 'c2_focus_setup'
      ? getTutorialDynamicValues({
          coinBonusRate: civBonusRate,
          buildCostDiscountRate: civBuildCostDiscountRate,
          playerCoins: economy.focusCoins,
          era: civEra,
        }).suggestedFocusMinutes
      : null;

  return (
    <div className="relative w-[400px] min-h-[580px] max-h-[600px] flex flex-col bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 overflow-hidden shadow-xl rounded-none">
      <Header
        economy={economy}
        activeProfile={activeProfile}
        onOpenProfiles={() => setIsProfileSheetOpen(true)}
        onOpenHelp={() => setIsHelpOpen(true)}
        onOpenSettings={setIsSettingsOpen ? () => openSettingsModal('main') : undefined}
        isBlockingActive={isBlockingActive}
        isSessionActive={isSessionActive}
        era={civEra}
        activeView={effectiveTab}
        onNavigateHome={inFocusSession ? undefined : () => handleChangeTab('map')}
      />

      {awardToast && (
        <div
          data-testid="award-unlock-toast"
          role="status"
          aria-live="polite"
          className="absolute top-12 left-3 right-3 z-40 flex items-center gap-2.5 px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white/95 dark:bg-slate-900/95 shadow-lg transition-opacity duration-150 motion-reduce:transition-none"
        >
          <AwardIcon
            icon={awardToast.icon}
            unlocked
            level={awardToast.level}
            isSingleLevel={awardToast.isSingleLevel}
            era={civEra}
            size={24}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 leading-none">
              {t('awards.toast.title')}
            </p>
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate mt-0.5">
              {awardToast.isSingleLevel
                ? t('awards.toast.bodySingle', {
                    title: t(awardToast.titleKey as TranslationKey),
                  })
                : t('awards.toast.body', {
                    title: t(awardToast.titleKey as TranslationKey),
                    level: awardToast.level,
                  })}
            </p>
          </div>
          {onDismissAwardToast && (
            <button
              type="button"
              data-testid="award-toast-dismiss"
              aria-label={t('awards.toast.dismissAria')}
              onClick={onDismissAwardToast}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      <main
        className={`flex-1 min-h-0 flex flex-col ${
          effectiveTab === 'map' ? 'overflow-hidden' : 'overflow-y-auto'
        }`}
      >
        {effectiveTab === 'map' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-3 py-1.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <h1 className="text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {t('home.title')}
              </h1>
            </div>
            <ErrorBoundary scope="section" locale={locale}>
              <CivilizationScreen
                lifetimeFocusMinutes={lifetimeFocusMinutes}
                session={session}
                refreshTrigger={civStateVersion}
                onStateMutated={refreshState}
                skyState={skyState}
                shadowLevel={autoReducedShadowLevel ?? graphicsSettings.effects.shadows}
                onShadowRenderDuration={onShadowRenderDuration}
                onShadowUpdateMetrics={onShadowUpdateMetrics}
                mapAtmosphereLevel={
                  autoReducedAtmosphereLevel ?? graphicsSettings.effects.mapAtmosphere
                }
                onMapAtmosphereFrameRendered={onMapAtmosphereFrameRendered}
                onMapAtmosphereBackendChange={onMapAtmosphereBackendChange}
                buildingAnimationLevel={
                  autoReducedBuildingAnimationLevel ?? graphicsSettings.effects.buildingAnimation
                }
                onBuildingAnimationTick={onBuildingAnimationTick}
                isMapVisible={effectiveTab === 'map'}
                onTutorialSignalsChange={onTutorialSignalsChange}
                closeModalsSignal={civCloseModalsSignal}
              />
            </ErrorBoundary>
          </div>
        )}

        {effectiveTab === 'quests' && (
          <QuestView
            refreshTrigger={questStateVersion}
            onUnclaimedCountChange={onUnclaimedQuestCountChange}
            onQuestClaimed={onQuestClaimed}
          />
        )}

        {effectiveTab === 'focus' && (
          <TimerView
            session={session}
            activeProfile={activeProfile}
            era={civEra}
            activeBonusRate={civBonusRate}
            isBonusLoading={false}
            civilizationState={civState}
            onStartSession={handleStartSession}
            onPauseSession={handlePauseSession}
            onResumeSession={handleResumeSession}
            onGiveUpSession={handleGiveUpSession}
            onFinishStopwatch={handleFinishStopwatch}
            onSkipBreak={handleSkipBreak}
            onResetSession={handleResetSession}
            onRefreshSession={refreshState}
            isLoading={isLoading}
            onOpenProfiles={() => setIsProfileSheetOpen(true)}
            onNavigateToMap={() => handleChangeTab('map')}
            chimeEnabled={settings?.chimeEnabled}
            onToggleChime={handleToggleChime}
            skyState={skyState}
            skyLevel={autoReducedSkyLevel ?? graphicsSettings.effects.sky}
            isSkyActive={effectiveTab === 'focus'}
            onSkyBackendChange={onSkyBackendChange}
            onSkyFrameRendered={onSkyFrameRendered}
            onSkyContextLost={onSkyContextLost}
            suggestedTargetMinutes={suggestedFocusMinutesForTutorial}
          />
        )}

        {effectiveTab === 'awards' && (
          <AwardsView
            refreshTrigger={awardsStateVersion}
            onUnseenCountChange={onUnseenAwardCountChange}
          />
        )}

        {effectiveTab === 'stats' && (
          <StatsView
            todayStats={todayStats}
            buildings={civBuildings}
            jobs={civState?.jobs}
            civilizationState={civState}
          />
        )}
      </main>

      {showMusicPlayer && (
        <MusicPlayerSheet
          isExpanded={isMusicExpanded}
          onToggleExpand={onToggleMusicExpanded}
          hasBottomNav={false}
          musicState={musicState}
          catalog={musicCatalog}
          onPlayTrack={handlePlayMusicTrack}
          onPause={handlePauseMusic}
          onResume={handleResumeMusic}
          onStop={handleStopMusic}
          onNext={handleNextMusic}
          onPrevious={handlePreviousMusic}
          onSeek={handleSeekMusic}
          onSetVolume={handleSetMusicVolume}
          onToggleShuffle={handleToggleMusicShuffle}
          onCycleRepeat={handleCycleMusicRepeat}
          onRefreshCatalog={handleRefreshMusicCatalog}
          onOpenCredits={() => openSettingsModal('credits')}
          ambienceState={ambienceState}
          ambienceStatus={ambienceStatus}
          onChangeAmbienceState={handleChangeAmbienceState}
          onStopAmbience={handleStopAmbience}
        />
      )}

      {!inFocusSession && (
        <Navbar
          activeTab={effectiveTab}
          onChangeTab={handleChangeTab}
          isSessionActive={isSessionActive}
          session={session}
          unclaimedQuestCount={unclaimedQuestCount}
          unseenAwardCount={unseenAwardCount}
        />
      )}

      <ProfileBottomSheet
        isOpen={isProfileSheetOpen}
        onClose={() => setIsProfileSheetOpen(false)}
        profiles={profiles}
        activeProfile={activeProfile}
        isSessionActive={isSessionActive}
        isLoading={isLoading}
        compactForTutorial={
          tutorialState?.status === 'active' && tutorialState.stepId === 'c2_active_profiles'
        }
        onSwitchProfile={handleSwitchProfile}
        onCreateProfile={handleCreateProfile}
        onRenameProfile={handleRenameProfile}
        onDeleteProfile={handleDeleteProfile}
        onAddDomain={handleAddDomain}
        onRemoveDomain={handleRemoveDomain}
      />

      <RewardHelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />

      <SettingsModal
        isOpen={resolvedSettingsOpen}
        onClose={closeSettingsModal}
        chimeEnabled={settings?.chimeEnabled !== false}
        onToggleChime={handleToggleChime}
        onChangeLanguage={onToggleLanguage}
        themeMode={themeMode}
        onChangeThemeMode={onChangeThemeMode}
        graphicsSettings={graphicsSettings}
        onChangeGraphicsSettings={onChangeGraphicsSettings}
        autoReducedShadowLevel={autoReducedShadowLevel}
        onRestoreAutoReducedShadows={onRestoreAutoReducedShadows}
        autoReducedSkyLevel={autoReducedSkyLevel}
        onRestoreAutoReducedSky={onRestoreAutoReducedSky}
        autoReducedAtmosphereLevel={autoReducedAtmosphereLevel}
        onRestoreAutoReducedAtmosphere={onRestoreAutoReducedAtmosphere}
        autoReducedBuildingAnimationLevel={autoReducedBuildingAnimationLevel}
        onRestoreAutoReducedBuildingAnimation={onRestoreAutoReducedBuildingAnimation}
        getGraphicsDiagnostics={getGraphicsDiagnostics}
        getAmbienceDiagnostics={getAmbienceDiagnostics}
        ambienceState={ambienceState}
        musicCatalog={musicCatalog}
        onRefreshCatalog={handleRefreshMusicCatalog}
        initialSection={resolvedSettingsSection}
        tutorialStatus={tutorialState?.status}
        onReplayTutorial={onReplayTutorial}
        onResumeTutorial={onResumeTutorial}
      />

      {tutorialState && tutorialPresentation && onTutorialNext && onTutorialBack && onTutorialSkip && onTutorialLater && (
        <TutorialOverlay
          state={tutorialState}
          presentation={tutorialPresentation}
          playerCoins={economy.focusCoins}
          coinBonusRate={civBonusRate}
          buildCostDiscountRate={civBuildCostDiscountRate}
          isCatalogOpen={fullTutorialSignals.isCatalogOpen}
          onNext={onTutorialNext}
          onBack={onTutorialBack}
          onSkip={onTutorialSkip}
          onLater={onTutorialLater}
          onGoToFocus={onTutorialGoToFocus}
          onExitAbandonedSession={onTutorialExitAbandonedSession}
        />
      )}
    </div>
  );
};

export interface AppProps {
  initialSession?: SessionSnapshot | null;
  initialTab?: ActiveTab;
  initialLocale?: SupportedLocale;
}

export const App: React.FC<AppProps> = ({
  initialSession,
  initialTab = 'map',
  initialLocale,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    resolveEffectiveTab(initialTab, initialSession ?? null)
  );
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProfileSheetOpen, setIsProfileSheetOpen] = useState(false);
  const [isMusicExpanded, setIsMusicExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const [session, setSession] = useState<SessionSnapshot | null>(initialSession ?? null);
  const [hasResolvedInitialSession, setHasResolvedInitialSession] = useState<boolean>(
    () => typeof document === 'undefined' || initialSession !== undefined
  );
  const isResettingRef = useRef(false);
  const sessionActionLockRef = useRef(false);
  const [economy, setEconomy] = useState<PlayerEconomy>(DEFAULT_ECONOMY);
  const [activeProfile, setActiveProfile] = useState<FocusProfile | null>(DEFAULT_PROFILE);
  const [profiles, setProfiles] = useState<FocusProfile[]>([DEFAULT_PROFILE]);
  const [todayStats, setTodayStats] = useState<DailyStatRecord | null>(null);
  const [lifetimeFocusMinutes, setLifetimeFocusMinutes] = useState<number>(0);
  const [isBlockingActive, setIsBlockingActive] = useState(false);
  const [civEra, setCivEra] = useState<CivilizationEra>('STONE_AGE');
  const [civBonusRate, setCivBonusRate] = useState<number>(0);
  const [civBuildings, setCivBuildings] = useState<readonly BuildingInstance[]>([]);
  const [civState, setCivState] = useState<CivilizationState | null>(null);
  const [civStateVersion, setCivStateVersion] = useState<number>(0);
  const [unclaimedQuestCount, setUnclaimedQuestCount] = useState<number>(0);
  const [questStateVersion, setQuestStateVersion] = useState<number>(0);
  const [unseenAwardCount, setUnseenAwardCount] = useState<number>(0);
  const [awardsStateVersion, setAwardsStateVersion] = useState<number>(0);
  const [awardToast, setAwardToast] = useState<AwardUnlockToastData | null>(null);
  const hasInitializedAwardsRef = useRef(false);
  const knownUnlockedTierKeysRef = useRef<Set<string>>(new Set());
  const awardToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => readCachedThemeMode());
  const [autoReducedShadowLevel, setAutoReducedShadowLevel] = useState<ShadowEffectLevel | null>(null);
  const shadowPerfMonitorRef = useRef<ShadowPerformanceMonitor | null>(null);
  if (!shadowPerfMonitorRef.current) {
    shadowPerfMonitorRef.current = new ShadowPerformanceMonitor();
  }
  const [autoReducedSkyLevel, setAutoReducedSkyLevel] = useState<SkyEffectLevel | null>(null);
  const skyPerfMonitorRef = useRef<SkyPerformanceMonitor | null>(null);
  if (!skyPerfMonitorRef.current) {
    skyPerfMonitorRef.current = new SkyPerformanceMonitor();
  }
  const skyBackendRef = useRef<SkyBackendKind>('css');
  const [autoReducedAtmosphereLevel, setAutoReducedAtmosphereLevel] =
    useState<MapAtmosphereEffectLevel | null>(null);
  const atmospherePerfMonitorRef = useRef<MapAtmospherePerformanceMonitor | null>(null);
  if (!atmospherePerfMonitorRef.current) {
    atmospherePerfMonitorRef.current = new MapAtmospherePerformanceMonitor();
  }
  const atmosphereBackendRef = useRef<MapAtmosphereBackendKind>('off');
  const [autoReducedBuildingAnimationLevel, setAutoReducedBuildingAnimationLevel] =
    useState<BuildingAnimationEffectLevel | null>(null);
  const buildingAnimPerfMonitorRef = useRef<BuildingAnimationPerformanceMonitor | null>(null);
  if (!buildingAnimPerfMonitorRef.current) {
    buildingAnimPerfMonitorRef.current = new BuildingAnimationPerformanceMonitor();
  }
  const webgl2AvailableRef = useRef<boolean | null>(null);
  const isMapVisibleForLongTasksRef = useRef<boolean>(false);
  const liveClockSpeed = sanitizeGraphicsSettings(settings?.graphics).skyClockSpeed ?? DEFAULT_SKY_CLOCK_SPEED;
  const { skyState } = useSkyClock({ session, clockSpeed: liveClockSpeed });
  const [musicState, setMusicState] = useState<MusicPlayerState>(DEFAULT_MUSIC_STATE);
  const [musicCatalog, setMusicCatalog] = useState<readonly MusicTrack[]>([]);
  const [ambienceState, setAmbienceState] = useState<AmbienceState>(() =>
    createDefaultAmbienceState(0)
  );
  const [ambienceStatus, setAmbienceStatus] = useState<AmbienceStatusSnapshot | null>(null);
  const ambienceSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ambiencePendingWriteRef = useRef<boolean>(false);
  const [hasResolvedInitialCiv, setHasResolvedInitialCiv] = useState<boolean>(
    () => typeof document === 'undefined' || initialSession !== undefined
  );
  const [tutorialState, setTutorialState] = useState<TutorialPersistedState | null>(null);
  const tutorialInitDoneRef = useRef<boolean>(false);
  const wasShopOpenInPreviewRef = useRef<boolean>(false);
  const autoOpenedProfilesStepRef = useRef<boolean>(false);
  const [civCloseModalsSignal, setCivCloseModalsSignal] = useState<number>(0);
  const [civTutorialSignals, setCivTutorialSignals] = useState<CivilizationTutorialSignals>({
    isCatalogOpen: false,
    isShopBannerPlaceNowVisible: false,
    isBuildBarOpen: false,
    buildBarSelectedItemKey: null,
    buildBarDraftCount: 0,
    inspectedBuildingDefId: null,
    isFounderModalOpen: false,
    isEraModalOpen: false,
  });
  const [locationHash, setLocationHash] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.hash : ''
  );

  const dismissAwardToast = useCallback(() => {
    if (awardToastTimerRef.current) {
      clearTimeout(awardToastTimerRef.current);
      awardToastTimerRef.current = null;
    }
    setAwardToast(null);
  }, []);

  const showAwardToast = useCallback((nextToast: AwardUnlockToastData) => {
    if (awardToastTimerRef.current) {
      clearTimeout(awardToastTimerRef.current);
      awardToastTimerRef.current = null;
    }
    setAwardToast(nextToast);
    if (typeof window !== 'undefined') {
      awardToastTimerRef.current = setTimeout(() => {
        setAwardToast(null);
        awardToastTimerRef.current = null;
      }, 4500);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (awardToastTimerRef.current) {
        clearTimeout(awardToastTimerRef.current);
        awardToastTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleHashChange = () => setLocationHash(window.location.hash);
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Sync state from background service worker / simulated state
  const refreshState = useCallback(async () => {
    try {
      const statePromise = sendExtensionMessage<FullSessionStateResponse>({
        action: 'GET_SESSION_STATE',
      }).then((stateRes) => {
        if (stateRes.success && stateRes.data) {
          const nextSession = stateRes.data.currentSession;
          setSession(nextSession);
          if (isInFocusSession(nextSession)) {
            setActiveTab('focus');
          }
          setEconomy(stateRes.data.economy);
          setActiveProfile(stateRes.data.activeProfile);
          setTodayStats(stateRes.data.todayStats);
          setLifetimeFocusMinutes(
            stateRes.data.lifetimeFocusMinutes ??
              stateRes.data.todayStats?.completedFocusMinutes ??
              0
          );
          setIsBlockingActive(Boolean(stateRes.data.isBlockingActive));
          if (stateRes.data.settings) {
            setSettings(stateRes.data.settings);
            setIsMusicExpanded(Boolean(stateRes.data.settings.musicPlayerExpanded));
            const resolvedThemeMode = sanitizeThemeMode(stateRes.data.settings.themeMode);
            setThemeMode(resolvedThemeMode);
            writeCachedThemeMode(resolvedThemeMode);
          }
        }
        setHasResolvedInitialSession(true);
        return stateRes;
      });

      const profilesPromise = sendExtensionMessage<FocusProfile[] | ProfilesResponseData>({
        action: 'GET_PROFILES',
      }).then((profilesRes) => {
        if (profilesRes.success && profilesRes.data) {
          if (Array.isArray(profilesRes.data)) {
            setProfiles(profilesRes.data);
          } else if (
            profilesRes.data &&
            Array.isArray((profilesRes.data as ProfilesResponseData).profiles)
          ) {
            setProfiles((profilesRes.data as ProfilesResponseData).profiles);
            if ((profilesRes.data as ProfilesResponseData).activeProfile) {
              setActiveProfile((profilesRes.data as ProfilesResponseData).activeProfile!);
            }
          }
        }
      });

      const civPromise = getCivilizationStateClient()
        .then((civRes) => {
          if (civRes.success && civRes.data) {
            setCivState(civRes.data);
            if (civRes.data.era) {
              setCivEra(civRes.data.era);
            }
            setCivBuildings(civRes.data.buildings);
            setCivBonusRate(getCappedCivilizationCoinBonusRate(civRes.data));
            setCivStateVersion((v) => v + 1);
          }
        })
        .finally(() => {
          setHasResolvedInitialCiv(true);
        });

      const musicPromise = getMusicStateClient().then((musicRes) => {
        if (musicRes.success && musicRes.data) {
          setMusicState(musicRes.data.state);
          setMusicCatalog(musicRes.data.catalog);
        }
      });

      const ambiencePromise = getAmbienceStateClient().then((ambRes) => {
        if (ambRes.success && ambRes.data && !ambiencePendingWriteRef.current) {
          setAmbienceState(ambRes.data.state);
          setAmbienceStatus(ambRes.data.status);
        }
      });

      const questPromise = getQuestStateClient().then((questRes) => {
        if (questRes.success && questRes.data) {
          setUnclaimedQuestCount(questRes.data.unclaimedCount);
          setQuestStateVersion((v) => v + 1);
        }
      });

      const awardsPromise = getAwardsStateClient().then((awardsRes) => {
        if (awardsRes.success && awardsRes.data) {
          const data = awardsRes.data;
          setUnseenAwardCount(data.unseenCount);
          setAwardsStateVersion((v) => v + 1);

          let latestNewUnlock: AwardUnlockToastData | null = null;
          for (const award of data.awards) {
            for (const tier of award.tiers) {
              if (!tier.unlocked) continue;
              const tierKey = `${award.id}:${tier.tier}`;
              if (!knownUnlockedTierKeysRef.current.has(tierKey)) {
                knownUnlockedTierKeysRef.current.add(tierKey);
                if (hasInitializedAwardsRef.current && !tier.seen) {
                  latestNewUnlock = {
                    key: tierKey,
                    titleKey: award.titleKey,
                    level: tier.tier,
                    isSingleLevel: award.isSingleLevel,
                    icon: award.icon,
                  };
                }
              }
            }
          }
          if (!hasInitializedAwardsRef.current) {
            hasInitializedAwardsRef.current = true;
          } else if (latestNewUnlock) {
            showAwardToast(latestNewUnlock);
          }
        }
      });

      await Promise.all([
        statePromise,
        profilesPromise,
        civPromise,
        musicPromise,
        ambiencePromise,
        questPromise,
        awardsPromise,
      ]);
    } catch {
      // Non-blocking fallback
    } finally {
      setHasResolvedInitialSession(true);
    }
  }, [showAwardToast]);

  const handleQuestClaimed = useCallback(
    async (result: ClaimQuestRewardResponseData) => {
      setEconomy(result.economy);
      await refreshState();
    },
    [refreshState]
  );

  useEffect(() => {
    refreshState();
    const unsubscribe = onStorageChange(() => {
      refreshState();
    });
    return unsubscribe;
  }, [refreshState]);

  const updateAndPersistTutorial = useCallback((next: TutorialPersistedState) => {
    setTutorialState(next);
    void writeTutorialState(next);
  }, []);

  useEffect(() => {
    if (!hasResolvedInitialSession || !hasResolvedInitialCiv || tutorialInitDoneRef.current) {
      return;
    }
    tutorialInitDoneRef.current = true;
    let cancelled = false;
    void readTutorialStateRaw().then((storedRaw) => {
      if (cancelled) return;
      const { state, needsPersist } = resolveInitialTutorialState({
        storedRaw,
        economy,
        lifetimeFocusMinutes,
        civState,
      });
      setTutorialState(state);
      if (needsPersist) {
        void writeTutorialState(state);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hasResolvedInitialSession, hasResolvedInitialCiv, economy, lifetimeFocusMinutes, civState]);

  const isSessionActiveForTutorial = Boolean(
    session &&
      session.status !== 'IDLE' &&
      session.status !== 'COMPLETED' &&
      session.status !== 'ABANDONED' &&
      session.status !== 'INTERRUPTED'
  );

  useEffect(() => {
    if (!tutorialState || tutorialState.status !== 'active') return;
    const effectiveTabForReconcile = resolveEffectiveTab(activeTab, session);
    const buildCostDiscountRate = civState
      ? getCivilizationEffectSummary(civState).buildCostDiscount
      : 0;
    const signals: TutorialRuntimeSignals = {
      activeTab: effectiveTabForReconcile,
      sessionStatus: session?.status ?? null,
      sessionMode: session?.mode ?? null,
      focusCoins: economy.focusCoins,
      totalXP: economy.totalXP,
      lifetimeFocusMinutes,
      coinBonusRate: civBonusRate,
      buildCostDiscountRate,
      playerLevel: economy.level,
      era: civEra,
      buildings: civState?.buildings,
      inventory: civState?.inventory,
      jobs: civState?.jobs,
      villagers: civState?.villagers,
      founderRole: civState?.founderRole,
      founderRetired: Boolean(civState?.founderRetired),
      grid: civState?.grid ?? null,
      hasCampfirePlaced: Boolean(
        civState?.buildings?.some((b) => b.definitionId === TUTORIAL_CAMPFIRE_DEF_ID)
      ),
      hasCampfireInInventory: Boolean(
        civState?.inventory?.some(
          (i) =>
            i.definitionId === TUTORIAL_CAMPFIRE_DEF_ID &&
            Array.isArray(i.paidUnitCoins) &&
            i.paidUnitCoins.length > 0
        )
      ),
      placedBuildingCount: civState?.buildings?.length ?? 0,
      isCatalogOpen: civTutorialSignals.isCatalogOpen,
      isShopBannerPlaceNowVisible: civTutorialSignals.isShopBannerPlaceNowVisible,
      isBuildBarOpen: civTutorialSignals.isBuildBarOpen,
      buildBarSelectedItemKey: civTutorialSignals.buildBarSelectedItemKey,
      buildBarDraftCount: civTutorialSignals.buildBarDraftCount,
      inspectedBuildingDefId: civTutorialSignals.inspectedBuildingDefId,
      isFounderModalOpen: civTutorialSignals.isFounderModalOpen,
      isSettingsOpen,
      isHelpOpen,
      isProfileSheetOpen,
      isEraModalOpen: civTutorialSignals.isEraModalOpen,
    };
    const next = reconcileTutorialWithSignals(tutorialState, signals);
    if (next !== tutorialState) {
      if (
        (tutorialState.stepId === 'c3_buy_campfire' ||
          tutorialState.stepId === 'c3_reopen_shop') &&
        next.stepId === 'c3_repeat_loop'
      ) {
        setCivCloseModalsSignal((n) => n + 1);
      }
      if (
        tutorialState.stepId !== 'c2_focus_setup' &&
        next.stepId === 'c2_focus_setup' &&
        (tutorialState.stepId === 'c2_finish_session' ||
          tutorialState.stepId === 'c2_map_coins' ||
          tutorialState.stepId === 'c3_reopen_shop' ||
          tutorialState.stepId === 'c3_buy_campfire' ||
          tutorialState.stepId === 'c3_select_campfire')
      ) {
        setCivCloseModalsSignal((n) => n + 1);
        if (
          !isSessionActiveForTutorial &&
          session?.status !== 'ABANDONED' &&
          session?.status !== 'INTERRUPTED'
        ) {
          setActiveTab('focus');
        }
      }
      updateAndPersistTutorial(next);
    }
  }, [
    tutorialState,
    activeTab,
    session,
    economy.focusCoins,
    economy.totalXP,
    economy.level,
    lifetimeFocusMinutes,
    civBonusRate,
    civEra,
    civState,
    civTutorialSignals,
    isSettingsOpen,
    isHelpOpen,
    isProfileSheetOpen,
    isSessionActiveForTutorial,
    updateAndPersistTutorial,
  ]);

  useEffect(() => {
    if (tutorialState?.status === 'active' && tutorialState.stepId === 'c1_shop_preview') {
      if (civTutorialSignals.isCatalogOpen) {
        wasShopOpenInPreviewRef.current = true;
      } else if (wasShopOpenInPreviewRef.current) {
        wasShopOpenInPreviewRef.current = false;
        updateAndPersistTutorial(advanceTutorialStep(tutorialState));
      }
      return;
    }
    wasShopOpenInPreviewRef.current = false;
  }, [tutorialState, civTutorialSignals.isCatalogOpen, updateAndPersistTutorial]);

  useEffect(() => {
    if (tutorialState?.status === 'active' && tutorialState.stepId === 'c2_active_profiles') {
      if (!autoOpenedProfilesStepRef.current) {
        autoOpenedProfilesStepRef.current = true;
        if (!isSessionActiveForTutorial && activeTab !== 'focus') {
          setActiveTab('focus');
        }
        if (!isProfileSheetOpen) {
          setIsProfileSheetOpen(true);
        }
      }
      return;
    }
    autoOpenedProfilesStepRef.current = false;
  }, [
    tutorialState?.status,
    tutorialState?.stepId,
    isSessionActiveForTutorial,
    activeTab,
    isProfileSheetOpen,
  ]);

  const handleTutorialNext = useCallback(() => {
    if (!tutorialState) return;
    const currentStep = tutorialState.stepId;
    if (currentStep === 'c1_shop_preview' && civTutorialSignals.isCatalogOpen) {
      wasShopOpenInPreviewRef.current = false;
      setCivCloseModalsSignal((n) => n + 1);
    }
    if (currentStep === 'c2_active_profiles') {
      setIsProfileSheetOpen(false);
    }
    if (currentStep === 'c2_finish_session' && session?.status === 'COMPLETED') {
      const nextCompleted = advanceTutorialStep(tutorialState);
      updateAndPersistTutorial(nextCompleted);
      void handleResetSession();
      return;
    }
    if (currentStep === 'c3_upgrade_cost') {
      setCivCloseModalsSignal((n) => n + 1);
    }
    if (currentStep === 'c4_quests' && activeTab !== 'quests' && !isSessionActiveForTutorial) {
      setActiveTab('quests');
      return;
    }
    if (
      currentStep === 'c3_next_goals' &&
      civTutorialSignals.isCatalogOpen
    ) {
      setCivCloseModalsSignal((n) => n + 1);
    }
    const next = advanceTutorialStep(tutorialState);
    if (
      (next.stepId === 'c2_active_profiles' || next.stepId === 'c2_focus_setup') &&
      activeTab !== 'focus' &&
      !isSessionActiveForTutorial
    ) {
      setActiveTab('focus');
    }
    updateAndPersistTutorial(next);
  }, [
    tutorialState,
    session?.status,
    civTutorialSignals.isCatalogOpen,
    activeTab,
    isSessionActiveForTutorial,
    updateAndPersistTutorial,
  ]);

  const handleTutorialBack = useCallback(() => {
    if (!tutorialState) return;
    if (tutorialState.stepId === 'c2_active_profiles') {
      setIsProfileSheetOpen(false);
    }
    const prev = retreatTutorialStep(tutorialState);
    if (
      (prev.stepId === 'c1_header_stats' ||
        prev.stepId === 'c1_welcome' ||
        prev.stepId === 'c1_shop_preview' ||
        prev.stepId === 'c1_nav_focus' ||
        prev.stepId === 'c2_map_coins') &&
      activeTab !== 'map' &&
      !isSessionActiveForTutorial
    ) {
      setActiveTab('map');
    }
    if (
      (prev.stepId === 'c2_focus_setup' ||
        prev.stepId === 'c2_active_profiles' ||
        prev.stepId === 'c2_start_focus') &&
      activeTab !== 'focus' &&
      !isSessionActiveForTutorial
    ) {
      setActiveTab('focus');
    }
    if (prev.stepId === 'c3_select_campfire') {
      setCivCloseModalsSignal((n) => n + 1);
    }
    updateAndPersistTutorial(prev);
  }, [tutorialState, activeTab, isSessionActiveForTutorial, updateAndPersistTutorial]);

  const handleTutorialSkip = useCallback(() => {
    if (!tutorialState) return;
    setIsProfileSheetOpen(false);
    updateAndPersistTutorial(skipTutorial(tutorialState));
  }, [tutorialState, updateAndPersistTutorial]);

  const handleTutorialLater = useCallback(() => {
    if (!tutorialState) return;
    setIsProfileSheetOpen(false);
    updateAndPersistTutorial(deferTutorial(tutorialState));
  }, [tutorialState, updateAndPersistTutorial]);

  const handleTutorialGoToFocus = useCallback(() => {
    if (!tutorialState) return;
    setIsProfileSheetOpen(false);
    setCivCloseModalsSignal((n) => n + 1);
    if (!isSessionActiveForTutorial) {
      setActiveTab('focus');
    }
    updateAndPersistTutorial({
      ...tutorialState,
      stepId: 'c2_focus_setup',
      updatedAt: Date.now(),
      giveUpRetryNotice: false,
    });
  }, [tutorialState, isSessionActiveForTutorial, updateAndPersistTutorial]);

  const handleReplayTutorial = useCallback(() => {
    setIsProfileSheetOpen(false);
    setCivCloseModalsSignal((n) => n + 1);
    if (!isSessionActiveForTutorial) {
      setActiveTab('map');
    }
    updateAndPersistTutorial(startTutorialReplay());
  }, [isSessionActiveForTutorial, updateAndPersistTutorial]);

  const handleResumeTutorial = useCallback(() => {
    if (!tutorialState) return;
    updateAndPersistTutorial(resumeDeferredTutorial(tutorialState));
  }, [tutorialState, updateAndPersistTutorial]);

  useEffect(() => {
    if (musicState.status !== 'PLAYING' || typeof window === 'undefined') {
      return;
    }
    const timer = window.setInterval(() => {
      void getMusicStateClient().then((res) => {
        if (res.success && res.data) {
          setMusicState(res.data.state);
          setMusicCatalog(res.data.catalog);
        }
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [musicState.status]);

  // Session Action Handlers
  const handleStartSession = async (
    mode: SessionMode,
    targetMinutes: number,
    pomodoroConfig?: PomodoroConfig,
    jobAssignment?: {
      readonly assignedJobIds?: readonly string[];
      readonly autoContinueJobs?: boolean;
    }
  ) => {
    setIsLoading(true);
    try {
      const res = await sendExtensionMessage({
        action: 'START_SESSION',
        payload: {
          mode,
          targetMinutes,
          profileId: activeProfile?.id || 'profile-study-research',
          pomodoroConfig,
          ...(jobAssignment?.assignedJobIds !== undefined
            ? { assignedJobIds: [...jobAssignment.assignedJobIds] }
            : {}),
          ...(jobAssignment?.autoContinueJobs !== undefined
            ? { autoContinueJobs: jobAssignment.autoContinueJobs }
            : {}),
        },
      });
      if (!res.success) {
        throw new AppError(
          (res.errorCode as ErrorCode) ?? 'ACTION_FAILED',
          res.error || 'Failed to start session.',
          res.errorParams
        );
      }
      await refreshState();
    } finally {
      setIsLoading(false);
    }
  };

  const runLockedSessionControl = async (fn: () => Promise<void>) => {
    if (sessionActionLockRef.current) return;
    sessionActionLockRef.current = true;
    setIsLoading(true);
    try {
      await fn();
    } finally {
      sessionActionLockRef.current = false;
      setIsLoading(false);
    }
  };

  const handlePauseSession = async () => {
    await runLockedSessionControl(() =>
      executeSessionControlAction(
        'PAUSE_SESSION',
        refreshState,
        'ACTION_FAILED',
        'Failed to pause session.'
      )
    );
  };

  const handleResumeSession = async () => {
    await runLockedSessionControl(() =>
      executeSessionControlAction(
        'RESUME_SESSION',
        refreshState,
        'ACTION_FAILED',
        'Failed to resume session.'
      )
    );
  };

  const handleGiveUpSession = async () => {
    await runLockedSessionControl(() =>
      executeSessionControlAction(
        'GIVE_UP_SESSION',
        refreshState,
        'ACTION_FAILED',
        'Failed to end session.'
      )
    );
  };

  const handleFinishStopwatch = async () => {
    await runLockedSessionControl(() =>
      executeSessionControlAction(
        'FINISH_STOPWATCH',
        refreshState,
        'ACTION_FAILED',
        'Failed to finish stopwatch session.'
      )
    );
  };

  const handleSkipBreak = async () => {
    await runLockedSessionControl(() => skipPomodoroBreakAction(refreshState));
  };

  const handleResetSession = async () => {
    if (isResettingRef.current) return;
    isResettingRef.current = true;
    setIsLoading(true);
    try {
      let didAdvanceTutorial = false;
      await executeExitSessionAction({
        sendReset: async () => {
          const res = await sendExtensionMessage({ action: 'RESET_SESSION' });
          if (
            res.success &&
            !didAdvanceTutorial &&
            tutorialState?.status === 'active' &&
            tutorialState.stepId === 'c2_finish_session' &&
            session?.status === 'COMPLETED'
          ) {
            didAdvanceTutorial = true;
            updateAndPersistTutorial(advanceTutorialStep(tutorialState));
          }
          return res;
        },
        refreshState,
        onNavigateToMap: () => setActiveTab('map'),
      });
    } finally {
      isResettingRef.current = false;
      setIsLoading(false);
    }
  };

  // Profile Action Handlers
  const handleSwitchProfile = async (profileId: string) => {
    setIsLoading(true);
    try {
      const res = await sendExtensionMessage({
        action: 'SWITCH_PROFILE',
        payload: { profileId },
      });
      await refreshState();
      if (!res.success) {
        throw new AppError(
          (res.errorCode as ErrorCode) ?? 'SWITCH_PROFILE_FAILED',
          res.error || 'Failed to switch profile.',
          res.errorParams
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateProfile = async (name: string) => {
    setIsLoading(true);
    try {
      const res = await sendExtensionMessage({
        action: 'CREATE_PROFILE',
        payload: { name },
      });
      await refreshState();
      if (!res.success) {
        throw new AppError(
          (res.errorCode as ErrorCode) ?? 'CREATE_PROFILE_FAILED',
          res.error || 'Failed to create profile.',
          res.errorParams
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleRenameProfile = async (profileId: string, newName: string) => {
    setIsLoading(true);
    try {
      const res = await sendExtensionMessage({
        action: 'RENAME_PROFILE',
        payload: { profileId, newName },
      });
      await refreshState();
      if (!res.success) {
        throw new AppError(
          (res.errorCode as ErrorCode) ?? 'RENAME_PROFILE_FAILED',
          res.error || 'Failed to rename profile.',
          res.errorParams
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteProfile = async (profileId: string) => {
    setIsLoading(true);
    try {
      const res = await sendExtensionMessage({
        action: 'DELETE_PROFILE',
        payload: { profileId },
      });
      await refreshState();
      if (!res.success) {
        throw new AppError(
          (res.errorCode as ErrorCode) ?? 'DELETE_PROFILE_FAILED',
          res.error || 'Failed to delete profile.',
          res.errorParams
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddDomain = async (profileId: string, domain: string) => {
    setIsLoading(true);
    try {
      const res = await sendExtensionMessage({
        action: 'ADD_DOMAIN',
        payload: { profileId, domainPattern: domain },
      });
      await refreshState();
      if (!res.success) {
        throw new AppError(
          (res.errorCode as ErrorCode) ?? 'ADD_DOMAIN_FAILED',
          res.error || 'Failed to add domain.',
          res.errorParams
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleRemoveDomain = async (profileId: string, domain: string) => {
    setIsLoading(true);
    try {
      const res = await sendExtensionMessage({
        action: 'REMOVE_DOMAIN',
        payload: { profileId, domainPattern: domain },
      });
      await refreshState();
      if (!res.success) {
        throw new AppError(
          (res.errorCode as ErrorCode) ?? 'REMOVE_DOMAIN_FAILED',
          res.error || 'Failed to remove domain.',
          res.errorParams
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Settings Action Handlers
  const handleSetLanguage = async (language: SupportedLocale) => {
    setSettings((prev) =>
      prev
        ? { ...prev, language }
        : { soundEnabled: false, notificationsEnabled: true, language }
    );
    const res = await sendExtensionMessage<UserSettings>({
      action: 'SET_LANGUAGE',
      payload: { language },
    });
    if (res.success && res.data) {
      setSettings(res.data);
    }
    await refreshState();
  };

  useEffect(() => {
    if (typeof document === 'undefined') return;
    applyThemeToDocument(themeMode, document);
    writeCachedThemeMode(themeMode);
    if (themeMode !== 'system') {
      return;
    }
    return subscribeSystemDarkPreference((prefersDark) => {
      applyThemeToDocument('system', document, prefersDark);
    });
  }, [themeMode]);

  const handleSetThemeMode = async (nextThemeMode: ThemeMode) => {
    const sanitized = sanitizeThemeMode(nextThemeMode);
    setThemeMode(sanitized);
    writeCachedThemeMode(sanitized);
    if (typeof document !== 'undefined') {
      applyThemeToDocument(sanitized, document);
    }
    setSettings((prev) =>
      prev
        ? { ...prev, themeMode: sanitized }
        : { soundEnabled: false, notificationsEnabled: true, themeMode: sanitized }
    );
    const res = await sendExtensionMessage<UserSettings>({
      action: 'SET_THEME_MODE',
      payload: { themeMode: sanitized },
    });
    if (res.success && res.data) {
      setSettings(res.data);
    }
    await refreshState();
  };

  const graphicsSettings = useMemo(
    () => sanitizeGraphicsSettings(settings?.graphics),
    [settings?.graphics]
  );

  const handleSetGraphicsSettings = async (nextGraphics: GraphicsSettings) => {
    const sanitized = sanitizeGraphicsSettings(nextGraphics);
    setAutoReducedShadowLevel(null);
    shadowPerfMonitorRef.current?.reset();
    setAutoReducedSkyLevel(null);
    skyPerfMonitorRef.current?.reset();
    setAutoReducedAtmosphereLevel(null);
    atmospherePerfMonitorRef.current?.reset();
    setAutoReducedBuildingAnimationLevel(null);
    buildingAnimPerfMonitorRef.current?.reset();
    setSettings((prev) =>
      prev
        ? { ...prev, graphics: sanitized }
        : { soundEnabled: false, notificationsEnabled: true, graphics: sanitized }
    );
    const res = await sendExtensionMessage<UserSettings>({
      action: 'SET_GRAPHICS_SETTINGS',
      payload: { graphics: sanitized },
    });
    if (res.success && res.data) {
      setSettings(res.data);
    }
    await refreshState();
  };

  const handleShadowRenderDuration = useCallback(
    (durationMs: number, renderedLevel: ShadowEffectLevel) => {
      const monitor = shadowPerfMonitorRef.current;
      if (!monitor) return;
      const outcome = monitor.record(durationMs, renderedLevel, graphicsSettings.autoQuality);
      if (outcome.steppedDown) {
        // Session-only downgrade: NEVER persist over the user's saved graphics preset
        setAutoReducedShadowLevel(outcome.nextLevel);
      }
    },
    [graphicsSettings.autoQuality]
  );

  const handleShadowUpdateMetrics = useCallback(
    (metrics: ShadowUpdateMetrics) => {
      const monitor = shadowPerfMonitorRef.current;
      if (!monitor) return;
      const outcome = monitor.recordBreakdown(
        metrics,
        metrics.level,
        graphicsSettings.autoQuality
      );
      if (outcome.steppedDown) {
        // Session-only downgrade: NEVER persist over the user's saved graphics preset
        setAutoReducedShadowLevel(outcome.nextLevel);
      }
    },
    [graphicsSettings.autoQuality]
  );

  const handleSkyBackendChange = useCallback((backend: SkyBackendKind) => {
    skyBackendRef.current = backend;
  }, []);

  const handleSkyContextLost = useCallback(() => {
    skyPerfMonitorRef.current?.recordContextLost();
  }, []);

  const handleSkyFrameRendered = useCallback(
    (durationMs: number, atMs: number) => {
      const monitor = skyPerfMonitorRef.current;
      if (!monitor) return;
      const currentLevel = autoReducedSkyLevel ?? graphicsSettings.effects.sky;
      const outcome = monitor.recordFrame(
        durationMs,
        currentLevel,
        graphicsSettings.autoQuality,
        atMs
      );
      if (outcome.steppedDown) {
        // Session-only downgrade: independent of shadow auto-quality & never persisted
        setAutoReducedSkyLevel(outcome.nextLevel);
      }
    },
    [autoReducedSkyLevel, graphicsSettings.autoQuality, graphicsSettings.effects.sky]
  );

  const handleMapAtmosphereBackendChange = useCallback(
    (backend: MapAtmosphereBackendKind) => {
      atmosphereBackendRef.current = backend;
    },
    []
  );

  const handleMapAtmosphereFrameRendered = useCallback(
    (durationMs: number, atMs: number) => {
      const monitor = atmospherePerfMonitorRef.current;
      if (!monitor) return;
      const currentLevel =
        autoReducedAtmosphereLevel ?? graphicsSettings.effects.mapAtmosphere;
      const outcome = monitor.recordFrame(
        durationMs,
        currentLevel,
        graphicsSettings.autoQuality,
        atMs
      );
      if (outcome.steppedDown) {
        // Session-only downgrade: independent of shadow & sky auto-quality & never persisted
        setAutoReducedAtmosphereLevel(outcome.nextLevel);
      }
    },
    [
      autoReducedAtmosphereLevel,
      graphicsSettings.autoQuality,
      graphicsSettings.effects.mapAtmosphere,
    ]
  );

  const handleBuildingAnimationTick = useCallback(
    (durationMs: number, atMs: number, activeCount: number) => {
      const monitor = buildingAnimPerfMonitorRef.current;
      if (!monitor) return;
      const currentLevel =
        autoReducedBuildingAnimationLevel ?? graphicsSettings.effects.buildingAnimation;
      const outcome = monitor.recordTick(
        durationMs,
        currentLevel,
        graphicsSettings.autoQuality,
        atMs,
        activeCount
      );
      if (outcome.steppedDown) {
        // Session-only downgrade: independent of shadows, sky & map atmosphere & never persisted
        setAutoReducedBuildingAnimationLevel(outcome.nextLevel);
      }
    },
    [
      autoReducedBuildingAnimationLevel,
      graphicsSettings.autoQuality,
      graphicsSettings.effects.buildingAnimation,
    ]
  );

  const getGraphicsDiagnostics = useCallback((): GraphicsDiagnosticSnapshot => {
    const effectiveLevel = autoReducedShadowLevel ?? graphicsSettings.effects.shadows;
    const effectiveSkyLevel = autoReducedSkyLevel ?? graphicsSettings.effects.sky;
    const effectiveAtmosphereLevel =
      autoReducedAtmosphereLevel ?? graphicsSettings.effects.mapAtmosphere;
    const effectiveBuildingAnimLevel =
      autoReducedBuildingAnimationLevel ?? graphicsSettings.effects.buildingAnimation;
    if (webgl2AvailableRef.current === null) {
      webgl2AvailableRef.current = isWebGL2Supported();
    }
    const skySnap = skyPerfMonitorRef.current?.getDiagnosticsSnapshot({
      skyLevel: effectiveSkyLevel,
      skyBackend: skyBackendRef.current,
      webgl2Available: webgl2AvailableRef.current,
    }) ?? {
      skyLevel: effectiveSkyLevel,
      skyBackend: 'css' as SkyBackendKind,
      skyAvgMs: 0,
      skyFps: 0,
      skyContextLost: 0,
      webgl2Available: false,
    };
    const atmoSnap = atmospherePerfMonitorRef.current?.getDiagnosticsSnapshot({
      mapAtmosphereLevel: effectiveAtmosphereLevel,
      mapAtmosphereBackend: atmosphereBackendRef.current,
    }) ?? {
      mapAtmosphereLevel: effectiveAtmosphereLevel,
      mapAtmosphereBackend: 'off' as MapAtmosphereBackendKind,
      mapAtmosphereAvgMs: 0,
      mapAtmosphereFps: 0,
    };
    const buildAnimSnap = buildingAnimPerfMonitorRef.current?.getDiagnosticsSnapshot({
      buildingAnimationLevel: effectiveBuildingAnimLevel,
    }) ?? {
      buildingAnimationLevel: effectiveBuildingAnimLevel,
      buildingAnimationFps: 0,
      buildingAnimationAvgMs: 0,
      buildingAnimationActiveCount: 0,
    };
    const skyClockSpeed = graphicsSettings.skyClockSpeed ?? DEFAULT_SKY_CLOCK_SPEED;
    const monitor = shadowPerfMonitorRef.current;
    if (!monitor) {
      return {
        shadowLevel: effectiveLevel,
        autoQuality: graphicsSettings.autoQuality,
        autoReduced: autoReducedShadowLevel !== null,
        budgetMs: SHADOW_BUDGET_MS,
        sampleCount: 0,
        buildingMedianMs: 0,
        treeMedianMs: 0,
        totalMedianMs: 0,
        redrawsPerMin: 0,
        longTaskCount: 0,
        ...skySnap,
        ...atmoSnap,
        ...buildAnimSnap,
        skyClockSpeed,
      };
    }
    return {
      ...monitor.getDiagnosticsSnapshot({
        shadowLevel: effectiveLevel,
        autoQuality: graphicsSettings.autoQuality,
        autoReduced: autoReducedShadowLevel !== null,
      }),
      ...skySnap,
      ...atmoSnap,
      ...buildAnimSnap,
      skyClockSpeed,
    };
  }, [
    autoReducedAtmosphereLevel,
    autoReducedBuildingAnimationLevel,
    autoReducedShadowLevel,
    autoReducedSkyLevel,
    graphicsSettings.autoQuality,
    graphicsSettings.effects.buildingAnimation,
    graphicsSettings.effects.mapAtmosphere,
    graphicsSettings.effects.shadows,
    graphicsSettings.effects.sky,
    graphicsSettings.skyClockSpeed,
  ]);

  const getAmbienceDiagnostics = useCallback((): AmbienceDiagnosticSnapshot => {
    const activeKinds = ambienceStatus?.activeKinds ?? [];
    return {
      enabled: ambienceState.enabled,
      activeCount: activeKinds.length,
      activeKinds,
      masterVolume: ambienceState.masterVolume,
      contextState: ambienceStatus?.contextState ?? 'unavailable',
      bufferMemoryKB: ambienceStatus?.bufferMemoryKB ?? 0,
      genMsMax: ambienceStatus?.genMsMax ?? 0,
      lastErrorCode: ambienceState.lastErrorCode ?? ambienceStatus?.lastErrorCode ?? null,
      assetManifest: ambienceStatus?.assetManifest,
      assetVersion: ambienceStatus?.assetVersion,
      decodedBytes: ambienceStatus?.decodedBytes,
      channelSources: ambienceStatus?.channelSources,
      channelErrors: ambienceStatus?.channelErrors,
    };
  }, [ambienceState, ambienceStatus]);

  useEffect(() => {
    return () => {
      if (ambienceSaveTimerRef.current) {
        clearTimeout(ambienceSaveTimerRef.current);
        ambienceSaveTimerRef.current = null;
      }
      ambiencePendingWriteRef.current = false;
    };
  }, []);

  isMapVisibleForLongTasksRef.current = resolveEffectiveTab(activeTab, session) === 'map';

  useEffect(() => {
    if (
      typeof PerformanceObserver === 'undefined' ||
      !Array.isArray(PerformanceObserver.supportedEntryTypes) ||
      !PerformanceObserver.supportedEntryTypes.includes('longtask')
    ) {
      return;
    }
    let observer: PerformanceObserver | null = null;
    try {
      observer = new PerformanceObserver((list) => {
        if (!isMapVisibleForLongTasksRef.current) return;
        const monitor = shadowPerfMonitorRef.current;
        if (!monitor) return;
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) {
            monitor.recordLongTask();
          }
        }
      });
      observer.observe({ type: 'longtask', buffered: false });
    } catch {
      observer = null;
    }
    return () => {
      observer?.disconnect();
    };
  }, []);

  const handleRestoreAutoReducedShadows = useCallback(() => {
    setAutoReducedShadowLevel(null);
    shadowPerfMonitorRef.current?.reset();
  }, []);

  const handleRestoreAutoReducedSky = useCallback(() => {
    setAutoReducedSkyLevel(null);
    skyPerfMonitorRef.current?.reset();
  }, []);

  const handleRestoreAutoReducedAtmosphere = useCallback(() => {
    setAutoReducedAtmosphereLevel(null);
    atmospherePerfMonitorRef.current?.reset();
  }, []);

  const handleRestoreAutoReducedBuildingAnimation = useCallback(() => {
    setAutoReducedBuildingAnimationLevel(null);
    buildingAnimPerfMonitorRef.current?.reset();
  }, []);

  const handleToggleChime = async (enabled: boolean) => {
    const res = await sendExtensionMessage<UserSettings>({
      action: 'SET_CHIME_ENABLED',
      payload: { enabled },
    });
    if (res.success && res.data) {
      setSettings(res.data);
    }
    await refreshState();
  };

  const handleToggleMusicExpanded = async (expanded: boolean) => {
    setIsMusicExpanded(expanded);
    setSettings((prev) =>
      prev
        ? { ...prev, musicPlayerExpanded: expanded }
        : { soundEnabled: false, notificationsEnabled: true, musicPlayerExpanded: expanded }
    );
    const res = await sendExtensionMessage<UserSettings>({
      action: 'SET_MUSIC_PLAYER_EXPANDED',
      payload: { expanded },
    });
    if (res.success && res.data) {
      setSettings(res.data);
    }
  };

  // Music Player Action Handlers
  const applyMusicResponse = (res: { success: boolean; data?: MusicStateResponseData }) => {
    if (res.success && res.data) {
      setMusicState(res.data.state);
      setMusicCatalog(res.data.catalog);
    }
  };

  const handlePlayMusicTrack = async (trackId?: string) => {
    const res = await sendExtensionMessage<MusicStateResponseData>({
      action: 'MUSIC_PLAY',
      payload: trackId ? { trackId } : undefined,
    });
    applyMusicResponse(res);
  };

  const handlePauseMusic = async () => {
    const res = await sendExtensionMessage<MusicStateResponseData>({ action: 'MUSIC_PAUSE' });
    applyMusicResponse(res);
  };

  const handleResumeMusic = async () => {
    const res = await sendExtensionMessage<MusicStateResponseData>({ action: 'MUSIC_RESUME' });
    applyMusicResponse(res);
  };

  const handleStopMusic = async () => {
    const res = await sendExtensionMessage<MusicStateResponseData>({ action: 'MUSIC_STOP' });
    applyMusicResponse(res);
  };

  const handleNextMusic = async () => {
    const res = await sendExtensionMessage<MusicStateResponseData>({ action: 'MUSIC_NEXT' });
    applyMusicResponse(res);
  };

  const handlePreviousMusic = async () => {
    const res = await sendExtensionMessage<MusicStateResponseData>({ action: 'MUSIC_PREVIOUS' });
    applyMusicResponse(res);
  };

  const handleSeekMusic = async (positionSec: number) => {
    const res = await sendExtensionMessage<MusicStateResponseData>({
      action: 'MUSIC_SEEK',
      payload: { positionSec },
    });
    applyMusicResponse(res);
  };

  const handleSetMusicVolume = async (volume: number, muted?: boolean) => {
    const res = await sendExtensionMessage<MusicStateResponseData>({
      action: 'MUSIC_SET_VOLUME',
      payload: { volume, muted },
    });
    applyMusicResponse(res);
  };

  const handleToggleMusicShuffle = async (enabled: boolean) => {
    const res = await sendExtensionMessage<MusicStateResponseData>({
      action: 'MUSIC_SET_SHUFFLE',
      payload: { enabled },
    });
    applyMusicResponse(res);
  };

  const handleCycleMusicRepeat = async (mode: RepeatMode) => {
    const res = await sendExtensionMessage<MusicStateResponseData>({
      action: 'MUSIC_SET_REPEAT',
      payload: { mode },
    });
    applyMusicResponse(res);
  };

  const handleRefreshMusicCatalog = async () => {
    const res = await sendExtensionMessage<MusicStateResponseData>({
      action: 'MUSIC_REFRESH_CATALOG',
    });
    applyMusicResponse(res);
  };

  const handleChangeAmbienceState = useCallback(async (next: AmbienceState) => {
    setAmbienceState(next);
    ambiencePendingWriteRef.current = true;
    if (ambienceSaveTimerRef.current) {
      clearTimeout(ambienceSaveTimerRef.current);
    }
    ambienceSaveTimerRef.current = setTimeout(() => {
      ambienceSaveTimerRef.current = null;
      void setAmbienceStateClient(next)
        .then((res) => {
          if (res.success && res.data) {
            setAmbienceState(res.data.state);
            setAmbienceStatus(res.data.status);
          }
        })
        .finally(() => {
          ambiencePendingWriteRef.current = false;
        });
    }, 250);
  }, []);

  const handleStopAmbience = useCallback(async () => {
    if (ambienceSaveTimerRef.current) {
      clearTimeout(ambienceSaveTimerRef.current);
      ambienceSaveTimerRef.current = null;
    }
    ambiencePendingWriteRef.current = false;
    const res = await stopAmbienceClient();
    if (res.success && res.data) {
      setAmbienceState(res.data.state);
      setAmbienceStatus(res.data.status);
    }
  }, []);

  const isSessionActive = Boolean(
    session &&
      session.status !== 'IDLE' &&
      session.status !== 'COMPLETED' &&
      session.status !== 'ABANDONED' &&
      session.status !== 'INTERRUPTED'
  );

  const inLiveExtension = isChromeExtension();
  const activeLocale = resolveLocale(settings?.language ?? initialLocale);

  type DevOverlayProps = {
    onRefreshState: () => Promise<void>;
    activeTab: ActiveTab;
    onSetActiveTab: (tab: ActiveTab) => void;
    session: SessionSnapshot | null;
    economy: PlayerEconomy;
    civState: CivilizationState | null;
  };
  const [DevOverlayComponent, setDevOverlayComponent] =
    useState<React.ComponentType<DevOverlayProps> | null>(null);

  useEffect(() => {
    if (
      typeof import.meta !== 'undefined' &&
      typeof import.meta.env !== 'undefined' &&
      import.meta.env.DEV === true
    ) {
      let mounted = true;
      void import('./dev/DevGodModeMount.tsx')
        .then((mod) => {
          if (mounted) {
            setDevOverlayComponent(() => mod.DevGodModeMount);
          }
        })
        .catch(() => undefined);
      return () => {
        mounted = false;
      };
    }
    return undefined;
  }, []);

  const devOverlayNode =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env !== 'undefined' &&
    import.meta.env.DEV === true &&
    DevOverlayComponent ? (
      <DevOverlayComponent
        onRefreshState={refreshState}
        activeTab={activeTab}
        onSetActiveTab={setActiveTab}
        session={session}
        economy={economy}
        civState={civState}
      />
    ) : null;

  const popupContent = hasResolvedInitialSession ? (
    <PopupShell
      onToggleLanguage={handleSetLanguage}
      themeMode={themeMode}
      onChangeThemeMode={handleSetThemeMode}
      graphicsSettings={graphicsSettings}
      onChangeGraphicsSettings={handleSetGraphicsSettings}
      autoReducedShadowLevel={autoReducedShadowLevel}
      onShadowRenderDuration={handleShadowRenderDuration}
      onShadowUpdateMetrics={handleShadowUpdateMetrics}
      autoReducedSkyLevel={autoReducedSkyLevel}
      onSkyBackendChange={handleSkyBackendChange}
      onSkyFrameRendered={handleSkyFrameRendered}
      onSkyContextLost={handleSkyContextLost}
      onRestoreAutoReducedSky={handleRestoreAutoReducedSky}
      autoReducedAtmosphereLevel={autoReducedAtmosphereLevel}
      onMapAtmosphereFrameRendered={handleMapAtmosphereFrameRendered}
      onMapAtmosphereBackendChange={handleMapAtmosphereBackendChange}
      onRestoreAutoReducedAtmosphere={handleRestoreAutoReducedAtmosphere}
      autoReducedBuildingAnimationLevel={autoReducedBuildingAnimationLevel}
      onBuildingAnimationTick={handleBuildingAnimationTick}
      onRestoreAutoReducedBuildingAnimation={handleRestoreAutoReducedBuildingAnimation}
      getGraphicsDiagnostics={getGraphicsDiagnostics}
      getAmbienceDiagnostics={getAmbienceDiagnostics}
      onRestoreAutoReducedShadows={handleRestoreAutoReducedShadows}
      session={session}
      economy={economy}
      activeProfile={activeProfile}
      profiles={profiles}
      todayStats={todayStats}
      lifetimeFocusMinutes={lifetimeFocusMinutes}
      isBlockingActive={isBlockingActive}
      isSessionActive={isSessionActive}
      civEra={civEra}
      civBonusRate={civBonusRate}
      civBuildings={civBuildings}
      civState={civState}
      civStateVersion={civStateVersion}
      unclaimedQuestCount={unclaimedQuestCount}
      questStateVersion={questStateVersion}
      onUnclaimedQuestCountChange={setUnclaimedQuestCount}
      onQuestClaimed={handleQuestClaimed}
      unseenAwardCount={unseenAwardCount}
      awardsStateVersion={awardsStateVersion}
      onUnseenAwardCountChange={setUnseenAwardCount}
      awardToast={awardToast}
      onDismissAwardToast={dismissAwardToast}
      settings={settings}
      isLoading={isLoading}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      isHelpOpen={isHelpOpen}
      setIsHelpOpen={setIsHelpOpen}
      isSettingsOpen={isSettingsOpen}
      setIsSettingsOpen={setIsSettingsOpen}
      skyState={skyState}
      isProfileSheetOpen={isProfileSheetOpen}
      setIsProfileSheetOpen={setIsProfileSheetOpen}
      isMusicExpanded={isMusicExpanded}
      onToggleMusicExpanded={handleToggleMusicExpanded}
      musicState={musicState}
      musicCatalog={musicCatalog}
      refreshState={refreshState}
      handleStartSession={handleStartSession}
      handlePauseSession={handlePauseSession}
      handleResumeSession={handleResumeSession}
      handleGiveUpSession={handleGiveUpSession}
      handleFinishStopwatch={handleFinishStopwatch}
      handleSkipBreak={handleSkipBreak}
      handleResetSession={handleResetSession}
      handleSwitchProfile={handleSwitchProfile}
      handleCreateProfile={handleCreateProfile}
      handleRenameProfile={handleRenameProfile}
      handleDeleteProfile={handleDeleteProfile}
      handleAddDomain={handleAddDomain}
      handleRemoveDomain={handleRemoveDomain}
      handleToggleChime={handleToggleChime}
      handlePlayMusicTrack={handlePlayMusicTrack}
      handlePauseMusic={handlePauseMusic}
      handleResumeMusic={handleResumeMusic}
      handleStopMusic={handleStopMusic}
      handleNextMusic={handleNextMusic}
      handlePreviousMusic={handlePreviousMusic}
      handleSeekMusic={handleSeekMusic}
      handleSetMusicVolume={handleSetMusicVolume}
      handleToggleMusicShuffle={handleToggleMusicShuffle}
      handleCycleMusicRepeat={handleCycleMusicRepeat}
      handleRefreshMusicCatalog={handleRefreshMusicCatalog}
      ambienceState={ambienceState}
      ambienceStatus={ambienceStatus}
      handleChangeAmbienceState={handleChangeAmbienceState}
      handleStopAmbience={handleStopAmbience}
      tutorialState={tutorialState}
      tutorialSignals={civTutorialSignals}
      onTutorialSignalsChange={setCivTutorialSignals}
      civCloseModalsSignal={civCloseModalsSignal}
      onTutorialNext={handleTutorialNext}
      onTutorialBack={handleTutorialBack}
      onTutorialSkip={handleTutorialSkip}
      onTutorialLater={handleTutorialLater}
      onTutorialGoToFocus={handleTutorialGoToFocus}
      onTutorialExitAbandonedSession={() => {
        void handleResetSession();
      }}
      onReplayTutorial={handleReplayTutorial}
      onResumeTutorial={handleResumeTutorial}
    />
  ) : (
    <div
      data-testid="popup-boot-loading"
      className="relative w-[400px] min-h-[580px] max-h-[600px] flex flex-col bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 overflow-hidden shadow-xl rounded-none"
    />
  );

  // If in Chrome Extension popup context: render ONLY the functional 400px popup UI
  if (inLiveExtension) {
    return (
      <I18nProvider locale={activeLocale} onChangeLocale={handleSetLanguage}>
        {popupContent}
        {devOverlayNode}
      </I18nProvider>
    );
  }

  // In AI Studio Standalone Web Preview: render SpriteGallery exclusively on #sprites hash
  if (locationHash === '#sprites') {
    return (
      <I18nProvider locale={activeLocale} onChangeLocale={handleSetLanguage}>
        <SpriteGallery
          onBack={() => {
            if (typeof window !== 'undefined') {
              window.location.hash = '';
              setLocationHash('');
            }
          }}
        />
      </I18nProvider>
    );
  }

  // In AI Studio Standalone Web Preview: render demo shell with Chrome mockup frame
  return (
    <I18nProvider locale={activeLocale} onChangeLocale={handleSetLanguage}>
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col items-center justify-start p-4 md:p-8 font-sans antialiased text-slate-800 dark:text-slate-200">
        {/* AI Studio Demo Header & Controls */}
        <header className="w-full max-w-xl mb-6 flex flex-col items-center text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-200 dark:border-indigo-800 rounded-full text-indigo-700 dark:text-indigo-300 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            {translate(activeLocale, 'preview.badge')}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {translate(activeLocale, 'preview.title')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {translate(activeLocale, 'preview.subtitle')}
          </p>

          <div className="flex items-center gap-3 pt-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {translate(activeLocale, 'preview.chromeFrame')}
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
              {translate(activeLocale, 'preview.loadUnpacked')}
            </span>
          </div>
        </header>

        {/* Mock Chrome browser window container */}
        <div className="shadow-2xl rounded-2xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {/* Chrome browser bar */}
          <div className="bg-slate-100 dark:bg-slate-800/90 px-4 py-2 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-red-400/80"></div>
              <div className="w-3 h-3 rounded-full bg-amber-400/80"></div>
              <div className="w-3 h-3 rounded-full bg-emerald-400/80"></div>
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
              chrome-extension://focus-quest/popup.html
            </div>
            <div className="w-4"></div>
          </div>

          {/* 400px Extension Popup UI */}
          {popupContent}
        </div>
        {devOverlayNode}
      </div>
    </I18nProvider>
  );
};

export default App;
