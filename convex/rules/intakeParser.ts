/**
 * The rules intake parser (specs §6.10, PRD §6.1) — pure TypeScript, no Convex imports. It reads a typed, spoken or
 * pasted request in English, Bangla or Banglish and suggests form fields. It runs on the device first ("Fill the form
 * for me") and again on the server in `intake.parse`, which only asks the AI for the required fields still missing
 * and never lets it overwrite a field found here (Q-052 #4).
 *
 * - One message often mixes the three languages, so every rule runs on every message (no `lang` argument, Q-052 #9).
 * - Hospitals and places are data (`refData`, from the `hospitals` and `places` tables), never a list in the code.
 *   The device passes `NO_REF_DATA`; the server passes the real lists.
 * - The contact number is read by code, never by the AI; its digits are removed before anything else is read, so
 *   they never become bags, dates or times.
 * - The time words (sokal = 09:00 …) are written down in Q-052 #10.
 * - No lookbehind: the patterns run on every JavaScript engine the app ships on (Hermes on Android).
 */
import { mobileNumbersIn, mobileSpans, type Span } from "./phoneText";
import {
  NEEDED_BY_GRACE_MS,
  NEEDED_BY_MAX_DAYS,
  PLACE_TEXT_MAX,
  PLACE_TEXT_MIN,
  TOMORROW_HOUR,
  UNITS_MAX,
  UNITS_MIN,
  dhakaDateTime,
  type Component,
  type RequestGroup,
} from "./request";
import { DAY_MS, addDays, dhakaDate, dhakaMidnight } from "./time";
import { toLatinDigits } from "./validation";
import { escapeRegExp } from "./words";

// ── the data the parser reads ───────────────────────────────────────────────────────────────────────────────────

export type IntakeHospital = {
  _id: string;
  nameEn: string;
  nameBn: string;
  aliases: readonly string[];
};
export type IntakeDistrict = {
  _id: string;
  nameEn: string;
  nameBn: string;
  divisionId: string;
};
export type IntakeUpazila = {
  _id: string;
  nameEn: string;
  nameBn: string;
  districtId: string;
};
export type IntakeRefData = {
  hospitals: readonly IntakeHospital[];
  districts: readonly IntakeDistrict[];
  upazilas: readonly IntakeUpazila[];
};

/** On the device: no hospital or place lists (the server matches those). */
export const NO_REF_DATA: IntakeRefData = {
  hospitals: [],
  districts: [],
  upazilas: [],
};

export type IntakeNeededBy =
  | { mode: "now" | "today" | "tomorrow" }
  | { mode: "pick"; date: string; time: string };

export type IntakeFields = {
  bloodGroup?: RequestGroup;
  component?: Component;
  isDengue?: boolean;
  units?: number;
  hospitalId?: string;
  divisionId?: string;
  districtId?: string;
  upazilaId?: string;
  placeText?: string;
  neededBy?: IntakeNeededBy;
  /** Stored form `+8801XXXXXXXXX`. */
  contactPhone?: string;
};

export type IntakeConfidence = "high" | "low";
/** The fields "Fill the form for me" cannot do without (units default to 1). */
export type RequiredIntakeField = "bloodGroup" | "place" | "neededBy";

export type IntakeResult = {
  fields: IntakeFields;
  /** "low": the message says two different things, or a time could be morning or evening. */
  confidence: Partial<Record<keyof IntakeFields, IntakeConfidence>>;
  missing: RequiredIntakeField[];
  /** Every hospital the message could mean, in list order; `fields.hospitalId` only when there is exactly one. */
  hospitalCandidates: string[];
};

// ── pattern helpers ─────────────────────────────────────────────────────────────────────────────────────────────

/** Letters and combining marks (Bangla vowel signs are marks): what continues a word. */
const L = "\\p{L}\\p{M}";
/** Group 1 of every pattern: the start, or a character that ends the word before. */
const BEFORE = `(^|[^${L}0-9])`;
const LATIN_END = `(?![${L}0-9])`;
const BANGLA = /[ঀ-৿]/;

function nfc(text: string): string {
  return typeof text.normalize === "function" ? text.normalize("NFC") : text;
}

/** Patterns are written in NFC like the text they read (য় and ড় are decomposed by NFC). */
function re(source: string): RegExp {
  return new RegExp(nfc(source), "gu");
}

/** A Bangla word with optional endings, then the end of the word. */
const bnWord = (stem: string, endings: readonly string[] = []) =>
  `${stem}${endings.length > 0 ? `(?:${endings.join("|")})?` : ""}(?![${L}])`;
/** A Bangla word with any ending (ডেঙ্গুতে, প্লাটিলেটের). */
const bnStem = (stem: string) => `${stem}[${L}]*`;

/** Latin words (whole words) or Bangla words (written with `bnWord` / `bnStem`). */
function wordsPattern(
  latin: readonly string[],
  bangla: readonly string[],
): RegExp {
  const alternatives = [
    ...(latin.length > 0 ? [`(?:${latin.join("|")})${LATIN_END}`] : []),
    ...bangla,
  ];
  return re(`${BEFORE}(?:${alternatives.join("|")})`);
}

type Hit = Span & { match: RegExpExecArray };

/** The matches of a pattern whose group 1 is the boundary before; `start` is where the word itself starts. */
function hitsOf(text: string, pattern: RegExp): Hit[] {
  const hits: Hit[] = [];
  pattern.lastIndex = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    hits.push({
      start: match.index + (match[1] ?? "").length,
      end: match.index + match[0].length,
      match,
    });
    if (match[0].length === 0) pattern.lastIndex += 1;
  }
  return hits;
}

/** The text with the spans replaced by spaces (same length, so later positions stay right). */
function blank(text: string, spans: readonly Span[]): string {
  let out = text;
  for (const span of spans)
    out =
      out.slice(0, span.start) +
      " ".repeat(span.end - span.start) +
      out.slice(span.end);
  return out;
}

type Found<T> = { value: T; start: number };

/** The first value in the text; "low" when the text also says a different one. */
function firstOf<T>(
  found: readonly Found<T>[],
): { value: T; confidence: IntakeConfidence } | null {
  if (found.length === 0) return null;
  const sorted = [...found].sort((a, b) => a.start - b.start);
  const value = sorted[0]!.value;
  const same = (other: T) => JSON.stringify(other) === JSON.stringify(value);
  return {
    value,
    confidence: sorted.every((f) => same(f.value)) ? "high" : "low",
  };
}

/** NFC, lower case, Latin digits — what every rule reads. */
function prepare(text: string): string {
  return toLatinDigits(nfc(text).toLowerCase());
}

// ── blood group ─────────────────────────────────────────────────────────────────────────────────────────────────

const GROUP_LETTERS: Record<string, "A" | "B" | "AB" | "O"> = {
  ab: "AB",
  a: "A",
  b: "B",
  o: "O",
  "0": "O",
  [nfc("এবি")]: "AB",
  [nfc("এ")]: "A",
  [nfc("বি")]: "B",
  [nfc("ও")]: "O",
};
const LATIN_POSITIVE = [
  "positive",
  "possitive",
  "pozitive",
  "posetive",
  "positiv",
  "pos",
];
const LATIN_NEGATIVE = ["negative", "negetive", "nagative", "negativ", "neg"];
const BN_POSITIVE = ["পজিটিভ", "পজেটিভ", "পজিটিব", "পজেটিব"];
const BN_NEGATIVE = ["নেগেটিভ", "নেগেটিব", "নেগিটিভ", "নেগাটিভ"];

/**
 * A group letter, then (after at most two spaces and an opening bracket) its sign. A "-" before a letter or a digit
 * is a ward or a bed ("B-12", "A-block"); a "+" before a digit is an age ("10+").
 */
const GROUP = re(
  `${BEFORE}(ab|a|b|o|0|এবি|এ|বি|ও)\\s{0,2}\\(?\\s{0,2}(` +
    [
      `\\+\\s?ve(?![${L}])`,
      `-\\s?ve(?![${L}])`,
      `(?:${LATIN_POSITIVE.join("|")})(?![${L}])`,
      `(?:${LATIN_NEGATIVE.join("|")})(?![${L}])`,
      `(?:${BN_POSITIVE.join("|")})[${L}]*`,
      `(?:${BN_NEGATIVE.join("|")})[${L}]*`,
      `পজ(?![${L}])`,
      `নেগ(?![${L}])`,
      `\\+(?![0-9])`,
      `-(?![${L}0-9])`,
    ].join("|") +
    ")",
);
const ANY_GROUP = wordsPattern(
  [
    "any\\s+(?:blood\\s+)?(?:group|grp)",
    "je\\s?kono\\s+(?:blood\\s+)?(?:group|grp)",
  ],
  [bnStem("যে\\s?কোন[ো]?\\s+(?:রক্তের\\s+)?গ্রুপ")],
);

function bloodGroupsIn(text: string): Found<RequestGroup>[] {
  const found: Found<RequestGroup>[] = [];
  for (const hit of hitsOf(text, GROUP)) {
    const letter = GROUP_LETTERS[hit.match[2] ?? ""];
    const sign = hit.match[3] ?? "";
    if (letter)
      found.push({
        value: `${letter}${/^[+pপ]/u.test(sign) ? "+" : "-"}` as RequestGroup,
        start: hit.start,
      });
  }
  for (const hit of hitsOf(text, ANY_GROUP))
    found.push({ value: "any", start: hit.start });
  return found;
}

// ── units ───────────────────────────────────────────────────────────────────────────────────────────────────────

const NUMBER_WORDS: Record<string, number> = Object.fromEntries(
  Object.entries({
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    ek: 1,
    dui: 2,
    du: 2,
    tin: 3,
    char: 4,
    pach: 5,
    panch: 5,
    choy: 6,
    chhoy: 6,
    sat: 7,
    aat: 8,
    noy: 9,
    dosh: 10,
    এক: 1,
    দুই: 2,
    দু: 2,
    তিন: 3,
    চার: 4,
    পাঁচ: 5,
    ছয়: 6,
    সাত: 7,
    আট: 8,
    নয়: 9,
    দশ: 10,
  }).map(([word, value]) => [nfc(word), value]),
);
const NUMBER_ALTERNATIVES = Object.keys(NUMBER_WORDS)
  .sort((a, b) => b.length - a.length)
  .map(escapeRegExp)
  .join("|");

/** A number (digits or a word), an optional "ta/টা", then a bag word. */
const UNITS = re(
  `(^|[^${L}0-9.,/:])([0-9]{1,2}|${NUMBER_ALTERNATIVES})\\s{0,2}(?:(?:ta|ti|টা|টি)\\s{0,2})?` +
    `(?:(?:bags?|units?|pints?|bottles?|botol|donors?|jon)(?![${L}])|ব্যাগ|ইউনিট|বোতল|পিন্ট|জন)`,
);

function unitsIn(text: string): { found: Found<number>[]; spans: Span[] } {
  const hits = hitsOf(text, UNITS);
  const found: Found<number>[] = [];
  for (const hit of hits) {
    const word = hit.match[2] ?? "";
    const value = /^[0-9]+$/.test(word)
      ? Number(word)
      : (NUMBER_WORDS[word] ?? 0);
    if (value >= UNITS_MIN && value <= UNITS_MAX)
      found.push({ value, start: hit.start });
  }
  return { found, spans: hits };
}

// ── platelets and dengue ────────────────────────────────────────────────────────────────────────────────────────

const PLATELETS = wordsPattern(
  ["platelets?", "platlets?", "platilets?", "plateletes", "sdp", "apheresis"],
  [
    bnStem("প্লাটিলেট"),
    bnStem("প্লেটলেট"),
    bnStem("প্লেটিলেট"),
    bnStem("প্লাটলেট"),
  ],
);
const WHOLE_BLOOD = wordsPattern(
  ["whole\\s+blood"],
  [bnStem("হোল\\s*ব্লাড"), bnStem("পূর্ণ\\s*রক্ত")],
);
const DENGUE = wordsPattern(
  ["dengue", "dengu", "dengi"],
  [bnStem("ডেঙ্গ"), bnStem("ডেংগ")],
);

// ── needed by (Asia/Dhaka) ──────────────────────────────────────────────────────────────────────────────────────

const AFTER_TOMORROW = wordsPattern(
  ["porshu(?:\\s*din)?", "porsu", "day\\s+after\\s+tomorrow"],
  [bnWord("পরশু", ["দিন"])],
);
const TOMORROW = wordsPattern(
  [
    "tomorrow",
    "tomorow",
    "tommorow",
    "tommorrow",
    "tmrw",
    "agami\\s*kal(?:ke)?",
    "kal(?:ke|ker|k)?",
  ],
  [bnWord("আগামী\\s*কাল", ["কের", "কে"]), bnWord("কাল", ["কেই", "কের", "কে"])],
);
const TONIGHT = wordsPattern(["tonight", "tonite"], []);
const TODAY = wordsPattern(
  ["today", "aaj(?:ke|ker)?", "aj(?:ke|ker|k)?"],
  [bnWord("আজ", ["কেই", "কের", "কে", "ই"])],
);
/** "Right now" — beats a day word ("aj ekhoni" → Now). */
const NOW = wordsPattern(
  [
    "right\\s+now",
    "ekhon\\s?i",
    "ekhuni",
    "akhoni",
    "akhuni",
    "ekkhuni",
    "immediately",
    "asap",
  ],
  [
    bnWord("এখনই"),
    bnWord("এখনি"),
    bnWord("এখুনি"),
    bnWord("এক্ষুনি"),
    bnWord("এক্ষুণি"),
  ],
);
/** "Urgent" — Now only when the message names no day or time ("URGENT … today" → Today). */
const URGENT = wordsPattern(
  ["urgent(?:ly)?", "emergency", "emergancy", "joruri", "now"],
  [bnStem("জরুর"), bnStem("ইমার্জেন্সি"), bnStem("ইমারজেন্সি")],
);

type PartOfDay = "morning" | "midday" | "afternoon" | "evening" | "night";
/** Q-052 #10: the hour a part of the day means when no hour is written. */
const PART_HOUR: Record<PartOfDay, number> = {
  morning: 9,
  midday: 13,
  afternoon: 16,
  evening: 18,
  night: 21,
};
const PARTS: [PartOfDay, RegExp][] = [
  [
    "morning",
    wordsPattern(
      ["sokale?", "sakale?", "shokale?", "morning"],
      [bnWord("সকাল", ["বেলা", "ে"])],
    ),
  ],
  [
    "midday",
    wordsPattern(["dupure?", "duphure?"], [bnWord("দুপুর", ["বেলা", "ে"])]),
  ],
  [
    "afternoon",
    wordsPattern(
      ["bikale?", "bikele?", "afternoon"],
      [bnWord("বিকাল", ["বেলা", "ে"]), bnWord("বিকেল", ["বেলা", "ে"])],
    ),
  ],
  [
    "evening",
    wordsPattern(
      ["sondhy?a(?:y|r)?", "shondhy?a(?:y|r)?", "sandhy?a(?:y|r)?", "evening"],
      [bnWord("সন্ধ্যা", ["য়", "র"]), bnWord("সন্ধা", ["য়", "র"])],
    ),
  ],
  [
    "night",
    wordsPattern(["raate?", "rate?", "night"], [bnWord("রাত", ["ের", "ে"])]),
  ],
];

/**
 * An hour: "10 tay", "১০টায়", "3pm", "10:30 pm", "10:30". "10 ta" / "১০টা" is an hour only next to a part of the
 * day ("rat 10 ta"): alone it usually counts bags ("2 ta lagbe").
 */
const HOUR = re(
  `(^|[^0-9:./${L}])([0-9]{1,2})(?:[:.]([0-9]{2}))?\\s{0,2}` +
    `(a\\.?m\\.?|p\\.?m\\.?|o'?clock|ta\\s*baje|tay|tai|tar|baje|ta|টা\\s*বাজে|টায়|টার|বাজে|টা)?(?![${L}0-9])`,
);

const MONTH_NAMES: Record<string, number> = Object.fromEntries(
  Object.entries({
    january: 1,
    jan: 1,
    february: 2,
    feb: 2,
    march: 3,
    mar: 3,
    april: 4,
    apr: 4,
    may: 5,
    june: 6,
    jun: 6,
    july: 7,
    jul: 7,
    august: 8,
    aug: 8,
    september: 9,
    sept: 9,
    sep: 9,
    october: 10,
    oct: 10,
    november: 11,
    nov: 11,
    december: 12,
    dec: 12,
    জানুয়ারি: 1,
    জানুয়ারী: 1,
    ফেব্রুয়ারি: 2,
    ফেব্রুয়ারী: 2,
    মার্চ: 3,
    এপ্রিল: 4,
    মে: 5,
    জুন: 6,
    জুলাই: 7,
    আগস্ট: 8,
    অগাস্ট: 8,
    সেপ্টেম্বর: 9,
    অক্টোবর: 10,
    নভেম্বর: 11,
    ডিসেম্বর: 12,
  }).map(([name, month]) => [nfc(name), month]),
);
const MONTH_ALTERNATIVES = Object.keys(MONTH_NAMES)
  .sort((a, b) => b.length - a.length)
  .map(escapeRegExp)
  .join("|");
/** "5/12", "05-12-2026", "5.12.26" — day first, as in Bangladesh. */
const NUMERIC_DATE = re(
  `(^|[^0-9:./${L}-])([0-9]{1,2})[/.-]([0-9]{1,2})(?:[/.-]([0-9]{4}|[0-9]{2}))?(?![0-9]|[/.-][0-9])`,
);
/** "5 December", "৫ই ডিসেম্বর", "25 tarikh dec". */
const DAY_MONTH = re(
  `(^|[^0-9${L}])([0-9]{1,2})\\s{0,2}(?:st|nd|rd|th|ই|শে|লা|রা|ঠা)?\\s{0,2}(?:tarikh\\s{0,2}|তারিখ\\s{0,2})?` +
    `(${MONTH_ALTERNATIVES})(?:ে|র|এর)?(?![${L}])`,
);
/** "December 5", "dec 5th". */
const MONTH_DAY = re(
  `${BEFORE}(${MONTH_ALTERNATIVES})\\s{0,2}([0-9]{1,2})(?:st|nd|rd|th)?(?![${L}0-9])`,
);

const pad = (n: number) => String(n).padStart(2, "0");

function calendarDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1) return null;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day > lastDay ? null : `${year}-${pad(month)}-${pad(day)}`;
}

/** A date written without a year is the next one on or after today. */
function dateFrom(
  day: number,
  month: number,
  year: number | null,
  today: string,
): string | null {
  if (year !== null)
    return calendarDate(year < 100 ? 2000 + year : year, month, day);
  const thisYear = Number(today.slice(0, 4));
  const date = calendarDate(thisYear, month, day);
  if (date === null || date >= today) return date;
  return calendarDate(thisYear + 1, month, day);
}

function datesIn(text: string, today: string): Found<string>[] {
  const found: Found<string>[] = [];
  const add = (date: string | null, start: number) => {
    if (date) found.push({ value: date, start });
  };
  for (const hit of hitsOf(text, NUMERIC_DATE)) {
    const year = hit.match[4] ? Number(hit.match[4]) : null;
    add(
      dateFrom(Number(hit.match[2]), Number(hit.match[3]), year, today),
      hit.start,
    );
  }
  for (const hit of hitsOf(text, DAY_MONTH)) {
    add(
      dateFrom(
        Number(hit.match[2]),
        MONTH_NAMES[hit.match[3] ?? ""] ?? 0,
        null,
        today,
      ),
      hit.start,
    );
  }
  for (const hit of hitsOf(text, MONTH_DAY)) {
    add(
      dateFrom(
        Number(hit.match[3]),
        MONTH_NAMES[hit.match[2] ?? ""] ?? 0,
        null,
        today,
      ),
      hit.start,
    );
  }
  return found;
}

/** A time of day in minutes; `nextDay` for "rat 2 tay"; `other` when it could also be 12 hours later or earlier. */
type Clock = { minutes: number; nextDay: boolean; other?: Clock };

function clockOf(
  hour: number,
  minute: number,
  suffix: string,
  part: PartOfDay | null,
): { clock: Clock; certain: boolean } | null {
  if (minute > 59) return null;
  const at = (h: number, nextDay = false): Clock => ({
    minutes: h * 60 + minute,
    nextDay,
  });
  const meridiem = /^a\.?m/.test(suffix)
    ? "am"
    : /^p\.?m/.test(suffix)
      ? "pm"
      : null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    return {
      clock: at((hour % 12) + (meridiem === "pm" ? 12 : 0)),
      certain: true,
    };
  }
  if (hour > 23) return null;
  if (hour === 0 || hour >= 13) return { clock: at(hour), certain: true };
  if (part === "morning") return { clock: at(hour), certain: true };
  if (part === "midday")
    return {
      clock: at(hour === 12 || hour > 6 ? hour : hour + 12),
      certain: true,
    };
  if (part === "afternoon" || part === "evening")
    return { clock: at(hour === 12 ? 12 : hour + 12), certain: true };
  if (part === "night") {
    if (hour === 12) return { clock: at(0, true), certain: true };
    return { clock: hour <= 5 ? at(hour, true) : at(hour + 12), certain: true };
  }
  if (hour === 12) return { clock: at(12), certain: true };
  // No part of the day: 1–6 is afternoon or evening, 7–11 morning — and the other half of the day is kept.
  const first = hour <= 6 ? hour + 12 : hour;
  return {
    clock: { ...at(first), other: at(first >= 12 ? first - 12 : first + 12) },
    certain: false,
  };
}

function timeOf(clock: Clock): string {
  return `${pad(Math.floor(clock.minutes / 60))}:${pad(clock.minutes % 60)}`;
}

function pickOf(timestamp: number): IntakeNeededBy {
  const date = dhakaDate(timestamp);
  const minutes = Math.round((timestamp - dhakaMidnight(date)) / 60000);
  return {
    mode: "pick",
    date,
    time: `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`,
  };
}

function neededByIn(
  source: string,
  now: number,
): { value: IntakeNeededBy; confidence: IntakeConfidence } | null {
  let text = source;
  const take = (pattern: RegExp): Hit[] => {
    const hits = hitsOf(text, pattern);
    text = blank(text, hits);
    return hits;
  };
  const today = dhakaDate(now);

  const dayWords: Found<number>[] = [
    ...take(AFTER_TOMORROW).map((h) => ({ value: 2, start: h.start })),
    ...take(TOMORROW).map((h) => ({ value: 1, start: h.start })),
  ];
  const tonight = take(TONIGHT);
  dayWords.push(
    ...tonight.map((h) => ({ value: 0, start: h.start })),
    ...take(TODAY).map((h) => ({ value: 0, start: h.start })),
  );
  const rightNow = take(NOW).length > 0;
  const urgent = take(URGENT).length > 0;
  const parts: Found<PartOfDay>[] = tonight.map((h) => ({
    value: "night" as PartOfDay,
    start: h.start,
  }));
  for (const [part, pattern] of PARTS)
    parts.push(...take(pattern).map((h) => ({ value: part, start: h.start })));
  const part = firstOf(parts)?.value ?? null;

  const hours: Found<{ clock: Clock; certain: boolean }>[] = [];
  const hourSpans: Span[] = [];
  for (const hit of hitsOf(text, HOUR)) {
    const suffix = hit.match[4] ?? "";
    const hasMinutes = hit.match[3] !== undefined;
    if (suffix === "" && !hasMinutes) continue;
    if ((suffix === "ta" || suffix === nfc("টা")) && part === null) continue;
    const clock = clockOf(
      Number(hit.match[2]),
      hasMinutes ? Number(hit.match[3]) : 0,
      suffix,
      part,
    );
    if (clock) hours.push({ value: clock, start: hit.start });
    hourSpans.push(hit);
  }
  // Only the numbers read as hours are removed: "5" in "5 December" is still a day.
  text = blank(text, hourSpans);
  const dates = datesIn(text, today);

  const day = firstOf(dayWords);
  const date = firstOf(dates);
  const hour = firstOf(hours);
  const clock =
    hour?.value.clock ??
    (part === null ? null : { minutes: PART_HOUR[part] * 60, nextDay: false });
  const base = date?.value ?? (day ? addDays(today, day.value) : null);
  const certain =
    (day?.confidence ?? "high") === "high" &&
    (date?.confidence ?? "high") === "high" &&
    (hour ? hour.confidence === "high" && hour.value.certain : true);
  const result = (value: IntakeNeededBy) => ({
    value,
    confidence: (certain ? "high" : "low") as IntakeConfidence,
  });
  const latest = now + NEEDED_BY_MAX_DAYS * DAY_MS;
  const earliest = now - NEEDED_BY_GRACE_MS;

  if (clock) {
    const at = (onDate: string, c: Clock) =>
      dhakaDateTime(c.nextDay ? addDays(onDate, 1) : onDate, timeOf(c)) ?? NaN;
    const onDate = base ?? today;
    let timestamp = at(onDate, clock);
    if (
      timestamp < earliest &&
      clock.other &&
      at(onDate, clock.other) >= earliest
    ) {
      timestamp = at(onDate, clock.other);
    } else if (timestamp < earliest) {
      // No day written: the next time it comes round. Today, but already past: needed now. A past date: nothing.
      if (base === null) timestamp = at(addDays(today, 1), clock);
      else return base === today ? result({ mode: "now" }) : null;
    }
    if (!Number.isFinite(timestamp) || timestamp > latest) return null;
    return result(pickOf(timestamp));
  }
  if (base !== null) {
    if (base < today) return null;
    if (base === today) return result({ mode: rightNow ? "now" : "today" });
    if (base === addDays(today, 1)) return result({ mode: "tomorrow" });
    const timestamp = dhakaDateTime(base, `${pad(TOMORROW_HOUR)}:00`);
    return timestamp === null || timestamp > latest
      ? null
      : result(pickOf(timestamp));
  }
  return rightNow || urgent ? result({ mode: "now" }) : null;
}

// ── hospitals and places (reference data) ───────────────────────────────────────────────────────────────────────

/** Names are compared in lower case, without dots ("C.M.C.H" = "CMCH"), single-spaced. */
function forNames(text: string): string {
  return prepare(text).replace(/\./g, "").replace(/\s+/g, " ");
}

type Term = { id: string; pattern: RegExp; bangla: boolean };
type TermMatch = Span & { ids: string[]; bangla: boolean };

/** A Latin name matches a whole word; a Bangla name also with an ending (চমেকে, পাঁচলাইশে). */
function termOf(id: string, name: string): Term | null {
  const core = forNames(name).trim();
  if ([...core].length < 2) return null;
  const bangla = BANGLA.test(core);
  const body = core.split(" ").map(escapeRegExp).join("\\s+");
  return {
    id,
    bangla,
    pattern: re(
      bangla ? `(^|[^${L}])(${body})` : `${BEFORE}(${body})${LATIN_END}`,
    ),
  };
}

/** The names found in the text: longest first, never two on the same letters; one name may fit several ids. */
function matchTerms(text: string, terms: readonly Term[]): TermMatch[] {
  const all: (Span & { id: string; bangla: boolean })[] = [];
  for (const term of terms) {
    for (const hit of hitsOf(text, term.pattern))
      all.push({ ...hit, id: term.id, bangla: term.bangla });
  }
  all.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const kept: TermMatch[] = [];
  for (const hit of all) {
    const same = kept.find((k) => k.start === hit.start && k.end === hit.end);
    if (same) {
      if (!same.ids.includes(hit.id)) same.ids.push(hit.id);
    } else if (!kept.some((k) => hit.start < k.end && k.start < hit.end)) {
      kept.push({
        start: hit.start,
        end: hit.end,
        ids: [hit.id],
        bangla: hit.bangla,
      });
    }
  }
  return kept.sort((a, b) => a.start - b.start);
}

type Compiled = { hospitals: Term[]; districts: Term[]; upazilas: Term[] };
const compiled = new WeakMap<IntakeRefData, Compiled>();

function compile(refData: IntakeRefData): Compiled {
  const cached = compiled.get(refData);
  if (cached) return cached;
  const terms = (id: string, names: readonly string[]) =>
    names.map((name) => termOf(id, name)).filter((t): t is Term => t !== null);
  const result: Compiled = {
    hospitals: refData.hospitals.flatMap((h) =>
      terms(h._id, [h.nameEn, h.nameBn, ...h.aliases]),
    ),
    districts: refData.districts.flatMap((d) =>
      terms(d._id, [d.nameEn, d.nameBn]),
    ),
    upazilas: refData.upazilas.flatMap((u) =>
      terms(u._id, [u.nameEn, u.nameBn]),
    ),
  };
  compiled.set(refData, result);
  return result;
}

/** Every hospital a text names, in list order (also used for the AI's `hospitalName`). */
export function findHospitals(text: string, refData: IntakeRefData): string[] {
  const ids = new Set(
    matchTerms(forNames(text), compile(refData).hospitals).flatMap(
      (m) => m.ids,
    ),
  );
  return refData.hospitals.map((h) => h._id).filter((id) => ids.has(id));
}

export type FoundArea = Pick<
  IntakeFields,
  "divisionId" | "districtId" | "upazilaId" | "placeText"
>;

/**
 * The thana a text names, when only one fits (a thana name used in two districts needs the district too), with its
 * district and division; or only the district. The thana's name, in the language it was written in, is the
 * suggested place name. Also used for the AI's `area`.
 */
export function findArea(text: string, refData: IntakeRefData): FoundArea {
  const names = forNames(text);
  const { districts: districtTerms, upazilas: upazilaTerms } = compile(refData);
  const districtIds = [
    ...new Set(matchTerms(names, districtTerms).flatMap((m) => m.ids)),
  ];
  const district =
    districtIds.length === 1
      ? refData.districts.find((d) => d._id === districtIds[0])
      : undefined;
  const upazilaMatches = matchTerms(names, upazilaTerms);
  const candidates = refData.upazilas.filter(
    (u) =>
      upazilaMatches.some((m) => m.ids.includes(u._id)) &&
      (!district || u.districtId === district._id),
  );
  if (candidates.length === 1) {
    const upazila = candidates[0]!;
    const bangla =
      upazilaMatches.find((m) => m.ids.includes(upazila._id))?.bangla ?? false;
    const own = refData.districts.find((d) => d._id === upazila.districtId);
    const placeText = bangla ? upazila.nameBn : upazila.nameEn;
    const length = [...placeText].length;
    return {
      ...(own ? { divisionId: own.divisionId } : {}),
      districtId: upazila.districtId,
      upazilaId: upazila._id,
      ...(length >= PLACE_TEXT_MIN && length <= PLACE_TEXT_MAX
        ? { placeText }
        : {}),
    };
  }
  return district
    ? { divisionId: district.divisionId, districtId: district._id }
    : {};
}

// ── the parser ──────────────────────────────────────────────────────────────────────────────────────────────────

/** Fields with no value left out, so `fields` only says what the message says. */
function compact(fields: IntakeFields): IntakeFields {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as IntakeFields;
}

export function parseIntake(
  text: string,
  refData: IntakeRefData,
  now: number,
): IntakeResult {
  const confidence: IntakeResult["confidence"] = {};
  const fields: IntakeFields = {};
  const set = <K extends keyof IntakeFields>(
    key: K,
    found: { value: IntakeFields[K]; confidence: IntakeConfidence } | null,
  ) => {
    if (!found) return;
    fields[key] = found.value;
    confidence[key] = found.confidence;
  };

  const phones = mobileNumbersIn(text);
  if (phones.length > 0)
    set("contactPhone", {
      value: phones[0],
      confidence: phones.length === 1 ? "high" : "low",
    });

  let prepared = prepare(text);
  prepared = blank(prepared, mobileSpans(prepared));
  const units = unitsIn(prepared);
  set("units", firstOf(units.found));
  prepared = blank(prepared, units.spans);

  set("bloodGroup", firstOf(bloodGroupsIn(prepared)));

  const isDengue = hitsOf(prepared, DENGUE).length > 0;
  if (isDengue) set("isDengue", { value: true, confidence: "high" });
  const components = firstOf<Component>([
    ...hitsOf(prepared, PLATELETS).map((h) => ({
      value: "platelets" as Component,
      start: h.start,
    })),
    ...hitsOf(prepared, WHOLE_BLOOD).map((h) => ({
      value: "whole_blood" as Component,
      start: h.start,
    })),
  ]);
  // Dengue patients need platelets unless the message says whole blood.
  set(
    "component",
    components ??
      (isDengue ? { value: "platelets", confidence: "high" } : null),
  );

  set("neededBy", neededByIn(prepared, now));

  const hospitalCandidates = findHospitals(text, refData);
  if (hospitalCandidates.length === 1)
    set("hospitalId", { value: hospitalCandidates[0], confidence: "high" });
  else {
    const area = findArea(text, refData);
    for (const key of [
      "divisionId",
      "districtId",
      "upazilaId",
      "placeText",
    ] as const) {
      if (area[key] !== undefined)
        set(key, { value: area[key], confidence: "high" });
    }
  }

  const result = compact(fields);
  const missing: RequiredIntakeField[] = [];
  if (!result.bloodGroup) missing.push("bloodGroup");
  if (
    !result.hospitalId &&
    !(result.districtId && result.upazilaId && result.placeText)
  )
    missing.push("place");
  if (!result.neededBy) missing.push("neededBy");
  return { fields: result, confidence, missing, hospitalCandidates };
}
