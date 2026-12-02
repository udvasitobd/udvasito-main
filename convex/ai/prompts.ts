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

/** specs §6.10 "AI prompt — weekly summary" (Q-092), word for word. */
export const SUMMARY_SYSTEM_PROMPT =
  'You write a short weekly report for the team of a blood-donor platform. You get only aggregated numbers for one week, with the week before in brackets. Write two or three short paragraphs in plain language: what went well, what got worse, and one thing to look at next week. Use only the numbers given — never invent numbers, causes, people or places. Return only JSON with the same report in English ("en") and in Bangla ("bn").';

/** specs §6.10 weekly summary schema. */
export const SUMMARY_SCHEMA = {
  type: 'object',
  properties: { en: { type: 'string' }, bn: { type: 'string' } },
  required: ['en', 'bn'],
} as const;

/** The weekly summary request: the prompt and the redacted numbers (`rules/weekly.summaryInput`), nothing else. */
export function summaryPayload(redactedNumbers: string): AiPayload {
  return {
    systemInstruction: SUMMARY_SYSTEM_PROMPT,
    contents: redactedNumbers,
    config: { temperature: 0, responseMimeType: 'application/json', responseJsonSchema: SUMMARY_SCHEMA },
  };
}
