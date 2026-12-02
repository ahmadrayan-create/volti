import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface WorkspaceErrorBoundaryProps {
  areaLabel: string;
  onRetry?: () => void;
  children: ReactNode;
}

interface WorkspaceErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class WorkspaceErrorBoundary extends Component<
  WorkspaceErrorBoundaryProps,
  WorkspaceErrorBoundaryState
> {
  constructor(props: WorkspaceErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): WorkspaceErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[VOLTI ErrorBoundary:${this.props.areaLabel}]`, error, info);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: null });
    this.props.onRetry?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <section
          role="alert"
          aria-live="assertive"
          className="rounded-xl border border-[var(--volti-amber)] bg-[var(--volti-surface)] p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--volti-amber)]"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="font-display text-base font-bold text-[var(--volti-ink)]">
                Something glitched — Mission Control is still logging, tap to retry this step
              </h2>
              <p className="text-xs text-[var(--volti-ink-muted)]">
                {this.props.areaLabel} encountered a recoverable UI error (
                {this.state.errorMessage}). Your active session ID and agent execution logs remain preserved.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--volti-emerald-fill)] px-4 py-2 text-xs font-bold text-white transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Retry This Step</span>
          </button>
        </section>
      );
    }

    return this.props.children;
  }
}
