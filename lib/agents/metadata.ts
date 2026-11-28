import type { AgentName } from './types';

export interface AgentDisplayMeta {
  name: AgentName;
  displayName: string;
  layer: string;
  tools: string[];
}

export const AGENT_DISPLAY_ORDER: AgentDisplayMeta[] = [
  {
    name: 'agent_0_orchestrator',
    displayName: 'Mission Control Orchestrator',
    layer: 'Conductor + Judge Transparency Layer',
    tools: ['route_to_agent', 'log_agent_execution'],
  },
  {
    name: 'agent_1_vision_voice',
    displayName: 'Vision & Urdu Voice Triage Agent',
    layer: 'Perception Layer',
    tools: [
      'parse_dashboard_vision',
      'transcribe_urdu_intent',
      'estimate_remaining_range',
    ],
  },
  {
    name: 'agent_2_arbitrage',
    displayName: 'Grid, Solar & Tariff Arbitrage Planner',
    layer: 'Reasoning Layer',
    tools: [
      'query_nearby_solar_hosts',
      'check_disco_feeder_schedule',
      'calculate_net_arbitrage_score',
      'query_host_ledger',
    ],
  },
  {
    name: 'agent_3_escrow_guardian',
    displayName: 'Escrow Broker, Safety & Re-Route Guardian',
    layer: 'Action & Resilience Layer',
    tools: [
      'lock_escrow_session',
      'issue_smart_socket_pin',
      'trigger_autonomous_reroute',
      'generate_urdu_voice_brief',
    ],
  },
];
