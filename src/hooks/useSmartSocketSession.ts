import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CompleteSessionResult,
  FeederOutageResult,
  HostFaultResult,
  LockEscrowResult,
  UrduBriefAudioPayload,
  VerifyPinResult,
} from '../../lib/agents/agent3Runner';
import type { AgentName, AgentStepStatus } from '../../lib/agents/types';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  SolarHostWithFeeder,
} from '../../lib/types';
import type { VoltiLanguage } from '../i18n/translations';

export interface TelemetryPoint {
  tick: number;
  voltage: number;
  amps: number;
}

export function useSmartSocketSession(params: {
  language?: VoltiLanguage;
  onLogsAppended: (logs: AgentExecutionLog[]) => void;
  onNodeStatusChange: (
    agent: AgentName,
    update: { status: AgentStepStatus; latency_ms?: number | null; rawPayload?: unknown },
  ) => void;
  onFeederUpdated: (feeder: DiscoFeeder) => void;
  onSessionsRefresh?: () => void;
}) {
  const {
    language = 'ur',
    onLogsAppended,
    onNodeStatusChange,
    onFeederUpdated,
    onSessionsRefresh,
  } = params;

  const [session, setSession] = useState<EscrowSession | null>(null);
  const [host, setHost] = useState<SolarHostWithFeeder | null>(null);
  const [feeder, setFeeder] = useState<DiscoFeeder | null>(null);

  const [thermalDerated, setThermalDerated] = useState(false);
  const [originalMaxAmps, setOriginalMaxAmps] = useState(15);
  const [safeMaxAmps, setSafeMaxAmps] = useState(15);
  const [thermalReason, setThermalReason] = useState<string | null>(null);

  const [deliveredKwh, setDeliveredKwh] = useState(0);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryPoint[]>([]);

  const [urduBrief, setUrduBrief] = useState<UrduBriefAudioPayload | null>(null);
  const [rerouteResult, setRerouteResult] = useState<FeederOutageResult | null>(null);
  const [completionResult, setCompletionResult] =
    useState<CompleteSessionResult | null>(null);
  const [faultResult, setFaultResult] = useState<HostFaultResult | null>(null);

  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const tickRef = useRef(0);
  const deliveredRef = useRef(0);
  const completingRef = useRef(false);
  const watchdogInFlightRef = useRef(false);
  const sessionRef = useRef<EscrowSession | null>(null);
  sessionRef.current = session;

  const invokeAgent3 = useCallback(
    async <T,>(
      action:
        | 'lock_escrow'
        | 'verify_pin'
        | 'complete_session'
        | 'host_fault'
        | 'feeder_outage',
      payload: Record<string, unknown>,
      sessionId?: string | null,
    ): Promise<T> => {
      onNodeStatusChange('agent_3_escrow_guardian', { status: 'running' });

      const res = await fetch('/api/orchestrator/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent_name: 'agent_3_escrow_guardian',
          action,
          step_order: 3,
          session_id: sessionId ?? null,
          payload,
        }),
      });

      const body = (await res.json()) as {
        status: 'done' | 'error';
        latency_ms?: number;
        result?: T;
        error?: string;
        logs?: AgentExecutionLog[];
      };

      if (body.logs && body.logs.length > 0) {
        onLogsAppended(body.logs);
      }

      if (!res.ok || body.status === 'error' || !body.result) {
        onNodeStatusChange('agent_3_escrow_guardian', {
          status: 'error',
          latency_ms: body.latency_ms ?? null,
          rawPayload: body,
        });
        throw new Error(body.error || `Agent 3 action ${action} failed`);
      }

      onNodeStatusChange('agent_3_escrow_guardian', {
        status: 'done',
        latency_ms: body.latency_ms ?? 1,
        rawPayload: body.result,
      });

      return body.result;
    },
    [onLogsAppended, onNodeStatusChange],
  );

  const lockEscrowSession = useCallback(
    async (args: {
      request_id?: string;
      host_id: string;
      allocated_kwh: number;
      vehicle_model?: string;
      battery_chemistry?: string;
      ambient_temp_override?: number;
    }) => {
      setIsBusy(true);
      setErrorMessage(null);
      setRerouteResult(null);
      setCompletionResult(null);
      setFaultResult(null);
      setTelemetryHistory([]);
      setDeliveredKwh(0);
      deliveredRef.current = 0;
      tickRef.current = 0;
      completingRef.current = false;

      try {
        const result = await invokeAgent3<LockEscrowResult>('lock_escrow', {
          ...args,
          language,
        });
        setSession(result.session);
        setHost(result.host);
        setFeeder(result.feeder);
        setThermalDerated(result.thermal_derated);
        setOriginalMaxAmps(result.original_max_amps);
        setSafeMaxAmps(result.safe_max_amps);
        setThermalReason(result.thermal_reason);
        setUrduBrief(result.urdu_brief);
        onSessionsRefresh?.();
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to lock escrow';
        setErrorMessage(msg);
        throw err;
      } finally {
        setIsBusy(false);
      }
    },
    [invokeAgent3, language, onSessionsRefresh],
  );

  const verifyPinAndActivate = useCallback(
    async (pin: string, explicitSession?: EscrowSession) => {
      const target = explicitSession ?? session;
      if (!target) return null;
      setIsBusy(true);
      setErrorMessage(null);

      try {
        const res = await invokeAgent3<VerifyPinResult>(
          'verify_pin',
          { session_id: target.id, pin },
          target.id,
        );
        setSession(res.session);
        setHost(res.host);
        onSessionsRefresh?.();
        if (res.outcome === 'earthing_fault_refunded' || res.outcome === 'invalid_pin') {
          setErrorMessage(res.message);
        }
        return res;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'PIN verification failed');
        return null;
      } finally {
        setIsBusy(false);
      }
    },
    [invokeAgent3, onSessionsRefresh, session],
  );

  const completeSession = useCallback(
    async (sessionId: string) => {
      if (completingRef.current) return;
      completingRef.current = true;
      try {
        const res = await invokeAgent3<CompleteSessionResult>(
          'complete_session',
          { session_id: sessionId },
          sessionId,
        );
        setSession(res.session);
        setDeliveredKwh(res.session.allocated_kwh);
        deliveredRef.current = res.session.allocated_kwh;
        setCompletionResult(res);
        onSessionsRefresh?.();
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to settle session');
      } finally {
        completingRef.current = false;
      }
    },
    [invokeAgent3, onSessionsRefresh],
  );

  const pollWatchdog = useCallback(async () => {
    if (watchdogInFlightRef.current) return null;
    const current = sessionRef.current;
    if (!current || current.status !== 'active') return null;

    watchdogInFlightRef.current = true;
    try {
      const res = await fetch('/api/watchdog');
      const data = (await res.json()) as {
        ok?: boolean;
        checked_at?: string;
        checked_count?: number;
        rerouted_count?: number;
        declined_count?: number;
        outcomes?: FeederOutageResult[];
        logs?: AgentExecutionLog[];
        feeders?: DiscoFeeder[];
      };

      if (data.logs && data.logs.length > 0) {
        onLogsAppended(data.logs);
      }

      if (data.feeders) {
        for (const f of data.feeders) {
          if (f.feeder_code === feeder?.feeder_code || f.feeder_code === host?.feeder_code) {
            setFeeder(f);
          }
          onFeederUpdated(f);
        }
      }

      const matchingOutcome = (data.outcomes ?? []).find(
        (o) => o.old_session?.id === current.id,
      );

      if (matchingOutcome) {
        if (matchingOutcome.feeder) {
          setFeeder(matchingOutcome.feeder);
          onFeederUpdated(matchingOutcome.feeder);
        }
        setRerouteResult(matchingOutcome);
        onNodeStatusChange('agent_3_escrow_guardian', {
          status: 'done',
          rawPayload: matchingOutcome,
        });
        onSessionsRefresh?.();

        if (
          matchingOutcome.outcome === 'rerouted' &&
          matchingOutcome.new_session &&
          matchingOutcome.backup_host
        ) {
          setSession(matchingOutcome.new_session);
          setHost(matchingOutcome.backup_host);
          setFeeder(matchingOutcome.backup_feeder ?? null);
          setDeliveredKwh(0);
          deliveredRef.current = 0;
          if (typeof matchingOutcome.safe_max_amps === 'number') {
            setSafeMaxAmps(matchingOutcome.safe_max_amps);
          }
          if (typeof matchingOutcome.thermal_derated === 'boolean') {
            setThermalDerated(matchingOutcome.thermal_derated);
          }
          if (matchingOutcome.urdu_brief) {
            setUrduBrief(matchingOutcome.urdu_brief);
          }
        } else if (matchingOutcome.outcome === 'refunded_no_backup') {
          setSession(matchingOutcome.old_session);
        }
        return matchingOutcome;
      }
      return null;
    } catch {
      return null;
    } finally {
      watchdogInFlightRef.current = false;
    }
  }, [
    feeder?.feeder_code,
    host?.feeder_code,
    onFeederUpdated,
    onLogsAppended,
    onNodeStatusChange,
    onSessionsRefresh,
  ]);

  // Chaos Simulator ONLY trips the DISCO feeder to 'outage' via POST /api/chaos-trip.
  // It never calls Agent 3 directly — the 3s GET /api/watchdog poller handles detection and recovery.
  const simulateFeederOutage = useCallback(
    async (explicitSession?: EscrowSession) => {
      const target = explicitSession ?? session;
      if (!target || target.status !== 'active') return null;
      const targetFeederCode = feeder?.feeder_code ?? host?.feeder_code ?? 'MEPCO-F14';
      setIsBusy(true);
      setErrorMessage(null);

      try {
        const res = await fetch('/api/chaos-trip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ feeder_code: targetFeederCode }),
        });
        const body = (await res.json()) as {
          ok?: boolean;
          feeder?: DiscoFeeder;
          error?: string;
        };
        if (!res.ok || !body.ok || !body.feeder) {
          throw new Error(body.error || 'Chaos trip failed');
        }

        setFeeder(body.feeder);
        onFeederUpdated(body.feeder);
        return body.feeder;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Chaos trip failed');
        return null;
      } finally {
        setIsBusy(false);
      }
    },
    [feeder?.feeder_code, host?.feeder_code, onFeederUpdated, session],
  );

  const simulateHostFault = useCallback(async () => {
    if (!session || session.status !== 'active') return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const res = await invokeAgent3<HostFaultResult>(
        'host_fault',
        {
          session_id: session.id,
          delivered_kwh: deliveredRef.current,
        },
        session.id,
      );
      setSession(res.session);
      setFaultResult(res);
      onSessionsRefresh?.();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Host fault handling failed');
    } finally {
      setIsBusy(false);
    }
  }, [invokeAgent3, onSessionsRefresh, session]);

  useEffect(() => {
    if (!session || session.status !== 'active' || isBusy) {
      return;
    }

    const baseVoltage = feeder?.current_status === 'voltage_sag' ? 212 : 231;

    const timer = window.setInterval(() => {
      tickRef.current += 1;
      const jitterV = Math.sin(tickRef.current * 0.7) * 1.8 + (Math.random() - 0.5) * 1.4;
      const voltage = Number((baseVoltage + jitterV).toFixed(1));

      const targetAmps = Math.max(2, safeMaxAmps * 0.92);
      const jitterA = Math.cos(tickRef.current * 0.5) * 0.35 + (Math.random() - 0.5) * 0.3;
      const amps = Number(Math.min(safeMaxAmps, Math.max(1, targetAmps + jitterA)).toFixed(2));

      setTelemetryHistory((prev) => {
        const next = [...prev, { tick: tickRef.current, voltage, amps }];
        return next.slice(-30);
      });

      const stepKwh = 0.08;
      const nextKwh = Number(
        Math.min(session.allocated_kwh, deliveredRef.current + stepKwh).toFixed(2),
      );
      deliveredRef.current = nextKwh;
      setDeliveredKwh(nextKwh);

      if (nextKwh >= session.allocated_kwh) {
        window.clearInterval(timer);
        void completeSession(session.id);
      }
    }, 650);

    return () => {
      window.clearInterval(timer);
    };
  }, [completeSession, feeder?.current_status, isBusy, safeMaxAmps, session]);

  useEffect(() => {
    if (!session || session.status !== 'active') {
      return;
    }

    const timer = window.setInterval(() => {
      void pollWatchdog();
    }, 3000);

    return () => {
      window.clearInterval(timer);
    };
  }, [pollWatchdog, session]);

  const resetSession = useCallback(() => {
    setSession(null);
    setHost(null);
    setFeeder(null);
    setThermalDerated(false);
    setThermalReason(null);
    setDeliveredKwh(0);
    deliveredRef.current = 0;
    setTelemetryHistory([]);
    setUrduBrief(null);
    setRerouteResult(null);
    setCompletionResult(null);
    setFaultResult(null);
    setErrorMessage(null);
  }, []);

  return {
    session,
    host,
    feeder,
    thermalDerated,
    originalMaxAmps,
    safeMaxAmps,
    thermalReason,
    deliveredKwh,
    telemetryHistory,
    urduBrief,
    rerouteResult,
    completionResult,
    faultResult,
    isBusy,
    errorMessage,
    lockEscrowSession,
    verifyPinAndActivate,
    simulateFeederOutage,
    simulateHostFault,
    pollWatchdog,
    resetSession,
  };
}
