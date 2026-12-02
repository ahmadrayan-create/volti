import {
  COMMERCIAL_EV_TARIFF_PKR,
  HOST_SHARE_RATE,
  NEPRA_NET_BILLING_PKR,
  PLATFORM_FEE_RATE,
} from '../../lib/config';

export type VoltiLanguage = 'en' | 'ur' | 'roman';

const HOST_SHARE_PCT = Math.round(HOST_SHARE_RATE * 100);
const PLATFORM_FEE_PCT = Math.round(PLATFORM_FEE_RATE * 100);

export interface VoltiTranslationSet {
  navDispatch: string;
  navSocket: string;
  navHosts: string;
  navMissionControl: string;
  navJudgeProof: string;
  navRunDemo: string;
  navDispatchShort: string;
  navSocketShort: string;
  navHostsShort: string;
  navControlShort: string;
  navProofShort: string;
  themeObsidian: string;
  themeSunlight: string;
  themeAuto: string;
  themeLabel: string;
  langEnglish: string;
  langUrdu: string;
  langRoman: string;
  langLabel: string;

  wsAKicker: string;
  wsATitle: string;
  wsASubtitle: string;
  demoPresetsLabel: string;
  preset1Label: string;
  preset2Label: string;
  preset3Label: string;
  voiceBarLabel: string;
  ambientHeatLabel: string;
  voiceInputPlaceholder: string;
  speakUrdu: string;
  stopMic: string;
  parseVoice: string;
  listeningWaveform: string;
  photoSectionTitle: string;
  uploadCamera: string;
  scanPhoto: string;
  estimatedRange: string;
  safeMaxCap: string;
  kwhNeeded: string;
  visionConfidence: string;
  vehicleClassTitle: string;
  vehicleClassDesc: string;
  pipelineStateLabel: string;
  pipelineDesc: string;
  runDispatchBtn: string;
  agentSelectedHost: string;
  selectedAltHost: string;
  hybridSafe: string;
  gridTiedRisk: string;
  solarRate: string;
  riderSavings: string;
  detour: string;
  estCharge: string;
  audioBriefTitle: string;
  audioTranscriptLabel: string;
  replayAudioBrief: string;
  playingAudioBrief: string;
  synthesizingBrief: string;
  hideAlternatives: string;
  compareAlternatives: string;
  altHostCol: string;
  backupTypeCol: string;
  rateCol: string;
  selectCol: string;
  switchHostBtn: string;
  selectedHostSummary: string;
  confirmLockEscrow: string;
  lockingEscrow: string;

  wsBKicker: string;
  wsBTitle: string;
  escrowSplitTag: string;
  newSessionBtn: string;
  noSessionTitle: string;
  noSessionDesc: string;
  scenario3GridBtn: string;
  scenario3GridSub: string;
  scenario3HybridBtn: string;
  scenario3HybridSub: string;
  relayChainTitle: string;
  enterPinTitle: string;
  pinIssuedHint: string;
  verifyPinBtn: string;
  lineVoltage: string;
  chargeCurrent: string;
  deliveredEnergy: string;
  escrowMetered: string;
  liveTelemetryTitle: string;
  deliveryProgress: string;
  totalEscrowLocked: string;
  hostPayoutSplit: string;
  platformFeeSplit: string;
  chargingCompletedTitle: string;
  sessionRefundedTitle: string;
  agent3BriefTitle: string;
  chaosKicker: string;
  chaosTitle: string;
  chaosDesc: string;
  simulateOutageBtn: string;
  evaluatingOutage: string;
  simulateFaultBtn: string;
  chaosActiveHint: string;
  chaosLockedHint: string;
  newBackupPinLabel: string;

  wsCKicker: string;
  wsCTitle: string;
  nepraBaselineTag: string;
  hostSwitcherLabel: string;
  outletControlTitle: string;
  availabilityLabel: string;
  availableStatus: string;
  offlineStatus: string;
  tariffSliderLabel: string;
  nepraDeltaPrefix: string;
  nepraDeltaSuffix: string;
  inverterClassLabel: string;
  hybridBadgeText: string;
  gridTiedBadgeText: string;
  earthingCardTitle: string;
  earthingVerified: string;
  earthingFailed: string;
  earthingWarningCopy: string;
  ledgerQueryTitle: string;
  ledgerQuerySubtitle: string;
  ledgerAskBtn: string;
  ledgerAskingBtn: string;
  ledgerVoltiTotal: string;
  ledgerNepraEq: string;
  ledgerNetDelta: string;
  ledgerSessionsCounted: string;
  nepraChartTitle: string;
  nepraChartSubtitle: string;
  nepraChartFootnote: string;
  demandInsightsTitle: string;
  rsAboveNepraLabel: string;
  breakerChecksPassedLabel: string;
  liveReservationsTitle: string;
  noHostSessionsEmpty: string;
  sessionStatusCol: string;
  deliveredKwhCol: string;
  hostPayoutCol: string;

  wsDTitle: string;
  logsRecorded: string;
  collapseDrawer: string;
  inspectPipeline: string;
  radarTitle: string;
  radarSubtitle: string;
  radarRiderBadge: string;
  radarRecommendedBadge: string;
  radarRerouteBadge: string;
  radarOutageBadge: string;
  telemetryInspectorTitle: string;
  inspectorTabPipeline: string;
  inspectorTabJson: string;
  inspectorTotalTokens: string;
  inspectorAvgLatency: string;
  inspectorAgentCalls: string;
}

const EN: VoltiTranslationSet = {
  navDispatch: 'Rider Dispatch',
  navSocket: 'Smart Socket',
  navHosts: 'Host Portal',
  navMissionControl: 'Mission Control',
  navJudgeProof: 'Judge Proof',
  navRunDemo: 'Run Full Demo (3 min)',
  navDispatchShort: 'Dispatch',
  navSocketShort: 'Socket',
  navHostsShort: 'Hosts',
  navControlShort: 'Agents',
  navProofShort: 'Proof',
  themeObsidian: 'Obsidian',
  themeSunlight: 'Sunlight',
  themeAuto: 'Auto',
  themeLabel: 'Theme',
  langEnglish: 'EN',
  langUrdu: 'اردو',
  langRoman: 'Roman',
  langLabel: 'Language',

  wsAKicker: 'Workspace A · Multimodal Triage & Arbitrage',
  wsATitle: 'Rider Dispatch & Voice/Vision Intake',
  wsASubtitle: 'Agent 0 → Agent 1 → Agent 2 live pipeline',
  demoPresetsLabel: 'Demo Scenarios:',
  preset1Label: '1: Critical 16% Arbitrage',
  preset2Label: '2: 46°C Heat Loader',
  preset3Label: '3: Chaos Outage Reroute',
  voiceBarLabel: 'Urdu / Roman-Urdu Voice Request',
  ambientHeatLabel: 'Ambient',
  voiceInputPlaceholder:
    'Speak Urdu/Roman-Urdu or type destination and battery concern...',
  speakUrdu: 'Speak Urdu',
  stopMic: 'Stop Mic',
  parseVoice: 'Parse Voice',
  listeningWaveform: 'Listening — speak now in Urdu or English',
  photoSectionTitle: 'Dashboard / Battery Photo',
  uploadCamera: 'Upload / Camera',
  scanPhoto: 'Scan Photo',
  estimatedRange: 'Estimated Range',
  safeMaxCap: 'Safe Amp Cap',
  kwhNeeded: 'kWh Needed (to 85%)',
  visionConfidence: 'Vision Confidence',
  vehicleClassTitle: 'Vehicle Class',
  vehicleClassDesc: 'Sets battery capacity & connector match',
  pipelineStateLabel: 'Live Pipeline Stage',
  pipelineDesc: 'Executes Vision, Urdu Voice, Arbitrage & Voice Brief',
  runDispatchBtn: 'Dispatch 4-Agent Pipeline',
  agentSelectedHost: 'Agent 2 Recommended Host',
  selectedAltHost: 'Rider Selected Alternative Host',
  hybridSafe: 'Hybrid Storage · Shedding Safe',
  gridTiedRisk: 'Grid-Tied · Feeder Dependent',
  solarRate: 'Solar Rate',
  riderSavings: 'Rider Savings vs Peak Grid',
  detour: 'Detour',
  estCharge: 'Est. Charge Total',
  audioBriefTitle: 'Urdu Audio Dispatch Brief',
  audioTranscriptLabel: 'Bilingual Transcript',
  replayAudioBrief: 'Replay Voice Brief',
  playingAudioBrief: 'Playing Audio…',
  synthesizingBrief: 'Preparing audio brief…',
  hideAlternatives: 'Hide Ranked Alternatives',
  compareAlternatives: 'Compare Ranked Alternatives',
  altHostCol: 'Host / Feeder',
  backupTypeCol: 'Inverter',
  rateCol: 'Rate',
  selectCol: 'Action',
  switchHostBtn: 'Select Host',
  selectedHostSummary: 'Selected for Escrow',
  confirmLockEscrow: 'Confirm & Lock Escrow',
  lockingEscrow: 'Locking Escrow…',

  wsBKicker: 'Workspace B · Smart Socket Digital Twin',
  wsBTitle: 'Escrow State Machine & Chaos Recovery',
  escrowSplitTag: `${HOST_SHARE_PCT}% Host / ${PLATFORM_FEE_PCT}% Platform Escrow`,
  newSessionBtn: 'Reset Socket',
  noSessionTitle: 'No Active Smart Socket Session',
  noSessionDesc:
    'Lock an escrow from Workspace A or launch Scenario 3 directly to test live telemetry, thermal derating, and autonomous feeder-outage rerouting.',
  scenario3GridBtn: 'Launch Scenario 3 (Grid-Tied Host · MEPCO-F14)',
  scenario3GridSub: 'Trigger Feeder Outage mid-charge to prove Agent 3 autonomous reroute',
  scenario3HybridBtn: 'Launch 46°C Thermal Derating Session (Hybrid)',
  scenario3HybridSub: '15A socket auto-derated to 8A lead-acid heat protection curve',
  relayChainTitle: 'Escrow & Relay Progression',
  enterPinTitle: 'Enter 4-Digit Smart Socket PIN',
  pinIssuedHint: 'Agent 3 issued PIN',
  verifyPinBtn: 'Unlock Socket Relay',
  lineVoltage: 'Line Voltage',
  chargeCurrent: 'Charge Current',
  deliveredEnergy: 'Delivered Energy',
  escrowMetered: 'Escrow Metered',
  liveTelemetryTitle: 'Live 230V AC Waveform & Thermal Telemetry',
  deliveryProgress: 'Energy Delivery Progress',
  totalEscrowLocked: 'Total Escrow Locked',
  hostPayoutSplit: `Host Payout (${HOST_SHARE_PCT}%)`,
  platformFeeSplit: `Platform Fee (${PLATFORM_FEE_PCT}%)`,
  chargingCompletedTitle: 'Session Completed & Escrow Settled',
  sessionRefundedTitle: 'Session Safely Halted & Refunded',
  agent3BriefTitle: 'Agent 3 Rider Brief',
  chaosKicker: 'Autonomous Chaos Simulator',
  chaosTitle: 'Simulate Grid Load-Shedding or Breaker Fault',
  chaosDesc:
    'Proves Agent 3 detects mid-session DISCO feeder failure, settles delivered kWh, refunds unused balance, and creates a live backup session at a hybrid rooftop.',
  simulateOutageBtn: 'Simulate MEPCO Feeder Outage Mid-Charge',
  evaluatingOutage: 'Rerouting Session…',
  simulateFaultBtn: 'Simulate Host Breaker / Earthing Fault',
  chaosActiveHint: 'Charging is live — fire Scenario 3 outage now to watch Agent 3 recover.',
  chaosLockedHint: 'Unlock PIN first so charging becomes active before firing Chaos Simulator.',
  newBackupPinLabel: 'New Backup Socket PIN (Ready Immediately)',

  wsCKicker: 'Workspace C · Rooftop Producer Economics',
  wsCTitle: 'Solar Homeowner & Campus Host Portal',
  nepraBaselineTag: `NEPRA 2026 Net-Billing Buyback: Rs ${NEPRA_NET_BILLING_PKR}/kWh`,
  hostSwitcherLabel: 'Active Solar Host Identity (8 Seeded Nodes)',
  outletControlTitle: 'Smart Outlet Control & Tariff',
  availabilityLabel: 'Socket Availability',
  availableStatus: 'Online · Accepting EV Riders',
  offlineStatus: 'Paused by Host',
  tariffSliderLabel: 'Your EV Charging Tariff (Rs/kWh)',
  nepraDeltaPrefix: 'You earn',
  nepraDeltaSuffix: `more than selling surplus back to DISCO at Rs ${NEPRA_NET_BILLING_PKR}/kWh.`,
  inverterClassLabel: 'Inverter Resilience Class',
  hybridBadgeText: 'Hybrid Battery Storage · Immune to Shedding',
  gridTiedBadgeText: 'Grid-Tied Only · Drops During Outages',
  earthingCardTitle: 'Earthing & Breaker Verification',
  earthingVerified: 'Earthing & MCB Verified',
  earthingFailed: 'Earthing Check Failed',
  earthingWarningCopy: 'Agent 3 blocks relay activation if earthing continuity fails.',
  ledgerQueryTitle: 'Ask Your Ledger (Agent 2)',
  ledgerQuerySubtitle:
    'Query real settled earnings in English, Roman Urdu, or Urdu script.',
  ledgerAskBtn: 'Ask Ledger',
  ledgerAskingBtn: 'Querying…',
  ledgerVoltiTotal: `VOLTI Payout (${HOST_SHARE_PCT}%)`,
  ledgerNepraEq: 'NEPRA Buyback Eq.',
  ledgerNetDelta: 'Net Arbitrage Gain',
  ledgerSessionsCounted: 'Settled Sessions',
  nepraChartTitle: `NEPRA Rs ${NEPRA_NET_BILLING_PKR} vs. VOLTI P2P Arbitrage Spread`,
  nepraChartSubtitle: `Per-kWh producer upside vs. Public EV charger retail (reported, Nov 2026) at Rs ${COMMERCIAL_EV_TARIFF_PKR}/kWh`,
  nepraChartFootnote: `${HOST_SHARE_PCT}% goes directly to the solar host; ${PLATFORM_FEE_PCT}% covers VOLTI escrow & routing.`,
  demandInsightsTitle: 'Demand & Settlement Insights',
  rsAboveNepraLabel: 'Cumulative Earned Above NEPRA Rate',
  breakerChecksPassedLabel: 'Breaker Safety Checks Passed',
  liveReservationsTitle: 'Host Escrow Sessions Ledger',
  noHostSessionsEmpty: 'No charging sessions settled for this host yet.',
  sessionStatusCol: 'Status',
  deliveredKwhCol: 'Delivered',
  hostPayoutCol: 'Host Payout',

  wsDTitle: 'Workspace D · Live 4-Agent Mission Control',
  logsRecorded: 'execution logs recorded',
  collapseDrawer: 'Collapse Mission Control',
  inspectPipeline: 'Inspect Live Pipeline',
  radarTitle: 'Multan Micro-Grid Spatial Radar',
  radarSubtitle: 'Live DISCO feeder overlays, hybrid nodes & autonomous reroute vectors',
  radarRiderBadge: 'Rider Origin',
  radarRecommendedBadge: 'Matched Solar Host',
  radarRerouteBadge: 'Autonomous Reroute Arc',
  radarOutageBadge: 'Feeder Outage',
  telemetryInspectorTitle: 'Agent Telemetry & Tool Inspector',
  inspectorTabPipeline: 'Live Trace',
  inspectorTabJson: 'Raw JSON Payloads',
  inspectorTotalTokens: 'Prompt/Context Est.',
  inspectorAvgLatency: 'Avg Step Latency',
  inspectorAgentCalls: 'Agent Tool Calls',
};

const UR: VoltiTranslationSet = {
  ...EN,
  navDispatch: 'رائیڈر ڈسپیچ',
  navSocket: 'اسمارٹ ساکٹ',
  navHosts: 'ہوسٹ پورٹل',
  navMissionControl: 'مشن کنٹرول',
  navJudgeProof: 'جج پروف',
  navRunDemo: 'مکمل ڈیمو چلائیں (3 منٹ)',
  navDispatchShort: 'ڈسپیچ',
  navSocketShort: 'ساکٹ',
  navHostsShort: 'ہوسٹ',
  navControlShort: 'ایجنٹس',
  navProofShort: 'ثبوت',
  themeObsidian: 'اوبسیڈین',
  themeSunlight: 'دھوپ موڈ',
  themeAuto: 'آٹو',
  wsATitle: 'رائیڈر ڈسپیچ اور وائس/ویژن انٹیک',
  speakUrdu: 'اردو بولیں',
  stopMic: 'مائیک بند کریں',
  runDispatchBtn: '4-ایجنٹ پائپ لائن چلائیں',
  confirmLockEscrow: 'ایسکرو لاک کریں',
  wsBTitle: 'اسمارٹ ساکٹ ڈیجیٹل ٹوئن اور کیوس ریکوری',
  verifyPinBtn: 'پن تصدیق کریں',
  simulateOutageBtn: 'چارجنگ کے دوران فیڈر بندش آزمائیں',
  wsCTitle: 'سولر ہوم اونر اور کیمپس ہوسٹ پورٹل',
};

const ROMAN: VoltiTranslationSet = {
  ...EN,
  navDispatch: 'Rider Dispatch',
  navSocket: 'Smart Socket',
  navHosts: 'Host Portal',
  navMissionControl: 'Mission Control',
  navJudgeProof: 'Judge Proof',
  navRunDemo: 'Full Demo Chalayein (3 min)',
  wsATitle: 'Rider Dispatch aur Urdu Voice/Vision Intake',
  speakUrdu: 'Urdu Bolein',
  stopMic: 'Mic Band Karein',
  runDispatchBtn: '4-Agent Pipeline Chalayein',
  confirmLockEscrow: 'Escrow Confirm & Lock Karein',
  wsBTitle: 'Smart Socket Digital Twin & Chaos Recovery',
  verifyPinBtn: 'PIN Verify Karein',
  simulateOutageBtn: 'Beech Charge MEPCO Feeder Outage Trigger Karein',
  wsCTitle: 'Solar Ghar Malik aur Campus Host Portal',
};

export const VOLTI_TRANSLATIONS: Record<VoltiLanguage, VoltiTranslationSet> = {
  en: EN,
  ur: UR,
  roman: ROMAN,
};
