/** data/faq.csv (DEP-03, roadmap §5.3) as FAQ entries. `scripts/lib/faq-data.test.ts` checks the file itself. */
import type { FaqFields } from '../../convex/rules/faq';
import { parseCsv } from './csv';

const COLUMNS = ['questionEn', 'questionBn', 'answerEn', 'answerBn', 'tags', 'reviewedBy', 'reviewedOn'];

export function faqEntries(csv: string): FaqFields[] {
  return parseCsv(csv, COLUMNS).records.map(({ values }) => ({
    questionEn: values.questionEn ?? '',
    questionBn: values.questionBn ?? '',
    answerEn: values.answerEn ?? '',
    answerBn: values.answerBn ?? '',
    tags: (values.tags ?? '').split(';').filter(Boolean),
  }));
}
