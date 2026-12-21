/**
 * Checks docs/walkthrough-script.md (DEP-07) against the app: every button or text it quotes exists, and the sentences a
 * judge says leave exactly one field to AI — a script with an old button name would fail in front of the judges.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { parseIntake } from '../../convex/rules/intakeParser';
import { PRACTICE_HOSPITAL } from '../../convex/rules/practice';

const read = (...path: string[]) => readFileSync(join(process.cwd(), ...path), 'utf8');
const script = read('docs', 'walkthrough-script.md');
const labels = new Set(
  ['en.json', 'en.admin.json'].flatMap((file) => Object.values(JSON.parse(read('src', 'i18n', file)) as object)),
);

describe('docs/walkthrough-script.md', () => {
  it('quotes only buttons and texts the app has', () => {
    const quoted = [...script.matchAll(/\*\*"([^"]+)"\*\*/g)]
      .map((m) => m[1]!)
      .filter((text) => text !== 'bold quotes');
    expect(quoted.length).toBeGreaterThan(20);
    expect(quoted.filter((text) => !labels.has(text))).toEqual([]);
  });

  it('the app reads the group and the hospital from the sentences itself, and only the time is left for AI', () => {
    const refData = { hospitals: [{ _id: 'practice', ...PRACTICE_HOSPITAL }], districts: [], upazilas: [] };
    const sentences = [...script.matchAll(/^> \*\*(?:বাংলা|English):\*\* (.+)$/gm)].map((m) => m[1]!);
    expect(sentences).toHaveLength(2);
    for (const sentence of sentences) {
      const { fields, missing } = parseIntake(sentence, refData, Date.UTC(2026, 11, 12, 5));
      expect(missing, sentence).toEqual(['neededBy']);
      expect(fields).toMatchObject({ bloodGroup: 'B+', hospitalId: 'practice' });
    }
  });

  it('contains no phone number and no PIN', () => {
    expect(script).not.toMatch(/(\+?88)?01[3-9][\d\s-]{8,}/);
    expect(script).not.toMatch(/\b\d{6}\b/);
  });
});
