import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  HardDriveDownload,
  Lock,
  RotateCcw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { useTranslation } from '../i18n/I18nContext.tsx';
import { localizeErrorMessage, UiErrorPayload } from '../i18n/errorTranslator.ts';
import {
  BackupInfoResponseData,
  ImportSaveResponseData,
} from '../types/messages.ts';
import {
  exportSaveClient,
  getBackupInfoClient,
  importSaveClient,
  undoImportSaveClient,
} from '../ui/services/extensionClient.ts';
import { MAX_BACKUP_FILE_BYTES } from '../core/backup/saveBackup.ts';
import { getLocalizedEraName } from '../ui/utils/buildingI18n.ts';

export interface BackupPageProps {
  readonly initialInfo?: BackupInfoResponseData | null;
}

function triggerJsonDownload(filename: string, json: string): void {
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

function formatByteCount(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const BackupPage: React.FC<BackupPageProps> = ({ initialInfo = null }) => {
  const { locale, t } = useTranslation();
  const [info, setInfo] = useState<BackupInfoResponseData | null>(initialInfo);
  const [isLoading, setIsLoading] = useState(initialInfo === null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<UiErrorPayload | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pendingFileName, setPendingFileName] = useState<string | null>(null);
  const [pendingRawJson, setPendingRawJson] = useState<string | null>(null);
  const [pendingByteSize, setPendingByteSize] = useState<number>(0);
  const [confirmStep, setConfirmStep] = useState<boolean>(false);
  const [lastImport, setLastImport] = useState<ImportSaveResponseData | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadInfo = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await getBackupInfoClient();
      if (res.success && res.data) {
        setInfo(res.data);
      } else {
        setError({
          message: res.error,
          code: res.errorCode,
          params: res.errorParams,
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialInfo === null) {
      void loadInfo();
    }
  }, [initialInfo, loadInfo]);

  useEffect(() => {
    document.title = `${t('backup.pageTitle')} — Focus Quest`;
  }, [t]);

  const handleExport = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await exportSaveClient();
      if (!res.success || !res.data) {
        setError({
          message: res.error,
          code: res.errorCode,
          params: res.errorParams,
        });
        return;
      }
      triggerJsonDownload(res.data.filename, res.data.json);
      setStatusMessage(
        t('backup.exportSuccess', {
          filename: res.data.filename,
          size: formatByteCount(res.data.byteSize),
        })
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setStatusMessage(null);
    setLastImport(null);
    setConfirmStep(false);

    const file = e.target.files?.[0];
    if (!file) {
      setPendingFileName(null);
      setPendingRawJson(null);
      setPendingByteSize(0);
      return;
    }

    if (file.size > MAX_BACKUP_FILE_BYTES) {
      setPendingFileName(null);
      setPendingRawJson(null);
      setPendingByteSize(0);
      setError({ code: 'BACKUP_FILE_TOO_LARGE' });
      e.target.value = '';
      return;
    }

    try {
      const text = await file.text();
      setPendingFileName(file.name);
      setPendingRawJson(text);
      setPendingByteSize(file.size);
      setConfirmStep(true);
    } catch {
      setError({ code: 'BACKUP_INVALID_FILE' });
    } finally {
      e.target.value = '';
    }
  };

  const handleCancelImport = () => {
    setPendingFileName(null);
    setPendingRawJson(null);
    setPendingByteSize(0);
    setConfirmStep(false);
  };

  const handleConfirmImport = async () => {
    if (!pendingRawJson || isBusy) return;
    setIsBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await importSaveClient({ rawJson: pendingRawJson });
      if (!res.success || !res.data) {
        setError({
          message: res.error,
          code: res.errorCode,
          params: res.errorParams,
        });
        return;
      }
      setLastImport(res.data);
      setPendingFileName(null);
      setPendingRawJson(null);
      setPendingByteSize(0);
      setConfirmStep(false);
      setStatusMessage(
        res.data.migratedFromVersion < res.data.currentSchemaVersion
          ? t('backup.importSuccessMigrated', {
              from: res.data.migratedFromVersion,
              to: res.data.currentSchemaVersion,
            })
          : t('backup.importSuccess')
      );
      await loadInfo();
    } finally {
      setIsBusy(false);
    }
  };

  const handleUndo = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await undoImportSaveClient();
      if (!res.success) {
        setError({
          message: res.error,
          code: res.errorCode,
          params: res.errorParams,
        });
        return;
      }
      setLastImport(null);
      setStatusMessage(t('backup.undoSuccess'));
      await loadInfo();
    } finally {
      setIsBusy(false);
    }
  };

  const hasActiveSession = Boolean(info?.hasActiveSession);

  return (
    <main
      data-testid="backup-page"
      className="max-w-2xl mx-auto px-4 py-8 space-y-6"
    >
      <header className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
            <HardDriveDownload className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {t('backup.pageTitle')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('backup.pageSubtitle')}
            </p>
          </div>
        </div>
      </header>

      {/* Privacy Notice */}
      <section
        data-testid="backup-privacy-warning"
        className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/40 p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
      >
        <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="font-bold">{t('backup.privacyTitle')}</div>
          <p className="leading-relaxed text-amber-800/90 dark:text-amber-200/90">
            {t('backup.privacyBody')}
          </p>
        </div>
      </section>

      {/* Active Session Warning */}
      {hasActiveSession && (
        <section
          role="alert"
          data-testid="backup-session-active-warning"
          className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 p-3.5 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200"
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{t('backup.activeSessionWarning')}</span>
        </section>
      )}

      {/* Feedback banners */}
      {error && (
        <div
          role="alert"
          data-testid="backup-error-banner"
          className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 p-3.5 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{localizeErrorMessage(locale, error.message, error.code, error.params)}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          data-testid="backup-status-banner"
          className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 flex items-start gap-2 text-xs text-emerald-800 dark:text-emerald-200"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span>{statusMessage}</span>
            {lastImport?.tutorialAutoCompleted && (
              <p className="text-[11px] opacity-90">{t('backup.tutorialAutoDoneNote')}</p>
            )}
          </div>
        </div>
      )}

      {/* Current Save Snapshot */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          {t('backup.currentSummaryHeading')}
        </h2>
        {isLoading && !info ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('backup.loading')}</p>
        ) : info ? (
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
              <dt className="text-[10px] text-slate-500 dark:text-slate-400">{t('backup.summaryEra')}</dt>
              <dd className="font-bold mt-0.5">{getLocalizedEraName(locale, info.era)}</dd>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
              <dt className="text-[10px] text-slate-500 dark:text-slate-400">{t('backup.summaryBuildings')}</dt>
              <dd className="font-bold mt-0.5 tabular-nums">{info.buildingCount}</dd>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
              <dt className="text-[10px] text-slate-500 dark:text-slate-400">{t('backup.summaryVillagers')}</dt>
              <dd className="font-bold mt-0.5 tabular-nums">{info.villagerCount}</dd>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
              <dt className="text-[10px] text-slate-500 dark:text-slate-400">{t('backup.summarySize')}</dt>
              <dd className="font-bold mt-0.5 tabular-nums">{formatByteCount(info.storageBytesUsed)}</dd>
            </div>
          </dl>
        ) : null}
      </section>

      {/* Export Save */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
        <div className="space-y-1">
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <Download className="w-4 h-4 text-indigo-500 shrink-0" />
            <span>{t('backup.exportHeading')}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {t('backup.exportDesc')}
          </p>
        </div>
        <button
          type="button"
          data-testid="backup-export-btn"
          disabled={isBusy}
          onClick={() => void handleExport()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{t('backup.exportBtn')}</span>
        </button>
      </section>

      {/* Import Save */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
        <div className="space-y-1">
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{t('backup.importHeading')}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {t('backup.importDesc')}
          </p>
        </div>

        <input
          ref={fileInputRef}
          data-testid="backup-file-input"
          type="file"
          accept=".json,application/json"
          disabled={isBusy || hasActiveSession}
          onChange={(e) => void handleFileChange(e)}
          className="sr-only"
          aria-label={t('backup.selectFileBtn')}
        />

        {!confirmStep ? (
          <button
            type="button"
            data-testid="backup-select-file-btn"
            disabled={isBusy || hasActiveSession}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileJson className="w-3.5 h-3.5 shrink-0" />
            <span>{t('backup.selectFileBtn')}</span>
          </button>
        ) : (
          <div
            data-testid="backup-import-confirm-panel"
            className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/90 dark:bg-amber-950/40 p-3.5 space-y-3 text-xs"
          >
            <div className="flex items-start gap-2 text-amber-900 dark:text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold">{t('backup.confirmOverwriteTitle')}</div>
                <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                  {t('backup.confirmOverwriteBody', {
                    filename: pendingFileName ?? 'backup.json',
                    size: formatByteCount(pendingByteSize),
                  })}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="backup-confirm-import-btn"
                disabled={isBusy || hasActiveSession}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>{t('backup.confirmOverwriteBtn')}</span>
              </button>
              <button
                type="button"
                data-testid="backup-cancel-import-btn"
                disabled={isBusy}
                onClick={handleCancelImport}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                {t('backup.cancelBtn')}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* One-time Undo */}
      {info?.hasUndoSnapshot && (
        <section
          data-testid="backup-undo-section"
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs"
        >
          <div className="space-y-0.5 text-xs">
            <h2 className="font-bold flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>{t('backup.undoHeading')}</span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('backup.undoDesc', {
                savedAt: info.undoSavedAt ? new Date(info.undoSavedAt).toLocaleString() : '—',
              })}
            </p>
          </div>
          <button
            type="button"
            data-testid="backup-undo-btn"
            disabled={isBusy || hasActiveSession}
            onClick={() => void handleUndo()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>{t('backup.undoBtn')}</span>
          </button>
        </section>
      )}
    </main>
  );
};
