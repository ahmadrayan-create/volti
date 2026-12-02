import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  COMMERCIAL_EV_TARIFF_PKR,
  NEPRA_NET_BILLING_PKR,
} from '../../lib/config';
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
      `Rider sees savings vs Rs ${COMMERCIAL_EV_TARIFF_PKR}/kWh public EV retail, host premium above NEPRA Rs ${NEPRA_NET_BILLING_PKR}/kWh, spatial micro-grid radar, and bilingual Urdu audio brief.`,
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
      `Switching to backup Hybrid Host Portal: live incoming reservation appears, NEPRA Rs ${NEPRA_NET_BILLING_PKR}/kWh vs Volti spread renders, and cumulative extra earnings tick up.`,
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
  const [beatFailureNote, setBeatFailureNote] = useState<string | null>(null);
  const [audioPlaySignal, setAudioPlaySignal] = useState(0);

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
  const pinTimerRef = useRef<number | null>(null);
  const allLogsRef = useRef<AgentExecutionLog[]>(allLogs);
  allLogsRef.current = allLogs;

  const currentBeatIndex = Math.min(
    DEMO_BEATS.length - 1,
    Math.floor(elapsedSeconds / BEAT_DURATION_SECONDS),
  );
  const currentBeat = DEMO_BEATS[currentBeatIndex];
  const remainingSeconds = Math.max(0, TOTAL_DEMO_SECONDS - elapsedSeconds);

  const clearPendingTimers = useCallback(() => {
    if (pinTimerRef.current !== null) {
      window.clearTimeout(pinTimerRef.current);
      pinTimerRef.current = null;
    }
  }, []);

  const runBeatActions = useCallback(
    async (beatIndex: number) => {
      if (executedBeatRef.current >= beatIndex) return;
      executedBeatRef.current = beatIndex;
      clearPendingTimers();

      if (beatIndex === 0) {
        onWorkspaceChange('dispatch');
        onMissionControlOpen(true);
        setBeatFailureNote(null);
        setDynamicNarration(
          'Dispatching Preset 1 through Orchestrator -> Agent 1 (Vision/Urdu) -> Agent 2 (Arbitrage)...',
        );
        try {
          const outcome = await demoDispatch.applyAndRunPreset('standard_arbitrage');
          const arbLog = [...outcome.logs]
            .reverse()
            .find((l) => l.tool_called === 'calculate_net_arbitrage_score');
          const latestReasoning =
            arbLog?.reasoning_summary ??
            outcome.logs[outcome.logs.length - 1]?.reasoning_summary;
          if (latestReasoning) {
            setDynamicNarration(latestReasoning);
          }
          if (!outcome.success) {
            setBeatFailureNote(
              `Beat 1 error: ${outcome.error ?? 'dispatch did not complete'} — advancing on schedule.`,
            );
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Preset dispatch failed';
          setBeatFailureNote(`Beat 1 error: ${msg} — advancing on schedule.`);
        }
        return;
      }

      if (beatIndex === 1) {
        onWorkspaceChange('dispatch');
        onMissionControlOpen(true);
        setBeatFailureNote(null);
        setAudioPlaySignal((n) => n + 1);

        const startMs = demoStartedAtIso ? Date.parse(demoStartedAtIso) : 0;
        const recentLogs = allLogsRef.current.filter(
          (l) => Date.parse(l.created_at) >= startMs - 2000,
        );
        const briefLog = [...recentLogs]
          .reverse()
          .find((l) => l.tool_called === 'generate_urdu_voice_brief');
        const arbLog = [...recentLogs]
          .reverse()
          .find((l) => l.tool_called === 'calculate_net_arbitrage_score');

        if (briefLog?.reasoning_summary) {
          setDynamicNarration(briefLog.reasoning_summary);
        } else if (arbLog?.reasoning_summary) {
          setDynamicNarration(arbLog.reasoning_summary);
        } else {
          setDynamicNarration(DEMO_BEATS[1].narration);
        }

        if (!demoDispatch.arbitrageResult || !demoDispatch.urduBrief) {
          setBeatFailureNote(
            'Beat 2 note: Urdu voice brief or recommendation missing from Beat 1 — moving on.',
          );
        }
        return;
      }

      if (beatIndex === 2) {
        onWorkspaceChange('socket');
        setBeatFailureNote(null);
        setDynamicNarration(
          'Locking escrow on Bosan Road Al-Noor Solar Mart (MEPCO-F14) and issuing 4-digit Smart Socket PIN...',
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

          const lockLog = [...allLogsRef.current]
            .reverse()
            .find(
              (l) =>
                l.session_id === locked.session.id &&
                (l.tool_called === 'issue_smart_socket_pin' ||
                  l.tool_called === 'lock_escrow_session'),
            );
          setDynamicNarration(
            lockLog?.reasoning_summary ??
              `PIN ${locked.session.unlock_pin} issued for ${locked.host.host_name}. Verifying PIN...`,
          );

          pinTimerRef.current = window.setTimeout(async () => {
            pinTimerRef.current = null;
            try {
              const verified = await demoSocket.verifyPinAndActivate(
                locked.session.unlock_pin,
                locked.session,
              );
              if (verified?.session) {
                activeGridSessionRef.current = verified.session;
              }
              setDynamicNarration(
                verified?.message ??
                  `PIN ${locked.session.unlock_pin} verified — live 230V AC telemetry and escrow split metering.`,
              );
            } catch (verifyErr) {
              const vMsg =
                verifyErr instanceof Error ? verifyErr.message : 'PIN verify failed';
              setBeatFailureNote(`Beat 3 verify error: ${vMsg} — moving on.`);
            }
          }, 1200);
        } catch (lockErr) {
          const msg = lockErr instanceof Error ? lockErr.message : 'Escrow lock failed';
          setBeatFailureNote(`Beat 3 error: ${msg} — moving on.`);
          setDynamicNarration(DEMO_BEATS[2].narration);
        }
        return;
      }

      if (beatIndex === 3) {
        onWorkspaceChange('socket');
        onMissionControlOpen(true);
        setBeatFailureNote(null);
        const sess = demoSocket.session ?? activeGridSessionRef.current;
        if (!sess || sess.status !== 'active') {
          setBeatFailureNote(
            'Beat 4 note: no active Smart Socket session available to trip — moving on.',
          );
          setDynamicNarration(DEMO_BEATS[3].narration);
          return;
        }
        setDynamicNarration(
          'Chaos Simulator triggered: setting feeder to outage via POST /api/chaos-trip; awaiting 3s GET /api/watchdog recovery...',
        );
        try {
          const trippedFeeder = await demoSocket.simulateFeederOutage(sess);
          if (!trippedFeeder) {
            setBeatFailureNote(
              'Beat 4 error: Chaos feeder trip returned an error — moving on.',
            );
            return;
          }
          setDynamicNarration(
            `Feeder ${trippedFeeder.feeder_code} tripped to outage — 3s GET /api/watchdog scan will evaluate Agent 3 autonomous reroute.`,
          );
        } catch (chaosErr) {
          const msg =
            chaosErr instanceof Error ? chaosErr.message : 'Chaos trip failed';
          setBeatFailureNote(`Beat 4 error: ${msg} — moving on.`);
        }
        return;
      }

      if (beatIndex === 4) {
        setBeatFailureNote(null);
        const targetHostId =
          preferredDemoHostId ??
          demoSocket.host?.id ??
          '11111111-1111-4111-8111-111111111102';
        setPreferredDemoHostId(targetHostId);
        onWorkspaceChange('hosts');

        const startMs = demoStartedAtIso ? Date.parse(demoStartedAtIso) : 0;
        const rerouteLog = [...allLogsRef.current]
          .reverse()
          .find(
            (l) =>
              Date.parse(l.created_at) >= startMs - 2000 &&
              l.tool_called === 'trigger_autonomous_reroute',
          );
        setDynamicNarration(rerouteLog?.reasoning_summary ?? DEMO_BEATS[4].narration);
        return;
      }

      if (beatIndex === 5) {
        setBeatFailureNote(null);
        onWorkspaceChange('hosts');
        setDynamicNarration(
          'Your roof powers their ride. Full 4-agent run summarized from live logs and escrow sessions.',
        );
      }
    },
    [
      clearPendingTimers,
      demoDispatch,
      demoSocket,
      demoStartedAtIso,
      onMissionControlOpen,
      onWorkspaceChange,
      preferredDemoHostId,
    ],
  );

  // Sync Beat 3 caption and demo session IDs as soon as the 3s watchdog triggers Agent 3 recovery
  useEffect(() => {
    if (!isActive || currentBeatIndex !== 3) return;
    const outcome = demoSocket.rerouteResult;
    if (!outcome) return;

    if (outcome.new_session) {
      setDemoSessionIds((prev) =>
        prev.includes(outcome.new_session!.id)
          ? prev
          : [...prev, outcome.new_session!.id],
      );
      setPreferredDemoHostId(
        outcome.backup_host?.id ?? '11111111-1111-4111-8111-111111111102',
      );
    }

    const startMs = demoStartedAtIso ? Date.parse(demoStartedAtIso) : 0;
    const rerouteLog = [...allLogs]
      .reverse()
      .find(
        (l) =>
          Date.parse(l.created_at) >= startMs - 2000 &&
          (l.tool_called === 'trigger_autonomous_reroute' ||
            l.tool_called === 'watchdog_scan'),
      );

    setDynamicNarration(rerouteLog?.reasoning_summary ?? outcome.message);
  }, [allLogs, currentBeatIndex, demoSocket.rerouteResult, demoStartedAtIso, isActive]);

  const startDemo = useCallback(() => {
    clearPendingTimers();
    executedBeatRef.current = -1;
    activeGridSessionRef.current = null;
    demoSocket.resetSession();
    setBeatFailureNote(null);
    setAudioPlaySignal(0);
    setDemoStartedAtIso(new Date().toISOString());
    setDemoSessionIds([]);
    setPreferredDemoHostId('11111111-1111-4111-8111-111111111102');
    setElapsedSeconds(0);
    setIsPaused(false);
    setIsActive(true);
    void runBeatActions(0);
  }, [clearPendingTimers, demoSocket, runBeatActions]);

  const exitDemo = useCallback(() => {
    clearPendingTimers();
    setIsActive(false);
    setIsPaused(false);
    setBeatFailureNote(null);
    executedBeatRef.current = -1;
    demoSocket.resetSession();
  }, [clearPendingTimers, demoSocket]);

  const togglePause = useCallback(() => {
    setIsPaused((prev) => !prev);
  }, []);

  const skipAhead = useCallback(() => {
    clearPendingTimers();
    const nextBeat = Math.min(DEMO_BEATS.length - 1, currentBeatIndex + 1);
    const nextElapsed = nextBeat * BEAT_DURATION_SECONDS;
    setElapsedSeconds(nextElapsed);
    void runBeatActions(nextBeat);
  }, [clearPendingTimers, currentBeatIndex, runBeatActions]);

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
    const demoLogs = startMs
      ? allLogs.filter((l) => Date.parse(l.created_at) >= startMs - 2000)
      : allLogs;
    const demoSessionSet = new Set(demoSessionIds);
    const relevantSessions = allSessions.filter((s) => demoSessionSet.has(s.id));

    const totalKwh = relevantSessions.reduce((acc, s) => {
      const kwh =
        demoSocket.session?.id === s.id && s.status === 'active'
          ? Math.max(s.delivered_kwh, demoSocket.deliveredKwh)
          : s.delivered_kwh;
      return acc + kwh;
    }, 0);

    const totalPkr = relevantSessions.reduce((acc, s) => {
      return acc + s.escrow_total_pkr;
    }, 0);

    return {
      totalKwhDelivered: Number(totalKwh.toFixed(2)),
      totalPkrMoved: Number(totalPkr.toFixed(2)),
      realToolCallsCount: demoLogs.length,
      sessionsCount: relevantSessions.length,
    };
  }, [
    allLogs,
    allSessions,
    demoSessionIds,
    demoSocket.deliveredKwh,
    demoSocket.session?.id,
    demoStartedAtIso,
  ]);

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
    beatFailureNote,
    audioPlaySignal,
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
