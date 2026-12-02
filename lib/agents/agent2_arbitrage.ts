import { Type, type FunctionDeclaration } from '@google/genai';
import { NEPRA_NET_BILLING_PKR } from '../config.js';
import { AGENT_MODEL } from '../config/models.js';
import type { Agent2Input, Agent2Output, AgentDefinition } from './types.js';

export const queryNearbySolarHostsDeclaration: FunctionDeclaration = {
  name: 'query_nearby_solar_hosts',
  description:
    'Queries available solar_hosts matching the rider zone and vehicle connector compatibility.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      zone: {
        type: Type.STRING,
        description: 'Rider origin zone or area (e.g., Gate 1, Gate 2, Bosan Road, Gulgasht).',
      },
      vehicle_connector_type: {
        type: Type.STRING,
        enum: ['3pin_15a', 'type2'],
        description: 'Physical plug standard required by the EV.',
      },
    },
    required: ['zone', 'vehicle_connector_type'],
  },
};

export const checkDiscoFeederScheduleDeclaration: FunctionDeclaration = {
  name: 'check_disco_feeder_schedule',
  description:
    'Reads live DISCO feeder status (MEPCO/LESCO/IESCO), upcoming load-shedding window, and ambient temperature in Celsius.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      feeder_code: {
        type: Type.STRING,
        description: 'DISCO feeder code (e.g., MEPCO-F14, MEPCO-F08, LESCO-F22, IESCO-F05).',
      },
    },
    required: ['feeder_code'],
  },
};

export const calculateNetArbitrageScoreDeclaration: FunctionDeclaration = {
  name: 'calculate_net_arbitrage_score',
  description:
    `Computes net arbitrage score combining solar surplus availability, zero-outage immunity, rider savings vs commercial grid tariffs, and host gain vs NEPRA Rs ${NEPRA_NET_BILLING_PKR}/kWh buyback.`,
  parameters: {
    type: Type.OBJECT,
    properties: {
      host: {
        type: Type.OBJECT,
        description: 'Candidate solar_hosts record.',
        properties: {
          id: { type: Type.STRING },
          inverter_type: { type: Type.STRING, enum: ['hybrid_storage', 'grid_tied'] },
          price_per_kwh_pkr: { type: Type.NUMBER },
          solar_surplus_kw: { type: Type.NUMBER },
          feeder_code: { type: Type.STRING },
        },
        required: ['id', 'inverter_type', 'price_per_kwh_pkr'],
      },
      rider_profile: {
        type: Type.OBJECT,
        description: 'Structured triage profile produced by Agent 1.',
        properties: {
          detected_soc_pct: { type: Type.NUMBER },
          urgency_level: { type: Type.STRING, enum: ['critical', 'standard', 'scheduled'] },
          origin_zone: { type: Type.STRING },
        },
        required: ['detected_soc_pct', 'urgency_level'],
      },
    },
    required: ['host', 'rider_profile'],
  },
};

export const queryHostLedgerDeclaration: FunctionDeclaration = {
  name: 'query_host_ledger',
  description:
    `Answers natural-language earnings and settlement questions for a specific solar host in English, Urdu, or Roman-Urdu by computing real totals from escrow_sessions against NEPRA Rs ${NEPRA_NET_BILLING_PKR}/kWh buyback.`,
  parameters: {
    type: Type.OBJECT,
    properties: {
      host_id: {
        type: Type.STRING,
        description: 'UUID of the solar_hosts record being queried.',
      },
      natural_language_question: {
        type: Type.STRING,
        description: 'Question from the solar host in English, Urdu, or Roman-Urdu.',
      },
    },
    required: ['host_id', 'natural_language_question'],
  },
};

export const AGENT_2_SYSTEM_PROMPT = `You are Volti's arbitrage planner. Given a rider's triage profile, rank candidate solar_hosts. ALWAYS exclude a grid_tied host whose feeder has an outage window starting within the next 90 minutes — a host with zero-outage guarantee (hybrid_storage) beats a cheaper grid_tied host whenever an outage is imminent. Explain your ranking in one sentence a non-technical rider can understand.`;

export const AGENT_2_OUTPUT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    ranked_hosts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          host_id: { type: Type.STRING },
          score: { type: Type.NUMBER },
          reason: { type: Type.STRING },
        },
        required: ['host_id', 'score', 'reason'],
      },
    },
    selected_host_id: { type: Type.STRING },
  },
  required: ['ranked_hosts', 'selected_host_id'],
};

export const agent2Arbitrage: AgentDefinition<Agent2Input, Agent2Output> = {
  name: 'agent_2_arbitrage',
  displayName: 'Grid, Solar & Tariff Arbitrage Planner',
  layer: 'Reasoning Layer',
  model: AGENT_MODEL,
  systemPrompt: AGENT_2_SYSTEM_PROMPT,
  tools: [
    {
      name: 'query_nearby_solar_hosts',
      description: queryNearbySolarHostsDeclaration.description ?? '',
      declaration: queryNearbySolarHostsDeclaration,
    },
    {
      name: 'check_disco_feeder_schedule',
      description: checkDiscoFeederScheduleDeclaration.description ?? '',
      declaration: checkDiscoFeederScheduleDeclaration,
    },
    {
      name: 'calculate_net_arbitrage_score',
      description: calculateNetArbitrageScoreDeclaration.description ?? '',
      declaration: calculateNetArbitrageScoreDeclaration,
    },
    {
      name: 'query_host_ledger',
      description: queryHostLedgerDeclaration.description ?? '',
      declaration: queryHostLedgerDeclaration,
    },
  ],
  outputSchemaDescription:
    '{ ranked_hosts: [{ host_id, score, reason }], selected_host_id }',
};
