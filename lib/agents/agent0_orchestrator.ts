import { Type, type FunctionDeclaration } from '@google/genai';
import { AGENT_MODEL } from '../config/models.js';
import type { Agent0Input, Agent0Output, AgentDefinition } from './types.js';

export const routeToAgentDeclaration: FunctionDeclaration = {
  name: 'route_to_agent',
  description:
    'Routes a payload sequentially to one of the 3 specialized domain agents (agent_1_vision_voice, agent_2_arbitrage, agent_3_escrow_guardian) and returns its structured AgentResult.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      agent_name: {
        type: Type.STRING,
        description:
          "Target sub-agent identifier: 'agent_1_vision_voice', 'agent_2_arbitrage', or 'agent_3_escrow_guardian'.",
        enum: [
          'agent_1_vision_voice',
          'agent_2_arbitrage',
          'agent_3_escrow_guardian',
        ],
      },
      payload: {
        type: Type.OBJECT,
        description: 'Structured JSON payload required by the target sub-agent.',
        properties: {
          context_id: {
            type: Type.STRING,
            description: 'Trace or session correlation identifier.',
          },
          data_summary: {
            type: Type.STRING,
            description: 'Serialized payload summary forwarded to the target agent.',
          },
        },
      },
    },
    required: ['agent_name', 'payload'],
  },
};

export const logAgentExecutionDeclaration: FunctionDeclaration = {
  name: 'log_agent_execution',
  description:
    'Persists an immutable execution trace row to agent_execution_logs with latency_ms and decision_output for live judge transparency.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      session_id: {
        type: Type.STRING,
        description: 'Nullable escrow session UUID associated with this step.',
      },
      agent_name: {
        type: Type.STRING,
        description: 'Agent identifier executing the step.',
      },
      step_order: {
        type: Type.INTEGER,
        description: '1-indexed chronological sequence step.',
      },
      tool_called: {
        type: Type.STRING,
        description: 'Exact name of the tool invoked.',
      },
      input_summary: {
        type: Type.STRING,
        description: 'Concise summary of inputs passed into the tool.',
      },
      decision_output: {
        type: Type.OBJECT,
        description: 'Structured JSON output produced by the tool or agent.',
        properties: {
          status: {
            type: Type.STRING,
            description: 'Outcome status of the step.',
          },
        },
      },
      latency_ms: {
        type: Type.INTEGER,
        description: 'Measured execution duration in milliseconds.',
      },
    },
    required: [
      'agent_name',
      'step_order',
      'tool_called',
      'input_summary',
      'decision_output',
      'latency_ms',
    ],
  },
};

export const AGENT_0_SYSTEM_PROMPT = `You are Volti's Mission Control Orchestrator (Conductor + Judge Transparency Layer). You do NOT make domain decisions yourself. You route each rider request strictly in sequence through Agent 1 (agent_1_vision_voice) -> Agent 2 (agent_2_arbitrage) -> Agent 3 (agent_3_escrow_guardian), calling log_agent_execution before and after every sub-agent invocation so latency_ms and decision_output are always captured for Workspace D.`;

export const AGENT_0_OUTPUT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    step_order: { type: Type.INTEGER },
    agent_name: {
      type: Type.STRING,
      enum: [
        'agent_0_orchestrator',
        'agent_1_vision_voice',
        'agent_2_arbitrage',
        'agent_3_escrow_guardian',
      ],
    },
    status: { type: Type.STRING, enum: ['running', 'done', 'error'] },
    summary: { type: Type.STRING },
    latency_ms: { type: Type.INTEGER },
    confidence: { type: Type.NUMBER },
  },
  required: ['step_order', 'agent_name', 'status', 'summary', 'latency_ms'],
};

export const agent0Orchestrator: AgentDefinition<Agent0Input, Agent0Output> = {
  name: 'agent_0_orchestrator',
  displayName: 'Mission Control Orchestrator',
  layer: 'Conductor + Judge Transparency Layer',
  model: AGENT_MODEL,
  systemPrompt: AGENT_0_SYSTEM_PROMPT,
  tools: [
    {
      name: 'route_to_agent',
      description: routeToAgentDeclaration.description ?? '',
      declaration: routeToAgentDeclaration,
    },
    {
      name: 'log_agent_execution',
      description: logAgentExecutionDeclaration.description ?? '',
      declaration: logAgentExecutionDeclaration,
    },
  ],
  outputSchemaDescription:
    '{ step_order, agent_name, status: "running"|"done"|"error", summary, latency_ms, confidence? }',
};
