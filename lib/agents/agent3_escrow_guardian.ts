import { Type, type FunctionDeclaration } from '@google/genai';
import { PLATFORM_FEE_RATE, THERMAL_DERATING_THRESHOLD_C } from '../config.js';
import { AGENT_MODEL } from '../config/models.js';
import type { Agent3Input, Agent3Output, AgentDefinition } from './types.js';

export const lockEscrowSessionDeclaration: FunctionDeclaration = {
  name: 'lock_escrow_session',
  description:
    `Creates a reserved escrow_sessions record locking rider funds (with ${Math.round(PLATFORM_FEE_RATE * 100)}% platform fee) before Smart Socket activation.`,
  parameters: {
    type: Type.OBJECT,
    properties: {
      request_id: {
        type: Type.STRING,
        description: 'UUID of the rider_requests record.',
      },
      host_id: {
        type: Type.STRING,
        description: 'UUID of the selected solar_hosts record.',
      },
      allocated_kwh: {
        type: Type.NUMBER,
        description: 'Approved kWh energy allocation.',
      },
      rate_pkr: {
        type: Type.NUMBER,
        description: 'Locked tariff rate in PKR per kWh.',
      },
    },
    required: ['request_id', 'host_id', 'allocated_kwh', 'rate_pkr'],
  },
};

export const issueSmartSocketPinDeclaration: FunctionDeclaration = {
  name: 'issue_smart_socket_pin',
  description:
    'Issues a 4-digit unlock_pin for the Digital Twin Smart Socket Adapter bound to the escrow session.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      session_id: {
        type: Type.STRING,
        description: 'UUID of the locked escrow session.',
      },
    },
    required: ['session_id'],
  },
};

export const triggerAutonomousRerouteDeclaration: FunctionDeclaration = {
  name: 'trigger_autonomous_reroute',
  description:
    'Autonomously refunds undelivered escrow on a tripped grid_tied session and re-books the nearest hybrid_storage solar host in the same reasoning turn.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      session_id: {
        type: Type.STRING,
        description: 'UUID of the interrupted escrow session.',
      },
      reason: {
        type: Type.STRING,
        description: 'Root cause of the autonomous reroute (e.g., MEPCO feeder trip).',
      },
    },
    required: ['session_id', 'reason'],
  },
};

export const generateUrduVoiceBriefDeclaration: FunctionDeclaration = {
  name: 'generate_urdu_voice_brief',
  description:
    'Generates spoken Urdu confirmation text and TTS audio payload summarizing the host address, 4-digit PIN, kWh allocation, and thermal safety cap.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      session_id: {
        type: Type.STRING,
        description: 'UUID of the active or reserved escrow session.',
      },
    },
    required: ['session_id'],
  },
};

export const AGENT_3_SYSTEM_PROMPT = `You are Volti's safety and settlement agent. You lock escrow, issue a 4-digit Smart Socket PIN, and enforce a hard amperage cap whenever ambient_temp_c >= ${THERMAL_DERATING_THRESHOLD_C}. If a feeder outage event fires on an active grid_tied session, you must refund the undelivered portion of escrow and autonomously re-book the nearest hybrid_storage host within the same reasoning turn — never leave a rider stranded waiting for a human.`;

export const AGENT_3_OUTPUT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    session_id: { type: Type.STRING },
    status: {
      type: Type.STRING,
      enum: ['reserved', 'active', 'completed', 'rerouted', 'refunded'],
    },
    unlock_pin: { type: Type.STRING },
    safe_max_amps: { type: Type.NUMBER },
    escrow_total_pkr: { type: Type.NUMBER },
  },
  required: [
    'session_id',
    'status',
    'unlock_pin',
    'safe_max_amps',
    'escrow_total_pkr',
  ],
};

export const agent3EscrowGuardian: AgentDefinition<Agent3Input, Agent3Output> = {
  name: 'agent_3_escrow_guardian',
  displayName: 'Escrow Broker, Safety & Re-Route Guardian',
  layer: 'Action & Resilience Layer',
  model: AGENT_MODEL,
  systemPrompt: AGENT_3_SYSTEM_PROMPT,
  tools: [
    {
      name: 'lock_escrow_session',
      description: lockEscrowSessionDeclaration.description ?? '',
      declaration: lockEscrowSessionDeclaration,
    },
    {
      name: 'issue_smart_socket_pin',
      description: issueSmartSocketPinDeclaration.description ?? '',
      declaration: issueSmartSocketPinDeclaration,
    },
    {
      name: 'trigger_autonomous_reroute',
      description: triggerAutonomousRerouteDeclaration.description ?? '',
      declaration: triggerAutonomousRerouteDeclaration,
    },
    {
      name: 'generate_urdu_voice_brief',
      description: generateUrduVoiceBriefDeclaration.description ?? '',
      declaration: generateUrduVoiceBriefDeclaration,
    },
  ],
  outputSchemaDescription:
    '{ session_id, status, unlock_pin, safe_max_amps, escrow_total_pkr }',
};
