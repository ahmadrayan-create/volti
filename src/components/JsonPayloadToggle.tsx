import { useState } from 'react';
import { Code2 } from 'lucide-react';

interface JsonPayloadToggleProps {
  payload: unknown;
  label?: string;
}

export function JsonPayloadToggle({
  payload,
  label = 'JSON',
}: JsonPayloadToggleProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={open}
        className="inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-2.5 py-1 text-[11px] font-semibold text-[var(--volti-ink-muted)] hover:text-[var(--volti-ink)]"
      >
        <Code2 className="h-3 w-3" aria-hidden="true" />
        <span>{open ? `Hide ${label}` : `View ${label}`}</span>
      </button>

      {open && (
        <pre className="max-h-40 overflow-auto rounded-lg border border-[var(--volti-border)] bg-[var(--volti-bg)] p-2.5 font-mono-tabular text-[11px] leading-relaxed text-[var(--volti-ink)]">
          {JSON.stringify(payload, null, 2)}
        </pre>
      )}
    </div>
  );
}
