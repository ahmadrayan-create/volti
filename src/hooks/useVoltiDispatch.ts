import { useCallback, useState } from 'react';
import type {
  ArbitrageRouteResult,
  UrduBriefResult,
  VisionToolResult,
  VoiceToolResult,
} from '../../lib/agents/orchestratorRunner';
import type { AgentName, AgentStepStatus } from '../../lib/agents/types';
import type { AgentExecutionLog, RiderRequest } from '../../lib/types';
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
    imageUrl: '/src/assets/images/sample_ebike_critical_1795868067532.jpg',
    defaultVehicle: 'E-Bike',
  },
  {
    id: 'eloader_heat',
    label: '34% E-Loader in 45°C Heat',
    imageUrl: '/src/assets/images/sample_eloader_heat_1795868066470.jpg',
    defaultVehicle: 'E-Rickshaw-Loader',
  },
  {
    id: 'swollen_battery',
    label: 'Swollen Battery Warning',
    imageUrl: '/src/assets/images/sample_swollen_battery_1795868066660.jpg',
    defaultVehicle: 'E-Bike',
  },
];

export const URDU_VOICE_PRESETS = [
  'Air University Multan se Bosan Road jana hai, battery 16% reh gayi hai',
  'Gulgasht mein hybrid solar charger chahiye, load-shedding ka khatra na ho',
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

function getPktDemoTimestamp(hour: number, minute: number): string {
  const now = new Date();
  const pktOffsetMs = 5 * 60 * 60 * 1000;
  const pktNow = new Date(now.getTime() + pktOffsetMs);
  const year = pktNow.getUTCFullYear();
  const month = String(pktNow.getUTCMonth() + 1).padStart(2, '0');
  const day = String(pktNow.getUTCDate()).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${year}-${month}-${day}T${hh}:${mm}:00+05:00`).toISOString();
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
    getPktDemoTimestamp(13, 15),
  );

  const [visionResult, setVisionResult] = useState<VisionToolResult | null>(null);
  const [voiceResult, setVoiceResult] = useState<VoiceToolResult | null>(null);
  const [riderRequest, setRiderRequest] = useState<RiderRequest | null>(null);
  const [arbitrageResult, setArbitrageResult] = useState<ArbitrageRouteResult | null>(
    null,
  );
  const [urduBrief, setUrduBrief] = useState<UrduBriefResult | null>(null);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [activeNodes, setActiveNodes] = useState<ActiveNodesMap>(INITIAL_NODES);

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
    };
    reader.readAsDataURL(file);
  }, []);

  const applyDemoPreset = useCallback(
    (presetType: 'standard_arbitrage' | 'extreme_heat') => {
      setErrorMessage(null);
      setFailedStage(null);
      setStage('idle');
      setVisionResult(null);
      setVoiceResult(null);
      setRiderRequest(null);
      setArbitrageResult(null);
      setUrduBrief(null);
      setBriefError(null);
      setRecordedAudio(null);
      setActiveNodes(INITIAL_NODES);

      if (presetType === 'standard_arbitrage') {
        selectPhotoPreset(SAMPLE_PHOTO_PRESETS[0]);
        setVehicleClass('E-Bike');
        setVoiceTranscript(URDU_VOICE_PRESETS[0]);
        setAmbientTempC(46);
        setScenarioClockIso(getPktDemoTimestamp(13, 15));
      } else {
        selectPhotoPreset(SAMPLE_PHOTO_PRESETS[1]);
        setVehicleClass('E-Rickshaw-Loader');
        setVoiceTranscript(URDU_VOICE_PRESETS[1]);
        setAmbientTempC(46);
        setScenarioClockIso(getPktDemoTimestamp(13, 30));
      }
    },
    [selectPhotoPreset],
  );

  const getActiveImagePayload = useCallback(async () => {
    if (uploadedImageDataUrl) {
      return { base64: uploadedImageDataUrl, mimeType: uploadedMimeType };
    }
    if (!photoPreviewUrl) {
      throw new Error('Please upload a dashboard photo or select a preset first.');
    }
    return imageUrlToBase64(photoPreviewUrl);
  }, [photoPreviewUrl, uploadedImageDataUrl, uploadedMimeType]);

  const analyzeVisionOnly = useCallback(async () => {
    setErrorMessage(null);
    setFailedStage(null);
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
      setStage('idle');
    } catch (err) {
      setFailedStage('vision_processing');
      setErrorMessage(err instanceof Error ? err.message : 'Vision scan failed');
      setStage('error');
    }
  }, [ambientTempC, callOrchestrator, getActiveImagePayload, vehicleClass]);

  const analyzeVoiceOnly = useCallback(
    async (audioOverride?: { base64: string; mimeType: string }) => {
      setErrorMessage(null);
      setFailedStage(null);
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
      } catch (err) {
        setFailedStage('voice_processing');
        setErrorMessage(err instanceof Error ? err.message : 'Voice intent parsing failed');
        setStage('error');
      }
    },
    [callOrchestrator, recordedAudio, visionResult?.soc_pct, voiceTranscript],
  );

  const runDispatch = useCallback(async () => {
    setErrorMessage(null);
    setFailedStage(null);
    setRiderRequest(null);
    setArbitrageResult(null);
    setUrduBrief(null);
    setBriefError(null);
    setActiveNodes(INITIAL_NODES);

    let currentStage: DispatchStage = 'vision_processing';
    try {
      // Node 0: Orchestrator initialization
      await callOrchestrator({
        agent_name: 'agent_0_orchestrator',
        action: 'init',
        step_order: 0,
        payload: {
          vehicle_model: vehicleClass,
          origin_zone: voiceTranscript,
        },
      });

      // Node 1A: Vision triage (parse_dashboard_vision + estimate_remaining_range)
      currentStage = 'vision_processing';
      setStage('vision_processing');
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

      // Node 1B: Urdu / Roman-Urdu voice intent (transcribe_urdu_intent)
      currentStage = 'voice_processing';
      setStage('voice_processing');
      const voiceOut = await callOrchestrator<VoiceToolResult>({
        agent_name: 'agent_1_vision_voice',
        action: 'voice',
        step_order: 1,
        payload: {
          audio_or_text: voiceTranscript,
          audio_base64: recordedAudio?.base64,
          audio_mime_type: recordedAudio?.mimeType,
          detected_soc_pct: visionOut.result.soc_pct,
        },
      });
      setVoiceResult(voiceOut.result);
      setVoiceTranscript(voiceOut.result.raw_urdu_transcript);

      // Persist combined triage into rider_requests
      currentStage = 'triage_complete';
      setStage('triage_complete');
      const triageProfile = {
        rider_name: 'Multan EV Rider',
        vehicle_model: vehicleClass,
        battery_chemistry: visionOut.result.battery_chemistry,
        detected_soc_pct: visionOut.result.soc_pct,
        urgency_level:
          visionOut.result.soc_pct <= 20 || visionOut.result.swelling_detected
            ? ('critical' as const)
            : voiceOut.result.urgency_level,
        origin_zone: voiceOut.result.origin_zone,
        destination_zone: voiceOut.result.destination_zone,
        raw_urdu_transcript: voiceOut.result.raw_urdu_transcript,
        vision_notes: visionOut.result.swelling_detected
          ? `SAFETY WARNING: Swelling/thermal anomaly detected. ${visionOut.result.vision_notes}`
          : visionOut.result.vision_notes,
      };

      const reqRes = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(triageProfile),
      });
      const reqJson = (await reqRes.json()) as { request?: RiderRequest; error?: string };
      if (!reqRes.ok || !reqJson.request) {
        throw new Error(reqJson.error || 'Failed to save rider_requests row');
      }
      setRiderRequest(reqJson.request);

      // Node 2: Arbitrage Planner (query_nearby_solar_hosts -> check_disco_feeder_schedule -> calculate_net_arbitrage_score)
      currentStage = 'arbitrage_processing';
      setStage('arbitrage_processing');
      const arbOut = await callOrchestrator<ArbitrageRouteResult>({
        agent_name: 'agent_2_arbitrage',
        action: 'arbitrage',
        step_order: 2,
        payload: {
          triage_profile: triageProfile,
          connector_type: visionOut.result.connector_type,
          current_timestamp: scenarioClockIso,
          ambient_temp_c: ambientTempC,
        },
      });
      setArbitrageResult(arbOut.result);

      // Node 3 (Draft Urdu Voice Brief via Orchestrator -> generate_urdu_voice_brief)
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
              kwh_needed: visionOut.result.kwh_needed_to_85,
              language,
            },
          });
          setUrduBrief(briefOut.result);
        } catch (ttsErr) {
          setBriefError(
            ttsErr instanceof Error ? ttsErr.message : 'Urdu TTS generation unavailable',
          );
        }
      }

      setStage('recommendation_ready');
    } catch (err) {
      setFailedStage(currentStage);
      setErrorMessage(err instanceof Error ? err.message : 'Dispatch pipeline failed');
      setStage('error');
    }
  }, [
    ambientTempC,
    callOrchestrator,
    getActiveImagePayload,
    language,
    recordedAudio,
    scenarioClockIso,
    vehicleClass,
    voiceTranscript,
  ]);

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
    voiceResult,
    riderRequest,
    arbitrageResult,
    urduBrief,
    briefError,
    activeNodes,
    setNodeStatus,
    applyDemoPreset,
    analyzeVisionOnly,
    analyzeVoiceOnly,
    runDispatch,
  };
}
