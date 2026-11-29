import { describe, expect, it } from 'vitest';

import { DIAGNOSIS_WORDS, MASK, mobileNumbersIn, redact } from './redaction';
import { toLatinDigits } from './validation';

const none = { phones: 0, names: 0, diagnoses: 0, emails: 0, ids: 0 };

describe('phone numbers (PRD §6.2 rule 1)', () => {
  it.each([
    '01712345678',
    '+8801712345678',
    '8801712345678',
    '+880 1712-345678',
    '+88 01712 345 678',
    '(+88) 01712345678',
    '0171-234-5678',
    '01712.345.678',
    '01712 - 345678',
    '01712—345678',
    '01712–345678',
    '01712_345678',
    '0171 - 234 - 5678',
    '1712345678',
    '০১৭১২৩৪৫৬৭৮',
    '+৮৮০১৭১২-৩৪৫৬৭৮',
    '০১৭১২ ৩৪৫ ৬৭৮',
    '031-616625',
    '02-9661234',
    '031 - 616625',
    '০৩১ ৬১৬৬২৫',
  ])('removes %j', (phone) => {
    const out = redact(`Call ${phone} now`);
    expect(out.text).not.toMatch(/[0-9০-৯]{3}/);
    expect(out.text).toContain(MASK.phone);
    expect(out.removed).toEqual({ ...none, phones: 1 });
  });

  it('removes every number in English, Bangla and Banglish messages, keeping the rest', () => {
    expect(redact('B+ 2 bags at CMCH, call 01712345678 or 01812-345678').text).toBe(
      `B+ 2 bags at CMCH, call ${MASK.phone} or ${MASK.phone}`,
    );
    expect(redact('বি পজিটিভ ২ ব্যাগ, যোগাযোগ: ০১৯১২৩৪৫৬৭৮').text).toBe(`বি পজিটিভ ২ ব্যাগ, যোগাযোগ: ${MASK.phone}`);
    expect(redact('b pos 1 bag lagbe, phn dao 01512345678e').text).toBe(`b pos 1 bag lagbe, phn dao ${MASK.phone}e`);
  });

  it.each([
    '2 bags',
    '১০টায়',
    'at 10:30',
    '29/11/2026',
    '29-11-2026',
    '2026-11-29',
    '02-12-2026',
    'Ward 4, bed 12',
    '১২/১২/২০২৬',
    'O+ 3 bag 10 tar moddhe',
    'Bed 302\n2026-12-05',
    'Ward 12\n05.12.2026 10.30',
  ])('keeps %j (not a phone number)', (text) => {
    expect(redact(text)).toEqual({ text, removed: none });
  });

  it('finds the mobile numbers in a pasted post, in the stored form (contact by code, never by AI)', () => {
    expect(mobileNumbersIn('Contact: 01712-345678 / ০১৮১২৩৪৫৬৭৮, +880 1912 345678; land 031-616625')).toEqual([
      '+8801712345678',
      '+8801812345678',
      '+8801912345678',
    ]);
    expect(mobileNumbersIn('call 01712 - 345678 or 01812—345678 or 01912_345678')).toEqual([
      '+8801712345678',
      '+8801812345678',
      '+8801912345678',
    ]);
    expect(mobileNumbersIn('no number here, 2 bags')).toEqual([]);
  });
});

describe('names after labels (rule 2)', () => {
  it.each([
    ['Patient: Karim Uddin, B+ 2 bags', `Patient: ${MASK.name}, B+ 2 bags`],
    ["Patient's name - Rahima Begum\nNeed O+", `Patient's name - ${MASK.name}\nNeed O+`],
    ['Name: Abdul Karim; AB- at CMCH', `Name: ${MASK.name}; AB- at CMCH`],
    ['Mr. Karim, needs blood', `Mr. ${MASK.name}, needs blood`],
    ['Mrs Rahima, AB-', `Mrs ${MASK.name}, AB-`],
    ['Md. Karim Uddin, B+', `Md. ${MASK.name}, B+`],
    ['রোগীর নাম: করিম উদ্দিন, বি পজিটিভ', `রোগীর নাম: ${MASK.name}, বি পজিটিভ`],
    ['রোগী: রহিমা বেগম। ২ ব্যাগ', `রোগী: ${MASK.name}। ২ ব্যাগ`],
    ['নামঃ করিম, O+', `নামঃ ${MASK.name}, O+`],
    ['জনাব আব্দুল করিম, চমেক', `জনাব ${MASK.name}, চমেক`],
    ['বেগম রোকেয়া\nএবি নেগেটিভ', `বেগম ${MASK.name}\nএবি নেগেটিভ`],
    ['মোঃ করিম, বি+', `মোঃ ${MASK.name}, বি+`],
    ['rogir nam: Karim, b pos lagbe', `rogir nam: ${MASK.name}, b pos lagbe`],
    ['rogi Rahima, 2 bag', `rogi ${MASK.name}, 2 bag`],
    ['nam - Karim\nO neg', `nam - ${MASK.name}\nO neg`],
  ])('%j', (text, expected) => {
    expect(redact(text)).toEqual({ text: expected, removed: { ...none, names: 1 } });
  });

  it('removes everything after the label up to a comma or line break (privacy over completeness)', () => {
    expect(redact('Patient Karim needs B+ at CMCH').text).toBe(`Patient ${MASK.name}`);
  });

  it('a contact name in brackets or after a dash right behind a number', () => {
    expect(redact('Contact 01812345678 (Rahim bhai), CMCH')).toEqual({
      text: `Contact ${MASK.phone} (${MASK.name}), CMCH`,
      removed: { ...none, phones: 1, names: 1 },
    });
    expect(redact('যোগাযোগ: ০১৮১২৩৪৫৬৭৮ - করিম ভাই\nবি+').text).toBe(`যোগাযোগ: ${MASK.phone} - ${MASK.name}\nবি+`);
    expect(redact('call 01712345678 or 01812345678 (9-5)').text).toBe(`call ${MASK.phone} or ${MASK.phone} (9-5)`);
    // Privacy over completeness: what follows the dash goes (the rules parser has read it already).
    expect(redact('01812345678 - 2 bags').text).toBe(`${MASK.phone} - ${MASK.name}`);
  });

  it('a hospital name is not a person: "Hospital name", "হাসপাতালের নাম" stay', () => {
    expect(redact('Hospital name: CMCH, B+').text).toBe('Hospital name: CMCH, B+');
    expect(redact('হাসপাতালের নাম: চমেক, বি+').text).toBe('হাসপাতালের নাম: চমেক, বি+');
    expect(redact('hospital er nam CMCH').text).toBe('hospital er nam CMCH');
    // …but a patient named later in the same line is still removed.
    expect(redact('Hospital name CMCH patient Karim').text).toBe(`Hospital name CMCH patient ${MASK.name}`);
  });

  it.each(['Rename the file', 'nameless', 'নামাজের পর আসুন', 'patients wait here', 'Mrsa', 'Name:, B+'])(
    'a label inside another word, or with nothing after it, removes nothing: %j',
    (text) => {
      expect(redact(text)).toEqual({ text, removed: none });
    },
  );
});

describe('illnesses (rule 3)', () => {
  it.each([
    ['Mother has cancer, needs B+', `Mother has ${MASK.condition}, needs B+`],
    ['on dialysis since May', `on ${MASK.condition} since May`],
    ['Thalassaemia, monthly', `${MASK.condition}, monthly`],
    ['ক্যান্সারের চিকিৎসা চলছে', `${MASK.condition} চিকিৎসা চলছে`],
    ['থ্যালাসেমিয়া, প্রতি মাসে', `${MASK.condition}, প্রতি মাসে`],
    ['অপারেশন হবে কাল', `${MASK.condition} হবে কাল`],
    ['HIV test done', `${MASK.condition} test done`],
    ['sijar hobe aj', `${MASK.condition} hobe aj`],
    ['সিজারের জন্য রক্ত', `${MASK.condition} জন্য রক্ত`],
  ])('%j', (text, expected) => {
    expect(redact(text).text).toBe(expected);
    expect(redact(text).removed.diagnoses).toBe(1);
  });

  it('keeps what the request needs: dengue and platelets', () => {
    for (const text of ['Dengue, platelets needed', 'ডেঙ্গু, প্লাটিলেট লাগবে', 'dengue hoise, platelet lagbe']) {
      expect(redact(text)).toEqual({ text, removed: none });
    }
  });

  it('the list is in the code, every entry is a usable word', () => {
    expect(DIAGNOSIS_WORDS.length).toBeGreaterThan(40);
    for (const word of DIAGNOSIS_WORDS) {
      expect(word, word).toMatch(/\S/);
      expect(/dengue|ডেঙ্গু|platelet|প্লাটিলেট/i.test(word), word).toBe(false);
    }
  });
});

describe('emails and ID numbers (rule 4)', () => {
  it('removes emails', () => {
    expect(redact('mail karim.uddin01712345678@gmail.com today')).toEqual({
      text: `mail ${MASK.email} today`,
      removed: { ...none, emails: 1 },
    });
  });

  it.each(['1234567890', '1990123456789', '19901234567890123', '১৯৯০১২৩৪৫৬৭৮৯০১২৩', '1990 1234 5678 9', 'BH0123456'])(
    'removes the ID-like number %j',
    (id) => {
      expect(redact(`NID ${id} ok`)).toEqual({ text: `NID ${MASK.id} ok`, removed: { ...none, ids: 1 } });
    },
  );
});

describe('the whole message', () => {
  it('removes everything at once and counts each kind', () => {
    const out = redact(
      'রোগীর নাম: করিম, ক্যান্সার\nB+ 2 bags CMCH kal sokal\nCall 01712345678, karim@mail.com, NID 1990123456789',
    );
    expect(out.text).toBe(
      `রোগীর নাম: ${MASK.name}, ${MASK.condition}\nB+ 2 bags CMCH kal sokal\nCall ${MASK.phone}, ${MASK.email}, NID ${MASK.id}`,
    );
    expect(out.removed).toEqual({ phones: 1, names: 1, diagnoses: 1, emails: 1, ids: 1 });
  });

  it('an empty or clean text comes back as it was (NFC)', () => {
    expect(redact('')).toEqual({ text: '', removed: none });
    expect(redact('O- 1 bag, Chevron hospital, today')).toEqual({ text: 'O- 1 bag, Chevron hospital, today', removed: none });
  });
});

/** NFR-02 / roadmap P4 "tests to write first": 500 generated messages with planted numbers, names and emails. */
describe('500 generated messages: nothing planted survives', () => {
  function random(seed: number) {
    let a = seed;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const next = random(20261129);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const digits = (n: number) => Array.from({ length: n }, () => String(Math.floor(next() * 10))).join('');
  const bangla = (s: string) => s.replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)] ?? d);

  const FIRST = ['Karim', 'Rahima', 'Abdul', 'Nasrin', 'Tanvir', 'Sumaiya', 'Jahid', 'করিম', 'রহিমা', 'নাসরিন', 'তানভীর', 'সুমাইয়া'];
  const LAST = ['Uddin', 'Akter', 'Hossain', 'Chowdhury', 'উদ্দিন', 'আক্তার', 'হোসেন', 'চৌধুরী'];
  const CUES = ['Patient:', 'Patient name -', "Patient's name:", 'Name:', 'Mr.', 'Mrs', 'Md.', 'রোগীর নাম:', 'রোগী:', 'নামঃ', 'জনাব', 'বেগম', 'মোঃ', 'rogir nam:', 'rogi', 'nam -'];
  const STOPS = [',', '\n', '।', ';', ''];
  const FILLER = ['B+ 2 bags lagbe', 'বি পজিটিভ ২ ব্যাগ', 'O neg 1 bag', 'AB+ve urgent', 'CMCH te', 'চমেকে আজই', 'kal sokal 10 tay', 'platelet lagbe, dengue', 'Ward 4', 'এখনই দরকার', 'Please share'];

  function plantedPhone(): { written: string; tail: string } {
    const operator = pick(['3', '4', '5', '6', '7', '8', '9']);
    const rest = digits(8);
    const national = `01${operator}${rest}`;
    const sep = pick(['', ' ', '-', '.', ' - ', '—', '–', '_']);
    const shapes = [
      national,
      `+88${national}`,
      `+880 ${national.slice(1, 5)}${sep}${national.slice(5)}`,
      `${national.slice(0, 5)}${sep}${national.slice(5)}`,
      `88${national}`,
      `${national.slice(0, 4)}${sep}${national.slice(4, 7)}${sep}${national.slice(7)}`,
    ];
    const written = pick(shapes);
    return { written: next() < 0.4 ? bangla(written) : written, tail: national.slice(3) };
  }

  const messages = Array.from({ length: 500 }, (_, i) => {
    const phone = plantedPhone();
    const name = `${pick(FIRST)} ${pick(LAST)}`;
    const email = `${pick(['karim', 'rahima', 'help', 'x.y'])}${digits(3)}@${pick(['gmail.com', 'yahoo.com', 'mail.bd'])}`;
    const nid = next() < 0.5 ? digits(13) : bangla(digits(17));
    const parts = [
      `${pick(CUES)} ${name}${pick(STOPS)}`,
      pick(FILLER),
      `${pick(['Call', 'যোগাযোগ', 'phn', 'ফোন:'])} ${phone.written}`,
      i % 2 === 0 ? `mail ${email}` : '',
      i % 3 === 0 ? `NID ${nid}` : '',
      pick(FILLER),
    ].filter(Boolean);
    // Shuffle the order but keep the name right after its label.
    for (let j = parts.length - 1; j > 0; j -= 1) {
      const k = Math.floor(next() * (j + 1));
      [parts[j], parts[k]] = [parts[k] as string, parts[j] as string];
    }
    return { text: parts.join(pick([' ', '\n', ', '])), name, phone, email, nid };
  });

  it.each(messages.map((m, i) => [i, m] as const))('message %i', (_i, m) => {
    const out = redact(m.text).text;
    const flat = toLatinDigits(out).replace(/[\s\-.()+]/g, '');
    expect(flat).not.toContain(m.phone.tail);
    for (const part of m.name.split(' ')) expect(out).not.toContain(part);
    if (m.text.includes(m.email)) expect(out).not.toContain('@');
    if (m.text.includes(m.nid)) expect(flat).not.toContain(toLatinDigits(m.nid).slice(-8));
  });
});
