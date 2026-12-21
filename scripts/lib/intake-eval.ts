/**
 * The intake evaluation (roadmap §3 P4 Definition of Done, §5.6 DEP-09): how many request-form fields "Fill the form
 * for me" gets right on the team's anonymised test set, with rules only and with the AI. Pure — `intake-eval.ts` reads
 * the files and runs the parser (or the test deployment's AI) and this module checks, scores and writes the report.
 *
 * - A field counts as right when the form, as it stands after filling, shows the value written down for it: an empty
 *   group, hospital or time is right only when the message gives none; an empty component, bag count or dengue chip
 *   shows the form's default (whole blood, 1 bag, no dengue), as people see it.
 * - "When" is a label relative to the evaluation clock (a fixed time, so two runs compare): `now`, `today`,
 *   `tomorrow`, `day_after` or `date` (any later day), optionally with a part of the day — `tomorrow_morning`. A day
 *   alone accepts any time on that day.
 * - The report never quotes a message: ids, field names and values only.
 */
import type { EvalFound } from '../../convex/rules/intakeEval';
import { BLOOD_GROUPS } from '../../convex/rules/compatibility';
import type { IntakeNeededBy } from '../../convex/rules/intakeParser';
import { UNITS_MAX, UNITS_MIN, type Component, type RequestGroup } from '../../convex/rules/request';
import { addDays, dhakaDate } from '../../convex/rules/time';

/** Messages are read as if sent at 08:00 in Dhaka on this day, so "kal sokal" means the same in every run. */
export const EVAL_NOW = Date.parse('2026-12-02T08:00:00+06:00');

/** Roadmap §3 P4: at least this share of fields right. */
export const TARGETS = { rules: 0.6, ai: 0.85 } as const;

export const EVAL_FIELDS = ['bloodGroup', 'component', 'units', 'hospital', 'neededBy', 'isDengue'] as const;
export type EvalField = (typeof EVAL_FIELDS)[number];

export const EVAL_LANGS = ['bn', 'banglish', 'en'] as const;
export type EvalLang = (typeof EVAL_LANGS)[number];

export const EVAL_SOURCES = ['text', 'paste', 'voice'] as const;
export type EvalSource = (typeof EVAL_SOURCES)[number];

/** The form after filling (or as it should be). */
export type EvalValues = {
  bloodGroup: RequestGroup | null;
  component: Component;
  units: number;
  hospital: string | null;
  neededBy: string | null;
  isDengue: boolean;
};

export type EvalCase = { id: string; lang: EvalLang; source: EvalSource; text: string; expected: EvalValues };

const GROUPS: readonly string[] = [...BLOOD_GROUPS, 'any', 'not_sure'];
const COMPONENTS: readonly string[] = ['whole_blood', 'platelets'];
const DAYS = ['today', 'tomorrow', 'day_after', 'date'] as const;
const PARTS = ['morning', 'afternoon', 'evening', 'night'] as const;
const WHEN = new RegExp(`^(now|(${DAYS.join('|')})(_(${PARTS.join('|')}))?)$`);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const oneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (values as readonly string[]).includes(value);

/** Problems with one fixture line's `expected`, by field (never the message text). */
function expectedErrors(expected: Record<string, unknown>): string[] {
  const errors: string[] = [];
  const { bloodGroup, component, units, hospital, neededBy, isDengue } = expected;
  for (const field of EVAL_FIELDS) if (!(field in expected)) errors.push(`expected.${field} is missing`);
  if (bloodGroup !== null && bloodGroup !== undefined && !GROUPS.includes(String(bloodGroup)))
    errors.push(`expected.bloodGroup must be one of ${GROUPS.join(', ')} or null`);
  if (component !== undefined && !COMPONENTS.includes(String(component)))
    errors.push('expected.component must be whole_blood or platelets');
  if (units !== undefined && !(Number.isInteger(units) && Number(units) >= UNITS_MIN && Number(units) <= UNITS_MAX))
    errors.push(`expected.units must be a whole number from ${UNITS_MIN} to ${UNITS_MAX}`);
  if (hospital !== undefined && hospital !== null && (typeof hospital !== 'string' || hospital.trim() === ''))
    errors.push('expected.hospital must be the English hospital name from the list, or null');
  if (neededBy !== undefined && neededBy !== null && !(typeof neededBy === 'string' && WHEN.test(neededBy)))
    errors.push('expected.neededBy must be now, today, tomorrow, day_after or date (+ _morning … _night), or null');
  if (isDengue !== undefined && typeof isDengue !== 'boolean') errors.push('expected.isDengue must be true or false');
  return errors;
}

/** `tests/fixtures/intake.jsonl` (§5.6): one JSON object per line; blank lines are skipped. */
export function parseFixture(raw: string): { cases: EvalCase[]; errors: string[] } {
  const cases: EvalCase[] = [];
  const errors: string[] = [];
  const ids = new Set<string>();
  raw.split(/\r?\n/).forEach((line, index) => {
    if (line.trim() === '') return;
    const at = `line ${index + 1}`;
    let data: unknown;
    try {
      data = JSON.parse(line);
    } catch {
      errors.push(`${at}: not valid JSON`);
      return;
    }
    if (!isRecord(data)) {
      errors.push(`${at}: not a JSON object`);
      return;
    }
    const { id, lang, source = 'text', text, expected } = data;
    const problems: string[] = [];
    if (typeof id !== 'string' || id.trim() === '') problems.push('id is missing');
    else if (ids.has(id)) problems.push(`id ${id} is used twice`);
    if (!oneOf(EVAL_LANGS, lang)) problems.push(`lang must be ${EVAL_LANGS.join(', ')}`);
    if (!oneOf(EVAL_SOURCES, source)) problems.push(`source must be ${EVAL_SOURCES.join(', ')}`);
    if (typeof text !== 'string' || text.trim() === '') problems.push('text is missing');
    if (!isRecord(expected)) problems.push('expected is missing');
    else problems.push(...expectedErrors(expected));
    if (problems.length > 0 || typeof id !== 'string' || !isRecord(expected)) {
      errors.push(`${at}: ${problems.join('; ')}`);
      return;
    }
    ids.add(id);
    cases.push({
      id,
      lang: lang as EvalLang,
      source: source as EvalSource,
      text: text as string,
      expected: {
        bloodGroup: (expected.bloodGroup ?? null) as RequestGroup | null,
        component: expected.component as Component,
        units: expected.units as number,
        hospital: (expected.hospital as string | null) ?? null,
        neededBy: (expected.neededBy as string | null) ?? null,
        isDengue: expected.isDengue as boolean,
      },
    });
  });
  return { cases, errors };
}

function partOf(time: string): (typeof PARTS)[number] {
  const hour = Number(time.slice(0, 2));
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

/** The parser's "needed by" as an evaluation label, relative to `now`. */
export function neededByLabel(neededBy: IntakeNeededBy, now: number): string {
  if (neededBy.mode !== 'pick') return neededBy.mode;
  const today = dhakaDate(now);
  const day =
    neededBy.date === today
      ? 'today'
      : neededBy.date === addDays(today, 1)
        ? 'tomorrow'
        : neededBy.date === addDays(today, 2)
          ? 'day_after'
          : 'date';
  return `${day}_${partOf(neededBy.time)}`;
}

/** The form as it stands after filling: an empty component, bag count or dengue chip shows the form's default. */
export function formValues(found: EvalFound, now: number): EvalValues {
  return {
    bloodGroup: found.bloodGroup ?? null,
    component: found.component ?? 'whole_blood',
    units: found.units ?? 1,
    hospital: found.hospital ?? null,
    neededBy: found.neededBy ? neededByLabel(found.neededBy, now) : null,
    isDengue: found.isDengue ?? false,
  };
}

/** Right or wrong; a day alone ("tomorrow") accepts any time on that day. */
export function fieldRight(field: EvalField, expected: EvalValues, got: EvalValues): boolean {
  const want = expected[field];
  const have = got[field];
  if (field === 'neededBy' && typeof want === 'string' && typeof have === 'string') {
    return have === want || ((DAYS as readonly string[]).includes(want) && have.startsWith(`${want}_`));
  }
  return want === have;
}

export type Tally = { right: number; total: number };
export type EvalMiss = { id: string; field: EvalField; expected: string; got: string };
export type EvalScore = Tally & {
  byField: Record<EvalField, Tally>;
  byLang: Record<EvalLang, Tally>;
  bySource: Record<EvalSource, Tally>;
  misses: EvalMiss[];
};

const tallies = <K extends string>(keys: readonly K[]) =>
  Object.fromEntries(keys.map((key) => [key, { right: 0, total: 0 }])) as Record<K, Tally>;

const show = (value: EvalValues[EvalField]): string => (value === null ? '(empty)' : String(value));

/** Scores the form values of every case; a case with no run counts every field as wrong. */
export function scoreRuns(cases: readonly EvalCase[], runs: ReadonlyMap<string, EvalValues>): EvalScore {
  const score: EvalScore = {
    right: 0,
    total: 0,
    byField: tallies(EVAL_FIELDS),
    byLang: tallies(EVAL_LANGS),
    bySource: tallies(EVAL_SOURCES),
    misses: [],
  };
  for (const item of cases) {
    const got = runs.get(item.id);
    for (const field of EVAL_FIELDS) {
      const right = got !== undefined && fieldRight(field, item.expected, got);
      for (const tally of [score, score.byField[field], score.byLang[item.lang], score.bySource[item.source]]) {
        tally.total += 1;
        if (right) tally.right += 1;
      }
      if (!right) {
        score.misses.push({
          id: item.id,
          field,
          expected: show(item.expected[field]),
          got: got ? show(got[field]) : '(no result)',
        });
      }
    }
  }
  return score;
}

export const share = (tally: Tally): number => (tally.total === 0 ? 0 : tally.right / tally.total);

const percent = (tally: Tally): string =>
  tally.total === 0 ? '—' : `${tally.right} / ${tally.total} (${(share(tally) * 100).toFixed(1)} %)`;

export type EvalReport = {
  /** YYYY-MM-DD, Dhaka time. */
  date: string;
  /** The test set, as given to the command. */
  file: string;
  cases: readonly EvalCase[];
  hospitals: { source: string; count: number };
  rules: EvalScore;
  /** Absent: the run was rules only (`--ai` not given). */
  ai?: { score: EvalScore; model: string; calls: number; failed: number };
};

const LANG_NAMES: Record<EvalLang, string> = { bn: 'Bangla', banglish: 'Banglish', en: 'English' };

function verdict(tally: Tally, target: number): string {
  return share(tally) >= target ? '✅ met' : '❌ not met';
}

function missTable(misses: readonly EvalMiss[]): string[] {
  if (misses.length === 0) return ['None.'];
  return [
    '| Message | Field | Expected | Got |',
    '|---|---|---|---|',
    ...misses.map((miss) => `| ${miss.id} | ${miss.field} | ${miss.expected} | ${miss.got} |`),
  ];
}

/** `docs/intake-eval.md`. */
export function renderReport(report: EvalReport): string {
  const { cases, rules, ai } = report;
  const count = (lang: EvalLang) => cases.filter((item) => item.lang === lang).length;
  const pasted = cases.filter((item) => item.source === 'paste').length;
  const columns = ai ? '| | Rules only | With AI |\n|---|---|---|' : '| | Rules only |\n|---|---|';
  const row = (name: string, pick: (score: EvalScore) => Tally) =>
    ai ? `| ${name} | ${percent(pick(rules))} | ${percent(pick(ai.score))} |` : `| ${name} | ${percent(pick(rules))} |`;
  const lines = [
    '# Intake evaluation (DEP-09)',
    '',
    `Written by \`npx tsx scripts/intake-eval.ts${ai ? ' --ai' : ''}\` on ${report.date}. Do not edit by hand; run it again.`,
    '',
    `- **Test set:** \`${report.file}\`, ${cases.length} messages (${EVAL_LANGS.map(
      (lang) => `${count(lang)} ${LANG_NAMES[lang]}`,
    ).join(', ')}; pasted posts: ${pasted}).`,
    `- **Clock:** every message is read as if sent at 08:00 Dhaka time on ${dhakaDate(EVAL_NOW)}.`,
    `- **Hospital list:** ${report.hospitals.count} active hospitals from ${report.hospitals.source}.`,
    ai
      ? `- **AI:** \`${ai.model}\`, asked only for messages where the rules left a required field empty (as in the app): ${ai.calls} calls, ${ai.failed} without a usable answer (those keep the rules result).`
      : '- **AI:** not run (rules only). `npx tsx scripts/intake-eval.ts --ai` runs it on the dev deployment.',
    '',
    '## Result',
    '',
    '| | Fields right | Target | Result |',
    '|---|---|---|---|',
    `| Rules only | ${percent(rules)} | ≥ ${TARGETS.rules * 100} % | ${verdict(rules, TARGETS.rules)} |`,
    ...(ai ? [`| With AI | ${percent(ai.score)} | ≥ ${TARGETS.ai * 100} % | ${verdict(ai.score, TARGETS.ai)} |`] : []),
    '',
    '## By field',
    '',
    columns,
    ...EVAL_FIELDS.map((field) => row(field, (score) => score.byField[field])),
    '',
    '## By language and kind',
    '',
    columns,
    ...EVAL_LANGS.map((lang) => row(LANG_NAMES[lang], (score) => score.byLang[lang])),
    row('Pasted posts', (score) => score.bySource.paste),
    '',
    '## Fields the rules got wrong',
    '',
    ...missTable(rules.misses),
    ...(ai ? ['', '## Fields still wrong with AI', '', ...missTable(ai.score.misses)] : []),
    '',
  ];
  return lines.join('\n');
}
