export function WorkspaceSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading micro-grid workspace"
      className="space-y-6 animate-pulse"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3.5 w-40 rounded bg-[var(--volti-surface-alt)]" />
          <div className="h-8 w-72 rounded bg-[var(--volti-surface-alt)]" />
        </div>
        <div className="h-4 w-48 rounded bg-[var(--volti-surface-alt)]" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-72 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] lg:col-span-7" />
        <div className="h-72 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] lg:col-span-5" />
      </div>

      <div className="h-44 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)]" />
    </div>
  );
}
