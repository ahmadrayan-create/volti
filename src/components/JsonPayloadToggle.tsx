import { useState } from 'react';
import { Check, Code2, Copy } from 'lucide-react';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';

interface JsonPayloadToggleProps {
  payload: unknown;
  title?: string;
  compact?: boolean;
  defaultOpen?: boolean;
}

export function JsonPayloadToggle({
  payload,
  title,
  compact = false,
  defaultOpen = false,
}: JsonPayloadToggleProps) {
  const { t } = useVoltiPreferences();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState(false);

  const jsonString = JSON.stringify(payload ?? {}, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={isOpen ? t.hideRawJson : t.viewRawJson}
        className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-bg)] px-3 py-2 text-xs font-semibold text-[var(--volti-ink)] transition-colors hover:border-[var(--volti-emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
          compact ? '' : 'w-full'
        }`}
      >
        <Code2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="whitespace-nowrap">
          {isOpen ? t.hideRawJson : t.viewRawJson}
        </span>
      </button>

      {isOpen && (
        <div className="rounded-xl border border-[var(--volti-emerald)]/45 bg-[var(--volti-bg)] p-3.5 text-left">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--volti-border)] pb-2">
            <span className="font-mono-tabular text-[11px] font-bold text-[var(--volti-emerald)] truncate">
              {title ?? 'decision_output'}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label="Copy raw JSON payload"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-2.5 text-[11px] font-semibold text-[var(--volti-ink)] hover:border-[var(--volti-emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[var(--volti-emerald)]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="mt-2 max-h-60 overflow-auto font-mono-tabular text-[11px] leading-relaxed text-[var(--volti-ink)]">
            {jsonString}
          </pre>
        </div>
      )}
    </div>
  );
}
