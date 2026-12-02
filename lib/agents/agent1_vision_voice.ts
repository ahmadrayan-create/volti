import { Type, type FunctionDeclaration } from '@google/genai';
import { AGENT_MODEL } from '../config/models.js';
import type { Agent1Input, Agent1Output, AgentDefinition } from './types.js';

export const parseDashboardVisionDeclaration: FunctionDeclaration = {
  name: 'parse_dashboard_vision',
  description:
    'Inspects a base64 image of a Pakistani EV two/three-wheeler dashboard or battery pack to extract SoC %, battery chemistry, connector type, swelling flag, heat risk, and confidence.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      image: {
        type: Type.STRING,
        description: 'Base64-encoded photo of the EV instrument cluster or battery pack.',
      },
    },
    required: ['image'],
  },
};

export const transcribeUrduIntentDeclaration: FunctionDeclaration = {
  name: 'transcribe_urdu_intent',
  description:
    'Parses Urdu, Roman-Urdu, or English rider voice audio/text to extract origin zone, destination zone, urgency phrase, and detected language.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      audio_or_text: {
        type: Type.STRING,
        description: 'Raw Urdu/Roman-Urdu transcript or base64 audio payload.',
      },
    },
    required: ['audio_or_text'],
  },
};

export const estimateRemainingRangeDeclaration: FunctionDeclaration = {
  name: 'estimate_remaining_range',
  description:
    'Calculates estimated remaining riding range (km) and thermal-safe maximum charging amperage for the EV model and battery chemistry.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      soc_pct: {
        type: Type.NUMBER,
        description: 'Detected battery State of Charge percentage (0-100).',
      },
      battery_chemistry: {
        type: Type.STRING,
        enum: ['lithium_ion', 'lead_acid'],
        description: 'Battery pack chemistry.',
      },
      vehicle_model: {
        type: Type.STRING,
        description: 'EV model name (e.g., Evee C1, Yadea T5, Jolta JE-70, Metro E8S, Vlektra).',
      },
    },
    required: ['soc_pct', 'battery_chemistry', 'vehicle_model'],
  },
};

export const AGENT_1_SYSTEM_PROMPT = `You are Volti's perception agent. You read a photo of a Pakistani e-bike/e-rickshaw/loader instrument cluster or battery pack (brands include Evee, Yadea, Jolta, Metro, Vlektra) and a rider's Urdu or Roman-Urdu voice/text, and output a precise structured triage profile. Never guess silently — if the image is ambiguous, lower your confidence score rather than inventing a reading. Flag any sign of battery swelling or visible heat distress as a safety warning regardless of stated SoC.`;

export const AGENT_1_OUTPUT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detected_soc_pct: { type: Type.NUMBER },
    battery_chemistry: { type: Type.STRING, enum: ['lithium_ion', 'lead_acid'] },
    urgency_level: { type: Type.STRING, enum: ['critical', 'standard', 'scheduled'] },
    origin_zone: { type: Type.STRING },
    destination_zone: { type: Type.STRING },
    raw_urdu_transcript: { type: Type.STRING },
    vision_notes: { type: Type.STRING },
  },
  required: [
    'detected_soc_pct',
    'battery_chemistry',
    'urgency_level',
    'origin_zone',
    'destination_zone',
    'raw_urdu_transcript',
    'vision_notes',
  ],
};

export const agent1VisionVoice: AgentDefinition<Agent1Input, Agent1Output> = {
  name: 'agent_1_vision_voice',
  displayName: 'Vision & Urdu Voice Triage Agent',
  layer: 'Perception Layer',
  model: AGENT_MODEL,
  systemPrompt: AGENT_1_SYSTEM_PROMPT,
  tools: [
    {
      name: 'parse_dashboard_vision',
      description: parseDashboardVisionDeclaration.description ?? '',
      declaration: parseDashboardVisionDeclaration,
    },
    {
      name: 'transcribe_urdu_intent',
      description: transcribeUrduIntentDeclaration.description ?? '',
      declaration: transcribeUrduIntentDeclaration,
    },
    {
      name: 'estimate_remaining_range',
      description: estimateRemainingRangeDeclaration.description ?? '',
      declaration: estimateRemainingRangeDeclaration,
    },
  ],
  outputSchemaDescription:
    '{ detected_soc_pct, battery_chemistry, urgency_level, origin_zone, destination_zone, raw_urdu_transcript, vision_notes }',
};
