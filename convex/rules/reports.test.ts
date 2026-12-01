import { describe, expect, it } from 'vitest';

import { blockByDefault, reportAutoAction, reportSeverity, type ReportLink } from './reports';
import { REPORT_REASONS } from './validation';

describe('blockByDefault (SCR-C01)', () => {
  it('is on for money and harassment only', () => {
    expect(REPORT_REASONS.filter(blockByDefault)).toEqual(['money', 'harassment']);
  });
});

describe('reportAutoAction (PRD §5.8)', () => {
  const links: ReportLink[] = ['requester', 'fromLink', 'donor', 'volunteer', 'none'];

  it('"Asked for money" freezes the account of anyone met through the request', () => {
    expect(reportAutoAction({ reason: 'money', link: 'requester', reporterConfirmed: false })).toBe('account_frozen');
    expect(reportAutoAction({ reason: 'money', link: 'donor', reporterConfirmed: false })).toBe('account_frozen');
    expect(reportAutoAction({ reason: 'money', link: 'volunteer', reporterConfirmed: false })).toBe('account_frozen');
  });

  it('"Fake request" pauses contact details only when a confirmed donor reports the requester', () => {
    expect(reportAutoAction({ reason: 'fake', link: 'requester', reporterConfirmed: true })).toBe('reveals_frozen');
    expect(reportAutoAction({ reason: 'fake', link: 'requester', reporterConfirmed: false })).toBeUndefined();
    expect(reportAutoAction({ reason: 'fake', link: 'donor', reporterConfirmed: true })).toBeUndefined();
    expect(reportAutoAction({ reason: 'fake', link: 'volunteer', reporterConfirmed: true })).toBeUndefined();
  });

  it('harassment and other freeze nothing; nothing freezes without a link', () => {
    for (const link of links) {
      for (const reporterConfirmed of [true, false]) {
        expect(reportAutoAction({ reason: 'harassment', link, reporterConfirmed })).toBeUndefined();
        expect(reportAutoAction({ reason: 'other', link, reporterConfirmed })).toBeUndefined();
      }
    }
    for (const reason of REPORT_REASONS) {
      expect(reportAutoAction({ reason, link: 'none', reporterConfirmed: true })).toBeUndefined();
    }
  });

  it('someone who answered from a shared link freezes nothing on their own (Q-077: anyone can answer a link)', () => {
    for (const reason of REPORT_REASONS) {
      for (const reporterConfirmed of [true, false]) {
        expect(reportAutoAction({ reason, link: 'fromLink', reporterConfirmed })).toBeUndefined();
      }
    }
  });
});

describe('reportSeverity', () => {
  it('money and any freeze are high; fake and harassment medium; other low', () => {
    expect(reportSeverity('money', undefined)).toBe('high');
    expect(reportSeverity('money', 'account_frozen')).toBe('high');
    expect(reportSeverity('fake', 'reveals_frozen')).toBe('high');
    expect(reportSeverity('fake', undefined)).toBe('medium');
    expect(reportSeverity('harassment', undefined)).toBe('medium');
    expect(reportSeverity('other', undefined)).toBe('low');
  });
});
