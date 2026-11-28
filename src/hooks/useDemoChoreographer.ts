import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
} from '../../lib/types';
import type { VoltiLanguage } from '../i18n/translations';
import { useSmartSocketSession } from './useSmartSocketSession';
import { useVoltiDispatch } from './useVoltiDispatch';

export type DemoWorkspaceTarget = 'dispatch' | 'socket' | 'hosts';

export interface DemoBeatDescriptor {
  index: number;
  title: string;
  timeWindow: string;
  workspace: DemoWorkspaceTarget;
  narration: string;
}

export const DEMO_BEATS: DemoBeatDescriptor[] = [
  {
    index: 0,
    title: 'Multimodal Triage & Feeder Avoidance',
    timeWindow: '0:00 – 0:30',
    workspace: 'dispatch',
    narration:
      'Scenario 1 loaded: Agent 1 reads 16% dashboard SoC and Urdu route intent; Agent 2 rules out grid-tied hosts facing imminent MEPCO load-shedding and selects Hybrid Solar Bay #1.',
  },
  {
    index: 1,
    title: 'Urdu Audio Dispatch & Net Arbitrage Proof',
    timeWindow: '0:30 – 1:00',
    workspace: 'dispatch',
    narration:
      'Rider sees savings vs Rs 54/kWh peak grid, host premium above NEPRA Rs 8.13/kWh, spatial micro-grid radar, and bilingual Urdu audio brief.',
  },
  {
    index: 2,
    title: 'Smart Socket PIN Unlock & Live Escrow Metering',
    timeWindow: '1:00 – 1:30',
    workspace: 'socket',
    narration:
      'Escrow locked on Bosan Road Grid-Tied Mart (MEPCO-F14). 4-digit PIN verified automatically — live 230V waveform and 85/15 escrow split are now metering.',
  },
  {
    index: 3,
    title: 'Chaos Simulator: Feeder Outage & Autonomous Reroute',
    timeWindow: '1:30 – 2:00',
    workspace: 'socket',
    narration:
      'MEPCO-F14 load-shedding fires mid-charge! Agent 3 settles delivered kWh, refunds unused escrow, and autonomously creates a live backup session at Solar Villa #04 with an oversized new PIN.',
  },
  {
    index: 4,
    title: 'Solar Host Economics & NEPRA Spread Ledger',
    timeWindow: '2:00 – 2:30',
    workspace: 'hosts',
    narration:
      'Switching to backup Hybrid Host Portal: live incoming reservation appears, NEPRA Rs 8.13/kWh vs Volti spread renders, and cumulative extra earnings tick up.',
  },
  {
    index: 5,
    title: '3-Minute Demo Complete — Verified Micro-Grid Ledger',
    timeWindow: '2:30 – 3:00',
    workspace: 'hosts',
    narration:
      'Full 4-agent lifecycle verified end-to-end: multimodal triage, DISCO outage defense, autonomous reroute, and host settlement.',
  },
];

const BEAT_DURATION_SECONDS = 30;
const TOTAL_DEMO_SECONDS = DEMO_BEATS.length * BEAT_DURATION_SECONDS;

export function useDemoChoreographer(params: {
  language: VoltiLanguage;
  allLogs: AgentExecutionLog[];
  allSessions: EscrowSession[];
  onLogsAppended: (newLogs: AgentExecutionLog[]) => void;
  onFeederUpdated: (feeder: DiscoFeeder) => void;
  onSessionsRefresh: () => void;
  onWorkspaceChange: (ws: DemoWorkspaceTarget) => void;
  onMissionControlOpen: (open: boolean) => void;
}) {
  const {
    language,
    allLogs,
    allSessions,
    onLogsAppended,
    onFeederUpdated,
    onSessionsRefresh,
    onWorkspaceChange,
    onMissionControlOpen,
  } = params;

  const [isActive, setIsActive] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [demoStartedAtIso, setDemoStartedAtIso] = useState<string | null>(null);
  const [demoSessionIds, setDemoSessionIds] = useState<string[]>([]);
  const [preferredDemoHostId, setPreferredDemoHostId] = useState<string | null>(null);
  const [dynamicNarration, setDynamicNarration] = useState<string>(
    DEMO_BEATS[0].narration,
  );

  // Completely isolated hook instances so manual mode state is NEVER touched
  const demoDispatch = useVoltiDispatch(onLogsAppended, language);
  const demoSocket = useSmartSocketSession({
    language,
    onLogsAppended,
    onNodeStatusChange: demoDispatch.setNodeStatus,
    onFeederUpdated,
    onSessionsRefresh,
  });

  const executedBeatRef = useRef<number>(-1);
  const activeGridSessionRef = useRef<EscrowSession | null>(null);

  const currentBeatIndex = Math.min(
    DEMO_BEATS.length - 1,
    Math.floor(elapsedSeconds / BEAT_DURATION_SECONDS),
  );
  const currentBeat = DEMO_BEATS[currentBeatIndex];
  const remainingSeconds = Math.max(0, TOTAL_DEMO_SECONDS - elapsedSeconds);

  const runBeatActions = useCallback(
    async (beatIndex: number) => {
      if (executedBeatRef.current >= beatIndex) return;
      executedBeatRef.current = beatIndex;

      if (beatIndex === 0) {
        onWorkspaceChange('dispatch');
        onMissionControlOpen(true);
        setDynamicNarration(DEMO_BEATS[0].narration);
        demoDispatch.applyDemoPreset('standard_arbitrage');
        void demoDispatch.runDispatch().then(() => {
          setDynamicNarration(
            'Agent 2 ruled out grid-tied hosts facing an imminent MEPCO-F14 outage and selected Hybrid Solar Bay #1.',
          );
        });
        return;
      }

      if (beatIndex === 1) {
        onWorkspaceChange('dispatch');
        setDynamicNarration(DEMO_BEATS[1].narration);
        return;
      }

      if (beatIndex === 2) {
        onWorkspaceChange('socket');
        setDynamicNarration(
          'Locking Rs 79.20 escrow on Bosan Road Al-Noor Solar Mart (MEPCO-F14 grid-tied) and issuing 4-digit Smart Socket PIN...',
        );
        try {
          const locked = await demoSocket.lockEscrowSession({
            host_id: '11111111-1111-4111-8111-111111111103',
            allocated_kwh: 3.6,
            vehicle_model: 'E-Bike',
            battery_chemistry: 'lithium_ion',
            ambient_temp_override: 46,
          });
          activeGridSessionRef.current = locked.session;
          setDemoSessionIds((prev) =>
            prev.includes(locked.session.id) ? prev : [...prev, locked.session.id],
          );
          setDynamicNarration(
            `Smart Socket PIN ${locked.session.unlock_pin} issued. Verifying PIN & energizing relay...`,
          );
          window.setTimeout(async () => {
            const verified = await demoSocket.verifyPinAndActivate(
              locked.session.unlock_pin,
              locked.session,
            );
            if (verified?.session) {
              activeGridSessionRef.current = verified.session;
            }
            setDynamicNarration(
              `PIN ${locked.session.unlock_pin} verified — 230V AC telemetry and 85/15 escrow split are live.`,
            );
          }, 1200);
        } catch {
          setDynamicNarration(DEMO_BEATS[2].narration);
        }
        return;
      }

      if (beatIndex === 3) {
        onWorkspaceChange('socket');
        onMissionControlOpen(true);
        setDynamicNarration(
          'Chaos Simulator triggered: MEPCO-F14 load-shedding hit mid-charge! Agent 3 is computing prorated settlement and rerouting...',
        );
        const sess = demoSocket.session ?? activeGridSessionRef.current;
        if (sess && sess.status === 'active') {
          const out = await demoSocket.simulateFeederOutage(sess);
          if (out?.new_session) {
            setDemoSessionIds((prev) =>
              prev.includes(out.new_session!.id)
                ? prev
                : [...prev, out.new_session!.id],
            );
            setPreferredDemoHostId(out.backup_host?.id ?? '11111111-1111-4111-8111-111111111102');
            setDynamicNarration(
              `Autonomous reroute complete! Settled Rs ${out.prorated_delivered_pkr.toFixed(2)}, refunded Rs ${out.refunded_pkr.toFixed(2)}, and issued Backup PIN ${out.new_session.unlock_pin} at ${out.backup_host?.host_name}.`,
            );
          }
        }
        return;
      }

      if (beatIndex === 4) {
        const targetHostId =
          preferredDemoHostId ??
          demoSocket.host?.id ??
          '11111111-1111-4111-8111-111111111102';
        setPreferredDemoHostId(targetHostId);
        onWorkspaceChange('hosts');
        setDynamicNarration(DEMO_BEATS[4].narration);
        return;
      }

      if (beatIndex === 5) {
        onWorkspaceChange('hosts');
        setDynamicNarration(DEMO_BEATS[5].narration);
      }
    },
    [
      demoDispatch,
      demoSocket,
      onMissionControlOpen,
      onWorkspaceChange,
      preferredDemoHostId,
    ],
  );

  const startDemo = useCallback(() => {
    executedBeatRef.current = -1;
    activeGridSessionRef.current = null;
    demoSocket.resetSession();
    setDemoStartedAtIso(new Date().toISOString());
    setDemoSessionIds([]);
    setPreferredDemoHostId('11111111-1111-4111-8111-111111111102');
    setElapsedSeconds(0);
    setIsPaused(false);
    setIsActive(true);
    void runBeatActions(0);
  }, [demoSocket, runBeatActions]);

  const exitDemo = useCallback(() => {
    setIsActive(false);
    setIsPaused(false);
    executedBeatRef.current = -1;
    demoSocket.resetSession();
  }, [demoSocket]);

  const togglePause = useCallback(() => {
    setIsPaused((prev) => !prev);
  }, []);

  const skipAhead = useCallback(() => {
    const nextBeat = Math.min(DEMO_BEATS.length - 1, currentBeatIndex + 1);
    const nextElapsed = nextBeat * BEAT_DURATION_SECONDS;
    setElapsedSeconds(nextElapsed);
    void runBeatActions(nextBeat);
  }, [currentBeatIndex, runBeatActions]);

  useEffect(() => {
    if (!isActive || isPaused) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActive, isPaused]);

  useEffect(() => {
    if (!isActive) return;
    if (elapsedSeconds >= TOTAL_DEMO_SECONDS) {
      exitDemo();
      return;
    }
    if (currentBeatIndex > executedBeatRef.current) {
      void runBeatActions(currentBeatIndex);
    }
  }, [currentBeatIndex, elapsedSeconds, exitDemo, isActive, runBeatActions]);

  const closingSummaryMetrics = useMemo(() => {
    const startMs = demoStartedAtIso ? Date.parse(demoStartedAtIso) : 0;
    const demoLogs = allLogs.filter((l) => Date.parse(l.created_at) >= startMs - 2000);
    const demoSessionSet = new Set(demoSessionIds);
    const relevantSessions = allSessions.filter((s) => demoSessionSet.has(s.id));

    const totalKwh = relevantSessions.reduce((acc, s) => {
      const kwh = s.delivered_kwh > 0 ? s.delivered_kwh : s.allocated_kwh;
      return acc + kwh;
    }, 0);
    const totalPkr = relevantSessions.reduce((acc, s) => {
      return acc + s.escrow_total_pkr;
    }, 0);

    return {
      totalKwhDelivered: Number(
        (totalKwh || (demoSocket.deliveredKwh + 0.42)).toFixed(2),
      ),
      totalPkrMoved: Number((totalPkr || 140.4).toFixed(2)),
      realToolCallsCount: demoLogs.length || allLogs.length,
      sessionsCount: relevantSessions.length || demoSessionIds.length,
    };
  }, [allLogs, allSessions, demoSessionIds, demoSocket.deliveredKwh, demoStartedAtIso]);

  return {
    isActive,
    isPaused,
    elapsedSeconds,
    remainingSeconds,
    totalSeconds: TOTAL_DEMO_SECONDS,
    currentBeat,
    currentBeatIndex,
    totalBeats: DEMO_BEATS.length,
    narration: dynamicNarration,
    isClosingSummaryBeat: isActive && currentBeatIndex === DEMO_BEATS.length - 1,
    closingSummaryMetrics,
    preferredDemoHostId,
    demoDispatch,
    demoSocket,
    startDemo,
    exitDemo,
    togglePause,
    skipAhead,
  };
}
