import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Camera,
  Mic,
  Square,
  Upload,
  AlertTriangle,
  Play,
  Loader2,
} from 'lucide-react';
import type { VisionToolResult, VoiceToolResult } from '../../lib/agents/orchestratorRunner';
import {
  SAMPLE_PHOTO_PRESETS,
  URDU_VOICE_PRESETS,
  type DispatchStage,
  type SamplePhotoPreset,
  type VehicleClass,
} from '../hooks/useVoltiDispatch';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';

interface RequestComposerProps {
  stage: DispatchStage;
  failedStage: DispatchStage | null;
  errorMessage: string | null;
  vehicleClass: VehicleClass;
  onVehicleClassChange: (vc: VehicleClass) => void;
  selectedPresetId: string | null;
  photoPreviewUrl: string;
  onSelectPhotoPreset: (preset: SamplePhotoPreset) => void;
  onUploadFile: (file: File) => void;
  voiceTranscript: string;
  onVoiceTranscriptChange: (val: string) => void;
  onAudioCaptured: (audio: { base64: string; mimeType: string } | null) => void;
  ambientTempC: number;
  visionResult: VisionToolResult | null;
  voiceResult: VoiceToolResult | null;
  onApplyDemoPreset: (preset: 'standard_arbitrage' | 'extreme_heat') => void;
  onLaunchScenario3: () => void;
  onAnalyzeVisionOnly: () => void;
  onAnalyzeVoiceOnly: (audioOverride?: { base64: string; mimeType: string }) => void;
  onRunDispatch: () => void;
}

const VEHICLE_CLASSES: VehicleClass[] = [
  'E-Bike',
  'E-Rickshaw-Loader',
  'Compact EV',
];

export function RequestComposer({
  stage,
  failedStage,
  errorMessage,
  vehicleClass,
  onVehicleClassChange,
  selectedPresetId,
  photoPreviewUrl,
  onSelectPhotoPreset,
  onUploadFile,
  voiceTranscript,
  onVoiceTranscriptChange,
  onAudioCaptured,
  ambientTempC,
  visionResult,
  voiceResult,
  onApplyDemoPreset,
  onLaunchScenario3,
  onAnalyzeVisionOnly,
  onAnalyzeVoiceOnly,
  onRunDispatch,
}: RequestComposerProps) {
  const { t } = useVoltiPreferences();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const isBusy =
    stage === 'vision_processing' ||
    stage === 'voice_processing' ||
    stage === 'triage_complete' ||
    stage === 'arbitrage_processing';

  const stopRecordingCleanup = () => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopRecordingCleanup();
    };
  }, []);

  const toggleMicRecording = async () => {
    setMicError(null);
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const drawWaveform = () => {
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            analyser.getByteFrequencyData(dataArray);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const barWidth = canvas.width / bufferLength;
            for (let i = 0; i < bufferLength; i++) {
              const barHeight = Math.max(4, (dataArray[i] / 255) * canvas.height);
              ctx.fillStyle = '#10b981';
              ctx.fillRect(
                i * barWidth,
                (canvas.height - barHeight) / 2,
                Math.max(2, barWidth - 2),
                barHeight,
              );
            }
          }
        }
        animFrameRef.current = requestAnimationFrame(drawWaveform);
      };
      drawWaveform();

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) chunks.push(evt.data);
      };

      recorder.onstop = () => {
        stopRecordingCleanup();
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = String(reader.result ?? '');
          const captured = {
            base64,
            mimeType: blob.type || 'audio/webm',
          };
          onAudioCaptured(captured);
          onAnalyzeVoiceOnly(captured);
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      stopRecordingCleanup();
      setIsRecording(false);
      setMicError(
        err instanceof Error
          ? err.message
          : 'Microphone unavailable — use one-tap Urdu presets below.',
      );
    }
  };

  const hasSafetyFlag = Boolean(
    visionResult &&
      (visionResult.heat_risk === 'high' || visionResult.swelling_detected),
  );

  return (
    <div className="space-y-5">
      {/* Subtle Demo Presets Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] px-4 py-3">
        <span className="mr-1 text-xs font-semibold text-[var(--volti-ink-muted)]">
          {t.demoPresetsLabel}
        </span>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onApplyDemoPreset('standard_arbitrage')}
          className="min-h-[44px] rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--volti-ink)] transition-colors hover:border-[var(--volti-emerald)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
        >
          {t.preset1Label}
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onApplyDemoPreset('extreme_heat')}
          className="min-h-[44px] rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--volti-ink)] transition-colors hover:border-[var(--volti-amber)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
        >
          {t.preset2Label}
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={onLaunchScenario3}
          className="min-h-[44px] rounded-lg border border-[var(--volti-crimson)]/50 bg-[var(--volti-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--volti-ink)] transition-colors hover:border-[var(--volti-crimson)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
        >
          {t.preset3Label}
        </button>
      </div>

      {/* Main Composer Card */}
      <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-6">
        {/* Pinned Thumb-Friendly Bilingual Urdu / Roman-Urdu Voice Bar */}
        <div className="space-y-3 border-b border-[var(--volti-border)] pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="urdu-voice-input"
              className="font-display text-base font-bold text-[var(--volti-ink)]"
            >
              {t.voiceBarLabel}
            </label>
            <span className="text-xs text-[var(--volti-ink-muted)]">
              {t.ambientHeatLabel}:{' '}
              <span className="font-mono-tabular font-semibold text-[var(--volti-amber)]">
                {ambientTempC.toFixed(0)}°C
              </span>
            </span>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="urdu-voice-input"
              type="text"
              value={voiceTranscript}
              onChange={(e) => {
                onAudioCaptured(null);
                onVoiceTranscriptChange(e.target.value);
              }}
              placeholder={t.voiceInputPlaceholder}
              className="min-h-[48px] flex-1 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-4 text-sm text-[var(--volti-ink)] placeholder:text-[var(--volti-ink-muted)] focus:border-[var(--volti-emerald)] focus:outline-none"
            />

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleMicRecording}
                disabled={isBusy}
                aria-label={isRecording ? t.stopMic : t.speakUrdu}
                className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
                  isRecording
                    ? 'border-[var(--volti-crimson)] bg-[var(--volti-crimson)] text-white'
                    : 'border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink)] hover:border-[var(--volti-emerald)]'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="h-4 w-4" aria-hidden="true" />
                    <span>{t.stopMic}</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>{t.speakUrdu}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onAnalyzeVoiceOnly()}
                disabled={isBusy || !voiceTranscript.trim()}
                className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-4 py-2 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap hover:border-[var(--volti-ink)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
              >
                {t.parseVoice}
              </button>
            </div>
          </div>

          {/* Live Web Audio AnalyserNode Waveform Visualizer */}
          {isRecording && (
            <div className="flex items-center gap-3 rounded-lg border border-[var(--volti-emerald)]/40 bg-[var(--volti-bg)] px-3 py-2">
              <span className="text-xs font-semibold text-[var(--volti-emerald)]">
                Listening (Web Audio API)
              </span>
              <canvas
                ref={canvasRef}
                width={360}
                height={32}
                className="h-8 flex-1 rounded"
              />
            </div>
          )}

          {micError && (
            <p className="text-xs font-medium text-[var(--volti-amber)]">{micError}</p>
          )}

          {/* One-tap Urdu/Roman-Urdu Presets */}
          <div className="flex flex-wrap gap-2">
            {URDU_VOICE_PRESETS.map((presetText) => (
              <button
                key={presetText}
                type="button"
                disabled={isBusy}
                onClick={() => {
                  onAudioCaptured(null);
                  onVoiceTranscriptChange(presetText);
                }}
                className="min-h-[44px] rounded-lg border border-[var(--volti-border)] bg-[var(--volti-bg)] px-3 py-1.5 text-left text-xs font-medium text-[var(--volti-ink)] transition-colors hover:border-[var(--volti-emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
              >
                “{presetText}”
              </button>
            ))}
          </div>

          {voiceResult && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--volti-ink-muted)] pt-1">
              <span>
                Origin:{' '}
                <strong className="text-[var(--volti-ink)]">
                  {voiceResult.origin_zone}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Destination:{' '}
                <strong className="text-[var(--volti-ink)]">
                  {voiceResult.destination_zone}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Urgency:{' '}
                <strong className="text-[var(--volti-amber)]">
                  {voiceResult.urgency_level}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>Language: {voiceResult.language_detected}</span>
            </div>
          )}
        </div>

        {/* Vehicle Class Segmented Control + Photo Intake Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Photo Intake & Interactive Vision Scan Overlay */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-[var(--volti-ink)]">
                {t.photoSectionTitle}
              </h2>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadFile(file);
                  }}
                />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--volti-ink)] hover:border-[var(--volti-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.uploadCamera}</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onAnalyzeVisionOnly}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--volti-ink)] hover:border-[var(--volti-emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.scanPhoto}</span>
                </button>
              </div>
            </div>

            {/* 3 Tappable Bundled Sample Photo Presets */}
            <div className="grid grid-cols-3 gap-2.5">
              {SAMPLE_PHOTO_PRESETS.map((preset) => {
                const isSelected = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => onSelectPhotoPreset(preset)}
                    className={`group overflow-hidden rounded-lg border text-left transition-colors ${
                      isSelected
                        ? 'border-[var(--volti-emerald)] bg-[var(--volti-surface-alt)]'
                        : 'border-[var(--volti-border)] bg-[var(--volti-bg)] hover:border-[var(--volti-border-strong)]'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-slate-900">
                      <img
                        src={preset.imageUrl}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-[1.03]"
                      />
                    </div>
                    <p className="truncate px-2.5 py-2 text-[11px] font-semibold text-[var(--volti-ink)]">
                      {preset.label}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Active Photo Preview + Interactive Vision Scan Overlay */}
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[var(--volti-border)] bg-slate-950">
              <img
                src={photoPreviewUrl}
                alt="Selected EV dashboard or battery pack"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />

              {/* Dark gradient scrim when vision results or scan active */}
              {(stage === 'vision_processing' || visionResult) && (
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/45" />
              )}

              {/* Animated Corner Brackets */}
              {(stage === 'vision_processing' || visionResult) && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.25 }}
                  className="pointer-events-none absolute inset-4"
                >
                  <span className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-emerald-400" />
                  <span className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-emerald-400" />
                  <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-emerald-400" />
                  <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-emerald-400" />
                </motion.div>
              )}

              {/* Scanning Indicator */}
              {stage === 'vision_processing' && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="inline-flex items-center gap-2 rounded-lg bg-slate-950/90 px-4 py-2.5 text-xs font-semibold text-emerald-400 border border-emerald-500/40">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Agent 1 scanning cluster with Gemini Vision…</span>
                  </div>
                </div>
              )}

              {/* Floating Vision Callouts */}
              {visionResult && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="rounded-lg bg-slate-950/90 px-3 py-1.5 text-xs text-white border border-white/15">
                      <span className="text-slate-300">SoC </span>
                      <span className="font-mono-tabular font-bold text-emerald-400">
                        {visionResult.soc_pct}%
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-950/90 px-3 py-1.5 text-xs text-white border border-white/15">
                      <span className="text-slate-300">Chemistry </span>
                      <span className="font-semibold">
                        {visionResult.battery_chemistry === 'lithium_ion'
                          ? 'Lithium-Ion'
                          : 'Lead-Acid'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-950/90 px-3 py-1.5 text-xs text-white border border-white/15">
                      <span className="text-slate-300">Plug </span>
                      <span className="font-mono-tabular font-semibold">
                        {visionResult.connector_type === '3pin_15a'
                          ? '3-Pin 15A'
                          : 'Type-2'}
                      </span>
                    </div>
                  </div>

                  {hasSafetyFlag && (
                    <div className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white animate-pulse">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {visionResult.swelling_detected
                          ? 'Swelling / Burn Warning'
                          : 'High Heat Risk'}
                      </span>
                    </div>
                  )}
                </motion.div>
              )}
            </div>

            {/* Compact Structured Extraction Table */}
            <div className="overflow-hidden rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--volti-border)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink-muted)]">
                    <th className="px-4 py-2.5 font-semibold">
                      {t.estimatedRange}
                    </th>
                    <th className="px-4 py-2.5 font-semibold">
                      {t.safeMaxCap}
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-right">
                      {t.kwhNeeded}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-4 py-3 font-mono-tabular text-sm font-bold text-[var(--volti-ink)]">
                      {visionResult ? `${visionResult.range_km.toFixed(1)} km` : '-- km'}
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-sm font-bold text-[var(--volti-amber)]">
                      {visionResult ? `${visionResult.safe_max_amps} A` : '-- A'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-sm font-bold text-[var(--volti-emerald)]">
                      {visionResult
                        ? `${visionResult.kwh_needed_to_85.toFixed(2)} kWh`
                        : '-- kWh'}
                    </td>
                  </tr>
                </tbody>
              </table>
              {visionResult && (
                <div className="border-t border-[var(--volti-border)] px-4 py-2.5 text-xs text-[var(--volti-ink-muted)]">
                  <span>{t.visionConfidence}: </span>
                  <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
                    {Math.round(visionResult.confidence * 100)}%
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span>{visionResult.vision_notes}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Vehicle Class Selector + Primary Orchestrated Dispatch Trigger */}
          <div className="flex flex-col justify-between space-y-6 lg:col-span-5">
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-base font-bold text-[var(--volti-ink)]">
                  {t.vehicleClassTitle}
                </h2>
                <p className="mt-1 text-xs text-[var(--volti-ink-muted)]">
                  {t.vehicleClassDesc}
                </p>

                <div
                  role="group"
                  aria-label={t.vehicleClassTitle}
                  className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1"
                >
                  {VEHICLE_CLASSES.map((vc) => {
                    const active = vehicleClass === vc;
                    return (
                      <button
                        key={vc}
                        type="button"
                        disabled={isBusy}
                        onClick={() => onVehicleClassChange(vc)}
                        className={`flex min-h-[48px] items-center justify-between rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
                          active
                            ? 'border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/10 text-[var(--volti-ink)]'
                            : 'border-[var(--volti-border)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink-muted)] hover:text-[var(--volti-ink)]'
                        }`}
                      >
                        <span>{vc}</span>
                        <span className="font-mono-tabular text-xs">
                          {vc === 'E-Bike'
                            ? '2.2 kWh'
                            : vc === 'E-Rickshaw-Loader'
                              ? '4.8 kWh'
                              : '14.0 kWh'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Stage Progress Summary */}
              <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--volti-ink-muted)]">
                    {t.pipelineStateLabel}
                  </span>
                  <span className="font-mono-tabular font-bold text-[var(--volti-ink)]">
                    {stage}
                  </span>
                </div>
                <p className="text-[var(--volti-ink-muted)] leading-relaxed">
                  {t.pipelineDesc}
                </p>
              </div>

              {stage === 'error' && errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-[var(--volti-crimson)] bg-[var(--volti-crimson)]/10 p-4 text-xs text-[var(--volti-crimson)]"
                >
                  <p className="font-bold">
                    Failed at stage: {failedStage ?? 'dispatch'}
                  </p>
                  <p className="mt-1">{errorMessage}</p>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={onRunDispatch}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--volti-emerald)] px-6 py-3 text-sm font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>
                    {stage === 'vision_processing'
                      ? 'Agent 1 Scanning Dashboard…'
                      : stage === 'voice_processing'
                        ? 'Agent 1 Parsing Urdu Intent…'
                        : stage === 'triage_complete'
                          ? 'Saving Rider Request…'
                          : 'Agent 2 Ranking Solar Hosts…'}
                  </span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>{t.runDispatchBtn}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
