/**
 * Automatic flags (F-803, story A02, G-09, G-10, Q-050) — pure TypeScript, no Convex imports. A flag puts an item in
 * the moderation queue; it never blocks or delays anything.
 *
 * - **Money words** (`money_mention`): the text a person types on a request (patient name, ward, place, note) holds
 *   a word of the `moneyWords` setting. Case does not matter; an entry matches a whole word, or — ending in `*` — any
 *   word that starts with it (Bangla endings: টাকার, বিকাশে). Digits and symbols next to it don't join it ("500tk",
 *   "৳৫০০"). Spaces inside an entry match any run of spaces.
 * - **Request farming** (`request_farming`, G-09): one person's requests of the last `requestFarmingFlag.days` days
 *   ask for many blood groups, at many hospitals, gather many donors' numbers, or are left to close by themselves.
 * - Reveal volume (S-24) is `revealVolumeFlagDue` in `limits.ts`.
 */
import type { Settings } from './settings';
import { DAY_MS } from './time';

/**
 * Q-050 default for `moneyWords`: payment services, money, paying — English, Banglish and Bangla. Admins change the
 * list in the settings (P5); a match only adds a flag.
 */
export const DEFAULT_MONEY_WORDS = [
  'bkash*',
  'bikash*',
  'nagad*',
  'rocket',
  'upay',
  'money',
  'cash',
  'taka*',
  'tk',
  'pay',
  'paid',
  'payment*',
  'send money',
  'fee',
  'fees',
  'cost*',
  '৳',
  'বিকাশ*',
  'নগদ*',
  'রকেট*',
  'টাকা*',
  'পেমেন্ট*',
  'ফি',
  'খরচ*',
  'হাদিয়া*',
  'সম্মানী*',
  'বখশিশ*',
];

/** A letter or a combining mark (Bangla vowel signs are marks): what continues a word. */
const WORD_PART = '[\\p{L}\\p{M}]';

function normalise(text: string): string {
  return text.normalize('NFC').toLowerCase();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The pattern for one `moneyWords` entry, or null for an entry with no word in it. */
export function moneyWordPattern(entry: string): RegExp | null {
  const trimmed = normalise(entry).trim();
  const prefix = trimmed.endsWith('*');
  const core = (prefix ? trimmed.slice(0, -1) : trimmed).trim();
  if (core === '' || core.includes('*')) return null;
  const body = core.split(/\s+/).map(escapeRegExp).join('\\s+');
  return new RegExp(`(?<!${WORD_PART})${body}${prefix ? '' : `(?!${WORD_PART})`}`, 'u');
}

/** The entries of `words` found in any of `texts` (each once, in list order). */
export function moneyWordsIn(texts: readonly (string | undefined)[], words: readonly string[]): string[] {
  const text = texts
    .filter((part): part is string => part !== undefined && part !== '')
    .map(normalise)
    .join('\n');
  if (text === '') return [];
  const found: string[] = [];
  for (const word of words) {
    if (found.includes(word)) continue;
    if (moneyWordPattern(word)?.test(text)) found.push(word);
  }
  return found;
}

export type FarmingRules = Pick<Settings, 'requestFarmingFlag'>;
export type FarmingRequest = { bloodGroup: string; placeKey: string; closeReason?: string };
export type FarmingSignal = 'groups' | 'places' | 'donors' | 'unclosed';

/** Groups that name no blood group ("any", "not sure") never count as another group. */
const NO_GROUP: ReadonlySet<string> = new Set(['any', 'not_sure']);

/** Where a request is, for "many hospitals": the chosen hospital, or — with none chosen — its thana. */
export function farmingPlaceKey(request: { hospitalId?: string; upazilaId: string }): string {
  return request.hospitalId !== undefined ? `hospital:${request.hospitalId}` : `thana:${request.upazilaId}`;
}

/** The start of the window the pattern is read over. */
export function farmingWindowStart(now: number, rules: FarmingRules): number {
  return now - rules.requestFarmingFlag.days * DAY_MS;
}

/**
 * G-09: the patterns in one person's requests created in the window (the new one included) and the donors whose
 * numbers they received in it (confirmed slots, each donor once). Empty = nothing to flag.
 */
export function farmingSignals(
  requests: readonly FarmingRequest[],
  donorNumbers: number,
  rules: FarmingRules,
): FarmingSignal[] {
  const line = rules.requestFarmingFlag;
  const groups = new Set(requests.map((r) => r.bloodGroup).filter((group) => !NO_GROUP.has(group))).size;
  const places = new Set(requests.map((r) => r.placeKey)).size;
  const unclosed = requests.filter((r) => r.closeReason === 'expired').length;
  const signals: FarmingSignal[] = [];
  if (groups >= line.groups) signals.push('groups');
  if (places >= line.places) signals.push('places');
  if (donorNumbers >= line.donors) signals.push('donors');
  if (unclosed >= line.unclosed) signals.push('unclosed');
  return signals;
}
