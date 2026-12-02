import { useCallback, useState } from 'react';
import { THERMAL_DERATING_THRESHOLD_C } from '../../lib/config';
import type {
  ArbitrageRouteResult,
  UrduBriefResult,
  VisionToolResult,
  VoiceToolResult,
} from '../../lib/agents/orchestratorRunner';
import type { AgentName, AgentStepStatus } from '../../lib/agents/types';
import type { AgentExecutionLog, RiderRequest } from '../../lib/types';
import ebikeCriticalImg from '../assets/images/sample_ebike_critical_1795870088990.jpg';
import eloaderHeatImg from '../assets/images/sample_eloader_heat_1795870089577.jpg';
import swollenBatteryImg from '../assets/images/sample_swollen_battery_1795870089779.jpg';
import type { VoltiLanguage } from '../i18n/translations';

export type DispatchStage =
  | 'idle'
  | 'vision_processing'
  | 'voice_processing'
  | 'triage_complete'
  | 'arbitrage_processing'
  | 'recommendation_ready'
  | 'error';

export type VehicleClass = 'E-Bike' | 'E-Rickshaw-Loader' | 'Compact EV';

export interface SamplePhotoPreset {
  id: 'ebike_critical' | 'eloader_heat' | 'swollen_battery';
  label: string;
  imageUrl: string;
  defaultVehicle: VehicleClass;
}

export const SAMPLE_PHOTO_PRESETS: SamplePhotoPreset[] = [
  {
    id: 'ebike_critical',
    label: '16% Critical E-Bike',
    imageUrl: ebikeCriticalImg,
    defaultVehicle: 'E-Bike',
  },
  {
    id: 'eloader_heat',
    label: '34% E-Loader in 45°C Heat',
    imageUrl: eloaderHeatImg,
    defaultVehicle: 'E-Rickshaw-Loader',
  },
  {
    id: 'swollen_battery',
    label: 'Swollen Battery Warning',
    imageUrl: swollenBatteryImg,
    defaultVehicle: 'E-Bike',
  },
];

export const URDU_VOICE_PRESETS = [
  'Air University Multan se Bosan Road jana hai, battery 16% reh gayi hai',
  'Gulgasht mein hybrid solar charger chahiye, load-shedding ka khatra na ho',
  'Bosan Road jana hai, E-Bike 16% par hai aur feeder outage ka khatra hai',
];

export interface NodeTelemetry {
  status: AgentStepStatus;
  latency_ms: number | null;
  rawPayload: unknown;
}

export type ActiveNodesMap = Record<AgentName, NodeTelemetry>;

const INITIAL_NODES: ActiveNodesMap = {
  agent_0_orchestrator: { status: 'idle', latency_ms: null, rawPayload: null },
  agent_1_vision_voice: { status: 'idle', latency_ms: null, rawPayload: null },
  agent_2_arbitrage: { status: 'idle', latency_ms: null, rawPayload: null },
  agent_3_escrow_guardian: { status: 'idle', latency_ms: null, rawPayload: null },
};

function getCurrentIsoTimestamp(): string {
  return new Date().toISOString();
}

async function imageUrlToBase64(url: string): Promise<{ base64: string; mimeType: string }> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to read sample image: ${url}`);
  }
  const blob = await res.blob();
  const mimeType = blob.type || 'image/jpeg';
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve({ base64: String(reader.result ?? ''), mimeType });
    };
    reader.onerror = () => reject(new Error('Could not encode image to base64.'));
    reader.readAsDataURL(blob);
  });
}

export function useVoltiDispatch(
  onLogsAppended: (newLogs: AgentExecutionLog[]) => void,
  language: VoltiLanguage = 'ur',
) {
  const [stage, setStage] = useState<DispatchStage>('idle');
  const [failedStage, setFailedStage] = useState<DispatchStage | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [vehicleClass, setVehicleClass] = useState<VehicleClass>('E-Bike');
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(
    SAMPLE_PHOTO_PRESETS[0].id,
  );
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>(
    SAMPLE_PHOTO_PRESETS[0].imageUrl,
  );
  const [uploadedImageDataUrl, setUploadedImageDataUrl] = useState<string | null>(null);
  const [uploadedMimeType, setUploadedMimeType] = useState<string>('image/jpeg');

  const [voiceTranscript, setVoiceTranscript] = useState<string>(URDU_VOICE_PRESETS[0]);
  const [recordedAudio, setRecordedAudio] = useState<{
    base64: string;
    mimeType: string;
  } | null>(null);

  const [ambientTempC, setAmbientTempC] = useState<number>(46);
  const [scenarioClockIso, setScenarioClockIso] = useState<string>(() =>
    getCurrentIsoTimestamp(),
  );

  const [visionResult, setVisionResult] = useState<VisionToolResult | null>(null);
  const [lowConfidenceVision, setLowConfidenceVision] = useState<boolean>(false);
  const [manualSocPct, setManualSocPct] = useState<number>(18);
  const [voiceResult, setVoiceResult] = useState<VoiceToolResult | null>(null);
  const [voiceFallbackToast, setVoiceFallbackToast] = useState<string | null>(null);
  const [riderRequest, setRiderRequest] = useState<RiderRequest | null>(null);
  const [arbitrageResult, setArbitrageResult] = useState<ArbitrageRouteResult | null>(
    null,
  );
  const [urduBrief, setUrduBrief] = useState<UrduBriefResult | null>(null);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [activeNodes, setActiveNodes] = useState<ActiveNodesMap>(INITIAL_NODES);

  const buildManualVisionResult = useCallback(
    (soc: number): VisionToolResult => {
      const clampedSoc = Math.max(1, Math.min(100, Math.round(soc)));
      const packKwh =
        vehicleClass === 'Compact EV'
          ? 14.0
          : vehicleClass === 'E-Rickshaw-Loader'
            ? 4.8
            : 2.2;
      const fullRange =
        vehicleClass === 'Compact EV'
          ? 140
          : vehicleClass === 'E-Rickshaw-Loader'
            ? 85
            : 65;
      const range_km = Number(((clampedSoc / 100) * fullRange).toFixed(1));
      const safe_max_amps = ambientTempC >= THERMAL_DERATING_THRESHOLD_C ? 10 : 16;
      const targetSoc = Math.max(clampedSoc, 85);
      const kwh_needed_to_85 = Number(
        Math.max(0.35, ((targetSoc - clampedSoc) / 100) * packKwh).toFixed(2),
      );
      return {
        soc_pct: clampedSoc,
        battery_chemistry:
          vehicleClass === 'E-Rickshaw-Loader' ? 'lead_acid' : 'lithium_ion',
        connector_type: vehicleClass === 'Compact EV' ? 'type2' : '3pin_15a',
        swelling_detected: false,
        heat_risk: ambientTempC >= 45 ? 'high' : 'moderate',
        confidence: 1.0,
        vision_notes: `Manual SoC slider fallback (${clampedSoc}%) confirmed by rider.`,
        range_km,
        safe_max_amps,
        kwh_needed_to_85,
      };
    },
    [ambientTempC, vehicleClass],
  );

  const buildFallbackVoiceResult = useCallback((rawText: string): VoiceToolResult => {
    const clean = rawText.trim() || URDU_VOICE_PRESETS[0];
    const lower = clean.toLowerCase();
    const origin_zone = lower.includes('gulgasht')
      ? 'Gulgasht'
      : lower.includes('buch')
        ? 'Buch Villas'
        : 'Air University Multan';
    const destination_zone = lower.includes('bosan')
      ? 'Bosan Road'
      : lower.includes('gulgasht')
        ? 'Gulgasht'
        : 'Multan Campus';
    return {
      origin_zone,
      destination_zone,
      urgency_phrase: 'Fallback preset intent',
      urgency_level: 'critical',
      language_detected: /[\u0600-\u06FF]/.test(clean) ? 'urdu' : 'roman_urdu',
      raw_urdu_transcript: clean,
    };
  }, []);

  const callOrchestrator = useCallback(
    async <T,>(req: {
      agent_name: AgentName;
      action: 'init' | 'vision' | 'voice' | 'arbitrage' | 'draft_brief';
      step_order: number;
      payload: Record<string, unknown>;
    }): Promise<{ result: T; latency_ms: number; logs: AgentExecutionLog[] }> => {
      setActiveNodes((prev) => ({
        ...prev,
        [req.agent_name]: {
          ...prev[req.agent_name],
          status: 'running',
        },
      }));

      const res = await fetch('/api/orchestrator/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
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
        setActiveNodes((prev) => ({
          ...prev,
          [req.agent_name]: {
            status: 'error',
            latency_ms: body.latency_ms ?? null,
            rawPayload: body,
          },
        }));
        throw new Error(body.error || `Stage ${req.action} failed`);
      }

      setActiveNodes((prev) => ({
        ...prev,
        [req.agent_name]: {
          status: 'done',
          latency_ms: body.latency_ms ?? 1,
          rawPayload: body.result,
        },
      }));

      return {
        result: body.result,
        latency_ms: body.latency_ms ?? 1,
        logs: body.logs ?? [],
      };
    },
    [onLogsAppended],
  );

  const selectPhotoPreset = useCallback((preset: SamplePhotoPreset) => {
    setSelectedPresetId(preset.id);
    setPhotoPreviewUrl(preset.imageUrl);
    setUploadedImageDataUrl(null);
    setUploadedMimeType('image/jpeg');
    setVehicleClass(preset.defaultVehicle);
    setVisionResult(null);
    setLowConfidenceVision(false);
  }, []);

  const setUploadedFile = useCallback((file: File) => {
    setSelectedPresetId(null);
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result ?? '');
      setPhotoPreviewUrl(dataUrl);
      setUploadedImageDataUrl(dataUrl);
      setUploadedMimeType(file.type || 'image/jpeg');
      setVisionResult(null);
      setLowConfidenceVision(false);
    };
    reader.readAsDataURL(file);
  }, []);

  const applyDemoPreset = useCallback(
    (presetType: 'standard_arbitrage' | 'extreme_heat' | 'chaos_outage') => {
      setErrorMessage(null);
      setFailedStage(null);
      setStage('idle');
      setVisionResult(null);
      setLowConfidenceVision(false);
      setVoiceResult(null);
      setVoiceFallbackToast(null);
      setRiderRequest(null);
      setArbitrageResult(null);
      setUrduBrief(null);
      setBriefError(null);
      setRecordedAudio(null);
      setActiveNodes(INITIAL_NODES);

      if (presetType === 'standard_arbitrage') {
        const p = SAMPLE_PHOTO_PRESETS[0];
        selectPhotoPreset(p);
        setVehicleClass('E-Bike');
        setVoiceTranscript(URDU_VOICE_PRESETS[0]);
        setAmbientTempC(46);
        setScenarioClockIso(getCurrentIsoTimestamp());
        return {
          photoUrl: p.imageUrl,
          vehicleClass: 'E-Bike' as VehicleClass,
          voiceTranscript: URDU_VOICE_PRESETS[0],
          ambientTempC: 46,
        };
      }
      if (presetType === 'extreme_heat') {
        const p = SAMPLE_PHOTO_PRESETS[1];
        selectPhotoPreset(p);
        setVehicleClass('E-Rickshaw-Loader');
        setVoiceTranscript(URDU_VOICE_PRESETS[1]);
        setAmbientTempC(46);
        setScenarioClockIso(getCurrentIsoTimestamp());
        return {
          photoUrl: p.imageUrl,
          vehicleClass: 'E-Rickshaw-Loader' as VehicleClass,
          voiceTranscript: URDU_VOICE_PRESETS[1],
          ambientTempC: 46,
        };
      }
      const p = SAMPLE_PHOTO_PRESETS[2];
      selectPhotoPreset(p);
      setVehicleClass('E-Bike');
      setVoiceTranscript(URDU_VOICE_PRESETS[2]);
      setAmbientTempC(46);
      setScenarioClockIso(getCurrentIsoTimestamp());
      return {
        photoUrl: p.imageUrl,
        vehicleClass: 'E-Bike' as VehicleClass,
        voiceTranscript: URDU_VOICE_PRESETS[2],
        ambientTempC: 46,
      };
    },
    [selectPhotoPreset],
  );

  const getActiveImagePayload = useCallback(
    async (photoUrlOverride?: string) => {
      if (!photoUrlOverride && uploadedImageDataUrl) {
        return { base64: uploadedImageDataUrl, mimeType: uploadedMimeType };
      }
      const targetUrl = photoUrlOverride ?? photoPreviewUrl;
      if (!targetUrl) {
        throw new Error('Please upload a dashboard photo or select a preset first.');
      }
      return imageUrlToBase64(targetUrl);
    },
    [photoPreviewUrl, uploadedImageDataUrl, uploadedMimeType],
  );

  const analyzeVisionOnly = useCallback(async () => {
    setErrorMessage(null);
    setFailedStage(null);
    setLowConfidenceVision(false);
    setStage('vision_processing');
    try {
      await callOrchestrator({
        agent_name: 'agent_0_orchestrator',
        action: 'init',
        step_order: 0,
        payload: { vehicle_model: vehicleClass, origin_zone: 'Multan' },
      });
      const img = await getActiveImagePayload();
      const visionOut = await callOrchestrator<VisionToolResult>({
        agent_name: 'agent_1_vision_voice',
        action: 'vision',
        step_order: 1,
        payload: {
          image_base64: img.base64,
          mime_type: img.mimeType,
          vehicle_model: vehicleClass,
          ambient_temp_c: ambientTempC,
        },
      });
      setVisionResult(visionOut.result);
      if (visionOut.result.confidence < 0.5) {
        setManualSocPct(Math.max(5, Math.min(95, Math.round(visionOut.result.soc_pct || 18))));
        setLowConfidenceVision(true);
      }
      setStage('idle');
    } catch (err) {
      setLowConfidenceVision(true);
      setVisionResult(buildManualVisionResult(manualSocPct));
      setFailedStage('vision_processing');
      setErrorMessage(
        err instanceof Error
          ? `${err.message} — use the manual SoC slider below to continue.`
          : 'Vision scan failed — use the manual SoC slider below to continue.',
      );
      setStage('idle');
    }
  }, [
    ambientTempC,
    buildManualVisionResult,
    callOrchestrator,
    getActiveImagePayload,
    manualSocPct,
    vehicleClass,
  ]);

  const applyManualSocFallback = useCallback(
    (socValue?: number) => {
      const target = socValue ?? manualSocPct;
      setManualSocPct(target);
      const manualVision = buildManualVisionResult(target);
      setVisionResult(manualVision);
      setLowConfidenceVision(false);
      setErrorMessage(null);
      setFailedStage(null);
      setStage('idle');
      return manualVision;
    },
    [buildManualVisionResult, manualSocPct],
  );

  const analyzeVoiceOnly = useCallback(
    async (audioOverride?: { base64: string; mimeType: string }) => {
      setErrorMessage(null);
      setFailedStage(null);
      setVoiceFallbackToast(null);
      setStage('voice_processing');
      try {
        const audio = audioOverride ?? recordedAudio;
        const voiceOut = await callOrchestrator<VoiceToolResult>({
          agent_name: 'agent_1_vision_voice',
          action: 'voice',
          step_order: 1,
          payload: {
            audio_or_text: voiceTranscript,
            audio_base64: audio?.base64,
            audio_mime_type: audio?.mimeType,
            detected_soc_pct: visionResult?.soc_pct,
          },
        });
        setVoiceResult(voiceOut.result);
        setVoiceTranscript(voiceOut.result.raw_urdu_transcript);
        setStage('idle');
      } catch {
        const presetText = voiceTranscript.trim() || URDU_VOICE_PRESETS[0];
        setVoiceTranscript(presetText);
        setVoiceResult(buildFallbackVoiceResult(presetText));
        setVoiceFallbackToast(
          'Voice transcription unavailable — automatically fell back to Urdu preset chip.',
        );
        setStage('idle');
      }
    },
    [
      buildFallbackVoiceResult,
      callOrchestrator,
      recordedAudio,
      visionResult?.soc_pct,
      voiceTranscript,
    ],
  );

  const runDispatch = useCallback(
    async (options?: {
      manualSocOverride?: number;
      presetOverride?: {
        photoUrl: string;
        vehicleClass: VehicleClass;
        voiceTranscript: string;
        ambientTempC: number;
      };
    }): Promise<{
      success: boolean;
      logs: AgentExecutionLog[];
      arbitrageResult: ArbitrageRouteResult | null;
      urduBrief: UrduBriefResult | null;
      error?: string;
    }> => {
      const effectiveVehicle = options?.presetOverride?.vehicleClass ?? vehicleClass;
      const effectiveTranscript =
        options?.presetOverride?.voiceTranscript ?? voiceTranscript;
      const effectiveAmbient = options?.presetOverride?.ambientTempC ?? ambientTempC;
      const effectivePhotoUrl = options?.presetOverride?.photoUrl;

      setErrorMessage(null);
      setFailedStage(null);
      setVoiceFallbackToast(null);
      setRiderRequest(null);
      setArbitrageResult(null);
      setUrduBrief(null);
      setBriefError(null);
      setActiveNodes(INITIAL_NODES);

      const collectedLogs: AgentExecutionLog[] = [];
      let resolvedArbitrage: ArbitrageRouteResult | null = null;
      let resolvedBrief: UrduBriefResult | null = null;
      let currentStage: DispatchStage = 'vision_processing';
      try {
        const initOut = await callOrchestrator({
          agent_name: 'agent_0_orchestrator',
          action: 'init',
          step_order: 0,
          payload: {
            vehicle_model: effectiveVehicle,
            origin_zone: effectiveTranscript,
          },
        });
        collectedLogs.push(...initOut.logs);

        currentStage = 'vision_processing';
        setStage('vision_processing');
        let resolvedVision: VisionToolResult;

        if (typeof options?.manualSocOverride === 'number') {
          resolvedVision = buildManualVisionResult(options.manualSocOverride);
          setLowConfidenceVision(false);
          setVisionResult(resolvedVision);
        } else {
          try {
            const img = await getActiveImagePayload(effectivePhotoUrl);
            const visionOut = await callOrchestrator<VisionToolResult>({
              agent_name: 'agent_1_vision_voice',
              action: 'vision',
              step_order: 1,
              payload: {
                image_base64: img.base64,
                mime_type: img.mimeType,
                vehicle_model: effectiveVehicle,
                ambient_temp_c: effectiveAmbient,
              },
            });
            collectedLogs.push(...visionOut.logs);
            resolvedVision = visionOut.result;
            setVisionResult(resolvedVision);

            if (resolvedVision.confidence < 0.5) {
              setManualSocPct(
                Math.max(5, Math.min(95, Math.round(resolvedVision.soc_pct || 18))),
              );
              setLowConfidenceVision(true);
              setStage('idle');
              return {
                success: false,
                logs: collectedLogs,
                arbitrageResult: null,
                urduBrief: null,
                error: 'Low-confidence dashboard vision scan.',
              };
            }
          } catch (visionErr) {
            setLowConfidenceVision(true);
            setManualSocPct(18);
            const fallbackVision = buildManualVisionResult(18);
            setVisionResult(fallbackVision);
            setStage('idle');
            return {
              success: false,
              logs: collectedLogs,
              arbitrageResult: null,
              urduBrief: null,
              error:
                visionErr instanceof Error
                  ? visionErr.message
                  : 'Dashboard vision scan failed.',
            };
          }
        }

        currentStage = 'voice_processing';
        setStage('voice_processing');
        let resolvedVoice: VoiceToolResult;
        try {
          const voiceOut = await callOrchestrator<VoiceToolResult>({
            agent_name: 'agent_1_vision_voice',
            action: 'voice',
            step_order: 1,
            payload: {
              audio_or_text: effectiveTranscript,
              audio_base64: options?.presetOverride ? undefined : recordedAudio?.base64,
              audio_mime_type: options?.presetOverride ? undefined : recordedAudio?.mimeType,
              detected_soc_pct: resolvedVision.soc_pct,
            },
          });
          collectedLogs.push(...voiceOut.logs);
          resolvedVoice = voiceOut.result;
          setVoiceResult(resolvedVoice);
          setVoiceTranscript(resolvedVoice.raw_urdu_transcript);
        } catch {
          const presetText = effectiveTranscript.trim() || URDU_VOICE_PRESETS[0];
          resolvedVoice = buildFallbackVoiceResult(presetText);
          setVoiceTranscript(presetText);
          setVoiceResult(resolvedVoice);
          setVoiceFallbackToast(
            'Voice transcription failed — fell back to Urdu preset chip automatically.',
          );
        }

        currentStage = 'triage_complete';
        setStage('triage_complete');
        const triageProfile = {
          rider_name: 'Multan EV Rider',
          vehicle_model: effectiveVehicle,
          battery_chemistry: resolvedVision.battery_chemistry,
          detected_soc_pct: resolvedVision.soc_pct,
          urgency_level:
            resolvedVision.soc_pct <= 20 || resolvedVision.swelling_detected
              ? ('critical' as const)
              : resolvedVoice.urgency_level,
          origin_zone: resolvedVoice.origin_zone,
          destination_zone: resolvedVoice.destination_zone,
          raw_urdu_transcript: resolvedVoice.raw_urdu_transcript,
          vision_notes: resolvedVision.swelling_detected
            ? `SAFETY WARNING: Swelling/thermal anomaly detected. ${resolvedVision.vision_notes}`
            : resolvedVision.vision_notes,
        };

        let savedRequest: RiderRequest | null = null;
        try {
          const reqRes = await fetch('/api/requests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(triageProfile),
          });
          const reqJson = (await reqRes.json()) as {
            request?: RiderRequest;
            error?: string;
          };
          if (reqRes.ok && reqJson.request) {
            savedRequest = reqJson.request;
          }
        } catch {
          // fallback below
        }
        setRiderRequest(
          savedRequest ?? {
            id: `local-req-${Date.now()}`,
            created_at: new Date().toISOString(),
            fallback: true,
            ...triageProfile,
          },
        );

        currentStage = 'arbitrage_processing';
        setStage('arbitrage_processing');
        const arbOut = await callOrchestrator<ArbitrageRouteResult>({
          agent_name: 'agent_2_arbitrage',
          action: 'arbitrage',
          step_order: 2,
          payload: {
            triage_profile: triageProfile,
            connector_type: resolvedVision.connector_type,
            current_timestamp: scenarioClockIso,
            ambient_temp_c: effectiveAmbient,
          },
        });
        collectedLogs.push(...arbOut.logs);
        resolvedArbitrage = arbOut.result;
        setArbitrageResult(resolvedArbitrage);

        const winnerHost =
          arbOut.result.ranked_hosts.find(
            (h) => h.host_id === arbOut.result.selected_host_id,
          ) ?? arbOut.result.ranked_hosts[0];

        if (winnerHost) {
          try {
            const briefOut = await callOrchestrator<UrduBriefResult>({
              agent_name: 'agent_3_escrow_guardian',
              action: 'draft_brief',
              step_order: 3,
              payload: {
                selected_host: winnerHost,
                kwh_needed: resolvedVision.kwh_needed_to_85,
                language,
              },
            });
            collectedLogs.push(...briefOut.logs);
            resolvedBrief = briefOut.result;
            setUrduBrief(resolvedBrief);
          } catch (ttsErr) {
            setBriefError(
              ttsErr instanceof Error ? ttsErr.message : 'Voice TTS generation unavailable',
            );
          }
        }

        setStage('recommendation_ready');
        return {
          success: true,
          logs: collectedLogs,
          arbitrageResult: resolvedArbitrage,
          urduBrief: resolvedBrief,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Dispatch pipeline failed';
        setFailedStage(currentStage);
        setErrorMessage(msg);
        setStage('error');
        return {
          success: false,
          logs: collectedLogs,
          arbitrageResult: resolvedArbitrage,
          urduBrief: resolvedBrief,
          error: msg,
        };
      }
    },
    [
      ambientTempC,
      buildFallbackVoiceResult,
      buildManualVisionResult,
      callOrchestrator,
      getActiveImagePayload,
      language,
      recordedAudio,
      scenarioClockIso,
      vehicleClass,
      voiceTranscript,
    ],
  );

  const applyAndRunPreset = useCallback(
    async (presetType: 'standard_arbitrage' | 'extreme_heat' | 'chaos_outage') => {
      const override = applyDemoPreset(presetType);
      return runDispatch({ presetOverride: override });
    },
    [applyDemoPreset, runDispatch],
  );

  const setNodeStatus = useCallback(
    (
      agent: AgentName,
      update: { status: AgentStepStatus; latency_ms?: number | null; rawPayload?: unknown },
    ) => {
      setActiveNodes((prev) => ({
        ...prev,
        [agent]: {
          status: update.status,
          latency_ms: update.latency_ms !== undefined ? update.latency_ms : prev[agent].latency_ms,
          rawPayload: update.rawPayload !== undefined ? update.rawPayload : prev[agent].rawPayload,
        },
      }));
    },
    [],
  );

  return {
    stage,
    failedStage,
    errorMessage,
    vehicleClass,
    setVehicleClass,
    selectedPresetId,
    photoPreviewUrl,
    selectPhotoPreset,
    setUploadedFile,
    voiceTranscript,
    setVoiceTranscript,
    recordedAudio,
    setRecordedAudio,
    ambientTempC,
    setAmbientTempC,
    visionResult,
    lowConfidenceVision,
    manualSocPct,
    setManualSocPct,
    applyManualSocFallback,
    voiceResult,
    voiceFallbackToast,
    setVoiceFallbackToast,
    riderRequest,
    arbitrageResult,
    urduBrief,
    briefError,
    activeNodes,
    setNodeStatus,
    applyDemoPreset,
    applyAndRunPreset,
    analyzeVisionOnly,
    analyzeVoiceOnly,
    runDispatch,
  };
}
