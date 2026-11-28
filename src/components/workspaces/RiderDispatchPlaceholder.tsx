import type { DispatchStage, ActiveNodesMap } from '../../hooks/useVoltiDispatch';
import { useVoltiDispatch } from '../../hooks/useVoltiDispatch';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  SolarHostWithFeeder,
} from '../../../lib/types';
import { useVoltiPreferences } from '../../contexts/VoltiPreferencesContext';
import { HostRecommendationCard } from '../HostRecommendationCard';
import { RequestComposer } from '../RequestComposer';

interface RiderDispatchWorkspaceProps {
  dispatch: ReturnType<typeof useVoltiDispatch>;
  isLockingEscrow: boolean;
  onConfirmAndLockEscrow: (hostId: string) => void;
  onLaunchScenario3: () => void;
  hosts: SolarHostWithFeeder[];
  feeders: DiscoFeeder[];
  sessions: EscrowSession[];
  logs: AgentExecutionLog[];
}

export function RiderDispatchWorkspace({
  dispatch,
  isLockingEscrow,
  onConfirmAndLockEscrow,
  onLaunchScenario3,
  hosts,
  feeders,
  sessions,
  logs,
}: RiderDispatchWorkspaceProps) {
  const { t, language } = useVoltiPreferences();

  return (
    <div dir={language === 'ur' ? 'rtl' : 'ltr'} className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[var(--volti-emerald)]">
            {t.wsAKicker}
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--volti-ink)] sm:text-3xl text-balance">
            {t.wsATitle}
          </h1>
        </div>
        <p className="text-sm text-[var(--volti-ink-muted)]">{t.wsASubtitle}</p>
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
        voiceFallbackToast={dispatch.voiceFallbackToast}
        onDismissVoiceToast={() => dispatch.setVoiceFallbackToast(null)}
        onApplyDemoPreset={dispatch.applyDemoPreset}
        onLaunchScenario3={onLaunchScenario3}
        onAnalyzeVisionOnly={dispatch.analyzeVisionOnly}
        onAnalyzeVoiceOnly={dispatch.analyzeVoiceOnly}
        onRunDispatch={() => void dispatch.runDispatch()}
      />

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
        />
      )}
    </div>
  );
}

export type { DispatchStage, ActiveNodesMap, AgentExecutionLog };
