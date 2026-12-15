import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { fileURLToPath } from 'node:url';

import { TimerView } from '../../src/ui/components/TimerView.tsx';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { AppError } from '../../src/types/errors.ts';
import * as sessionActions from '../../src/ui/services/sessionActions.ts';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('AUD-019: executeSessionControlAction refreshes state and throws AppError on !res.success instead of swallowing backend errors', async () => {
  const fn = (sessionActions as Record<string, unknown>).executeSessionControlAction;
  assert.equal(typeof fn, 'function', 'executeSessionControlAction must be exported');
  const executeSessionControlAction = fn as (
    action: 'PAUSE_SESSION' | 'RESUME_SESSION' | 'GIVE_UP_SESSION' | 'FINISH_STOPWATCH' | 'SKIP_POMODORO_BREAK',
    refreshState: () => Promise<void>,
    fallbackErrorCode: string,
    fallbackErrorMessage: string,
    sendMessage?: (msg: { action: string }) => Promise<{ success: boolean; error?: string; errorCode?: string; errorParams?: Record<string, string | number> }>
  ) => Promise<void>;

  let refreshedCount = 0;
  await executeSessionControlAction(
    'PAUSE_SESSION',
    async () => {
      refreshedCount += 1;
    },
    'ACTION_FAILED',
    'Failed to pause.',
    async () => ({ success: true })
  );
  assert.equal(refreshedCount, 1);

  let errorRefreshCount = 0;
  await assert.rejects(
    async () => {
      await executeSessionControlAction(
        'PAUSE_SESSION',
        async () => {
          errorRefreshCount += 1;
        },
        'ACTION_FAILED',
        'Failed to pause.',
        async () => ({
          success: false,
          errorCode: 'TIMER_MAX_PAUSES_REACHED',
          error: 'Maximum pauses reached',
          errorParams: { max: 2 },
        })
      );
    },
    (err: unknown) => {
      assert.ok(err instanceof AppError);
      assert.equal(err.code, 'TIMER_MAX_PAUSES_REACHED');
      assert.equal(err.message, 'Maximum pauses reached');
      assert.deepStrictEqual(err.params, { max: 2 });
      return true;
    }
  );
  assert.equal(errorRefreshCount, 1);
});

test('AUD-019: App.tsx wires session controls through error-throwing lock & TimerView renders explicit type="button" on all buttons', () => {
  const appSource = fs.readFileSync(path.join(ROOT_DIR, 'src', 'App.tsx'), 'utf8');
  assert.equal(
    appSource.includes('executeSessionControlAction'),
    true,
    'App.tsx must route session control handlers through executeSessionControlAction'
  );
  assert.equal(
    appSource.includes('runLockedSessionControl'),
    true,
    'App.tsx must guard session controls against concurrent double-submits'
  );

  const html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TimerView, {
        session: null,
        activeProfile: {
          id: 'p1',
          name: 'Study',
          allowedDomains: [],
          isDefault: true,
          createdAt: 1,
          updatedAt: 1,
        },
        onStartSession: async () => {},
        onPauseSession: async () => {},
        onResumeSession: async () => {},
        onGiveUpSession: async () => {},
        onFinishStopwatch: async () => {},
        onResetSession: async () => {},
        onRefreshSession: async () => {},
        isLoading: false,
        onOpenProfiles: () => {},
      })
    )
  );

  const missingTypeButtons = html.match(/<button(?![^>]*\btype=(?:"button"|"submit"|"reset"))[^>]*>/gi);
  assert.equal(missingTypeButtons, null, `Found <button> without explicit type: ${String(missingTypeButtons)}`);
});

test('AUD-020: SettingsModal and RewardHelpModal support Escape key dismissal and all src JSX buttons declare explicit type', () => {
  const settingsSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src', 'ui', 'components', 'SettingsModal.tsx'),
    'utf8'
  );
  const helpModalSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src', 'ui', 'components', 'RewardHelpModal.tsx'),
    'utf8'
  );

  assert.equal(settingsSource.includes("e.key === 'Escape'"), true);
  assert.equal(helpModalSource.includes("e.key === 'Escape'"), true);

  const walkTsx = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walkTsx(full));
      else if (entry.name.endsWith('.tsx')) out.push(full);
    }
    return out;
  };

  const untypedButtons: string[] = [];
  for (const file of walkTsx(path.join(ROOT_DIR, 'src'))) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      if (/<button\b/.test(lines[i])) {
        const snippet = lines.slice(i, i + 10).join(' ');
        if (!/\btype=/.test(snippet)) {
          untypedButtons.push(`${path.relative(ROOT_DIR, file)}:${i + 1}`);
        }
      }
    }
  }
  assert.deepStrictEqual(untypedButtons, []);
});
