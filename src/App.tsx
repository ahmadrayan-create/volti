import { useCallback, useEffect, useState } from 'react';
import {
  getMockSolarHostsWithFeeders,
  SEED_DISCO_FEEDERS,
} from '../lib/mockData';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  SolarHostWithFeeder,
} from '../lib/types';
import { MissionControlDrawer } from './components/MissionControlDrawer';
import { TopNav, type WorkspaceId } from './components/TopNav';
import { HostPortalPlaceholder } from './components/workspaces/HostPortalPlaceholder';
import { RiderDispatchWorkspace } from './components/workspaces/RiderDispatchPlaceholder';
import { SmartSocketWorkspace } from './components/workspaces/SmartSocketPlaceholder';
import { useSmartSocketSession } from './hooks/useSmartSocketSession';
import { useVoltiDispatch } from './hooks/useVoltiDispatch';

export default function App() {
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>('dispatch');
  const [missionControlOpen, setMissionControlOpen] = useState<boolean>(true);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(true);

  const [hosts, setHosts] = useState<SolarHostWithFeeder[]>(() =>
    getMockSolarHostsWithFeeders(),
  );
  const [feeders, setFeeders] = useState<DiscoFeeder[]>(() => SEED_DISCO_FEEDERS);
  const [logs, setLogs] = useState<AgentExecutionLog[]>([]);
  const [storageMode, setStorageMode] = useState<
    'supabase' | 'in_memory_fallback' | 'loading'
  >('loading');

  const handleLogsAppended = useCallback((newLogs: AgentExecutionLog[]) => {
    setLogs((prev) => {
      const existingIds = new Set(prev.map((l) => l.id));
      const uniqueNew = newLogs.filter((l) => !existingIds.has(l.id));
      return [...prev, ...uniqueNew];
    });
  }, []);

  const dispatch = useVoltiDispatch(handleLogsAppended);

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

  const socket = useSmartSocketSession({
    onLogsAppended: handleLogsAppended,
    onNodeStatusChange: dispatch.setNodeStatus,
    onFeederUpdated: handleFeederUpdated,
  });

  const handleConfirmAndLockEscrow = useCallback(
    async (hostId: string) => {
      const allocatedKwh = dispatch.visionResult?.kwh_needed_to_85 ?? 1.85;
      await socket.lockEscrowSession({
        request_id: dispatch.riderRequest?.id,
        host_id: hostId,
        allocated_kwh: allocatedKwh,
        vehicle_model: dispatch.vehicleClass,
        battery_chemistry: dispatch.visionResult?.battery_chemistry ?? 'lithium_ion',
        ambient_temp_override: dispatch.ambientTempC,
      });
      setActiveWorkspace('socket');
    },
    [
      dispatch.ambientTempC,
      dispatch.riderRequest?.id,
      dispatch.vehicleClass,
      dispatch.visionResult?.battery_chemistry,
      dispatch.visionResult?.kwh_needed_to_85,
      socket,
    ],
  );

  const handleLaunchDemoSession = useCallback(
    async (mode: 'grid_tied' | 'hybrid_storage') => {
      // Grid-tied: Bosan Road Al-Noor Solar Mart (MEPCO-F14, 14A, Rs 22/kWh)
      // Hybrid-storage: Solar Villa #04 — Gate 2 Residence (MEPCO-F14, 15A -> clamped to 8A at 46°C, Rs 26/kWh)
      const targetHostId =
        mode === 'grid_tied'
          ? '11111111-1111-4111-8111-111111111103'
          : '11111111-1111-4111-8111-111111111102';

      await socket.lockEscrowSession({
        host_id: targetHostId,
        allocated_kwh: 1.85,
        vehicle_model: mode === 'hybrid_storage' ? 'E-Rickshaw-Loader' : 'E-Bike',
        battery_chemistry: mode === 'hybrid_storage' ? 'lead_acid' : 'lithium_ion',
        ambient_temp_override: 46,
      });
      setActiveWorkspace('socket');
    },
    [socket],
  );

  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDarkMode]);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialData() {
      try {
        const [hostsRes, feedersRes, logsRes] = await Promise.all([
          fetch('/api/hosts'),
          fetch('/api/feeders'),
          fetch('/api/logs'),
        ]);

        if (cancelled) return;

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

        if (logsRes.ok) {
          const data = (await logsRes.json()) as { logs?: AgentExecutionLog[] };
          if (data.logs) setLogs(data.logs);
        }
      } catch {
        if (!cancelled) {
          setStorageMode('in_memory_fallback');
        }
      }
    }

    loadInitialData();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--volti-bg)] text-[var(--volti-ink)] transition-colors duration-150">
      <TopNav
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={setActiveWorkspace}
        missionControlOpen={missionControlOpen}
        onToggleMissionControl={() => setMissionControlOpen((prev) => !prev)}
        isDarkMode={isDarkMode}
        onToggleTheme={() => setIsDarkMode((prev) => !prev)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {activeWorkspace === 'dispatch' && (
          <RiderDispatchWorkspace
            dispatch={dispatch}
            isLockingEscrow={socket.isBusy}
            onConfirmAndLockEscrow={handleConfirmAndLockEscrow}
            onLaunchScenario3={() => void handleLaunchDemoSession('grid_tied')}
          />
        )}
        {activeWorkspace === 'socket' && (
          <SmartSocketWorkspace
            socket={socket}
            onLaunchDemoSession={handleLaunchDemoSession}
          />
        )}
        {activeWorkspace === 'hosts' && (
          <HostPortalPlaceholder
            hosts={hosts}
            feeders={feeders}
            storageMode={storageMode}
          />
        )}
      </main>

      <div className="pb-16 md:pb-0">
        <MissionControlDrawer
          isOpen={missionControlOpen}
          onToggle={() => setMissionControlOpen((prev) => !prev)}
          logs={logs}
          activeNodes={dispatch.activeNodes}
        />
      </div>
    </div>
  );
}
