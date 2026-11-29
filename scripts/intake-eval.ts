/**
 * npx tsx scripts/intake-eval.ts [--ai] [--file <path>]
 *
 * Deliberately not an npm script: `package.json` scripts are part of the Android app's runtime fingerprint, so a new
 * one would stop phones with the current APK from taking EAS updates (it happened with P4).
 *
 * Scores "Fill the form for me" on the team's anonymised test set (roadmap §5.6 DEP-09, `tests/fixtures/intake.jsonl`)
 * and writes `docs/intake-eval.md` (roadmap §3 P4: ≥ 60 % of fields right with rules only, ≥ 85 % with AI).
 *
 * - Rules only (default): runs here, with the hospital list in `data/hospitals.csv`. No network, no key.
 * - `--ai`: runs `ai/evalIntake:run` on the developer's dev deployment, which uses that deployment's hospital list
 *   and its `GEMINI_API_KEY` (the key never comes to this computer). Both columns of the report then come from it.
 *   Production is refused: the test set is not real people's requests.
 *
 * It prints and writes ids, fields and values only, never a message.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import type { EvalResult } from '../convex/ai/evalIntake';
import { INTAKE_DISTRICTS, INTAKE_UPAZILAS } from '../convex/_lib/intakePlaces';
import { evalFound } from '../convex/rules/intakeEval';
import { parseIntake, type IntakeRefData } from '../convex/rules/intakeParser';
import { dhakaDate } from '../convex/rules/time';
import { argValue, parseTarget, runFunction } from './lib/convex-cli';
import {
  EVAL_NOW,
  formValues,
  parseFixture,
  renderReport,
  scoreRuns,
  share,
  type EvalReport,
  type EvalValues,
} from './lib/intake-eval';
import { readHospitals, readPlaces } from './lib/offline-file';

/** Messages per `convex run`, so one call stays well inside an action's time limit at 15 AI calls a minute. */
const BATCH = 10;

const argv = process.argv.slice(2);
const root = process.cwd();
const withAi = argv.includes('--ai');
const file = argValue(argv, '--file') ?? path.join('tests', 'fixtures', 'intake.jsonl');

if (parseTarget(argv).prod) {
  console.error('The intake evaluation never runs against production: the test set is not real requests.');
  process.exit(1);
}
if (!existsSync(path.resolve(root, file))) {
  console.error(`${file} is not there yet. It is DEP-09: member 3's 40 anonymised messages (roadmap §5.6).`);
  process.exit(1);
}

const { cases, errors } = parseFixture(readFileSync(path.resolve(root, file), 'utf8'));
for (const error of errors) console.error(`  ${file} ${error}`);
if (errors.length > 0 || cases.length === 0) {
  console.error(errors.length > 0 ? 'Fix these lines and run again.' : `${file} has no messages.`);
  process.exit(1);
}

const toValues = (found: EvalResult['rules']): EvalValues => formValues(found, EVAL_NOW);
let report: EvalReport;

if (withAi) {
  const results: EvalResult[] = [];
  let model = '';
  let hospitals = 0;
  for (let start = 0; start < cases.length; start += BATCH) {
    const items = cases.slice(start, start + BATCH).map(({ id, text }) => ({ id, text }));
    console.log(`AI evaluation: messages ${start + 1}–${start + items.length} of ${cases.length} …`);
    const reply = runFunction<{ model: string; hospitals: number; results: EvalResult[] }>(
      'ai/evalIntake:run',
      { items, now: EVAL_NOW },
      { prod: false },
    );
    model = reply.model;
    hospitals = reply.hospitals;
    results.push(...reply.results);
  }
  const unavailable = results.filter((result) => result.aiError === 'unavailable').length;
  if (unavailable > 0 && results.every((result) => !result.aiCalled)) {
    console.error('The AI was not reached: set GEMINI_API_KEY on the dev deployment (for_me.md), then run again.');
    process.exit(1);
  }
  report = {
    date: dhakaDate(Date.now()),
    file: file.split(path.sep).join('/'),
    cases,
    hospitals: { source: 'the dev deployment', count: hospitals },
    rules: scoreRuns(cases, new Map(results.map((result) => [result.id, toValues(result.rules)]))),
    ai: {
      score: scoreRuns(cases, new Map(results.map((result) => [result.id, toValues(result.ai)]))),
      model,
      calls: results.filter((result) => result.aiCalled).length,
      failed: results.filter((result) => result.aiError !== undefined).length,
    },
  };
} else {
  const check = readHospitals(root, readPlaces(root));
  const active = check.rows.filter((row) => row.active);
  const refData: IntakeRefData = {
    hospitals: active.map((row, index) => ({
      _id: `h${index}`,
      nameEn: row.nameEn,
      nameBn: row.nameBn,
      aliases: row.aliases,
    })),
    districts: INTAKE_DISTRICTS,
    upazilas: INTAKE_UPAZILAS,
  };
  const names = new Map(refData.hospitals.map((hospital) => [hospital._id, hospital.nameEn]));
  const listed = new Set(active.map((row) => row.nameEn));
  for (const item of cases) {
    if (item.expected.hospital !== null && !listed.has(item.expected.hospital)) {
      console.log(`  check ${item.id}: "${item.expected.hospital}" is not an active hospital in data/hospitals.csv`);
    }
  }
  const runs = new Map(
    cases.map((item) => [item.id, toValues(evalFound(parseIntake(item.text, refData, EVAL_NOW).fields, names))]),
  );
  report = {
    date: dhakaDate(Date.now()),
    file: file.split(path.sep).join('/'),
    cases,
    hospitals: { source: 'data/hospitals.csv', count: active.length },
    rules: scoreRuns(cases, runs),
  };
}

const out = path.join('docs', 'intake-eval.md');
writeFileSync(path.join(root, out), renderReport(report), 'utf8');
const percent = (value: number) => `${(value * 100).toFixed(1)} %`;
console.log(`rules only: ${percent(share(report.rules))} of ${report.rules.total} fields right`);
if (report.ai) console.log(`with AI:    ${percent(share(report.ai.score))} of ${report.ai.score.total} fields right`);
console.log(`wrote ${out}`);
