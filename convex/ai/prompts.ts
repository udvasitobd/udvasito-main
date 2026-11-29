/**
 * The AI prompt texts and output schemas (specs §6.10), and the exact request each AI call sends. Pure — no SDK
 * import — so tests can check every byte that would leave the server. Only redacted text goes in (PRD §6.2).
 */

/** specs §6.10 "AI prompt — intake", word for word. */
export const INTAKE_SYSTEM_PROMPT =
  "You extract blood-request details from a short message written in English, Bangla, or Banglish (Bangla written in Latin letters). Return only JSON that matches the schema. Use null when a value is not clearly stated — never guess. Do not output names, phone numbers, or medical details. Today's date in Asia/Dhaka is {{today}}.";

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: 'null' }] });

/** specs §6.10 intake schema, as JSON Schema (Gemini `responseJsonSchema`). */
export const INTAKE_SCHEMA = {
  type: 'object',
  properties: {
    bloodGroup: nullable({ type: 'string', enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'any'] }),
    component: nullable({ type: 'string', enum: ['whole_blood', 'platelets'] }),
    isDengue: nullable({ type: 'boolean' }),
    units: nullable({ type: 'integer', minimum: 1, maximum: 10 }),
    hospitalName: nullable({ type: 'string' }),
    area: nullable({ type: 'string' }),
    neededBy: {
      type: 'object',
      properties: {
        kind: nullable({ type: 'string', enum: ['now', 'today', 'tomorrow', 'datetime'] }),
        isoDateTime: nullable({ type: 'string' }),
      },
      required: ['kind', 'isoDateTime'],
    },
  },
  required: ['bloodGroup', 'component', 'isDengue', 'units', 'hospitalName', 'area', 'neededBy'],
} as const;

export type AiPayload = {
  systemInstruction: string;
  contents: string;
  config: { temperature: 0; responseMimeType: 'application/json'; responseJsonSchema: unknown };
};

/** The intake request: the prompt with today's Dhaka date ("YYYY-MM-DD") and the redacted message, nothing else. */
export function intakePayload(redactedText: string, today: string): AiPayload {
  return {
    systemInstruction: INTAKE_SYSTEM_PROMPT.replace('{{today}}', today),
    contents: redactedText,
    config: { temperature: 0, responseMimeType: 'application/json', responseJsonSchema: INTAKE_SCHEMA },
  };
}
