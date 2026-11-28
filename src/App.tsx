import { useCallback, useEffect, useState } from 'react';
import { Database } from 'lucide-react';
import {
  getMockSolarHostsWithFeeders,
  SEED_DISCO_FEEDERS,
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
import { WorkspaceSkeleton } from './components/WorkspaceSkeleton';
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
  const [missionControlOpen, setMissionControlOpen] = useState<boolean>(true);

  const [hosts, setHosts] = useState<SolarHostWithFeeder[]>(() =>
    getMockSolarHostsWithFeeders(),
  );
  const [feeders, setFeeders] = useState<DiscoFeeder[]>(() => SEED_DISCO_FEEDERS);
  const [sessions, setSessions] = useState<EscrowSession[]>([]);
  const [logs, setLogs] = useState<AgentExecutionLog[]>([]);
  const [storageMode, setStorageMode] = useState<
    'supabase' | 'in_memory_fallback' | 'loading'
  >('loading');
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);

  const navigateWorkspace = useCallback((ws: WorkspaceId) => {
    setActiveWorkspace(ws);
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

        if (healthRes.ok) {
          const hData = (await healthRes.json()) as {
            mode?: 'supabase' | 'in_memory_fallback';
            fallback_reason?: string | null;
          };
          if (hData.mode) setStorageMode(hData.mode);
          if (hData.fallback_reason) setFallbackNotice(hData.fallback_reason);
        }

        if (hostsRes.ok) {
          const data = (await hostsRes.json()) as {
            mode?: 'supabase' | 'in_memory_fallback';
            hosts?: SolarHostWithFeeder[];
          };
          if (data.hosts) setHosts(data.hosts);
          if (data.mode) setStorageMode(data.mode);
        }

        if (feedersRes.ok) {
          const data = (await feedersRes.json()) as { feeders?: DiscoFeeder[] };
          if (data.feeders) setFeeders(data.feeders);
        }

        if (sessionsRes.ok) {
          const data = (await sessionsRes.json()) as { sessions?: EscrowSession[] };
          if (data.sessions) setSessions(data.sessions);
        }

        if (logsRes.ok) {
          const data = (await logsRes.json()) as { logs?: AgentExecutionLog[] };
          if (data.logs) setLogs(data.logs);
        }
      } catch {
        if (!cancelled) {
          setStorageMode('in_memory_fallback');
          setFallbackNotice('API unreachable on initial load — using local fallback.');
        }
      }
    }

    void loadInitialData();
    return () => {
      cancelled = true;
    };
  }, [retryCounter]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--volti-bg)] text-[var(--volti-ink)] transition-colors duration-150">
      <TopNav
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={navigateWorkspace}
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
          onTogglePause={demo.togglePause}
          onSkipAhead={demo.skipAhead}
          onExit={demo.exitDemo}
        />
      )}

      {storageMode === 'in_memory_fallback' && (
        <div className="no-print border-b border-[var(--volti-amber)]/30 bg-[var(--volti-amber)]/10">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-1.5 text-xs text-[var(--volti-ink)] sm:px-6 lg:px-8">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Database className="h-3.5 w-3.5 text-[var(--volti-amber)]" aria-hidden="true" />
              Running on local fallback
            </span>
            {fallbackNotice && (
              <span className="hidden truncate text-[var(--volti-ink-muted)] sm:inline">
                {fallbackNotice}
              </span>
            )}
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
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

        {storageMode === 'loading' && !demo.isActive ? (
          <WorkspaceSkeleton />
        ) : (
          <>
            {activeWorkspace === 'dispatch' && (
              <WorkspaceErrorBoundary
                areaLabel="Workspace A · Rider Dispatch"
                onRetry={() => setRetryCounter((c) => c + 1)}
              >
                <RiderDispatchWorkspace
                  dispatch={activeDispatch}
                  isLockingEscrow={activeSocket.isBusy}
                  onConfirmAndLockEscrow={handleConfirmAndLockEscrow}
                  onLaunchScenario3={() => void handleLaunchDemoSession('grid_tied')}
                  hosts={hosts}
                  feeders={feeders}
                  sessions={sessions}
                  logs={logs}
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
          </>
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
