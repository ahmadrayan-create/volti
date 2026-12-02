import type { AgentDescriptor } from './types.js';

export const AGENT_DISPLAY_ORDER: AgentDescriptor[] = [
  {
    name: 'agent_0_orchestrator',
    stepOrder: 0,
    title: 'Agent 0 · Dispatch Orchestrator',
    role: 'Coordinates triage, arbitrage, and escrow state machine',
    tools: ['route_to_agent()', 'log_agent_execution()'],
  },
  {
    name: 'agent_1_vision_voice',
    stepOrder: 1,
    title: 'Agent 1 · Vision & Urdu Intake',
    role: 'Reads EV dashboard SoC, safety anomalies, and Urdu voice intent',
    tools: [
      'parse_dashboard_vision()',
      'transcribe_urdu_intent()',
      'estimate_remaining_range()',
    ],
  },
  {
    name: 'agent_2_arbitrage',
    stepOrder: 2,
    title: 'Agent 2 · Grid Arbitrage & Ledger',
    role: 'Filters DISCO feeder outages, scores net arbitrage, answers host ledger queries',
    tools: [
      'query_nearby_solar_hosts()',
      'check_disco_feeder_schedule()',
      'calculate_net_arbitrage_score()',
      'query_host_ledger()',
    ],
  },
  {
    name: 'agent_3_escrow_guardian',
    stepOrder: 3,
    title: 'Agent 3 · Escrow & Reroute Guardian',
    role: 'Locks smart-socket escrow, issues 4-digit PIN, triggers autonomous outage recovery',
    tools: [
      'lock_escrow_session()',
      'issue_smart_socket_pin()',
      'trigger_autonomous_reroute()',
      'generate_urdu_voice_brief()',
    ],
  },
];
