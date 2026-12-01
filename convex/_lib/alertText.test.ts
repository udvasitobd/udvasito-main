import { describe, expect, it } from 'vitest';

import { formatDhakaDeadline } from '../../src/lib/dates';

import {
  applicationReviewText,
  componentText,
  donationPromptText,
  donorAlertText,
  fill,
  groupText,
  kmText,
  noDonorYetText,
  noLongerNeededText,
  nowConfirmedText,
  eligibleAgainText,
  pauseEndedText,
  requestsMergedText,
  reviewItemText,
  statusNoticeText,
  stillAvailableText,
  stillComingText,
  volunteerReviewText,
} from './alertText';

/** 27 Nov 2026, 10:00 in Dhaka. */
const NOW = Date.UTC(2026, 10, 27, 4, 0);
const NOON = Date.UTC(2026, 10, 27, 6, 0);

describe('alert words (specs §6.8)', () => {
  it('fills placeholders and leaves unknown ones visible', () => {
    expect(fill('{{a}} and {{b}}', { a: '1' })).toBe('1 and {{b}}');
  });

  it('writes groups as on the chips, components and distances in the reader’s language', () => {
    expect(groupText('A-', 'en')).toBe('A−');
    expect(groupText('any', 'bn')).toBe('যেকোনো গ্রুপ (রিপ্লেসমেন্ট ডোনার)');
    expect(componentText('platelets', 'en')).toBe('Platelets');
    expect(componentText('whole_blood', 'bn')).toBe('সম্পূর্ণ রক্ত');
    expect(kmText(3.24, 'en')).toBe('3.2');
    expect(kmText(12.6, 'en')).toBe('13');
    expect(kmText(3.24, 'bn')).toBe('৩.২');
  });

  it('NTF-01 in English, urgent', () => {
    const text = donorAlertText(
      {
        urgency: 'now',
        bloodGroup: 'B+',
        component: 'whole_blood',
        place: 'Chattogram Medical College Hospital',
        units: 2,
        neededBy: NOON,
        km: 3.24,
      },
      'en',
      NOW,
    );
    expect(text).toEqual({
      title: 'URGENT · B+ Whole blood needed · Chattogram Medical College Hospital',
      body: '2 bag(s) by 12:00 PM · 3.2 km. Tap to answer.',
    });
  });

  it('NTF-01 in Bangla, not urgent, another day', () => {
    const tomorrow = NOON + 24 * 60 * 60 * 1000;
    const text = donorAlertText(
      {
        urgency: 'later',
        bloodGroup: 'O-',
        component: 'platelets',
        place: 'চমেক',
        units: 1,
        neededBy: tomorrow,
        km: 12,
      },
      'bn',
      NOW,
    );
    expect(text.title).toBe('O− প্লাটিলেট প্রয়োজন · চমেক');
    expect(text.body).toBe(
      `১ ব্যাগ, ${formatDhakaDeadline(tomorrow, NOW, 'bn')}-এর মধ্যে · ১২ কিমি। উত্তর দিতে ট্যাপ করুন।`,
    );
    expect(text.body).not.toMatch(/[0-9]|\{\{/);
  });

  it('NTF-09 names the group and the place, in the donor’s language', () => {
    expect(noLongerNeededText('AB-', 'Chattogram Medical College Hospital', 'fulfilled', 'en')).toEqual({
      title: 'No longer needed — thank you',
      body: 'The AB− request at Chattogram Medical College Hospital has been arranged.',
    });
    expect(noLongerNeededText('B+', 'চমেক', 'fulfilled', 'bn').body).toBe('চমেক-এর B+ অনুরোধটির ব্যবস্থা হয়ে গেছে।');
  });

  it('NTF-19 tells each family its side of a merge (Q-076)', () => {
    expect(requestsMergedText('AB-', 'Chattogram Medical College Hospital', 'from', 'en')).toEqual({
      title: 'Your request was joined with another',
      body: 'A volunteer found another AB− request at Chattogram Medical College Hospital for the same patient. Donors are now gathered there.',
    });
    expect(requestsMergedText('B+', 'চমেক', 'into', 'bn')).toEqual({
      title: 'আপনার রোগীর আরেকটি অনুরোধ আপনারটির সঙ্গে যুক্ত হয়েছে',
      body: 'সেখানে সাড়া দেওয়া রক্তদাতারা এখন চমেক-এ আপনার B+ অনুরোধে সাহায্য করছেন।',
    });
  });

  it('NTF-09 after "No longer needed" does not say it was arranged (Q-023)', () => {
    expect(noLongerNeededText('O+', 'Parkview Hospital', 'not_needed', 'en')).toEqual({
      title: 'No longer needed — thank you',
      body: 'The O+ request at Parkview Hospital is no longer needed. Thank you for being ready.',
    });
    expect(noLongerNeededText('O+', 'চমেক', 'not_needed', 'bn').body).toBe(
      'চমেক-এর O+ অনুরোধটির আর প্রয়োজন নেই। প্রস্তুত থাকার জন্য ধন্যবাদ।',
    );
  });
});

describe('NTF-07 — no donor yet (specs §6.8)', () => {
  it('names the group and the place, and how long the family has waited', () => {
    expect(noDonorYetText('A-', 'Max Hospital', 50, 'en')).toEqual({
      title: 'No donor yet: A− at Max Hospital',
      body: 'Waiting 50 min. Can you help?',
    });
    expect(noDonorYetText('B+', 'ম্যাক্স হাসপাতাল', 50, 'bn')).toEqual({
      title: 'এখনো রক্তদাতা নেই: ম্যাক্স হাসপাতাল-এ B+',
      body: '৫০ মিনিট ধরে অপেক্ষায়। সাহায্য করতে পারবেন?',
    });
  });

  it('"Not sure" and "Any group" in words', () => {
    expect(noDonorYetText('not_sure', 'Kotwali', 15, 'en').title).toBe('No donor yet: Not sure at Kotwali');
    expect(noDonorYetText('any', 'Kotwali', 15, 'en').title).toBe(
      'No donor yet: Any group (replacement donor) at Kotwali',
    );
  });
});

describe('NTF-10 — "Did the donation happen?" (specs §6.8)', () => {
  it('the same words for the family and the donor, in their language', () => {
    expect(donationPromptText('en')).toEqual({
      title: 'Did the donation happen?',
      body: 'One tap helps us count real donations.',
    });
    expect(donationPromptText('bn')).toEqual({
      title: 'রক্তদান কি হয়েছে?',
      body: 'এক ট্যাপে আমরা আসল রক্তদান গুনতে পারি।',
    });
  });
});

describe('NTF-08 and NTF-16 — after a "yes" (specs §6.8)', () => {
  it('"Still coming?" names the place, in the donor’s language', () => {
    expect(stillComingText('Max Hospital', 'en')).toEqual({
      title: 'Still coming to Max Hospital?',
      body: 'Tap to answer — the family is waiting.',
    });
    expect(stillComingText('ম্যাক্স হাসপাতাল', 'bn')).toEqual({
      title: 'আপনি কি ম্যাক্স হাসপাতাল-এ আসছেন?',
      body: 'উত্তর দিতে ট্যাপ করুন — পরিবারটি অপেক্ষা করছে।',
    });
  });

  it('a standby donor moved up: the group and the place', () => {
    expect(nowConfirmedText('O-', 'Max Hospital', 'en')).toEqual({
      title: "You're now confirmed: O− at Max Hospital",
      body: 'Please contact the family now.',
    });
    expect(nowConfirmedText('B+', 'ম্যাক্স হাসপাতাল', 'bn').title).toBe('আপনি এখন নিশ্চিত: ম্যাক্স হাসপাতাল-এ B+');
    expect(nowConfirmedText('not_sure', 'Kotwali', 'en').title).toBe("You're now confirmed: Not sure at Kotwali");
  });
});

describe('NTF-13 — "Your pause has ended" (specs §6.8)', () => {
  it("in the donor's language", () => {
    expect(pauseEndedText('en')).toEqual({ title: 'Your pause has ended', body: "You'll receive requests again." });
    expect(pauseEndedText('bn')).toEqual({ title: 'আপনার বিরতি শেষ', body: 'আবার অনুরোধ পাবেন।' });
  });
});

describe('NTF-11 and NTF-12 — helpful reminders (specs §6.8, Q-084)', () => {
  it('“You can donate again from today” in the donor’s language', () => {
    expect(eligibleAgainText('en')).toEqual({
      title: 'You can donate again from today',
      body: 'Thank you for staying ready.',
    });
    expect(eligibleAgainText('bn')).toEqual({
      title: 'আজ থেকে আবার রক্ত দিতে পারবেন',
      body: 'প্রস্তুত থাকার জন্য ধন্যবাদ।',
    });
  });

  it('“Still available to donate?” in the donor’s language', () => {
    expect(stillAvailableText('en')).toEqual({
      title: 'Still available to donate?',
      body: 'Tap to confirm in one second.',
    });
    expect(stillAvailableText('bn')).toEqual({
      title: 'এখনো রক্ত দিতে প্রস্তুত?',
      body: 'এক সেকেন্ডে নিশ্চিত করতে ট্যাপ করুন।',
    });
  });
});

describe('NTF-17 — a new report to review (specs §6.8)', () => {
  it("names the reason in the admin's language", () => {
    expect(reviewItemText('money', 'en')).toEqual({ title: 'New item to review', body: 'Asked for money' });
    expect(reviewItemText('fake', 'bn')).toEqual({ title: 'পর্যালোচনার জন্য নতুন বিষয়', body: 'ভুয়া অনুরোধ' });
  });
});

describe('NTF-17 — a volunteer application to review (Q-041)', () => {
  it("names the People tab in the admin's language", () => {
    expect(applicationReviewText('en')).toEqual({ title: 'New item to review', body: 'Volunteer applications' });
    expect(applicationReviewText('bn')).toEqual({ title: 'পর্যালোচনার জন্য নতুন বিষয়', body: 'স্বেচ্ছাসেবক আবেদন' });
  });
});

describe('NTF-15 — the volunteer decision (specs §6.8)', () => {
  it('has its own title for a rejection', () => {
    expect(volunteerReviewText('en', 'approve')).toEqual({
      title: 'Volunteer application approved',
      body: 'Open UDVASITO to start.',
    });
    expect(volunteerReviewText('bn', 'reject')).toEqual({
      title: 'স্বেচ্ছাসেবক আবেদনের হালনাগাদ',
      body: 'শুরু করতে উদ্ভাসিত খুলুন।',
    });
  });
});

describe('NTF-14 — a status change by an admin (Q-043)', () => {
  it('says what happened and why', () => {
    expect(statusNoticeText('en', 'suspended', 'Asked a donor for money')).toEqual({
      title: 'Message from UDVASITO',
      body: 'Your account is suspended: Asked a donor for money',
    });
    expect(statusNoticeText('en', 'banned', 'Repeated fake requests').body).toBe(
      'Your account is closed: Repeated fake requests',
    );
    expect(statusNoticeText('bn', 'active', 'পর্যালোচনা শেষ')).toEqual({
      title: 'উদ্ভাসিতের বার্তা',
      body: 'আপনার অ্যাকাউন্ট আবার সক্রিয়: পর্যালোচনা শেষ',
    });
  });
});
