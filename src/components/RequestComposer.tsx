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
  X,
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
  lowConfidenceVision?: boolean;
  manualSocPct?: number;
  onManualSocChange?: (soc: number) => void;
  onApplyManualSocAndDispatch?: (soc: number) => void;
  voiceResult: VoiceToolResult | null;
  riderRequestFallback?: boolean;
  voiceFallbackToast?: string | null;
  onDismissVoiceToast?: () => void;
  onApplyDemoPreset: (preset: 'standard_arbitrage' | 'extreme_heat' | 'chaos_outage') => void;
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
  lowConfidenceVision = false,
  manualSocPct = 18,
  onManualSocChange,
  onApplyManualSocAndDispatch,
  voiceResult,
  riderRequestFallback = false,
  voiceFallbackToast,
  onDismissVoiceToast,
  onApplyDemoPreset,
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
  const [imgFailed, setImgFailed] = useState(false);

  const isBusy =
    stage === 'vision_processing' ||
    stage === 'voice_processing' ||
    stage === 'triage_complete' ||
    stage === 'arbitrage_processing';

  useEffect(() => {
    setImgFailed(false);
  }, [photoPreviewUrl]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioCtxRef.current) void audioCtxRef.current.close();
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setIsRecording(false);
  };

  const startRecording = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError(
        'Microphone unavailable in this browser — fell back to Urdu preset chip automatically.',
      );
      onVoiceTranscriptChange(URDU_VOICE_PRESETS[0]);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      mediaRecorderRef.current = recorder;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const draw = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        analyser.getByteFrequencyData(dataArray);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const barW = Math.max(3, Math.floor(canvas.width / dataArray.length) - 2);
        dataArray.forEach((val, i) => {
          const barH = Math.max(4, (val / 255) * (canvas.height - 4));
          ctx.fillStyle = '#10b981';
          ctx.fillRect(i * (barW + 2), (canvas.height - barH) / 2, barW, barH);
        });
        animFrameRef.current = requestAnimationFrame(draw);
      };
      draw();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: mimeType });
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = String(reader.result ?? '');
          const audioObj = { base64, mimeType };
          onAudioCaptured(audioObj);
          onAnalyzeVoiceOnly(audioObj);
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      setMicError(
        'Microphone permission denied — fell back to Urdu preset chip automatically.',
      );
      onVoiceTranscriptChange(URDU_VOICE_PRESETS[0]);
    }
  };

  return (
    <section
      aria-label="Multimodal Request Composer"
      className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-6"
    >
      {/* Scenario Demo Triggers + Vehicle Class Segmented Selector */}
      <div className="flex flex-col gap-4 border-b border-[var(--volti-border)] pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[var(--volti-ink-muted)]">
            {t.vehicleClassTitle} · {t.vehicleClassDesc}
          </p>
          <div
            role="radiogroup"
            aria-label={t.vehicleClassTitle}
            className="inline-flex flex-wrap gap-1.5 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-1"
          >
            {VEHICLE_CLASSES.map((vc) => {
              const selected = vehicleClass === vc;
              return (
                <button
                  key={vc}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onVehicleClassChange(vc)}
                    className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
                      selected
                        ? 'bg-[var(--volti-emerald-fill)] text-white'
                        : 'text-[var(--volti-ink)] hover:bg-[var(--volti-surface)]'
                    }`}
                  >
                    {vc}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[var(--volti-ink-muted)]">
              {t.demoPresetsLabel}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onApplyDemoPreset('standard_arbitrage')}
                className="min-h-[44px] rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap transition-colors hover:border-[var(--volti-emerald)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
              >
                {t.preset1Label}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onApplyDemoPreset('extreme_heat')}
                className="min-h-[44px] rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap transition-colors hover:border-[var(--volti-amber)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
              >
                {t.preset2Label}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onApplyDemoPreset('chaos_outage')}
                className="min-h-[44px] rounded-lg border border-[var(--volti-crimson)]/50 bg-[var(--volti-crimson)]/10 px-3 py-2 text-xs font-semibold text-[var(--volti-crimson)] whitespace-nowrap transition-colors hover:bg-[var(--volti-crimson)]/20 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
              >
                {t.preset3Label}
              </button>
            </div>
          </div>
        </div>

      {/* Photo Intake + Urdu Voice Intake 2-Column Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Dashboard Photo + Vision Triage */}
        <div className="space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[var(--volti-ink)]">
              {t.photoSectionTitle}
            </h2>
            <span className="font-mono-tabular text-xs font-semibold text-[var(--volti-amber)]">
              {t.ambientHeatLabel}: {ambientTempC}°C
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)]">
            {!imgFailed ? (
              <img
                src={photoPreviewUrl}
                alt="EV dashboard battery readout"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-52 w-full object-cover"
              />
            ) : (
              <div className="flex h-52 w-full flex-col items-center justify-center gap-2 bg-[var(--volti-surface-alt)] p-4 text-center">
                <Camera className="h-8 w-8 text-[var(--volti-ink-muted)]" aria-hidden="true" />
                <p className="text-xs font-semibold text-[var(--volti-ink)]">
                  Dashboard preview unavailable — ready for manual SoC or photo upload
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {SAMPLE_PHOTO_PRESETS.map((preset) => {
              const active = selectedPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPhotoPreset(preset)}
                  className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
                    active
                      ? 'border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/15 text-[var(--volti-emerald)]'
                      : 'border-[var(--volti-border)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink)] hover:border-[var(--volti-border-strong)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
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
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3.5 py-2 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap hover:border-[var(--volti-emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{t.uploadCamera}</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={onAnalyzeVisionOnly}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap hover:border-[var(--volti-emerald)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>{t.scanPhoto}</span>
            </button>
          </div>

          {lowConfidenceVision && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--volti-amber)] bg-[var(--volti-amber)]/10 p-4 space-y-3"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--volti-amber)]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-bold text-[var(--volti-amber)]">
                    Couldn't read the dashboard clearly
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--volti-ink-muted)]">
                    Set your approximate battery SoC % manually so Agent 2 can still match an outage-free solar host.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <label htmlFor="manual-soc-slider">Manual Battery SoC %</label>
                  <span className="font-mono-tabular font-bold text-[var(--volti-ink)]">
                    {manualSocPct}%
                  </span>
                </div>
                <input
                  id="manual-soc-slider"
                  type="range"
                  min={5}
                  max={95}
                  step={1}
                  value={manualSocPct}
                  onChange={(e) => onManualSocChange?.(Number(e.target.value))}
                  className="min-h-[44px] w-full accent-[var(--volti-emerald)] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => onApplyManualSocAndDispatch?.(manualSocPct)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[var(--volti-emerald-fill)] px-4 py-2 text-xs font-bold text-white"
                >
                  Apply Manual SoC ({manualSocPct}%) & Dispatch
                </button>
              </div>
            </div>
          )}

          {visionResult && (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-[var(--volti-ink-muted)]">Detected SoC</p>
                <p className="mt-0.5 font-mono-tabular text-base font-extrabold text-[var(--volti-ink)]">
                  {visionResult.soc_pct}%
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.estimatedRange}</p>
                <p className="mt-0.5 font-mono-tabular text-base font-extrabold text-[var(--volti-ink)]">
                  {visionResult.range_km} km
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.safeMaxCap}</p>
                <p className="mt-0.5 font-mono-tabular text-base font-extrabold text-[var(--volti-amber)]">
                  {visionResult.safe_max_amps} A
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.kwhNeeded}</p>
                <p className="mt-0.5 font-mono-tabular text-base font-extrabold text-[var(--volti-emerald)]">
                  {visionResult.kwh_needed_to_85} kWh
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right: Urdu Voice Intake & Pipeline Trigger */}
        <div className="flex flex-col justify-between space-y-4 lg:col-span-6">
          <div className="space-y-4">
            <h2 className="font-display text-sm font-bold text-[var(--volti-ink)]">
              {t.voiceBarLabel}
            </h2>

            <textarea
              rows={3}
              dir={/[\u0600-\u06FF]/.test(voiceTranscript) ? 'rtl' : 'ltr'}
              value={voiceTranscript}
              onChange={(e) => onVoiceTranscriptChange(e.target.value)}
              placeholder={t.voiceInputPlaceholder}
              aria-label={t.voiceBarLabel}
              className={`w-full rounded-xl border border-[var(--volti-border-strong)] bg-[var(--volti-bg)] p-3.5 text-sm text-[var(--volti-ink)] placeholder:text-[var(--volti-ink-muted)] focus:border-[var(--volti-emerald)] focus:outline-none ${
                /[\u0600-\u06FF]/.test(voiceTranscript) ? 'font-urdu' : ''
              }`}
            />

            <div className="flex flex-wrap gap-2">
              {URDU_VOICE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onVoiceTranscriptChange(preset)}
                  className="min-h-[44px] rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 py-1.5 text-left text-xs font-medium text-[var(--volti-ink)] hover:border-[var(--volti-emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
                >
                  “{preset}”
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => (isRecording ? stopRecording() : void startRecording())}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
                  isRecording
                    ? 'bg-[var(--volti-crimson-fill)] text-white'
                    : 'border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink)] hover:border-[var(--volti-emerald)]'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="h-4 w-4" aria-hidden="true" />
                    <span>{t.stopMic}</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4 text-[var(--volti-emerald)]" aria-hidden="true" />
                    <span>{t.speakUrdu}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => onAnalyzeVoiceOnly()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap hover:border-[var(--volti-emerald)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
              >
                <span>{t.parseVoice}</span>
              </button>
            </div>

            {isRecording && (
              <div className="space-y-1 rounded-xl border border-[var(--volti-emerald)] bg-[var(--volti-bg)] p-3">
                <p className="text-xs font-semibold text-[var(--volti-emerald)]">
                  {t.listeningWaveform}
                </p>
                <canvas ref={canvasRef} width={320} height={36} className="w-full h-9" />
              </div>
            )}

            {(micError || voiceFallbackToast) && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--volti-amber)] bg-[var(--volti-amber)]/10 px-3.5 py-2.5 text-xs font-medium text-[var(--volti-ink)]"
              >
                <span>{micError || voiceFallbackToast}</span>
                <button
                  type="button"
                  aria-label="Dismiss voice notice"
                  onClick={() => {
                    setMicError(null);
                    onDismissVoiceToast?.();
                  }}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded text-[var(--volti-ink-muted)] hover:text-[var(--volti-ink)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {voiceResult && (
              <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-3.5 text-xs space-y-1">
                <p className="font-semibold text-[var(--volti-emerald)]">
                  Route Intent: {voiceResult.origin_zone} → {voiceResult.destination_zone}
                  {riderRequestFallback && (
                    <span className="ml-1.5 rounded border border-[var(--volti-amber)]/40 bg-[var(--volti-amber)]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--volti-amber)]">
                      local
                    </span>
                  )}
                </p>
                <p className="text-[var(--volti-ink-muted)]">
                  {voiceResult.urgency_phrase} · {voiceResult.urgency_level}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-[var(--volti-border)] pt-4">
            {errorMessage && (
              <p role="alert" className="text-xs font-semibold text-[var(--volti-crimson)]">
                {failedStage ? `[${failedStage}] ` : ''}
                {errorMessage}
              </p>
            )}

            <motion.button
              whileTap={{ scale: 0.99 }}
              type="button"
              disabled={isBusy}
              onClick={onRunDispatch}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--volti-emerald-fill)] px-5 py-3 text-sm font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Running Agents 0 → 1 → 2…</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>{t.runDispatchBtn}</span>
                </>
              )}
            </motion.button>
          </div>
        </div>
      </div>
    </section>
  );
}
