import { useEffect, useState } from 'react';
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
import { RiderDispatchPlaceholder } from './components/workspaces/RiderDispatchPlaceholder';
import { SmartSocketPlaceholder } from './components/workspaces/SmartSocketPlaceholder';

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
        {activeWorkspace === 'dispatch' && <RiderDispatchPlaceholder />}
        {activeWorkspace === 'socket' && <SmartSocketPlaceholder />}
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
        />
      </div>
    </div>
  );
}
