import type { DispatchStage, ActiveNodesMap } from '../../hooks/useVoltiDispatch';
import { useVoltiDispatch } from '../../hooks/useVoltiDispatch';
import type { AgentExecutionLog } from '../../../lib/types';
import { HostRecommendationCard } from '../HostRecommendationCard';
import { RequestComposer } from '../RequestComposer';

interface RiderDispatchWorkspaceProps {
  dispatch: ReturnType<typeof useVoltiDispatch>;
  isLockingEscrow: boolean;
  onConfirmAndLockEscrow: (hostId: string) => void;
  onLaunchScenario3: () => void;
}

export function RiderDispatchWorkspace({
  dispatch,
  isLockingEscrow,
  onConfirmAndLockEscrow,
  onLaunchScenario3,
}: RiderDispatchWorkspaceProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[var(--volti-emerald)]">
            Workspace A · Perception & Arbitrage Intake
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--volti-ink)] sm:text-3xl text-balance">
            Rider Dispatch & Voice/Vision Intake
          </h1>
        </div>
        <p className="text-sm text-[var(--volti-ink-muted)]">
          Air University Multan Campus Pilot · Zero-Hardware Telemetry
        </p>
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
        voiceResult={dispatch.voiceResult}
        onApplyDemoPreset={dispatch.applyDemoPreset}
        onLaunchScenario3={onLaunchScenario3}
        onAnalyzeVisionOnly={dispatch.analyzeVisionOnly}
        onAnalyzeVoiceOnly={dispatch.analyzeVoiceOnly}
        onRunDispatch={dispatch.runDispatch}
      />

      {dispatch.arbitrageResult && (
        <HostRecommendationCard
          arbitrageResult={dispatch.arbitrageResult}
          urduBrief={dispatch.urduBrief}
          briefError={dispatch.briefError}
          kwhNeeded={dispatch.visionResult?.kwh_needed_to_85 ?? 1.8}
          isLockingEscrow={isLockingEscrow}
          onConfirmAndLockEscrow={onConfirmAndLockEscrow}
        />
      )}
    </div>
  );
}

export type { DispatchStage, ActiveNodesMap, AgentExecutionLog };
