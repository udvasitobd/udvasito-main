import { describe, expect, it } from 'vitest';

import {
  allowedDecisions,
  decisionEffects,
  offersLift,
  queueOrder,
  suspendDaysValid,
  type ItemFacts,
} from './moderation';

const facts = (over: Partial<ItemFacts> = {}): ItemFacts => ({
  subjectStatus: 'active',
  subjectIsCaller: false,
  mayManageSubject: true,
  requestOfSubject: false,
  requestHidden: false,
  accountPausedHere: false,
  revealsPausedHere: false,
  ...over,
});

describe('SCR-A03 decisions offered', () => {
  it('an active member: dismiss, warn, suspend, ban', () => {
    expect(allowedDecisions(facts())).toEqual(['dismiss', 'warn', 'suspend', 'ban']);
  });

  it('their own request can be hidden; a hidden one not again', () => {
    expect(allowedDecisions(facts({ requestOfSubject: true }))).toContain('hide_request');
    expect(allowedDecisions(facts({ requestOfSubject: true, requestHidden: true }))).not.toContain('hide_request');
  });

  it('a frozen account can be suspended, banned or restored', () => {
    expect(allowedDecisions(facts({ subjectStatus: 'frozen' }))).toEqual([
      'dismiss',
      'warn',
      'suspend',
      'ban',
      'restore',
    ]);
    expect(allowedDecisions(facts({ subjectStatus: 'banned' }))).toEqual(['dismiss', 'warn', 'restore']);
    expect(allowedDecisions(facts({ subjectStatus: 'suspended' }))).toEqual(['dismiss', 'warn', 'ban', 'restore']);
  });

  it('someone this admin may not manage: no status change', () => {
    expect(allowedDecisions(facts({ mayManageSubject: false, requestOfSubject: true }))).toEqual([
      'dismiss',
      'warn',
      'hide_request',
    ]);
  });

  it('a deletion or age block is left alone; nothing about yourself', () => {
    expect(allowedDecisions(facts({ subjectStatus: 'deletion_pending' }))).toEqual(['dismiss']);
    expect(allowedDecisions(facts({ subjectStatus: 'underage_blocked' }))).toEqual(['dismiss']);
    expect(allowedDecisions(facts({ subjectIsCaller: true }))).toEqual([]);
  });

  it('an item with no person: dismiss only', () => {
    expect(allowedDecisions(facts({ subjectStatus: null, mayManageSubject: false }))).toEqual(['dismiss']);
  });
});

describe('SCR-A03 decision effects', () => {
  const pausedHere = facts({ subjectStatus: 'frozen', accountPausedHere: true, requestOfSubject: true });

  it('dismiss without a pause tells nobody', () => {
    expect(decisionEffects('dismiss', facts(), true)).toEqual({
      hideRequest: false,
      unhideRequest: false,
      unpauseReveals: false,
      notice: null,
    });
  });

  it('dismiss lifts this report’s pause when chosen, and says so', () => {
    expect(decisionEffects('dismiss', pausedHere, true)).toMatchObject({ status: 'active', notice: 'restored' });
    expect(decisionEffects('dismiss', pausedHere, false)).toMatchObject({ notice: null });
    expect(decisionEffects('dismiss', pausedHere, false).status).toBeUndefined();
    const reveals = facts({ revealsPausedHere: true, requestOfSubject: true });
    expect(decisionEffects('dismiss', reveals, true)).toMatchObject({
      unpauseReveals: true,
      notice: 'reveals_restored',
    });
  });

  it('a pause from another item is never lifted by this one', () => {
    const elsewhere = facts({ subjectStatus: 'frozen' });
    expect(offersLift('dismiss', elsewhere)).toBe(false);
    expect(decisionEffects('dismiss', elsewhere, true).status).toBeUndefined();
  });

  it('warn always messages; lifts when chosen', () => {
    expect(decisionEffects('warn', facts(), false)).toMatchObject({ notice: 'warned' });
    expect(decisionEffects('warn', pausedHere, true)).toMatchObject({ status: 'active', notice: 'warned' });
  });

  it('hide request: hidden, told; contact pause stays on the closed request', () => {
    const both = facts({ ...pausedHere, revealsPausedHere: true });
    expect(offersLift('hide_request', facts({ revealsPausedHere: true }))).toBe(false);
    expect(decisionEffects('hide_request', both, true)).toEqual({
      status: 'active',
      hideRequest: true,
      unhideRequest: false,
      unpauseReveals: false,
      notice: 'request_removed',
    });
  });

  it('suspend and ban replace the pause; lift is ignored', () => {
    expect(offersLift('suspend', pausedHere)).toBe(false);
    expect(decisionEffects('suspend', pausedHere, true)).toMatchObject({ status: 'suspended', notice: 'suspended' });
    expect(decisionEffects('ban', pausedHere, true)).toMatchObject({ status: 'banned', notice: 'banned' });
  });

  it('restore: active again, request shown again, contact details back', () => {
    const f = facts({
      subjectStatus: 'suspended',
      requestOfSubject: true,
      requestHidden: true,
      revealsPausedHere: true,
    });
    expect(decisionEffects('restore', f, false)).toEqual({
      status: 'active',
      hideRequest: false,
      unhideRequest: true,
      unpauseReveals: true,
      notice: 'restored',
    });
  });
});

describe('SCR-A02 order and suspension length', () => {
  it('open first by severity then age; decided newest first', () => {
    const items = [
      { id: 'a', status: 'open' as const, severity: 'low' as const, createdAt: 1, decidedAt: null },
      { id: 'b', status: 'decided' as const, severity: 'high' as const, createdAt: 2, decidedAt: 10 },
      { id: 'c', status: 'open' as const, severity: 'high' as const, createdAt: 5, decidedAt: null },
      { id: 'd', status: 'open' as const, severity: 'high' as const, createdAt: 3, decidedAt: null },
      { id: 'e', status: 'decided' as const, severity: 'low' as const, createdAt: 1, decidedAt: 20 },
    ];
    expect(queueOrder(items).map((i) => i.id)).toEqual(['d', 'c', 'a', 'e', 'b']);
  });

  it('1 to 30 whole days', () => {
    expect(suspendDaysValid(1)).toBe(true);
    expect(suspendDaysValid(30)).toBe(true);
    expect(suspendDaysValid(0)).toBe(false);
    expect(suspendDaysValid(31)).toBe(false);
    expect(suspendDaysValid(2.5)).toBe(false);
    expect(suspendDaysValid(undefined)).toBe(false);
  });
});
