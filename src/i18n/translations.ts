export type VoltiLanguage = 'en' | 'ur' | 'roman';

export interface VoltiTranslationSet {
  // Navigation & Top Controls
  navDispatch: string;
  navSocket: string;
  navHosts: string;
  navMissionControl: string;
  navDispatchShort: string;
  navSocketShort: string;
  navHostsShort: string;
  navControlShort: string;
  themeObsidian: string;
  themeSunlight: string;
  themeAuto: string;
  themeLabel: string;
  langEnglish: string;
  langUrdu: string;
  langRoman: string;
  langLabel: string;

  // Workspace A — Rider Dispatch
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

  // Workspace B — Smart Socket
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

  // Workspace C — Host Portal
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
  maxBreakerLabel: string;
  demandInsightsTitle: string;
  rsAboveNepraLabel: string;
  breakerChecksPassedLabel: string;
  liveReservationsTitle: string;
  noHostSessionsEmpty: string;
  sessionStatusCol: string;
  deliveredKwhCol: string;
  hostPayoutCol: string;
  nepraChartTitle: string;
  nepraChartSubtitle: string;
  barNepraLabel: string;
  barVoltiLabel: string;
  barCommercialLabel: string;
  hostGainChip: string;
  riderSavingsChip: string;
  gridMarkupChip: string;
  ledgerQueryTitle: string;
  ledgerQuerySubtitle: string;
  ledgerAskBtn: string;
  ledgerAskingBtn: string;
  ledgerVoltiTotal: string;
  ledgerNepraEq: string;
  ledgerNetDelta: string;
  ledgerSessionsCounted: string;

  // Workspace D — Mission Control, Telemetry Inspector & Micro-Grid Radar
  wsDTitle: string;
  logsRecorded: string;
  collapseDrawer: string;
  inspectPipeline: string;
  viewRawJson: string;
  hideRawJson: string;
  telemetryInspectorTitle: string;
  avgLatencyStrip: string;
  lowestConfidenceLabel: string;
  totalToolCallsLabel: string;
  searchLogsPlaceholder: string;
  filterAllAgents: string;
  filterAllSessions: string;
  filterPreSession: string;
  startDateLabel: string;
  endDateLabel: string;
  exportJudgeTrace: string;
  exportJudgeCaption: string;
  radarTitle: string;
  radarSubtitle: string;
  radarRiderPin: string;
  radarHybridLegend: string;
  radarGridTiedLegend: string;
  radarOutageLegend: string;
  radarRerouteArcLegend: string;
  radarNoRerouteYet: string;
  radarActiveReroutePrefix: string;
}

export const TRANSLATIONS: Record<VoltiLanguage, VoltiTranslationSet> = {
  en: {
    navDispatch: 'Rider Dispatch',
    navSocket: 'Smart Socket',
    navHosts: 'Host Portal',
    navMissionControl: 'Mission Control',
    navDispatchShort: 'Dispatch',
    navSocketShort: 'Socket',
    navHostsShort: 'Hosts',
    navControlShort: 'Control',
    themeObsidian: 'Obsidian',
    themeSunlight: 'Sunlight',
    themeAuto: 'Auto Theme',
    themeLabel: 'Cycle display theme',
    langEnglish: 'EN',
    langUrdu: 'اردو',
    langRoman: 'Roman',
    langLabel: 'Cycle interface language',

    wsAKicker: 'Workspace A · Perception & Arbitrage Intake',
    wsATitle: 'Rider Dispatch & Voice/Vision Intake',
    wsASubtitle: 'Air University Multan Campus Pilot · Zero-Hardware Telemetry',
    demoPresetsLabel: 'Demo Presets:',
    preset1Label: '1. Standard Arbitrage (16% · Gate 1 · MEPCO-F14)',
    preset2Label: '2. Extreme Heat Guardrail (46°C · E-Loader · Gulgasht)',
    preset3Label: '3. Live Feeder Outage (Grid-Tied · Smart Socket)',
    voiceBarLabel: 'Urdu / Roman-Urdu Voice & Intent Bar',
    ambientHeatLabel: 'Ambient Multan Heat',
    voiceInputPlaceholder:
      'Speak or type in Urdu / Roman-Urdu (e.g., Air University Multan se Bosan Road jana hai...)',
    speakUrdu: 'Speak Urdu',
    stopMic: 'Stop Mic',
    parseVoice: 'Parse Voice',
    listeningWaveform: 'Listening (Web Audio API)',
    photoSectionTitle: 'EV Instrument Cluster / Battery Photo',
    uploadCamera: 'Upload / Camera',
    scanPhoto: 'Scan Photo',
    estimatedRange: 'Estimated Range Remaining',
    safeMaxCap: 'Safe Max Amperage Cap',
    kwhNeeded: 'kWh Needed (to 85%)',
    visionConfidence: 'Vision Confidence',
    vehicleClassTitle: 'Vehicle Class',
    vehicleClassDesc: 'Calibrates battery pack capacity (kWh) and thermal charge derating.',
    pipelineStateLabel: 'Pipeline State',
    pipelineDesc:
      'Runs Orchestrator (Agent 0) → Vision & Urdu Triage (Agent 1) → Grid & Tariff Arbitrage (Agent 2).',
    runDispatchBtn: 'Run Autonomous Dispatch (Agents 0 → 1 → 2)',
    agentSelectedHost: '#1 Agent-Selected Solar Host',
    selectedAltHost: 'Selected Alternative Host',
    hybridSafe: 'Hybrid Solar+Storage · Safe',
    gridTiedRisk: 'Grid-Tied · Feeder Dependent',
    solarRate: 'Solar Rate',
    riderSavings: 'Rider Savings',
    detour: 'Detour',
    estCharge: 'Est. Charge',
    audioBriefTitle: 'Voice Dispatch Brief (Draft Recommendation)',
    audioTranscriptLabel: 'On-Screen Transcript',
    replayAudioBrief: 'Replay Audio Brief',
    playingAudioBrief: 'Playing Brief…',
    synthesizingBrief: 'Synthesizing spoken summary…',
    hideAlternatives: 'Hide Alternative Hosts',
    compareAlternatives: 'Compare Alternative Hosts',
    altHostCol: 'Alternative Host',
    backupTypeCol: 'Backup Type',
    rateCol: 'Rate',
    selectCol: 'Select',
    switchHostBtn: 'Switch',
    selectedHostSummary: 'Selected Host',
    confirmLockEscrow: 'Confirm & Lock Escrow',
    lockingEscrow: 'Agent 3 Locking Escrow…',

    wsBKicker: 'Workspace B · Digital Twin Hardware & Chaos Recovery',
    wsBTitle: 'Smart Socket Digital Twin & Chaos Simulator',
    escrowSplitTag: 'Escrow Split: 85% Host · 15% Platform',
    newSessionBtn: 'New Session',
    noSessionTitle: 'No Escrow Session Locked Yet',
    noSessionDesc:
      'Run a dispatch in Workspace A and click Confirm & Lock Escrow, or launch a Scenario 3 digital twin session directly below to test Agent 3 autonomous outage recovery.',
    scenario3GridBtn: 'Scenario 3: Grid-Tied Mid-Session Outage',
    scenario3GridSub: 'Locks Bosan Rd Al-Noor (grid_tied) to test autonomous reroute',
    scenario3HybridBtn: 'Hybrid Immunity Test (46°C Cap)',
    scenario3HybridSub: 'Locks Solar Villa #04 (hybrid_storage) to prove outage immunity',
    relayChainTitle: 'Physical Relay State Chain',
    enterPinTitle: 'Enter 4-Digit Smart Socket PIN',
    pinIssuedHint: 'Agent 3 issued PIN',
    verifyPinBtn: 'Verify PIN & Energize Socket',
    lineVoltage: 'Line Voltage',
    chargeCurrent: 'Charge Current',
    deliveredEnergy: 'Delivered Energy',
    escrowMetered: 'Escrow Metered',
    liveTelemetryTitle: 'Live Smart Socket Telemetry (Voltage & Current)',
    deliveryProgress: 'kWh Delivery Progress',
    totalEscrowLocked: 'Total Escrow Locked',
    hostPayoutSplit: '85% Solar Host Payout',
    platformFeeSplit: '15% Volti Platform Fee',
    chargingCompletedTitle: 'Charging Completed & Escrow Settled',
    sessionRefundedTitle: 'Session Safely Halted & Refunded',
    agent3BriefTitle: 'Agent 3 Voice Confirmation',
    chaosKicker: 'Judge Chaos Simulator',
    chaosTitle: 'Autonomous Grid-Trip Recovery',
    chaosDesc:
      'Injects a sudden DISCO feeder outage. Agent 3 inspects inverter class: hybrid_storage proves immunity; grid_tied reconciles escrow and re-books the nearest hybrid host.',
    simulateOutageBtn: 'Simulate Feeder Outage / Grid Trip',
    evaluatingOutage: 'Agent 3 Evaluating Outage…',
    simulateFaultBtn: 'Simulate Host / Earthing Fault (Test Refund)',
    chaosActiveHint: 'Session is active — click red trigger to run Agent 3 chaos recovery.',
    chaosLockedHint: 'Enabled once the rider enters the 4-digit PIN and session status is active.',
    newBackupPinLabel: 'New Backup Socket PIN',

    wsCKicker: 'Workspace C · Homeowner & Campus Supply Portal',
    wsCTitle: 'Solar Homeowner & Campus Host Portal',
    nepraBaselineTag: 'NEPRA 2026 Buyback: Rs 8.13/kWh',
    hostSwitcherLabel: 'Active Solar Host Identity (Demo Switcher)',
    outletControlTitle: 'Host Outlet & Tariff Control',
    availabilityLabel: 'Dispatch Availability',
    availableStatus: 'Online · Accepting EV Riders',
    offlineStatus: 'Paused · Offline for Dispatch',
    tariffSliderLabel: 'Peer-to-Peer Solar Tariff (PKR/kWh)',
    nepraDeltaPrefix: "You're earning",
    nepraDeltaSuffix: "more than NEPRA's Rs 8.13/kWh net-billing rate",
    inverterClassLabel: 'Inverter Architecture',
    hybridBadgeText: 'Hybrid Solar + Battery Storage (Outage Immune)',
    gridTiedBadgeText: 'Grid-Tied Inverter (Feeder Dependent)',
    earthingCardTitle: 'Earthing & Breaker Safety Compliance',
    earthingVerified: 'Earthing Verified',
    earthingFailed: 'Earthing Fault / Unverified',
    earthingWarningCopy: 'Agent 3 will refuse to lock escrow here if this fails.',
    maxBreakerLabel: 'Breaker Ceiling',
    demandInsightsTitle: 'Agent-Negotiated Demand Insights',
    rsAboveNepraLabel: 'Rs Earned Above NEPRA Rate',
    breakerChecksPassedLabel: 'Breaker Safety Checks Passed',
    liveReservationsTitle: 'Incoming Host Reservations',
    noHostSessionsEmpty:
      'No escrow sessions recorded for this host yet. Lock a session in Workspace A or B to see live payouts tick here.',
    sessionStatusCol: 'Status',
    deliveredKwhCol: 'Delivered kWh',
    hostPayoutCol: 'Host Payout (85%)',
    nepraChartTitle: 'NEPRA vs. Volti P2P vs. Commercial Grid Tariff',
    nepraChartSubtitle: 'Updates instantaneously with your tariff slider',
    barNepraLabel: 'NEPRA 2026 Export',
    barVoltiLabel: 'Volti P2P Solar',
    barCommercialLabel: 'Commercial EV Grid',
    hostGainChip: 'Host Gain',
    riderSavingsChip: 'Rider Savings',
    gridMarkupChip: 'Grid Markup',
    ledgerQueryTitle: 'Natural-Language Host Ledger Query (Agent 2)',
    ledgerQuerySubtitle:
      'Ask in English, Urdu, or Roman-Urdu — routed via Agent 0 to Agent 2 query_host_ledger().',
    ledgerAskBtn: 'Query Ledger',
    ledgerAskingBtn: 'Agent 2 Querying…',
    ledgerVoltiTotal: 'Volti Earnings',
    ledgerNepraEq: 'NEPRA Equivalent',
    ledgerNetDelta: 'Extra Profit Delta',
    ledgerSessionsCounted: 'Sessions Counted',

    wsDTitle: 'Workspace D: Live Agent Mission Control',
    logsRecorded: 'logs recorded',
    collapseDrawer: 'Collapse Drawer',
    inspectPipeline: 'Inspect Pipeline',
    viewRawJson: 'View Raw JSON Payload',
    hideRawJson: 'Hide Raw JSON Payload',
    telemetryInspectorTitle: 'Telemetry Inspector & Audit Ledger',
    avgLatencyStrip: 'Avg Latency by Agent',
    lowestConfidenceLabel: 'Lowest Confidence Score',
    totalToolCallsLabel: 'Total Tool Calls',
    searchLogsPlaceholder: 'Search tool_called, agent, session_id, or JSON payload…',
    filterAllAgents: 'All Agents',
    filterAllSessions: 'All Sessions',
    filterPreSession: 'Pre-Session Dispatch',
    startDateLabel: 'From',
    endDateLabel: 'To',
    exportJudgeTrace: 'Export Judge Trace',
    exportJudgeCaption:
      'Downloads the full auditable chain for DevFest "Use of Agents" rubric verification.',
    radarTitle: 'Multan Micro-Grid Radar',
    radarSubtitle: 'Live feeder status, rider range ring & autonomous reroute vector',
    radarRiderPin: 'Rider Position',
    radarHybridLegend: 'Hybrid Storage (Safe)',
    radarGridTiedLegend: 'Grid-Tied',
    radarOutageLegend: 'Feeder Outage',
    radarRerouteArcLegend: 'Agent 3 Reroute Arc',
    radarNoRerouteYet: 'No active outage reroute arc yet',
    radarActiveReroutePrefix: 'Active Reroute:',
  },

  ur: {
    navDispatch: 'رائیڈر ڈسپیچ',
    navSocket: 'سمارٹ ساکٹ',
    navHosts: 'ہوسٹ پورٹل',
    navMissionControl: 'مشن کنٹرول',
    navDispatchShort: 'ڈسپیچ',
    navSocketShort: 'ساکٹ',
    navHostsShort: 'ہوسٹس',
    navControlShort: 'کنٹرول',
    themeObsidian: 'تاریک موڈ',
    themeSunlight: 'دھوپ ہائی کنٹراسٹ',
    themeAuto: 'آٹو تھیم',
    themeLabel: 'ڈسپلے تھیم تبدیل کریں',
    langEnglish: 'EN',
    langUrdu: 'اردو',
    langRoman: 'Roman',
    langLabel: 'زبان تبدیل کریں',

    wsAKicker: 'ورک اسپیس A · وژن اور اردو صوتی ڈسپیچ',
    wsATitle: 'رائیڈر ڈسپیچ اور وائس/وژن انٹیک',
    wsASubtitle: 'ایئر یونیورسٹی ملتان کیمپس پائلٹ · زیرو ہارڈویئر ٹیلی میٹری',
    demoPresetsLabel: 'ڈیمو پری سیٹس:',
    preset1Label: '1. معیاری سولر میچ (16% · گیٹ 1 · MEPCO-F14)',
    preset2Label: '2. شدید گرمی حفاظتی حد (46°C · ای لوڈر · گلگشت)',
    preset3Label: '3. لائیو فیڈر بندش (گرڈ ٹائیڈ · سمارٹ ساکٹ)',
    voiceBarLabel: 'اردو / رومن اردو آواز اور پیغام بار',
    ambientHeatLabel: 'ملتان درجہ حرارت',
    voiceInputPlaceholder:
      'اردو یا رومن اردو میں بولیں یا لکھیں (مثال: ایئر یونیورسٹی سے بوسن روڈ جانا ہے)',
    speakUrdu: 'اردو بولیں',
    stopMic: 'مائیک بند',
    parseVoice: 'آواز سمجھیں',
    listeningWaveform: 'سن رہا ہے (ویب آڈیو)',
    photoSectionTitle: 'ای وی ڈیش بورڈ یا بیٹری کی تصویر',
    uploadCamera: 'اپ لوڈ / کیمرہ',
    scanPhoto: 'تصویر اسکین',
    estimatedRange: 'بقیہ متوقع رینج',
    safeMaxCap: 'محفوظ کرنٹ حد',
    kwhNeeded: 'درکار بجلی (85% تک)',
    visionConfidence: 'وژن اعتماد',
    vehicleClassTitle: 'گاڑی کی قسم',
    vehicleClassDesc: 'بیٹری پیک اور گرمی کے مطابق چارجنگ کرنٹ طے کرتا ہے۔',
    pipelineStateLabel: 'پائپ لائن حالت',
    pipelineDesc: 'ایجنٹ 0 آرکیسٹریٹر ← ایجنٹ 1 وژن/اردو ← ایجنٹ 2 سولر آربٹریج۔',
    runDispatchBtn: 'خودکار ڈسپیچ چلائیں (ایجنٹ 0 ← 1 ← 2)',
    agentSelectedHost: '#1 ایجنٹ کا منتخب سولر ہوسٹ',
    selectedAltHost: 'منتخب متبادل ہوسٹ',
    hybridSafe: 'ہائبرڈ سولر + بیٹری · محفوظ',
    gridTiedRisk: 'گرڈ ٹائیڈ · فیڈر پر منحصر',
    solarRate: 'سولر ریٹ',
    riderSavings: 'رائیڈر بچت',
    detour: 'فاصلہ',
    estCharge: 'تخمینی لاگت',
    audioBriefTitle: 'صوتی ڈسپیچ بریف (ابتدائی تجویز)',
    audioTranscriptLabel: 'اسکرین پر تحریری متن',
    replayAudioBrief: 'آواز دوبارہ سنیں',
    playingAudioBrief: 'چل رہا ہے…',
    synthesizingBrief: 'آڈیو بریف تیار ہو رہا ہے…',
    hideAlternatives: 'متبادل ہوسٹس چھپائیں',
    compareAlternatives: 'متبادل ہوسٹس دیکھیں',
    altHostCol: 'متبادل ہوسٹ',
    backupTypeCol: 'بیک اپ قسم',
    rateCol: 'ریٹ',
    selectCol: 'منتخب',
    switchHostBtn: 'تبدیل کریں',
    selectedHostSummary: 'منتخب ہوسٹ',
    confirmLockEscrow: 'تصدیق اور ایسکرو لاک کریں',
    lockingEscrow: 'ایجنٹ 3 ایسکرو لاک کر رہا ہے…',

    wsBKicker: 'ورک اسپیس B · سمارٹ ساکٹ ڈیجیٹل ٹوئن',
    wsBTitle: 'سمارٹ ساکٹ ڈیجیٹل ٹوئن اور کیوس سمیلیٹر',
    escrowSplitTag: 'تقسیم: 85% ہوسٹ · 15% پلیٹ فارم',
    newSessionBtn: 'نیا سیشن',
    noSessionTitle: 'ابھی کوئی ایسکرو سیشن لاک نہیں',
    noSessionDesc:
      'ورک اسپیس A سے ایسکرو لاک کریں یا نیچے موجود منظرنامہ 3 بٹنوں سے براہ راست ٹیسٹ شروع کریں۔',
    scenario3GridBtn: 'منظرنامہ 3: گرڈ ٹائیڈ سیشن کے دوران بندش',
    scenario3GridSub: 'بوسن روڈ النور (گرڈ ٹائیڈ) لاک کر کے خودکار ری روٹ ٹیسٹ کریں',
    scenario3HybridBtn: 'ہائبرڈ تحفظ ٹیسٹ (46°C حد)',
    scenario3HybridSub: 'سولر ولا #04 (ہائبرڈ) پر بجلی بندش سے تحفظ دیکھیں',
    relayChainTitle: 'فزیکل ریلے اسٹیٹ چین',
    enterPinTitle: '4 ہندسوں کا سمارٹ ساکٹ پن درج کریں',
    pinIssuedHint: 'ایجنٹ 3 کا جاری کردہ پن',
    verifyPinBtn: 'پن تصدیق کریں اور چارجنگ شروع کریں',
    lineVoltage: 'لائن وولٹیج',
    chargeCurrent: 'چارجنگ کرنٹ',
    deliveredEnergy: 'فراہم کردہ بجلی',
    escrowMetered: 'میٹر شدہ ایسکرو',
    liveTelemetryTitle: 'لائیو سمارٹ ساکٹ ٹیلی میٹری (وولٹیج اور کرنٹ)',
    deliveryProgress: 'بجلی کی فراہمی',
    totalEscrowLocked: 'کل لاک ایسکرو',
    hostPayoutSplit: '85% سولر ہوسٹ ادائیگی',
    platformFeeSplit: '15% وولٹی فیس',
    chargingCompletedTitle: 'چارجنگ مکمل اور ایسکرو طے ہو گیا',
    sessionRefundedTitle: 'سیشن محفوظ طور پر روک کر رقم واپس کر دی گئی',
    agent3BriefTitle: 'ایجنٹ 3 صوتی تصدیق',
    chaosKicker: 'جج کیوس سمیلیٹر',
    chaosTitle: 'خودکار گرڈ بندش ریکوری',
    chaosDesc:
      'اچانک ڈسکو فیڈر بندش ٹیسٹ کریں: ہائبرڈ ہوسٹ متاثر نہیں ہوتا، جبکہ گرڈ ٹائیڈ پر ایجنٹ 3 رقم واپس کر کے فوری ہائبرڈ بیک اپ بک کرتا ہے۔',
    simulateOutageBtn: 'فیڈر بندش / گرڈ ٹرپ ٹیسٹ کریں',
    evaluatingOutage: 'ایجنٹ 3 بندش کا جائزہ لے رہا ہے…',
    simulateFaultBtn: 'ہوسٹ / ارتھنگ خرابی ٹیسٹ (ریفنڈ)',
    chaosActiveHint: 'سیشن فعال ہے — ایجنٹ 3 ریکوری چلانے کے لیے سرخ بٹن دبائیں۔',
    chaosLockedHint: '4 ہندسوں کا پن درج کر کے سیشن فعال ہونے پر کھلے گا۔',
    newBackupPinLabel: 'نیا بیک اپ ساکٹ پن',

    wsCKicker: 'ورک اسپیس C · سولر ہوم اونر اور کیمپس پورٹل',
    wsCTitle: 'سولر ہوم اونر اور کیمپس ہوسٹ پورٹل',
    nepraBaselineTag: 'نیپرا 2026 ریٹ: Rs 8.13/kWh',
    hostSwitcherLabel: 'اپنا سولر ہوسٹ منتخب کریں (ڈیمو سوئچر)',
    outletControlTitle: 'ہوسٹ آؤٹ لیٹ اور ٹیرف کنٹرول',
    availabilityLabel: 'ڈسپیچ دستیابی',
    availableStatus: 'آن لائن · رائیڈرز کے لیے دستیاب',
    offlineStatus: 'بند · عارضی طور پر معطل',
    tariffSliderLabel: 'فی یونٹ سولر ریٹ (روپے / kWh)',
    nepraDeltaPrefix: 'آپ نیپرا کے Rs 8.13/kWh ریٹ سے',
    nepraDeltaSuffix: 'زیادہ کما رہے ہیں',
    inverterClassLabel: 'انورٹر کی قسم',
    hybridBadgeText: 'ہائبرڈ سولر + بیٹری بیک اپ (لوڈشیڈنگ سے محفوظ)',
    gridTiedBadgeText: 'گرڈ ٹائیڈ انورٹر (فیڈر پر منحصر)',
    earthingCardTitle: 'ارتھنگ اور بریکر سیفٹی تصدیق',
    earthingVerified: 'ارتھنگ تصدیق شدہ',
    earthingFailed: 'ارتھنگ غیر تصدیق شدہ / خرابی',
    earthingWarningCopy: 'اگر یہ ناکام ہو تو ایجنٹ 3 یہاں ایسکرو لاک کرنے سے انکار کر دے گا۔',
    maxBreakerLabel: 'بریکر کی زیادہ سے زیادہ حد',
    demandInsightsTitle: 'ایجنٹ سے طے شدہ ڈیمانڈ اور آمدنی',
    rsAboveNepraLabel: 'نیپرا ریٹ سے زائد کمائی (روپے)',
    breakerChecksPassedLabel: 'کامیاب بریکر سیفٹی چیکس',
    liveReservationsTitle: 'آنے والی ہوسٹ بکنگز',
    noHostSessionsEmpty:
      'اس ہوسٹ کے لیے ابھی کوئی ایسکرو سیشن نہیں ہے۔ لائیو آمدنی دیکھنے کے لیے ورک اسپیس A یا B میں سیشن چلائیں۔',
    sessionStatusCol: 'حالت',
    deliveredKwhCol: 'فراہم کردہ یونٹس',
    hostPayoutCol: 'ہوسٹ ادائیگی (85%)',
    nepraChartTitle: 'نیپرا بمقابلہ وولٹی P2P بمقابلہ کمرشل گرڈ ٹیرف',
    nepraChartSubtitle: 'سلائیڈر ہلانے پر چارٹ فوراً اپڈیٹ ہوتا ہے',
    barNepraLabel: 'نیپرا 2026 ایکسپورٹ',
    barVoltiLabel: 'وولٹی P2P سولر',
    barCommercialLabel: 'کمرشل ای وی گرڈ',
    hostGainChip: 'ہوسٹ فائدہ',
    riderSavingsChip: 'رائیڈر بچت',
    gridMarkupChip: 'گرڈ اضافہ',
    ledgerQueryTitle: 'قدرتی زبان میں ہوسٹ کھاتہ سوال (ایجنٹ 2)',
    ledgerQuerySubtitle:
      'انگریزی، اردو یا رومن اردو میں پوچھیں — ایجنٹ 0 سے ایجنٹ 2 query_host_ledger() کے ذریعے جواب۔',
    ledgerAskBtn: 'کھاتہ پوچھیں',
    ledgerAskingBtn: 'ایجنٹ 2 حساب کر رہا ہے…',
    ledgerVoltiTotal: 'وولٹی کل کمائی',
    ledgerNepraEq: 'نیپرا مساوی رقم',
    ledgerNetDelta: 'اضافی منافع',
    ledgerSessionsCounted: 'شمار کردہ سیشنز',

    wsDTitle: 'ورک اسپیس D: لائیو ایجنٹ مشن کنٹرول',
    logsRecorded: 'لاگز ریکارڈ ہوئے',
    collapseDrawer: 'ڈراور بند کریں',
    inspectPipeline: 'پائپ لائن دیکھیں',
    viewRawJson: 'خام JSON پے لوڈ دیکھیں',
    hideRawJson: 'خام JSON چھپائیں',
    telemetryInspectorTitle: 'ٹیلی میٹری انسپکٹر اور آڈٹ لیجر',
    avgLatencyStrip: 'فی ایجنٹ اوسط وقت (ms)',
    lowestConfidenceLabel: 'کم ترین اعتماد اسکور',
    totalToolCallsLabel: 'کل ٹول کالز',
    searchLogsPlaceholder: 'ٹول، ایجنٹ، سیشن آئی ڈی یا JSON تلاش کریں…',
    filterAllAgents: 'تمام ایجنٹس',
    filterAllSessions: 'تمام سیشنز',
    filterPreSession: 'سیشن سے پہلے کا ڈسپیچ',
    startDateLabel: 'شروع',
    endDateLabel: 'اختتام',
    exportJudgeTrace: 'جج ٹریس ایکسپورٹ کریں',
    exportJudgeCaption:
      'DevFest "Use of Agents" جانچ کے لیے مکمل آڈٹ ایبل JSON ریکارڈ ڈاؤن لوڈ کرتا ہے۔',
    radarTitle: 'ملتان مائیکرو گرڈ ریڈار',
    radarSubtitle: 'لائیو فیڈر صورتحال، رائیڈر رینج رنگ اور خودکار ری روٹ ویکٹر',
    radarRiderPin: 'رائیڈر مقام',
    radarHybridLegend: 'ہائبرڈ اسٹوریج (محفوظ)',
    radarGridTiedLegend: 'گرڈ ٹائیڈ',
    radarOutageLegend: 'فیڈر بندش',
    radarRerouteArcLegend: 'ایجنٹ 3 ری روٹ آرک',
    radarNoRerouteYet: 'ابھی کوئی بندش ری روٹ آرک فعال نہیں',
    radarActiveReroutePrefix: 'فعال ری روٹ:',
  },

  roman: {
    navDispatch: 'Rider Dispatch',
    navSocket: 'Smart Socket',
    navHosts: 'Host Portal',
    navMissionControl: 'Mission Control',
    navDispatchShort: 'Dispatch',
    navSocketShort: 'Socket',
    navHostsShort: 'Hosts',
    navControlShort: 'Control',
    themeObsidian: 'Obsidian',
    themeSunlight: 'Dhoop Mode',
    themeAuto: 'Auto Theme',
    themeLabel: 'Display theme badlein',
    langEnglish: 'EN',
    langUrdu: 'اردو',
    langRoman: 'Roman',
    langLabel: 'Zaban badlein',

    wsAKicker: 'Workspace A · Tasveer aur Urdu Voice Intake',
    wsATitle: 'Rider Dispatch aur Voice/Vision Intake',
    wsASubtitle: 'Air University Multan Campus Pilot · Zero-Hardware Telemetry',
    demoPresetsLabel: 'Demo Presets:',
    preset1Label: '1. Standard Match (16% · Gate 1 · MEPCO-F14)',
    preset2Label: '2. Shadeed Garmi Limit (46°C · E-Loader · Gulgasht)',
    preset3Label: '3. Live Feeder Bandish (Grid-Tied · Smart Socket)',
    voiceBarLabel: 'Urdu / Roman-Urdu Voice aur Paigham Bar',
    ambientHeatLabel: 'Multan Garmi',
    voiceInputPlaceholder:
      'Urdu ya Roman-Urdu mein bolein ya likhein (maslan: Air University se Bosan Road jana hai...)',
    speakUrdu: 'Urdu Bolein',
    stopMic: 'Mic Band',
    parseVoice: 'Voice Samjhein',
    listeningWaveform: 'Sun raha hai (Web Audio)',
    photoSectionTitle: 'EV Meter ya Battery ki Tasveer',
    uploadCamera: 'Upload / Camera',
    scanPhoto: 'Photo Scan',
    estimatedRange: 'Baqi Andazan Range',
    safeMaxCap: 'Mehfooz Current Hadd',
    kwhNeeded: 'Zaroori Bijli (85% tak)',
    visionConfidence: 'Vision Yaqeen',
    vehicleClassTitle: 'Gari ki Qism',
    vehicleClassDesc: 'Battery pack aur garmi ke mutabiq current tay karta hai.',
    pipelineStateLabel: 'Pipeline Haalat',
    pipelineDesc: 'Agent 0 Orchestrator → Agent 1 Vision/Urdu → Agent 2 Solar Arbitrage.',
    runDispatchBtn: 'Khudkar Dispatch Chalayein (Agents 0 → 1 → 2)',
    agentSelectedHost: '#1 Agent ka Muntakhib Solar Host',
    selectedAltHost: 'Muntakhib Mutabadil Host',
    hybridSafe: 'Hybrid Solar+Battery · Mehfooz',
    gridTiedRisk: 'Grid-Tied · Feeder par Munhasir',
    solarRate: 'Solar Rate',
    riderSavings: 'Rider Bachat',
    detour: 'Faasla',
    estCharge: 'Andazan Kharch',
    audioBriefTitle: 'Voice Dispatch Brief (Ibtidayi Tajweez)',
    audioTranscriptLabel: 'Screen par Likha Hua Bayan',
    replayAudioBrief: 'Audio Dobara Sunein',
    playingAudioBrief: 'Chal raha hai…',
    synthesizingBrief: 'Voice brief tayyar ho raha hai…',
    hideAlternatives: 'Doosre Hosts Chupayein',
    compareAlternatives: 'Doosre Hosts Dekhein',
    altHostCol: 'Mutabadil Host',
    backupTypeCol: 'Backup Qism',
    rateCol: 'Rate',
    selectCol: 'Chunein',
    switchHostBtn: 'Badlein',
    selectedHostSummary: 'Muntakhib Host',
    confirmLockEscrow: 'Tasdeeq & Escrow Lock Karein',
    lockingEscrow: 'Agent 3 Escrow Lock kar raha hai…',

    wsBKicker: 'Workspace B · Smart Socket Digital Twin & Chaos Recovery',
    wsBTitle: 'Smart Socket Digital Twin aur Chaos Simulator',
    escrowSplitTag: 'Hissa: 85% Host · 15% Platform',
    newSessionBtn: 'Naya Session',
    noSessionTitle: 'Abhi Koi Escrow Session Lock Nahi',
    noSessionDesc:
      'Workspace A se Confirm & Lock Escrow dabayein ya neeche Scenario 3 buttons se direct test shuru karein.',
    scenario3GridBtn: 'Scenario 3: Grid-Tied Beech Session Bandish',
    scenario3GridSub: 'Bosan Rd Al-Noor (grid_tied) lock kar ke khudkar reroute test karein',
    scenario3HybridBtn: 'Hybrid Tahaffuz Test (46°C Limit)',
    scenario3HybridSub: 'Solar Villa #04 (hybrid_storage) par outage se bachat dekhein',
    relayChainTitle: 'Physical Relay State Chain',
    enterPinTitle: '4-Hindson ka Smart Socket PIN Darj Karein',
    pinIssuedHint: 'Agent 3 ka jari karda PIN',
    verifyPinBtn: 'PIN Tasdeeq Karein aur Socket Chalayein',
    lineVoltage: 'Line Voltage',
    chargeCurrent: 'Charge Current',
    deliveredEnergy: 'Di Gayi Bijli',
    escrowMetered: 'Metered Escrow',
    liveTelemetryTitle: 'Live Smart Socket Telemetry (Voltage aur Current)',
    deliveryProgress: 'kWh Delivery Raasta',
    totalEscrowLocked: 'Kul Lock Escrow',
    hostPayoutSplit: '85% Solar Host Hissa',
    platformFeeSplit: '15% Volti Platform Fee',
    chargingCompletedTitle: 'Charging Mukammal aur Escrow Clear',
    sessionRefundedTitle: 'Session Mehfooz Rok kar Raqam Wapas',
    agent3BriefTitle: 'Agent 3 Voice Tasdeeq',
    chaosKicker: 'Judge Chaos Simulator',
    chaosTitle: 'Khudkar Grid-Trip Recovery',
    chaosDesc:
      'Achanak DISCO feeder bandish test karein: hybrid_storage par koi asar nahi hota, aur grid_tied par Agent 3 foran refund aur hybrid backup book karta hai.',
    simulateOutageBtn: 'Feeder Bandish / Grid Trip Test Karein',
    evaluatingOutage: 'Agent 3 Bandish Dekh Raha Hai…',
    simulateFaultBtn: 'Host / Earthing Kharabi Test (Refund)',
    chaosActiveHint: 'Session chal raha hai — Agent 3 recovery ke liye laal button dabayein.',
    chaosLockedHint: 'Jab rider 4-hindson ka PIN darj kar ke active karega tab chalega.',
    newBackupPinLabel: 'Naya Backup Socket PIN',

    wsCKicker: 'Workspace C · Solar Homeowner aur Campus Host Portal',
    wsCTitle: 'Solar Homeowner aur Campus Host Portal',
    nepraBaselineTag: 'NEPRA 2026 Buyback: Rs 8.13/kWh',
    hostSwitcherLabel: 'Apna Solar Host Chunein (Demo Switcher)',
    outletControlTitle: 'Host Outlet aur Tariff Control',
    availabilityLabel: 'Dispatch Dastiyabi',
    availableStatus: 'Online · Riders ke liye Dastiyab',
    offlineStatus: 'Ruka Hua · Dispatch Band',
    tariffSliderLabel: 'Solar Rate per Unit (PKR/kWh)',
    nepraDeltaPrefix: 'Aap NEPRA ke Rs 8.13/kWh rate se',
    nepraDeltaSuffix: 'zyada kama rahe hain',
    inverterClassLabel: 'Inverter Qism',
    hybridBadgeText: 'Hybrid Solar + Battery Storage (Outage se Mehfooz)',
    gridTiedBadgeText: 'Grid-Tied Inverter (Feeder par Munhasir)',
    earthingCardTitle: 'Earthing aur Breaker Safety Compliance',
    earthingVerified: 'Earthing Tasdeeq Shuda',
    earthingFailed: 'Earthing Kharabi / Ghair Tasdeeq Shuda',
    earthingWarningCopy: 'Agar yeh fail hua to Agent 3 yahan escrow lock karne se inkar kar dega.',
    maxBreakerLabel: 'Breaker Hadd',
    demandInsightsTitle: 'Agent-Negotiated Demand aur Kamayi',
    rsAboveNepraLabel: 'NEPRA Rate se Zyada Kamayi (Rs)',
    breakerChecksPassedLabel: 'Breaker Safety Checks Pass Hue',
    liveReservationsTitle: 'Aane Wali Host Bookings',
    noHostSessionsEmpty:
      'Is host par abhi koi escrow session nahi hai. Live kamayi dekhne ke liye Workspace A ya B mein session chalayein.',
    sessionStatusCol: 'Haalat',
    deliveredKwhCol: 'Diye Gaye kWh',
    hostPayoutCol: 'Host Payout (85%)',
    nepraChartTitle: 'NEPRA vs. Volti P2P vs. Commercial Grid Tariff',
    nepraChartSubtitle: 'Tariff slider hilate hi graph foran badalta hai',
    barNepraLabel: 'NEPRA 2026 Export',
    barVoltiLabel: 'Volti P2P Solar',
    barCommercialLabel: 'Commercial EV Grid',
    hostGainChip: 'Host Fayda',
    riderSavingsChip: 'Rider Bachat',
    gridMarkupChip: 'Grid Izafa',
    ledgerQueryTitle: 'Aam Zaban mein Host Khata Sawal (Agent 2)',
    ledgerQuerySubtitle:
      'English, Urdu ya Roman-Urdu mein poochein — Agent 0 se Agent 2 query_host_ledger() ke zariye jawab.',
    ledgerAskBtn: 'Khata Poochein',
    ledgerAskingBtn: 'Agent 2 Hisab Kar Raha Hai…',
    ledgerVoltiTotal: 'Volti Kamayi',
    ledgerNepraEq: 'NEPRA Barabar Raqam',
    ledgerNetDelta: 'Izafi Munafa Delta',
    ledgerSessionsCounted: 'Gine Gaye Sessions',

    wsDTitle: 'Workspace D: Live Agent Mission Control',
    logsRecorded: 'logs darj',
    collapseDrawer: 'Drawer Band Karein',
    inspectPipeline: 'Pipeline Dekhein',
    viewRawJson: 'Raw JSON Payload Dekhein',
    hideRawJson: 'Raw JSON Chupayein',
    telemetryInspectorTitle: 'Telemetry Inspector aur Audit Khata',
    avgLatencyStrip: 'Har Agent ka Ausat Waqt',
    lowestConfidenceLabel: 'Sabse Kam Confidence',
    totalToolCallsLabel: 'Kul Tool Calls',
    searchLogsPlaceholder: 'tool_called, agent, session_id ya JSON talaash karein…',
    filterAllAgents: 'Tamam Agents',
    filterAllSessions: 'Tamam Sessions',
    filterPreSession: 'Pre-Session Dispatch',
    startDateLabel: 'Shuru',
    endDateLabel: 'Aakhir',
    exportJudgeTrace: 'Judge Trace Export Karein',
    exportJudgeCaption:
      'DevFest "Use of Agents" rubric verification ke liye mukammal auditable JSON chain download karta hai.',
    radarTitle: 'Multan Micro-Grid Radar',
    radarSubtitle: 'Live feeder haalat, rider range ring aur khudkar reroute vector',
    radarRiderPin: 'Rider Jagah',
    radarHybridLegend: 'Hybrid Storage (Mehfooz)',
    radarGridTiedLegend: 'Grid-Tied',
    radarOutageLegend: 'Feeder Bandish',
    radarRerouteArcLegend: 'Agent 3 Reroute Arc',
    radarNoRerouteYet: 'Abhi koi outage reroute arc active nahi',
    radarActiveReroutePrefix: 'Active Reroute:',
  },
};
