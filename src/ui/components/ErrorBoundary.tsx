import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { SupportedLocale } from '../../i18n/types.ts';
import { detectDefaultLocale, translate } from '../../i18n/translator.ts';

export type ErrorBoundaryScope = 'app' | 'section';

export interface ErrorBoundaryProps {
  readonly children?: React.ReactNode;
  readonly scope?: ErrorBoundaryScope;
  readonly locale?: SupportedLocale;
  readonly onReset?: () => void;
  readonly testId?: string;
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
  readonly error: Error | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    const scope = this.props.scope ?? 'app';
    console.error(`[FocusQuest][ErrorBoundary:${scope}] Uncaught render error:`, error, errorInfo);
  }

  private handleRecover = (): void => {
    const scope = this.props.scope ?? 'app';
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
      return;
    }
    if (
      scope === 'app' &&
      typeof window !== 'undefined' &&
      window.location &&
      typeof window.location.reload === 'function'
    ) {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children ?? null;
    }

    const scope = this.props.scope ?? 'app';
    const locale = this.props.locale ?? detectDefaultLocale();
    const isSection = scope === 'section';
    const title = isSection
      ? translate(locale, 'errorBoundary.sectionTitle')
      : translate(locale, 'errorBoundary.appTitle');
    const body = isSection
      ? translate(locale, 'errorBoundary.sectionBody')
      : translate(locale, 'errorBoundary.appBody');
    const actionLabel = isSection
      ? translate(locale, 'errorBoundary.retryBtn')
      : translate(locale, 'errorBoundary.reloadBtn');

    return (
      <div
        role="alert"
        data-testid={this.props.testId ?? `error-boundary-${scope}`}
        className={
          isSection
            ? 'flex-1 min-h-0 flex flex-col items-center justify-center p-5 text-center bg-slate-50 dark:bg-slate-900/80'
            : 'w-[400px] min-h-[320px] flex flex-col items-center justify-center p-6 text-center bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 mx-auto'
        }
      >
        <div className="w-11 h-11 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-3 shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1.5">
          {title}
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 max-w-[280px] mb-4 leading-relaxed">
          {body}
        </p>
        <button
          type="button"
          data-testid={`error-boundary-reset-${scope}`}
          onClick={this.handleRecover}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-semibold rounded-lg transition-colors shadow-xs cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span>{actionLabel}</span>
        </button>
      </div>
    );
  }
}
