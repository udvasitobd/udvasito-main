/**
 * The intake evaluation's checks and scoring. The messages here are invented for the tests (Q-052 #7) and are never
 * the official score: that comes only from member 3's real, anonymised set (DEP-09).
 */
import { describe, expect, it } from 'vitest';

import { evalFound } from '../../convex/rules/intakeEval';
import { parseIntake, type IntakeRefData } from '../../convex/rules/intakeParser';
import {
  EVAL_NOW,
  fieldRight,
  formValues,
  neededByLabel,
  parseFixture,
  renderReport,
  scoreRuns,
  share,
  type EvalCase,
  type EvalValues,
} from './intake-eval';

const EXPECTED: EvalValues = {
  bloodGroup: 'B+',
  component: 'whole_blood',
  units: 2,
  hospital: 'Test Medical College Hospital',
  neededBy: 'tomorrow_morning',
  isDengue: false,
};

const line = (more: Record<string, unknown> = {}) =>
  JSON.stringify({ id: 'bn-01', lang: 'bn', text: 'invented message', expected: EXPECTED, ...more });

describe('parseFixture', () => {
  it('reads one case per line, skips blank lines, defaults the source to text', () => {
    const { cases, errors } = parseFixture(`${line()}\r\n\n${line({ id: 'post-01', lang: 'en', source: 'paste' })}\n`);
    expect(errors).toEqual([]);
    expect(cases).toEqual([
      { id: 'bn-01', lang: 'bn', source: 'text', text: 'invented message', expected: EXPECTED },
      { id: 'post-01', lang: 'en', source: 'paste', text: 'invented message', expected: EXPECTED },
    ]);
  });

  it('names the line and the field of every problem, never the message', () => {
    const secret = 'Rahim 01712345678';
    const { cases, errors } = parseFixture(
      [
        line(),
        line(),
        'not json',
        '[1]',
        line({ id: 'x-1', lang: 'hi', text: secret }),
        line({ id: 'x-2', expected: { ...EXPECTED, units: 0, neededBy: 'next week', bloodGroup: 'C+' } }),
        line({ id: 'x-3', expected: { bloodGroup: 'A+' } }),
      ].join('\n'),
    );
    expect(cases.map((item) => item.id)).toEqual(['bn-01']);
    expect(errors).toHaveLength(6);
    expect(errors[0]).toBe('line 2: id bn-01 is used twice');
    expect(errors[1]).toBe('line 3: not valid JSON');
    expect(errors[2]).toBe('line 4: not a JSON object');
    expect(errors[3]).toMatch(/^line 5: lang must be/);
    expect(errors[4]).toMatch(/^line 6: expected.bloodGroup .*; expected.units .*; expected.neededBy /);
    expect(errors[5]).toMatch(/^line 7: expected.component is missing; expected.units is missing/);
    expect(errors.join('\n')).not.toContain('Rahim');
  });

  it('accepts null for a group, hospital or time the message does not give', () => {
    const { cases, errors } = parseFixture(
      line({ expected: { ...EXPECTED, bloodGroup: null, hospital: null, neededBy: null } }),
    );
    expect(errors).toEqual([]);
    expect(cases[0]?.expected).toMatchObject({ bloodGroup: null, hospital: null, neededBy: null });
  });
});

describe('neededByLabel and formValues', () => {
  it('labels days and parts of the day from the evaluation clock (2 Dec 2026, 08:00 Dhaka)', () => {
    expect(neededByLabel({ mode: 'now' }, EVAL_NOW)).toBe('now');
    expect(neededByLabel({ mode: 'tomorrow' }, EVAL_NOW)).toBe('tomorrow');
    expect(neededByLabel({ mode: 'pick', date: '2026-12-02', time: '18:00' }, EVAL_NOW)).toBe('today_evening');
    expect(neededByLabel({ mode: 'pick', date: '2026-12-03', time: '09:00' }, EVAL_NOW)).toBe('tomorrow_morning');
    expect(neededByLabel({ mode: 'pick', date: '2026-12-03', time: '12:00' }, EVAL_NOW)).toBe('tomorrow_afternoon');
    expect(neededByLabel({ mode: 'pick', date: '2026-12-04', time: '22:30' }, EVAL_NOW)).toBe('day_after_night');
    expect(neededByLabel({ mode: 'pick', date: '2026-12-09', time: '04:59' }, EVAL_NOW)).toBe('date_night');
  });

  it('shows the form defaults for what was not found', () => {
    expect(formValues({}, EVAL_NOW)).toEqual({
      bloodGroup: null,
      component: 'whole_blood',
      units: 1,
      hospital: null,
      neededBy: null,
      isDengue: false,
    });
  });
});

describe('fieldRight', () => {
  const got = (neededBy: string | null): EvalValues => ({ ...EXPECTED, neededBy });

  it('a day alone accepts any time that day; a part of the day must match', () => {
    const want = (neededBy: string | null): EvalValues => ({ ...EXPECTED, neededBy });
    expect(fieldRight('neededBy', want('tomorrow'), got('tomorrow_evening'))).toBe(true);
    expect(fieldRight('neededBy', want('tomorrow'), got('tomorrow'))).toBe(true);
    expect(fieldRight('neededBy', want('tomorrow_morning'), got('tomorrow_evening'))).toBe(false);
    expect(fieldRight('neededBy', want('tomorrow_morning'), got('tomorrow'))).toBe(false);
    expect(fieldRight('neededBy', want('today'), got('tomorrow_morning'))).toBe(false);
    expect(fieldRight('neededBy', want(null), got(null))).toBe(true);
    expect(fieldRight('neededBy', want(null), got('now'))).toBe(false);
  });

  it('an empty group or hospital is right only when the message gives none', () => {
    expect(fieldRight('bloodGroup', { ...EXPECTED, bloodGroup: null }, { ...EXPECTED, bloodGroup: null })).toBe(true);
    expect(fieldRight('hospital', EXPECTED, { ...EXPECTED, hospital: null })).toBe(false);
  });
});

const CASES: EvalCase[] = [
  { id: 'bn-01', lang: 'bn', source: 'text', text: 'one', expected: EXPECTED },
  { id: 'en-01', lang: 'en', source: 'paste', text: 'two', expected: { ...EXPECTED, isDengue: true } },
];

describe('scoreRuns and renderReport', () => {
  it('counts every expected field; a case with no result is wrong in every field', () => {
    const score = scoreRuns(CASES, new Map([['bn-01', EXPECTED]]));
    expect(score).toMatchObject({ right: 6, total: 12 });
    expect(score.byField.bloodGroup).toEqual({ right: 1, total: 2 });
    expect(score.byLang).toMatchObject({ bn: { right: 6, total: 6 }, en: { right: 0, total: 6 } });
    expect(score.bySource.paste).toEqual({ right: 0, total: 6 });
    expect(score.misses).toHaveLength(6);
    expect(score.misses[0]).toEqual({ id: 'en-01', field: 'bloodGroup', expected: 'B+', got: '(no result)' });
    expect(share(score)).toBe(0.5);
  });

  it('lists each miss with what was expected and what the form showed', () => {
    const score = scoreRuns(CASES, new Map(CASES.map((item) => [item.id, { ...EXPECTED, units: 1 }])));
    expect(score.misses).toEqual([
      { id: 'bn-01', field: 'units', expected: '2', got: '1' },
      { id: 'en-01', field: 'units', expected: '2', got: '1' },
      { id: 'en-01', field: 'isDengue', expected: 'true', got: 'false' },
    ]);
  });

  it('writes the result against the targets, without quoting any message', () => {
    const rules = scoreRuns(CASES, new Map(CASES.map((item) => [item.id, { ...EXPECTED, units: 1 }])));
    const ai = scoreRuns(CASES, new Map(CASES.map((item) => [item.id, item.expected])));
    const markdown = renderReport({
      date: '2026-12-10',
      file: 'tests/fixtures/intake.jsonl',
      cases: CASES.map((item) => ({ ...item, text: `secret message ${item.id}` })),
      hospitals: { source: 'data/hospitals.csv', count: 41 },
      rules,
      ai: { score: ai, model: 'test-model', calls: 1, failed: 0 },
    });
    expect(markdown).toContain('| Rules only | 9 / 12 (75.0 %) | ≥ 60 % | ✅ met |');
    expect(markdown).toContain('| With AI | 12 / 12 (100.0 %) | ≥ 85 % | ✅ met |');
    expect(markdown).toContain(
      '`tests/fixtures/intake.jsonl`, 2 messages (1 Bangla, 0 Banglish, 1 English; pasted posts: 1)',
    );
    expect(markdown).toContain('| en-01 | isDengue | true | false |');
    expect(markdown).toContain('`test-model`');
    expect(markdown).not.toContain('secret message');

    const rulesOnly = renderReport({
      date: '2026-12-10',
      file: 'tests/fixtures/intake.jsonl',
      cases: CASES,
      hospitals: { source: 'data/hospitals.csv', count: 0 },
      rules: scoreRuns(CASES, new Map()),
    });
    expect(rulesOnly).toContain('| Rules only | 0 / 12 (0.0 %) | ≥ 60 % | ❌ not met |');
    expect(rulesOnly).not.toContain('With AI |');
    expect(rulesOnly).toContain('| Banglish | — |');
  });
});

describe('the rules-only run, end to end on invented messages', () => {
  const refData: IntakeRefData = {
    hospitals: [{ _id: 'h0', nameEn: 'Test Medical College Hospital', nameBn: 'টেস্ট মেডিকেল', aliases: ['TMCH'] }],
    districts: [],
    upazilas: [],
  };
  const names = new Map([['h0', 'Test Medical College Hospital']]);

  it('parses, fills the form and scores like the script does', () => {
    const cases: EvalCase[] = [
      {
        id: 'en-01',
        lang: 'en',
        source: 'text',
        text: 'Need 2 bags B+ blood at TMCH tomorrow morning',
        expected: EXPECTED,
      },
      {
        id: 'bl-01',
        lang: 'banglish',
        source: 'text',
        text: 'dengue patient er jonno O+ platelet lagbe',
        expected: {
          ...EXPECTED,
          bloodGroup: 'O+',
          component: 'platelets',
          units: 1,
          hospital: null,
          neededBy: null,
          isDengue: true,
        },
      },
    ];
    const runs = new Map(
      cases.map((item) => [
        item.id,
        formValues(evalFound(parseIntake(item.text, refData, EVAL_NOW).fields, names), EVAL_NOW),
      ]),
    );
    const score = scoreRuns(cases, runs);
    expect(score.misses).toEqual([]);
    expect(share(score)).toBe(1);
  });
});
