import { ChromeTab } from '../chrome/tabsAdapter.ts';
import { ProfileManager } from '../core/profiles/profileManager.ts';
import { StorageManager } from '../storage/storageManager.ts';
import { extractCodedError } from '../types/errors.ts';
import { BlockingCoordinator, isWebsiteBlockingActive } from './blockingCoordinator.ts';

export interface TabsUpdatedWatcherDeps {
  readonly storageManager: Pick<StorageManager, 'getCurrentSession'>;
  readonly profileManager: Pick<ProfileManager, 'getActiveProfile'>;
  readonly blockingCoordinator: Pick<BlockingCoordinator, 'handleTabUpdate'>;
  readonly ensureInitialized?: () => Promise<void>;
}

export type TabsUpdatedHandler = (
  tabId: number,
  changeInfo: { status?: string; url?: string },
  tab: ChromeTab
) => Promise<boolean>;

/**
 * Creates the Service Worker `tabs.onUpdated` handler.
 * Checks `isWebsiteBlockingActive(session)` BEFORE reading profiles, and treats
 * empty profile storage (`NO_PROFILES_IN_STORAGE`) as a harmless early exit
 * (warning at most once per Service Worker lifetime).
 */
export function createTabsUpdatedHandler(deps: TabsUpdatedWatcherDeps): TabsUpdatedHandler {
  let hasWarnedMissingProfile = false;

  return async (tabId, changeInfo, tab) => {
    try {
      if (deps.ensureInitialized) {
        await deps.ensureInitialized();
      }

      const session = await deps.storageManager.getCurrentSession();
      if (!isWebsiteBlockingActive(session)) {
        return false;
      }

      let activeProfile;
      try {
        activeProfile = await deps.profileManager.getActiveProfile();
      } catch (err) {
        const coded = extractCodedError(err);
        if (coded.code === 'NO_PROFILES_IN_STORAGE') {
          if (!hasWarnedMissingProfile) {
            hasWarnedMissingProfile = true;
            console.warn(
              'Focus Quest: Skipping tabs.onUpdated blocking check because no profiles exist in storage yet.'
            );
          }
          return false;
        }
        throw err;
      }

      return await deps.blockingCoordinator.handleTabUpdate(
        tabId,
        changeInfo,
        tab,
        activeProfile,
        session
      );
    } catch (err) {
      console.warn('Focus Quest: Error in tabs.onUpdated watcher:', err);
      return false;
    }
  };
}
