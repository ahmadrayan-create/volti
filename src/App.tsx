import { useCallback, useEffect, useMemo, useState } from 'react';
import { Database } from 'lucide-react';
import { COMMERCIAL_EV_TARIFF_PKR } from '../lib/config';
import {
  getMockSolarHostsWithFeeders,
  SEED_DISCO_FEEDERS,
  SEED_ESCROW_SESSIONS,
} from '../lib/mockData';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  SolarHostWithFeeder,
} from '../lib/types';
import { DemoChoreographyBar } from './components/DemoChoreographyBar';
import { DemoClosingSummaryCard } from './components/DemoClosingSummaryCard';
import { JudgeProofDashboard } from './components/JudgeProofDashboard';
import { MissionControlDrawer } from './components/MissionControlDrawer';
import { TopNav, type WorkspaceId } from './components/TopNav';
import { WorkspaceErrorBoundary } from './components/WorkspaceErrorBoundary';
import { HostPortalPlaceholder } from './components/workspaces/HostPortalPlaceholder';
import { RiderDispatchWorkspace } from './components/workspaces/RiderDispatchPlaceholder';
import { SmartSocketWorkspace } from './components/workspaces/SmartSocketPlaceholder';
import { useVoltiPreferences } from './contexts/VoltiPreferencesContext';
import { useDemoChoreographer } from './hooks/useDemoChoreographer';
import { useSmartSocketSession } from './hooks/useSmartSocketSession';
import { useVoltiDispatch } from './hooks/useVoltiDispatch';

function getInitialWorkspaceFromLocation(): WorkspaceId {
  if (typeof window !== 'undefined' && window.location.pathname === '/judge-proof') {
    return 'judge-proof';
  }
  return 'dispatch';
}

export default function App() {
  const { language } = useVoltiPreferences();
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>(
    getInitialWorkspaceFromLocation,
  );
  const [missionControlOpen, setMissionControlOpen] = useState<boolean>(
    () => getInitialWorkspaceFromLocation() !== 'hosts',
  );

  const [hosts, setHosts] = useState<SolarHostWithFeeder[]>(() =>
    getMockSolarHostsWithFeeders(),
  );
  const [feeders, setFeeders] = useState<DiscoFeeder[]>(() => SEED_DISCO_FEEDERS);
  const [sessions, setSessions] = useState<EscrowSession[]>(
    () => SEED_ESCROW_SESSIONS,
  );
  const [logs, setLogs] = useState<AgentExecutionLog[]>([]);
  const [healthSessionsCount, setHealthSessionsCount] = useState<number | null>(null);
  const [storageMode, setStorageMode] = useState<
    'supabase' | 'in_memory_fallback' | 'loading'
  >('loading');
  const [geminiMode, setGeminiMode] = useState<'live' | 'fallback' | 'loading'>(
    'loading',
  );
  const [supabaseError, setSupabaseError] = useState<string | null>(null);
  const [geminiError, setGeminiError] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);

  const navigateWorkspace = useCallback((ws: WorkspaceId) => {
    setActiveWorkspace(ws);
    if (ws === 'hosts') {
      setMissionControlOpen(false);
    }
    if (typeof window !== 'undefined') {
      const targetPath = ws === 'judge-proof' ? '/judge-proof' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ workspace: ws }, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActiveWorkspace(getInitialWorkspaceFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleLogsAppended = useCallback((newLogs: AgentExecutionLog[]) => {
    if (newLogs.some((l) => l.fallback)) {
      setStorageMode('in_memory_fallback');
    }
    if (
      newLogs.some(
        (l) =>
          (l.decision_output as Record<string, unknown> | undefined)
            ?.gemini_mode === 'fallback',
      )
    ) {
      setGeminiMode('fallback');
    }
    setLogs((prev) => {
      const existingIds = new Set(prev.map((l) => l.id));
      const uniqueNew = newLogs.filter((l) => !existingIds.has(l.id));
      return [...prev, ...uniqueNew];
    });
  }, []);

  const refreshSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/sessions');
      if (res.ok) {
        const data = (await res.json()) as {
          mode?: 'supabase' | 'in_memory_fallback';
          sessions?: EscrowSession[];
        };
        if (data.sessions) setSessions(data.sessions);
        if (data.mode === 'in_memory_fallback') {
          setStorageMode('in_memory_fallback');
        }
      }
    } catch {
      setStorageMode('in_memory_fallback');
    }
  }, []);

  const handleFeederUpdated = useCallback((updatedFeeder: DiscoFeeder) => {
    setFeeders((prev) =>
      prev.map((f) =>
        f.feeder_code === updatedFeeder.feeder_code ? updatedFeeder : f,
      ),
    );
    setHosts((prev) =>
      prev.map((h) =>
        h.feeder_code === updatedFeeder.feeder_code
          ? { ...h, feeder: updatedFeeder }
          : h,
      ),
    );
  }, []);

  const handleHostUpdated = useCallback((updatedHost: SolarHostWithFeeder) => {
    setHosts((prev) =>
      prev.map((h) => (h.id === updatedHost.id ? updatedHost : h)),
    );
  }, []);

  // Manual mode hooks (isolated from demo mode)
  const manualDispatch = useVoltiDispatch(handleLogsAppended, language);
  const manualSocket = useSmartSocketSession({
    language,
    onLogsAppended: handleLogsAppended,
    onNodeStatusChange: manualDispatch.setNodeStatus,
    onFeederUpdated: handleFeederUpdated,
    onSessionsRefresh: refreshSessions,
  });

  // Choreographed 3-min stage demo mode (isolated hooks)
  const demo = useDemoChoreographer({
    language,
    allLogs: logs,
    allSessions: sessions,
    onLogsAppended: handleLogsAppended,
    onFeederUpdated: handleFeederUpdated,
    onSessionsRefresh: refreshSessions,
    onWorkspaceChange: (ws) => navigateWorkspace(ws),
    onMissionControlOpen: setMissionControlOpen,
  });

  const activeDispatch = demo.isActive ? demo.demoDispatch : manualDispatch;
  const activeSocket = demo.isActive ? demo.demoSocket : manualSocket;

  const handleConfirmAndLockEscrow = useCallback(
    async (hostId: string) => {
      const allocatedKwh = activeDispatch.visionResult?.kwh_needed_to_85 ?? 1.85;
      await activeSocket.lockEscrowSession({
        request_id: activeDispatch.riderRequest?.id,
        host_id: hostId,
        allocated_kwh: allocatedKwh,
        vehicle_model: activeDispatch.vehicleClass,
        battery_chemistry: activeDispatch.visionResult?.battery_chemistry ?? 'lithium_ion',
        ambient_temp_override: activeDispatch.ambientTempC,
      });
      navigateWorkspace('socket');
    },
    [
      activeDispatch.ambientTempC,
      activeDispatch.riderRequest?.id,
      activeDispatch.vehicleClass,
      activeDispatch.visionResult?.battery_chemistry,
      activeDispatch.visionResult?.kwh_needed_to_85,
      activeSocket,
      navigateWorkspace,
    ],
  );

  const handleLaunchDemoSession = useCallback(
    async (mode: 'grid_tied' | 'hybrid_storage') => {
      const targetHostId =
        mode === 'grid_tied'
          ? '11111111-1111-4111-8111-111111111103'
          : '11111111-1111-4111-8111-111111111102';

      await activeSocket.lockEscrowSession({
        host_id: targetHostId,
        allocated_kwh: 1.85,
        vehicle_model: mode === 'hybrid_storage' ? 'E-Rickshaw-Loader' : 'E-Bike',
        battery_chemistry: mode === 'hybrid_storage' ? 'lead_acid' : 'lithium_ion',
        ambient_temp_override: 46,
      });
      navigateWorkspace('socket');
    },
    [activeSocket, navigateWorkspace],
  );

  useEffect(() => {
    let cancelled = false;

    async function parseJsonIfOk<T>(res: Response): Promise<T | null> {
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return null;
      try {
        return (await res.json()) as T;
      } catch {
        return null;
      }
    }

    async function loadInitialData() {
      try {
        const [healthRes, hostsRes, feedersRes, sessionsRes, logsRes] =
          await Promise.all([
            fetch('/api/health'),
            fetch('/api/hosts'),
            fetch('/api/feeders'),
            fetch('/api/sessions'),
            fetch('/api/logs'),
          ]);

        if (cancelled) return;

        const [hData, hostsData, feedersData, sessionsData, logsData] =
          await Promise.all([
            parseJsonIfOk<{
              supabase?: 'live' | 'fallback';
              gemini?: 'live' | 'fallback';
              supabase_error?: string;
              gemini_error?: string;
              tables?: {
                escrow_sessions?: number;
              };
            }>(healthRes),
            parseJsonIfOk<{
              mode?: 'supabase' | 'in_memory_fallback';
              hosts?: SolarHostWithFeeder[];
            }>(hostsRes),
            parseJsonIfOk<{ feeders?: DiscoFeeder[] }>(feedersRes),
            parseJsonIfOk<{ sessions?: EscrowSession[] }>(sessionsRes),
            parseJsonIfOk<{ logs?: AgentExecutionLog[] }>(logsRes),
          ]);

        if (cancelled) return;

        if (typeof hData?.tables?.escrow_sessions === 'number') {
          setHealthSessionsCount(hData.tables.escrow_sessions);
        }

        if (hData?.supabase) {
          setStorageMode(
            hData.supabase === 'live' ? 'supabase' : 'in_memory_fallback',
          );
          setSupabaseError(hData.supabase_error ?? null);
        } else if (hostsData?.mode) {
          setStorageMode(hostsData.mode);
        } else {
          setStorageMode('in_memory_fallback');
        }

        if (hData?.gemini) {
          setGeminiMode(hData.gemini);
          setGeminiError(hData.gemini_error ?? null);
        } else {
          setGeminiMode('fallback');
        }

        if (hostsData?.hosts) setHosts(hostsData.hosts);
        if (hostsData?.mode === 'in_memory_fallback') {
          setStorageMode('in_memory_fallback');
        }

        if (feedersData?.feeders) setFeeders(feedersData.feeders);
        if (sessionsData?.sessions) setSessions(sessionsData.sessions);
        if (logsData?.logs) setLogs(logsData.logs);
      } catch {
        if (!cancelled) {
          setStorageMode('in_memory_fallback');
          setGeminiMode('fallback');
        }
      }
    }

    void loadInitialData();
    return () => {
      cancelled = true;
    };
  }, [retryCounter]);

  const isStorageFallback = storageMode === 'in_memory_fallback';
  const isGeminiFallback = geminiMode === 'fallback';
  const showFallbackBanner = isStorageFallback || isGeminiFallback;

  const fallbackDepsLabel = [
    isGeminiFallback ? 'Gemini: fallback' : null,
    isStorageFallback ? 'Supabase: fallback' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const fallbackDetailText = isStorageFallback
    ? 'Local demo data · not shared between visitors'
    : geminiError || supabaseError || null;

  const heroMetrics = useMemo(() => {
    const hostsOnline = hosts.filter((h) => h.is_available).length;
    const feedersInOutage = feeders.filter(
      (f) => f.current_status === 'scheduled_outage',
    ).length;
    const sessionsThisRun = Math.max(sessions.length, healthSessionsCount ?? 0);
    const rsSavedForRiders = sessions.reduce((acc, s) => {
      if (s.status === 'refunded') return acc;
      const kwh = s.delivered_kwh > 0 ? s.delivered_kwh : s.allocated_kwh;
      const savedPerKwh = Math.max(0, COMMERCIAL_EV_TARIFF_PKR - s.rate_pkr);
      return acc + savedPerKwh * kwh;
    }, 0);
    return {
      hostsOnline,
      feedersInOutage,
      sessionsThisRun,
      rsSavedForRiders,
    };
  }, [feeders, healthSessionsCount, hosts, sessions]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--volti-bg)] pt-14 text-[var(--volti-ink)] transition-colors duration-150 sm:pt-[60px]">
      <TopNav
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={(ws) => {
          if (demo.isClosingSummaryBeat) {
            demo.exitDemo();
          }
          navigateWorkspace(ws);
        }}
        missionControlOpen={missionControlOpen}
        onToggleMissionControl={() => setMissionControlOpen((prev) => !prev)}
        demoActive={demo.isActive}
        onStartDemo={demo.startDemo}
      />

      {demo.isActive && (
        <DemoChoreographyBar
          currentBeat={demo.currentBeat}
          currentBeatIndex={demo.currentBeatIndex}
          totalBeats={demo.totalBeats}
          elapsedSeconds={demo.elapsedSeconds}
          remainingSeconds={demo.remainingSeconds}
          isPaused={demo.isPaused}
          narration={demo.narration}
          beatFailureNote={demo.beatFailureNote}
          onTogglePause={demo.togglePause}
          onSkipAhead={demo.skipAhead}
          onExit={demo.exitDemo}
        />
      )}

      {showFallbackBanner && (
        <div className="no-print border-b border-[var(--volti-amber)]/30 bg-[var(--volti-amber)]/10">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs text-[var(--volti-ink)] sm:px-6 lg:px-8">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Database className="h-3.5 w-3.5 text-[var(--volti-amber)]" aria-hidden="true" />
              Running on local fallback
              <span className="font-mono-tabular text-[11px] font-normal text-[var(--volti-ink-muted)]">
                ({fallbackDepsLabel})
              </span>
            </span>
            {fallbackDetailText && (
              <span className="truncate text-[var(--volti-ink-muted)]">
                {fallbackDetailText}
              </span>
            )}
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-4 sm:px-6 sm:py-5 lg:px-8">
        {demo.isClosingSummaryBeat && (
          <DemoClosingSummaryCard
            metrics={demo.closingSummaryMetrics}
            onReplay={demo.startDemo}
            onOpenJudgeProof={() => {
              demo.exitDemo();
              navigateWorkspace('judge-proof');
            }}
            onExitDemo={demo.exitDemo}
          />
        )}

        {activeWorkspace === 'dispatch' && (
          <WorkspaceErrorBoundary
            areaLabel="Workspace A · Rider Dispatch"
            onRetry={() => setRetryCounter((c) => c + 1)}
          >
            <RiderDispatchWorkspace
              dispatch={activeDispatch}
              isLockingEscrow={activeSocket.isBusy}
              onConfirmAndLockEscrow={handleConfirmAndLockEscrow}
              heroMetrics={heroMetrics}
              isConnecting={storageMode === 'loading'}
              demoActive={demo.isActive}
              onRunDemo={demo.startDemo}
              hosts={hosts}
              feeders={feeders}
              sessions={sessions}
              logs={logs}
              autoPlayAudioSignal={demo.audioPlaySignal}
            />
          </WorkspaceErrorBoundary>
        )}

        {activeWorkspace === 'socket' && (
          <WorkspaceErrorBoundary
            areaLabel="Workspace B · Smart Socket"
            onRetry={() => setRetryCounter((c) => c + 1)}
          >
            <SmartSocketWorkspace
              socket={activeSocket}
              onLaunchDemoSession={handleLaunchDemoSession}
            />
          </WorkspaceErrorBoundary>
        )}

        {activeWorkspace === 'hosts' && (
          <WorkspaceErrorBoundary
            areaLabel="Workspace C · Host Portal"
            onRetry={() => setRetryCounter((c) => c + 1)}
          >
            <HostPortalPlaceholder
              hosts={hosts}
              feeders={feeders}
              sessions={sessions}
              storageMode={storageMode}
              preferredHostId={demo.isActive ? demo.preferredDemoHostId : null}
              onHostUpdated={handleHostUpdated}
              onLogsAppended={handleLogsAppended}
              onNodeStatusChange={activeDispatch.setNodeStatus}
            />
          </WorkspaceErrorBoundary>
        )}

        {activeWorkspace === 'judge-proof' && (
          <WorkspaceErrorBoundary
            areaLabel="Judge Proof Mode"
            onRetry={() => setRetryCounter((c) => c + 1)}
          >
            <JudgeProofDashboard onRunFullDemo={demo.startDemo} />
          </WorkspaceErrorBoundary>
        )}
      </main>

      <div className="no-print pb-16 md:pb-0">
        <WorkspaceErrorBoundary
          areaLabel="Workspace D · Mission Control"
          onRetry={() => setRetryCounter((c) => c + 1)}
        >
          <MissionControlDrawer
            isOpen={missionControlOpen}
            onToggle={() => setMissionControlOpen((prev) => !prev)}
            logs={logs}
            activeNodes={activeDispatch.activeNodes}
            hosts={hosts}
            feeders={feeders}
            sessions={sessions}
            riderZone={activeDispatch.voiceResult?.origin_zone ?? 'Air University Multan'}
            riderRangeKm={activeDispatch.visionResult?.range_km ?? 8.5}
            selectedHostId={
              activeSocket.host?.id ??
              activeDispatch.arbitrageResult?.selected_host_id ??
              null
            }
          />
        </WorkspaceErrorBoundary>
      </div>
    </div>
  );
}
