import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCheck2,
  Printer,
  RefreshCw,
  Upload,
  XCircle,
} from 'lucide-react';
import { AGENT_MODEL } from '../../lib/config/models';
import {
  SEED_DISCO_FEEDERS,
  SEED_ESCROW_SESSIONS,
  SEED_RIDER_REQUESTS,
  SEED_SOLAR_HOSTS,
} from '../../lib/mockData';

type AuditStatus = 'pass' | 'pending' | 'fail' | 'fallback';

interface AuditResponse {
  audited_at: string;
  storage_mode: 'supabase' | 'in_memory_fallback';
  gemini_mode?: 'live' | 'fallback';
  fallback_active: boolean;
  checks: {
    all_4_agents_logged: {
      status: AuditStatus;
      logged_agents: string[];
      counts: Record<string, number>;
    };
    escrow_math_reconciles: {
      status: AuditStatus;
      reconciled_count?: number;
      total_settled_count?: number;
      summary: string;
      detail: Record<string, unknown> | null;
    };
    autonomous_reroute_occurred: {
      status: AuditStatus;
      rerouted_sessions_count: number;
      reroute_tool_calls_count: number;
    };
    supabase_tables_reachable: {
      status: AuditStatus;
      tables: Record<string, { reachable: boolean; count: number }>;
      storage_mode: string;
    };
    real_gemini_call_logged?: {
      status: AuditStatus;
      real_gemini_calls_count: number;
      latest_latency_ms: number | null;
      models_used: string[];
    };
    bilingual_tts_and_transcript: {
      status: AuditStatus;
      transcript_present: boolean;
      audio_present: boolean;
      sample_transcript: string | null;
      brief_logs_count: number;
    };
    gemini_api_reachable?: {
      status: AuditStatus;
      model: string;
      latency_ms: number | null;
      error: string | null;
    };
  };
}

interface SubmissionChecklistState {
  githubUrl: string;
  creditScreenshotName: string;
  creditScreenshotDataUrl: string;
  creditUsageNotes: string;
}

type GithubCheckState =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'valid'; detail: string }
  | { state: 'invalid'; detail: string };

const PROJECT_DISPLAY_NAME = 'VOLTI Your roof powers their ride';
const SUBMISSION_STORAGE_KEY = 'volti_judge_proof_submission_v2';
const EXACT_CREDIT_USAGE_DEFAULT =
  'Gemini API (agent reasoning, speech-to-text, Urdu voice) billed to the Google Cloud project linked to our redeemed credits. Hosting on Vercel. Database on Supabase.';

const ENV_DEPLOYED_URL =
  import.meta.env.VITE_DEPLOYED_URL ||
  (typeof window !== 'undefined' ? window.location.origin : 'https://voltiev.vercel.app');

const DEFAULT_SUBMISSION: SubmissionChecklistState = {
  githubUrl: '',
  creditScreenshotName: '',
  creditScreenshotDataUrl: '',
  creditUsageNotes: EXACT_CREDIT_USAGE_DEFAULT,
};

function StatusBadge({ status }: { status: AuditStatus }) {
  if (status === 'pass') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--volti-emerald)]">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>PASS</span>
      </span>
    );
  }
  if (status === 'fallback') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--volti-amber)]/60 px-2 py-0.5 text-xs font-bold text-[var(--volti-amber)]">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>FALLBACK (not counted)</span>
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--volti-amber)]">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>PENDING</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--volti-crimson)]">
      <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>FAIL</span>
    </span>
  );
}

function buildPendingOrFallbackAudit(mode: 'pending' | 'fallback'): AuditResponse {
  const status: AuditStatus = mode;
  return {
    audited_at: new Date().toISOString(),
    storage_mode: 'in_memory_fallback',
    gemini_mode: 'fallback',
    fallback_active: true,
    checks: {
      all_4_agents_logged: {
        status,
        logged_agents: [],
        counts: {
          agent_0_orchestrator: 0,
          agent_1_vision_voice: 0,
          agent_2_arbitrage: 0,
          agent_3_escrow_guardian: 0,
        },
      },
      escrow_math_reconciles: {
        status,
        reconciled_count: 0,
        total_settled_count: 0,
        summary:
          mode === 'pending'
            ? 'Checking live server escrow sessions...'
            : 'Server audit unreachable — cannot verify reconciliation.',
        detail: null,
      },
      autonomous_reroute_occurred: {
        status,
        rerouted_sessions_count: 0,
        reroute_tool_calls_count: 0,
      },
      supabase_tables_reachable: {
        status,
        tables: {
          solar_hosts: { reachable: false, count: SEED_SOLAR_HOSTS.length },
          disco_feeders: { reachable: false, count: SEED_DISCO_FEEDERS.length },
          rider_requests: { reachable: false, count: SEED_RIDER_REQUESTS.length },
          escrow_sessions: { reachable: false, count: SEED_ESCROW_SESSIONS.length },
          agent_execution_logs: { reachable: false, count: 0 },
        },
        storage_mode: 'in_memory_fallback',
      },
      real_gemini_call_logged: {
        status,
        real_gemini_calls_count: 0,
        latest_latency_ms: null,
        models_used: [],
      },
      bilingual_tts_and_transcript: {
        status,
        transcript_present: false,
        audio_present: false,
        sample_transcript: null,
        brief_logs_count: 0,
      },
      gemini_api_reachable: {
        status,
        model: AGENT_MODEL,
        latency_ms: null,
        error:
          mode === 'pending'
            ? 'Probing Gemini API from server...'
            : 'Live server audit unavailable.',
      },
    },
  };
}

function formatStatusLabel(status: AuditStatus | undefined): string {
  if (status === 'pass') return 'PASS';
  if (status === 'fallback') return 'FALLBACK (not counted)';
  if (status === 'pending') return 'PENDING';
  if (status === 'fail') return 'FAIL';
  return 'PENDING';
}

export function JudgeProofDashboard({
  onRunFullDemo,
}: {
  onRunFullDemo: () => void;
}) {
  const [audit, setAudit] = useState<AuditResponse>(() =>
    buildPendingOrFallbackAudit('pending'),
  );
  const [isLoading, setIsLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [githubCheck, setGithubCheck] = useState<GithubCheckState>({ state: 'idle' });

  const [submission, setSubmission] = useState<SubmissionChecklistState>(() => {
    try {
      const raw = window.localStorage.getItem(SUBMISSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SubmissionChecklistState>;
        return {
          ...DEFAULT_SUBMISSION,
          ...parsed,
          creditUsageNotes: parsed.creditUsageNotes || EXACT_CREDIT_USAGE_DEFAULT,
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SUBMISSION;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SUBMISSION_STORAGE_KEY,
        JSON.stringify(submission),
      );
    } catch {
      // ignore quota error for large screenshots
    }
  }, [submission]);

  const runLiveAudit = useCallback(async () => {
    setIsLoading(true);
    setAuditError(null);
    try {
      const res = await fetch('/api/judge-proof/audit');
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        throw new Error('Live server audit unavailable — fallback mode (not counted).');
      }
      const data = (await res.json()) as AuditResponse & { error?: string };
      if (!data.checks) {
        throw new Error(data.error || 'Failed to run runtime audit');
      }
      setAudit(data);
    } catch (err) {
      setAudit(buildPendingOrFallbackAudit('fallback'));
      setAuditError(
        err instanceof Error ? err.message : 'Unable to reach /api/judge-proof/audit',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void runLiveAudit();
  }, [runLiveAudit]);

  const handleCheckGithubLink = async () => {
    const raw = submission.githubUrl.trim();
    const match = raw.match(
      /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/,
    );
    if (!match) {
      setGithubCheck({
        state: 'invalid',
        detail: 'Enter a valid https://github.com/<owner>/<repo> URL.',
      });
      return;
    }

    const [, owner, repo] = match;
    setGithubCheck({ state: 'checking' });
    try {
      const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`);
      if (res.ok) {
        const meta = (await res.json()) as {
          full_name?: string;
          default_branch?: string;
          private?: boolean;
        };
        setGithubCheck({
          state: 'valid',
          detail: `Verified ${meta.full_name ?? `${owner}/${repo}`} (${meta.default_branch ?? 'main'})`,
        });
      } else if (res.status === 404) {
        setGithubCheck({
          state: 'invalid',
          detail: `Repository ${owner}/${repo} not found or private (HTTP 404).`,
        });
      } else {
        setGithubCheck({
          state: 'invalid',
          detail: `GitHub API returned HTTP ${res.status}.`,
        });
      }
    } catch {
      setGithubCheck({
        state: 'invalid',
        detail: 'Could not reach api.github.com to verify link.',
      });
    }
  };

  const handleScreenshotUpload = (file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      setSubmission((prev) => ({
        ...prev,
        creditScreenshotName: file.name,
        creditScreenshotDataUrl: String(reader.result ?? ''),
      }));
    };
    reader.readAsDataURL(file);
  };

  const isSupaLive = audit.storage_mode === 'supabase';
  const isGeminiLive = audit.gemini_mode === 'live';

  // Enforce strict FALLBACK (not counted) display whenever dependencies are offline
  const check1Status: AuditStatus = !isSupaLive
    ? 'fallback'
    : audit.checks.all_4_agents_logged.status;
  const check2Status: AuditStatus = !isSupaLive
    ? 'fallback'
    : audit.checks.escrow_math_reconciles.status;
  const check3Status: AuditStatus = !isSupaLive
    ? 'fallback'
    : audit.checks.autonomous_reroute_occurred.status;
  const check4Status: AuditStatus = !isSupaLive
    ? 'fallback'
    : audit.checks.supabase_tables_reachable.status;
  const check5Status: AuditStatus =
    !isSupaLive || !isGeminiLive
      ? 'fallback'
      : audit.checks.real_gemini_call_logged?.status ?? 'pending';
  const check6Status: AuditStatus = !isSupaLive
    ? 'fallback'
    : audit.checks.bilingual_tts_and_transcript.status;
  const check7Status: AuditStatus = !isGeminiLive
    ? 'fallback'
    : audit.checks.gemini_api_reachable?.status ?? 'pending';

  const buildMarkdownSummary = () => {
    const checks = audit.checks;
    const githubLinkNote =
      githubCheck.state === 'valid'
        ? ` (${githubCheck.detail})`
        : githubCheck.state === 'invalid'
          ? ` (${githubCheck.detail})`
          : '';
    return [
      `# ${PROJECT_DISPLAY_NAME} — Judge Proof Summary`,
      '',
      `- **Project Name**: ${PROJECT_DISPLAY_NAME}`,
      `- **Audited At**: ${audit.audited_at}`,
      `- **Storage Mode**: ${audit.storage_mode}${audit.fallback_active ? ' (fallback active)' : ''}`,
      `- **Gemini Mode**: ${audit.gemini_mode ?? 'fallback'}`,
      `- **GitHub Repository URL**: ${submission.githubUrl || '(not filled)'}${githubLinkNote}`,
      `- **Deployed Link**: ${ENV_DEPLOYED_URL}`,
      `- **Credit Redemption Screenshot**: ${submission.creditScreenshotName || '(not uploaded)'}`,
      `- **Credit Usage**: ${submission.creditUsageNotes}`,
      '',
      '## 7 Live System Checks',
      `1. **All 4 Agents Logged ≥ 1**: [${formatStatusLabel(check1Status)}] Logged: ${checks.all_4_agents_logged.logged_agents.join(', ') || 'none'}`,
      `2. **Escrow Reconciles (All Completed/Rerouted)**: [${formatStatusLabel(check2Status)}] ${checks.escrow_math_reconciles.summary}`,
      `3. **Autonomous Reroute Session Exists**: [${formatStatusLabel(check3Status)}] Rerouted sessions: ${checks.autonomous_reroute_occurred.rerouted_sessions_count}, tool calls: ${checks.autonomous_reroute_occurred.reroute_tool_calls_count}`,
      `4. **All 5 Tables Reachable**: [${formatStatusLabel(check4Status)}] ${Object.entries(
        checks.supabase_tables_reachable.tables,
      )
        .map(([k, v]) => `${k}=${v.count}(${v.reachable ? 'ok' : 'fallback'})`)
        .join(', ')}`,
      `5. **Real Gemini Call Logged (non-null latency_ms)**: [${formatStatusLabel(check5Status)}] count=${checks.real_gemini_call_logged?.real_gemini_calls_count ?? 0}, latest_latency_ms=${checks.real_gemini_call_logged?.latest_latency_ms ?? 'null'}`,
      `6. **Bilingual Voice (Latest Brief Transcript Stored)**: [${formatStatusLabel(check6Status)}] transcript=${checks.bilingual_tts_and_transcript.transcript_present ? 'yes' : 'no'}, audio=${checks.bilingual_tts_and_transcript.audio_present ? 'yes' : 'no'}`,
      `7. **Gemini Reachable from Deployed Server**: [${formatStatusLabel(check7Status)}] model=${checks.gemini_api_reachable?.model ?? AGENT_MODEL}, latency_ms=${checks.gemini_api_reachable?.latency_ms ?? 'null'}`,
      '',
    ].join('\n');
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownSummary());
      setCopiedMarkdown(true);
      window.setTimeout(() => setCopiedMarkdown(false), 2500);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleDownloadMarkdown = () => {
    const md = buildMarkdownSummary();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'volti-judge-proof-summary.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[var(--volti-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[var(--volti-emerald)]">
            Live Runtime Verification · /judge-proof
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--volti-ink)] sm:text-3xl text-balance">
            Judge Proof & Submission Self-Audit
          </h1>
          <p className="mt-1 text-xs text-[var(--volti-ink-muted)]">
            Real server-verified checks only — any fallback dependency renders as FALLBACK (not counted).
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRunFullDemo}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/10 px-4 py-2 text-xs font-bold text-[var(--volti-emerald)] whitespace-nowrap"
          >
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            <span>Run Full Demo to Populate All Checks</span>
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => void runLiveAudit()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--volti-emerald-fill)] px-4 py-2 text-xs font-bold text-white whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Re-Run Live Audit</span>
          </button>
        </div>
      </div>

      {auditError && (
        <div role="alert" className="rounded-xl border border-[var(--volti-crimson)] bg-[var(--volti-crimson)]/10 p-4 text-xs font-semibold text-[var(--volti-crimson)]">
          {auditError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 7 Real Server-Verified Checks */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--volti-border)] pb-3">
              <h2 className="font-display text-base font-bold text-[var(--volti-ink)]">
                7 Live System Checks
              </h2>
              <span className="font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
                Audited {new Date(audit.audited_at).toLocaleTimeString()} ·{' '}
                {isSupaLive ? 'supabase: live' : 'supabase: fallback'} ·{' '}
                {isGeminiLive ? 'gemini: live' : 'gemini: fallback'}
              </span>
            </div>

            {/* Check 1 */}
            <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[var(--volti-ink)]">
                  1. All 4 Agents Logged ≥ 1 Execution
                </p>
                <StatusBadge status={check1Status} />
              </div>
              <p className="font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
                {Object.entries(audit.checks.all_4_agents_logged.counts)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(' · ')}
              </p>
            </div>

            {/* Check 2 */}
            <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[var(--volti-ink)]">
                  2. Escrow Reconciles (All Completed & Rerouted Sessions)
                </p>
                <StatusBadge status={check2Status} />
              </div>
              <p className="font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
                {audit.checks.escrow_math_reconciles.summary}
              </p>
            </div>

            {/* Check 3 */}
            <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[var(--volti-ink)]">
                  3. At Least One &apos;rerouted&apos; Session Exists
                </p>
                <StatusBadge status={check3Status} />
              </div>
              <p className="font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
                Rerouted sessions: {audit.checks.autonomous_reroute_occurred.rerouted_sessions_count} ·{' '}
                trigger_autonomous_reroute() calls:{' '}
                {audit.checks.autonomous_reroute_occurred.reroute_tool_calls_count}
              </p>
            </div>

            {/* Check 4 */}
            <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[var(--volti-ink)]">
                  4. All 5 Tables Reachable (/api/health)
                </p>
                <StatusBadge status={check4Status} />
              </div>
              <p className="font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
                {Object.entries(audit.checks.supabase_tables_reachable.tables)
                  .map(([tbl, info]) => `${tbl}: ${info.count}`)
                  .join(' · ')}
              </p>
            </div>

            {/* Check 5 */}
            <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[var(--volti-ink)]">
                  5. Real Gemini Call Logged with Non-Null latency_ms
                </p>
                <StatusBadge status={check5Status} />
              </div>
              <p className="font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
                Real Gemini calls logged:{' '}
                {audit.checks.real_gemini_call_logged?.real_gemini_calls_count ?? 0} ·{' '}
                Latest latency:{' '}
                {audit.checks.real_gemini_call_logged?.latest_latency_ms != null
                  ? `${audit.checks.real_gemini_call_logged.latest_latency_ms} ms`
                  : 'none yet'}
                {audit.checks.real_gemini_call_logged?.models_used?.length
                  ? ` · Models: ${audit.checks.real_gemini_call_logged.models_used.join(', ')}`
                  : ''}
              </p>
            </div>

            {/* Check 6 */}
            <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[var(--volti-ink)]">
                  6. Bilingual Voice: Latest Voice Brief Has Transcript Stored
                </p>
                <StatusBadge status={check6Status} />
              </div>
              <p className="font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
                Latest transcript:{' '}
                {audit.checks.bilingual_tts_and_transcript.transcript_present
                  ? 'Stored in latest brief log'
                  : 'Not logged yet'}{' '}
                · Audio WAV:{' '}
                {audit.checks.bilingual_tts_and_transcript.audio_present
                  ? 'Generated via Gemini TTS'
                  : 'Web Speech / Text fallback'}{' '}
                · Brief logs: {audit.checks.bilingual_tts_and_transcript.brief_logs_count}
              </p>
              {audit.checks.bilingual_tts_and_transcript.sample_transcript && (
                <p dir="rtl" className="font-urdu text-xs font-medium text-[var(--volti-ink)]">
                  “{audit.checks.bilingual_tts_and_transcript.sample_transcript}”
                </p>
              )}
            </div>

            {/* Check 7 */}
            <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[var(--volti-ink)]">
                  7. Gemini Reachable from Deployed Server
                </p>
                <StatusBadge status={check7Status} />
              </div>
              <p className="font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
                Model: {audit.checks.gemini_api_reachable?.model ?? AGENT_MODEL} · Latency:{' '}
                {audit.checks.gemini_api_reachable?.latency_ms != null
                  ? `${audit.checks.gemini_api_reachable.latency_ms} ms`
                  : 'n/a'}
                {audit.checks.gemini_api_reachable?.error
                  ? ` · ${audit.checks.gemini_api_reachable.error}`
                  : ''}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Submission Panel + Export */}
        <div className="space-y-4 lg:col-span-5">
          <section
            aria-label="Submission package fields"
            className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-[var(--volti-ink)]">
              Submission Panel
            </h2>

            <div className="space-y-1">
              <label
                htmlFor="submission-project-name"
                className="block text-xs font-semibold text-[var(--volti-ink-muted)]"
              >
                Project name
              </label>
              <input
                id="submission-project-name"
                type="text"
                readOnly
                value={PROJECT_DISPLAY_NAME}
                className="min-h-[44px] w-full rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 text-xs font-bold text-[var(--volti-ink)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="submission-github-url"
                className="block text-xs font-semibold text-[var(--volti-ink-muted)]"
              >
                GitHub repository URL
              </label>
              <div className="flex gap-2">
                <input
                  id="submission-github-url"
                  type="url"
                  value={submission.githubUrl}
                  onChange={(e) => {
                    setGithubCheck({ state: 'idle' });
                    setSubmission((p) => ({ ...p, githubUrl: e.target.value }));
                  }}
                  placeholder="https://github.com/owner/repo"
                  className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-bg)] px-3 text-xs text-[var(--volti-ink)]"
                />
                <button
                  type="button"
                  disabled={githubCheck.state === 'checking'}
                  onClick={() => void handleCheckGithubLink()}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3 text-xs font-bold text-[var(--volti-ink)] hover:border-[var(--volti-emerald)] disabled:opacity-50"
                >
                  {githubCheck.state === 'checking' ? 'Checking...' : 'Check link'}
                </button>
              </div>
              {githubCheck.state === 'valid' && (
                <p className="text-xs font-semibold text-[var(--volti-emerald)]">
                  {githubCheck.detail}
                </p>
              )}
              {githubCheck.state === 'invalid' && (
                <p className="text-xs font-semibold text-[var(--volti-crimson)]">
                  {githubCheck.detail}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="submission-deployed-url"
                className="block text-xs font-semibold text-[var(--volti-ink-muted)]"
              >
                Deployed link (read-only)
              </label>
              <input
                id="submission-deployed-url"
                type="url"
                readOnly
                value={ENV_DEPLOYED_URL}
                className="min-h-[44px] w-full rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 text-xs font-mono-tabular text-[var(--volti-ink)]"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[var(--volti-ink-muted)]">
                Credit redemption screenshot
              </label>
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3.5 py-2 text-xs font-semibold text-[var(--volti-ink)] hover:border-[var(--volti-emerald)]">
                <Upload className="h-4 w-4 text-[var(--volti-emerald)]" aria-hidden="true" />
                <span>
                  {submission.creditScreenshotName || 'Upload Screenshot (PNG/JPG)'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleScreenshotUpload(f);
                  }}
                />
              </label>

              {submission.creditScreenshotDataUrl && (
                <img
                  src={submission.creditScreenshotDataUrl}
                  alt="Google Cloud credit redemption proof"
                  className="h-32 w-full rounded-lg border border-[var(--volti-border)] object-cover"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="submission-credit-notes"
                className="block text-xs font-semibold text-[var(--volti-ink-muted)]"
              >
                Credit usage
              </label>
              <textarea
                id="submission-credit-notes"
                rows={4}
                value={submission.creditUsageNotes}
                onChange={(e) =>
                  setSubmission((p) => ({ ...p, creditUsageNotes: e.target.value }))
                }
                className="w-full rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-bg)] p-3 text-xs text-[var(--volti-ink)]"
              />
            </div>

            <div className="no-print flex flex-wrap gap-2 border-t border-[var(--volti-border)] pt-4">
              <button
                type="button"
                onClick={() => void handleCopyMarkdown()}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--volti-emerald-fill)] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap"
              >
                {copiedMarkdown ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Copied submission summary</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Export submission summary</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3.5 py-2 text-xs font-bold text-[var(--volti-ink)] whitespace-nowrap"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>.md</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3.5 py-2 text-xs font-bold text-[var(--volti-ink)] whitespace-nowrap"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Print / PDF</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
