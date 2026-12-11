/**
 * The intake request (specs §6.10): the prompt word for word, today's Dhaka date, the redacted text and nothing else.
 * The prompt is compared with `docs/specs.md` itself, so the two cannot drift apart.
 */
import { describe, expect, it } from 'vitest';

import specs from '../../docs/specs.md?raw';
import {
  ASSISTANT_SCHEMA,
  ASSISTANT_SYSTEM_PROMPT,
  assistantPayload,
  INTAKE_SCHEMA,
  INTAKE_SYSTEM_PROMPT,
  intakePayload,
  SUMMARY_SCHEMA,
  SUMMARY_SYSTEM_PROMPT,
  summaryPayload,
} from './prompts';

describe('intake prompt', () => {
  it('is the specs prompt, word for word', () => {
    const line = specs.split('\n').find((l) => l.startsWith('> System: "You extract blood-request details'));
    expect(line).toBe(`> System: "${INTAKE_SYSTEM_PROMPT}"`);
  });

  it('the payload: the prompt with the date, the text as given, temperature 0, JSON by the schema', () => {
    const payload = intakePayload('[name] B+ lagbe, call [phone]', '2026-11-29');
    expect(payload).toEqual({
      systemInstruction: INTAKE_SYSTEM_PROMPT.replace('{{today}}', '2026-11-29'),
      contents: '[name] B+ lagbe, call [phone]',
      config: { temperature: 0, responseMimeType: 'application/json', responseJsonSchema: INTAKE_SCHEMA },
    });
    expect(payload.systemInstruction).toMatch(/Today's date in Asia\/Dhaka is 2026-11-29\.$/);
  });

  it('the schema asks for every specs field and nothing more', () => {
    expect(Object.keys(INTAKE_SCHEMA.properties)).toEqual([...INTAKE_SCHEMA.required]);
    expect(INTAKE_SCHEMA.required).toEqual([
      'bloodGroup',
      'component',
      'isDengue',
      'units',
      'hospitalName',
      'area',
      'neededBy',
    ]);
    expect(Object.keys(INTAKE_SCHEMA.properties.neededBy.properties)).toEqual([
      ...INTAKE_SCHEMA.properties.neededBy.required,
    ]);
  });
});

describe('weekly summary prompt (Q-092)', () => {
  it('is the specs prompt, word for word; the payload holds the numbers alone', () => {
    const line = specs.split('\n').find((l) => l.startsWith('> System: "You write a short weekly report'));
    expect(line).toBe(`> System: "${SUMMARY_SYSTEM_PROMPT}"`);
    expect(summaryPayload('Requests posted: 3 (1)')).toEqual({
      systemInstruction: SUMMARY_SYSTEM_PROMPT,
      contents: 'Requests posted: 3 (1)',
      config: { temperature: 0, responseMimeType: 'application/json', responseJsonSchema: SUMMARY_SCHEMA },
    });
    expect(SUMMARY_SCHEMA.required).toEqual(['en', 'bn']);
  });
});

describe('assistant prompt (Q-101)', () => {
  it('is the specs prompt, word for word; the payload holds the FAQ and the redacted question', () => {
    const line = specs.split('\n').find((l) => l.startsWith('> System: "You choose which entry of a blood-donor FAQ'));
    expect(line).toBe(`> System: "${ASSISTANT_SYSTEM_PROMPT}"`);
    expect(assistantPayload('1. Who?\nAdults.', 'may [name] donate?')).toEqual({
      systemInstruction: ASSISTANT_SYSTEM_PROMPT,
      contents: 'FAQ entries:\n\n1. Who?\nAdults.\n\nQuestion:\nmay [name] donate?',
      config: { temperature: 0, responseMimeType: 'application/json', responseJsonSchema: ASSISTANT_SCHEMA },
    });
    expect(ASSISTANT_SCHEMA.required).toEqual(['mode', 'entry']);
    // It chooses an entry; there is no field for words of its own.
    expect(Object.keys(ASSISTANT_SCHEMA.properties)).toEqual(['mode', 'entry']);
  });
});
