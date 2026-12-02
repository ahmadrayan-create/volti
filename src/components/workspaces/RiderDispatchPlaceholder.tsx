import { useRef } from 'react';
import type { DispatchStage, ActiveNodesMap } from '../../hooks/useVoltiDispatch';
import { useVoltiDispatch } from '../../hooks/useVoltiDispatch';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  SolarHostWithFeeder,
} from '../../../lib/types';
import { useVoltiPreferences } from '../../contexts/VoltiPreferencesContext';
import { HeroBanner, type HeroMetrics } from '../HeroBanner';
import { HostRecommendationCard } from '../HostRecommendationCard';
import { RequestComposer } from '../RequestComposer';

interface RiderDispatchWorkspaceProps {
  dispatch: ReturnType<typeof useVoltiDispatch>;
  isLockingEscrow: boolean;
  onConfirmAndLockEscrow: (hostId: string) => void;
  heroMetrics: HeroMetrics;
  isConnecting: boolean;
  demoActive: boolean;
  onRunDemo: () => void;
  hosts: SolarHostWithFeeder[];
  feeders: DiscoFeeder[];
  sessions: EscrowSession[];
  logs: AgentExecutionLog[];
  autoPlayAudioSignal?: number;
}

export function RiderDispatchWorkspace({
  dispatch,
  isLockingEscrow,
  onConfirmAndLockEscrow,
  heroMetrics,
  isConnecting,
  demoActive,
  onRunDemo,
  hosts,
  feeders,
  sessions,
  logs,
  autoPlayAudioSignal = 0,
}: RiderDispatchWorkspaceProps) {
  const { t, language } = useVoltiPreferences();
  const composerRef = useRef<HTMLDivElement | null>(null);

  const handleTryOnePhoto = () => {
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    void dispatch.analyzeVisionOnly();
  };

  return (
    <div dir={language === 'ur' ? 'rtl' : 'ltr'} className="space-y-4">
      <HeroBanner
        metrics={heroMetrics}
        isConnecting={isConnecting}
        demoActive={demoActive}
        isBusyPhoto={
          dispatch.stage === 'vision_processing' ||
          dispatch.stage === 'voice_processing' ||
          dispatch.stage === 'arbitrage_processing'
        }
        onRunDemo={onRunDemo}
        onTryOnePhoto={handleTryOnePhoto}
      />

      <div ref={composerRef} className="scroll-mt-20 space-y-3">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-[var(--volti-emerald)]">
              {t.wsAKicker}
            </p>
            <h2 className="font-display text-lg font-bold tracking-tight text-[var(--volti-ink)] sm:text-xl text-balance">
              {t.wsATitle}
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[var(--volti-ink-muted)]">{t.wsASubtitle}</p>
        </div>

        <RequestComposer
          stage={dispatch.stage}
          failedStage={dispatch.failedStage}
          errorMessage={dispatch.errorMessage}
          vehicleClass={dispatch.vehicleClass}
          onVehicleClassChange={dispatch.setVehicleClass}
          selectedPresetId={dispatch.selectedPresetId}
          photoPreviewUrl={dispatch.photoPreviewUrl}
          onSelectPhotoPreset={dispatch.selectPhotoPreset}
          onUploadFile={dispatch.setUploadedFile}
          voiceTranscript={dispatch.voiceTranscript}
          onVoiceTranscriptChange={dispatch.setVoiceTranscript}
          onAudioCaptured={dispatch.setRecordedAudio}
          ambientTempC={dispatch.ambientTempC}
          visionResult={dispatch.visionResult}
          lowConfidenceVision={dispatch.lowConfidenceVision}
          manualSocPct={dispatch.manualSocPct}
          onManualSocChange={dispatch.setManualSocPct}
          onApplyManualSocAndDispatch={(soc) =>
            void dispatch.runDispatch({ manualSocOverride: soc })
          }
          voiceResult={dispatch.voiceResult}
          riderRequestFallback={dispatch.riderRequest?.fallback === true}
          voiceFallbackToast={dispatch.voiceFallbackToast}
          onDismissVoiceToast={() => dispatch.setVoiceFallbackToast(null)}
          onApplyDemoPreset={(preset) => void dispatch.applyAndRunPreset(preset)}
          onAnalyzeVisionOnly={dispatch.analyzeVisionOnly}
          onAnalyzeVoiceOnly={dispatch.analyzeVoiceOnly}
          onRunDispatch={() => void dispatch.runDispatch()}
        />
      </div>

      {dispatch.arbitrageResult && (
        <HostRecommendationCard
          arbitrageResult={dispatch.arbitrageResult}
          urduBrief={dispatch.urduBrief}
          briefError={dispatch.briefError}
          kwhNeeded={dispatch.visionResult?.kwh_needed_to_85 ?? 1.85}
          isLockingEscrow={isLockingEscrow}
          onConfirmAndLockEscrow={onConfirmAndLockEscrow}
          hosts={hosts}
          feeders={feeders}
          sessions={sessions}
          logs={logs}
          riderZone={dispatch.voiceResult?.origin_zone ?? dispatch.riderRequest?.origin_zone}
          riderRangeKm={dispatch.visionResult?.range_km ?? null}
          autoPlayAudioSignal={autoPlayAudioSignal}
        />
      )}
    </div>
  );
}

export type { DispatchStage, ActiveNodesMap, AgentExecutionLog };
