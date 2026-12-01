import { describe, expect, it } from 'vitest';

import {
  ageOn,
  checkChoice,
  checkDateOfBirth,
  checkDeleteWord,
  checkDonorChecklist,
  checkDriveCode,
  checkDriveName,
  checkLastDonation,
  checkMotivation,
  checkName,
  checkPauseUntil,
  checkPhone,
  checkReason,
  checkReportDetails,
  checkReportReason,
  checkShortText,
  checkTicked,
  checkVerificationCode,
  checkVolunteerAreas,
  firstNameOf,
  normaliseDriveCode,
} from './validation';

describe('VAL-01 name', () => {
  it('accepts Latin and Bangla names and tidies spaces', () => {
    expect(checkName('  Rahim   Uddin ')).toEqual({ ok: true, value: 'Rahim Uddin' });
    expect(checkName('মোঃ রহিম উদ্দিন')).toMatchObject({ ok: true });
    expect(checkName("D'Costa-Gomes Jr.")).toMatchObject({ ok: true });
  });
  it.each([
    ['', 'validation.VAL-01.empty'],
    ['A', 'validation.VAL-01.short'],
    ['A'.repeat(61), 'validation.VAL-01.long'],
    ['Rahim2', 'validation.VAL-01.chars'],
    ['Rahim@', 'validation.VAL-01.chars'],
    ['রহিম৩', 'validation.VAL-01.chars'],
  ])('%j → %s', (input, key) => {
    expect(checkName(input)).toEqual({ ok: false, error: { field: 'name', messageKey: key } });
  });
  it('first name is the first word', () => {
    expect(firstNameOf(' Rahim Uddin ')).toBe('Rahim');
  });
});

describe('VAL-02 date of birth', () => {
  const today = '2026-11-27';
  it('computes age by calendar', () => {
    expect(ageOn('2008-11-27', today)).toBe(18);
    expect(ageOn('2008-11-28', today)).toBe(17);
    expect(ageOn('2008-12-01', today)).toBe(17);
  });
  it('under 18 is not a field error — it returns underage', () => {
    expect(checkDateOfBirth('2008-11-28', today, 18)).toEqual({
      ok: true,
      value: { dateOfBirth: '2008-11-28', underage: true },
    });
    expect(checkDateOfBirth('2008-11-27', today, 18)).toEqual({
      ok: true,
      value: { dateOfBirth: '2008-11-27', underage: false },
    });
  });
  it.each([
    ['', 'validation.VAL-02.empty'],
    ['2001-02-30', 'validation.VAL-02.invalid'],
    ['27/11/2000', 'validation.VAL-02.invalid'],
    ['2026-11-28', 'validation.VAL-02.invalid'],
    ['1920-01-01', 'validation.VAL-02.tooOld'],
  ])('%j → %s', (input, key) => {
    expect(checkDateOfBirth(input, today, 18)).toEqual({ ok: false, error: { field: 'dateOfBirth', messageKey: key } });
  });
});

describe('VAL-03 phone', () => {
  it('stores +880 form', () => expect(checkPhone('01712345678')).toEqual({ ok: true, value: '+8801712345678' }));
  it('empty vs invalid', () => {
    expect(checkPhone('')).toMatchObject({ ok: false, error: { messageKey: 'validation.VAL-03.empty' } });
    expect(checkPhone('123')).toMatchObject({ ok: false, error: { messageKey: 'validation.VAL-03.invalid' } });
  });
  it('Bangla digits are read too', () => {
    expect(checkPhone('০১৮১২৩৪৫৬৭৮')).toEqual({ ok: true, value: '+8801812345678' });
    expect(checkPhone('99')).toMatchObject({ ok: false });
  });
});

describe('VAL-18 reason, VAL-25 delete word, VAL-26 code', () => {
  it('reason 5–200', () => {
    expect(checkReason('abcd').ok).toBe(false);
    expect(checkReason('abcde').ok).toBe(true);
    expect(checkReason('x'.repeat(201)).ok).toBe(false);
  });
  it('delete word', () => {
    expect(checkDeleteWord('DELETE').ok).toBe(true);
    expect(checkDeleteWord('মুছুন').ok).toBe(true);
    expect(checkDeleteWord('delete').ok).toBe(false);
  });
  it('verification code: 6 chars, no 0/O/1/I, case-insensitive', () => {
    expect(checkVerificationCode('ab3dq9')).toEqual({ ok: true, value: 'AB3DQ9' });
    expect(checkVerificationCode('AB0DQ9').ok).toBe(false);
    expect(checkVerificationCode('ABIDQ9').ok).toBe(false);
    expect(checkVerificationCode('AB3DQ').ok).toBe(false);
  });
});

describe('VAL-14d choices', () => {
  const options = ['male', 'female'] as const;
  it('accepts an offered option only', () => {
    expect(checkChoice('male', options, 'gender')).toEqual({ ok: true, value: 'male' });
    for (const value of [undefined, null, 'x' as 'male']) {
      expect(checkChoice(value, options, 'gender')).toEqual({
        ok: false,
        error: { field: 'gender', messageKey: 'validation.VAL-14d.invalid' },
      });
    }
  });
});

describe('VAL-14b last donation', () => {
  const today = '2026-11-27';
  it('"never donated" needs no date', () => {
    expect(checkLastDonation(true, '2030-01-01', today)).toEqual({ ok: true, value: undefined });
  });
  it('needs a real date from 1970 to today', () => {
    expect(checkLastDonation(false, ' 2026-11-27 ', today)).toEqual({ ok: true, value: '2026-11-27' });
    expect(checkLastDonation(false, '1970-01-01', today)).toEqual({ ok: true, value: '1970-01-01' });
    for (const input of [undefined, '', '2026-02-30', '1969-12-31', '27/11/2026']) {
      expect(checkLastDonation(false, input, today)).toMatchObject({
        ok: false,
        error: { field: 'lastDonationDate', messageKey: 'validation.VAL-14b.missing' },
      });
    }
    expect(checkLastDonation(false, '2026-11-28', today)).toMatchObject({
      ok: false,
      error: { messageKey: 'validation.VAL-14b.future' },
    });
  });
});

describe('VAL-14c checklist and VAL-15 consent', () => {
  it('all three self-checks', () => {
    expect(checkDonorChecklist({ weight: true, health: true, screening: true }).ok).toBe(true);
    expect(checkDonorChecklist({ weight: true, health: false, screening: true })).toEqual({
      ok: false,
      error: { field: 'checklist', messageKey: 'validation.VAL-14c.invalid' },
    });
  });
  it('a ticked box', () => {
    expect(checkTicked(true).ok).toBe(true);
    expect(checkTicked(false, 'healthConsent')).toEqual({
      ok: false,
      error: { field: 'healthConsent', messageKey: 'validation.VAL-15.invalid' },
    });
  });
});

describe('VAL-22 / VAL-23 short text', () => {
  it('is optional, trimmed and at most 80 characters', () => {
    expect(checkShortText(undefined, 'institution')).toEqual({ ok: true, value: undefined });
    expect(checkShortText('   ', 'areaText')).toEqual({ ok: true, value: undefined });
    expect(checkShortText('  University  of   Chittagong ', 'institution')).toEqual({
      ok: true,
      value: 'University of Chittagong',
    });
    expect(checkShortText('আ'.repeat(80), 'areaText').ok).toBe(true);
    expect(checkShortText('a'.repeat(81), 'institution')).toMatchObject({
      error: { field: 'institution', messageKey: 'validation.VAL-22.invalid' },
    });
    expect(checkShortText('a'.repeat(81), 'areaText')).toMatchObject({
      error: { field: 'areaText', messageKey: 'validation.VAL-23.invalid' },
    });
  });
});

describe('VAL-20 pause until', () => {
  const today = '2026-11-28';
  it('accepts tomorrow to 180 days from today', () => {
    expect(checkPauseUntil('2026-11-29', today)).toEqual({ ok: true, value: '2026-11-29' });
    expect(checkPauseUntil(' 2027-05-27 ', today)).toEqual({ ok: true, value: '2027-05-27' });
  });

  it('refuses today, the past, more than 180 days and non-dates', () => {
    for (const input of ['2026-11-28', '2026-11-01', '2027-05-28', '2026-02-30', 'next week', ''])
      expect(checkPauseUntil(input, today), input).toEqual({
        ok: false,
        error: { field: 'pausedUntil', messageKey: 'validation.VAL-20.invalid' },
      });
  });
});

describe('VAL-17 report', () => {
  it('needs one of the four reasons', () => {
    for (const reason of ['fake', 'money', 'harassment', 'other']) {
      expect(checkReportReason(reason)).toEqual({ ok: true, value: reason });
    }
    for (const reason of [null, undefined, '', 'spam']) {
      expect(checkReportReason(reason)).toEqual({
        ok: false,
        error: { field: 'reason', messageKey: 'validation.VAL-17.reason' },
      });
    }
  });

  it('details are optional and at most 500 characters (Bangla counted by letter)', () => {
    expect(checkReportDetails(undefined)).toEqual({ ok: true, value: undefined });
    expect(checkReportDetails('   ')).toEqual({ ok: true, value: undefined });
    expect(checkReportDetails('  He asked for bKash  ')).toEqual({ ok: true, value: 'He asked for bKash' });
    expect(checkReportDetails('ক'.repeat(500))).toEqual({ ok: true, value: 'ক'.repeat(500) });
    expect(checkReportDetails('a'.repeat(501))).toEqual({
      ok: false,
      error: { field: 'details', messageKey: 'validation.VAL-17.long' },
    });
  });
});

describe('VAL-16 volunteer application', () => {
  it('needs at least one area; a whole district counts; repeats are dropped', () => {
    expect(checkVolunteerAreas([], [])).toEqual({
      ok: false,
      error: { field: 'areas', messageKey: 'validation.VAL-16.areas' },
    });
    expect(checkVolunteerAreas([], ['d1'])).toEqual({ ok: true, value: { upazilaIds: [], districtIds: ['d1'] } });
    expect(checkVolunteerAreas(['u1', 'u2', 'u1'], ['d1', 'd1'])).toEqual({
      ok: true,
      value: { upazilaIds: ['u1', 'u2'], districtIds: ['d1'] },
    });
  });

  it('motivation is 10 to 300 letters after trimming', () => {
    expect(checkMotivation('  I want to help.  ')).toEqual({ ok: true, value: 'I want to help.' });
    expect(checkMotivation('ক'.repeat(10))).toEqual({ ok: true, value: 'ক'.repeat(10) });
    expect(checkMotivation('a'.repeat(300))).toMatchObject({ ok: true });
    for (const bad of ['', '   short   ', 'ক'.repeat(9), 'a'.repeat(301)]) {
      expect(checkMotivation(bad)).toEqual({
        ok: false,
        error: { field: 'motivation', messageKey: 'validation.VAL-16.motivation' },
      });
    }
  });
});

describe('VAL-28 campus drive code (Q-078)', () => {
  it('keeps 3–32 letters, digits, - and _, in capitals', () => {
    expect(checkDriveCode('  cu-sci_dec ')).toEqual({ ok: true, value: 'CU-SCI_DEC' });
    expect(checkDriveCode('AB1')).toEqual({ ok: true, value: 'AB1' });
    expect(checkDriveCode('A'.repeat(32))).toMatchObject({ ok: true });
    expect(normaliseDriveCode(' cu-1 ')).toBe('CU-1');
  });
  it.each(['', 'AB', 'A'.repeat(33), 'CU SCI', 'CU/SCI', 'চবি-১', 'CU.SCI'])('refuses %j', (input) => {
    expect(checkDriveCode(input)).toEqual({
      ok: false,
      error: { field: 'code', messageKey: 'validation.VAL-28.invalid' },
    });
  });
});

describe('VAL-29 campus drive name (Q-078)', () => {
  it('tidies spaces and keeps 2–60 characters, Bangla too', () => {
    expect(checkDriveName('  CU   Science Faculty ')).toEqual({ ok: true, value: 'CU Science Faculty' });
    expect(checkDriveName('চবি বিজ্ঞান অনুষদ')).toMatchObject({ ok: true });
    expect(checkDriveName('ab')).toMatchObject({ ok: true });
    expect(checkDriveName('x'.repeat(60))).toMatchObject({ ok: true });
  });
  it.each(['', ' a ', 'x'.repeat(61)])('refuses %j', (input) => {
    expect(checkDriveName(input)).toEqual({
      ok: false,
      error: { field: 'name', messageKey: 'validation.VAL-29.invalid' },
    });
  });
});
