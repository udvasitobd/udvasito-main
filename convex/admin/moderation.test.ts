/**
 * `admin.moderation.*` (specs SCR-A02, SCR-A03, §6.4; story A02; Q-064): admins only, one world; every decision writes
 * audit and tells the person (except a Dismiss that changes nothing they could see); pauses are lifted only as chosen;
 * Hide request closes and hides; nobody decides an item about themselves (P5 Definition of Done).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import { readAppError } from '../_lib/errors';
import {
  donor,
  insertProfile,
  postRequest,
  pushesTo,
  setupMatching,
  signIn,
  withPushToken,
  type MatchPlaces,
  type T,
} from '../test.setup';

const SEC = 1000;
const DAY = 24 * 60 * 60 * SEC;
const PHONE = /(?:\+?88)?01[3-9]\d{8}/;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 10, 29, 4, 0)); // Sun 29 Nov, 10:00 in Dhaka
});
afterEach(() => {
  vi.useRealTimers();
});

async function codeOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error)?.code ?? `non-app error: ${String(error)}`;
  }
}

let people = 0;
async function signedInDonor(t: T, where: MatchPlaces) {
  people += 1;
  const { as, userId } = await signIn(t, `mod-donor${people}@example.com`);
  return { as, ...(await donor(t, where, { authUserId: userId })) };
}
async function signedIn(t: T, role: 'member' | 'admin' | 'superadmin', isDemo = false) {
  people += 1;
  const { as, userId } = await signIn(t, `mod-${role}${people}@example.com`);
  const profileId = await insertProfile(t, userId, { role, isDemo });
  return { as, profileId };
}

const profileOf = async (t: T, id: Id<'profiles'>) => (await t.run((ctx) => ctx.db.get(id)))!;
const requestOf = async (t: T, id: Id<'requests'>) => (await t.run((ctx) => ctx.db.get(id)))!;
const itemsOf = (t: T) => t.run((ctx) => ctx.db.query('moderationItems').collect());
const audits = async (t: T, action: string) =>
  (await t.run((ctx) => ctx.db.query('auditLog').collect())).filter((row) => row.action === action);
const alerts = async (t: T, recipientId: Id<'profiles'>, template: string) =>
  (await t.run((ctx) => ctx.db.query('notifications').collect())).filter(
    (n) => n.recipientId === recipientId && n.template === template,
  );

/**
 * A 1-bag request from a family; donor `a` said yes (confirmed), donor `b` was alerted. An admin and a super-admin.
 */
async function scene() {
  const { t, where } = await setupMatching();
  const a = await signedInDonor(t, where);
  const b = await signedInDonor(t, where);
  const admin = await signedIn(t, 'admin');
  const boss = await signedIn(t, 'superadmin');
  const { requestId, as: family } = await postRequest(t, where, { unitsNeeded: 1 });
  vi.advanceTimersByTime(SEC);
  await t.finishInProgressScheduledFunctions();
  await a.as.mutation(api.responses.accept, {
    requestId,
    clientId: `mod-${requestId}`,
    selfCheck: true,
    callMode: 'mutual',
  });
  const familyId = (await requestOf(t, requestId)).requesterId;
  await withPushToken(t, familyId);
  return { t, where, a, b, admin, boss, requestId, family, familyId };
}

/** `a` reports the family: "money" freezes the account, "fake" (a is confirmed) pauses contact details. */
async function report(s: Awaited<ReturnType<typeof scene>>, reason: 'money' | 'fake' | 'other') {
  await s.a.as.mutation(api.reports.create, { subjectId: s.familyId, requestId: s.requestId, reason, block: false });
  const items = await itemsOf(s.t);
  return items[items.length - 1]!._id;
}

describe('admin.moderation — access', () => {
  it('admins only; the practice area never sees real items', async () => {
    const s = await scene();
    const itemId = await report(s, 'other');
    const member = await signedIn(s.t, 'member');
    const decide = { itemId, decision: 'dismiss' as const, reason: 'Checked, nothing wrong' };

    expect(await codeOf(s.t.query(api.admin.moderation.list, { status: 'open' }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(member.as.query(api.admin.moderation.list, { status: 'open' }))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(member.as.query(api.admin.moderation.get, { itemId }))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(member.as.mutation(api.admin.moderation.decide, decide))).toBe('ERR_FORBIDDEN');

    const practice = await signedIn(s.t, 'admin', true);
    expect(await practice.as.query(api.admin.moderation.list, { status: 'open' })).toEqual([]);
    expect(await codeOf(practice.as.query(api.admin.moderation.get, { itemId }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(practice.as.mutation(api.admin.moderation.decide, decide))).toBe('ERR_NOT_FOUND');
    expect((await itemsOf(s.t))[0]).toMatchObject({ status: 'open' });
  });
});

describe('SCR-A02 queue', () => {
  it('waiting items by priority, with the pause they applied; a report alert opens the queue', async () => {
    const s = await scene();
    const other = await report(s, 'other');
    vi.advanceTimersByTime(SEC);
    const money = await report(s, 'money');

    const list = await s.admin.as.query(api.admin.moderation.list, { status: 'open' });
    expect(list.map((i) => i.itemId)).toEqual([money, other]);
    expect(list[0]).toMatchObject({
      type: 'report',
      kind: 'money',
      severity: 'high',
      autoActions: ['account_frozen'],
      reportCount: 1,
      subject: { status: 'frozen' },
      request: { bloodGroup: 'B+', status: 'covered', hidden: false },
    });
    expect(await s.admin.as.query(api.admin.moderation.list, { status: 'open', kind: 'other' })).toMatchObject([
      { itemId: other },
    ]);
    expect(await s.admin.as.query(api.admin.moderation.list, { status: 'decided' })).toEqual([]);

    await withPushToken(s.t, s.admin.profileId);
    await report(s, 'other');
    const pushes = await pushesTo(s.t, s.admin.profileId);
    expect(pushes.map((p) => p.data)).toEqual(
      expect.arrayContaining([expect.objectContaining({ url: '/admin/moderation' })]),
    );
  });
});

describe('SCR-A03 item', () => {
  it('shows the reports, the request, the person and the audit log; decisions the server allows', async () => {
    const s = await scene();
    const itemId = await report(s, 'money');
    const item = await s.admin.as.query(api.admin.moderation.get, { itemId });
    expect(item).toMatchObject({
      type: 'report',
      kind: 'money',
      status: 'open',
      decided: null,
      autoActions: ['account_frozen'],
      reports: [{ reason: 'money', autoAction: 'account_frozen', reporterId: s.a.profileId }],
      request: { requestId: s.requestId, bloodGroup: 'B+', hidden: false, revealsFrozen: false },
      subject: { profileId: s.familyId, status: 'frozen', counts: { requests: 1, reports: 1, otherOpen: 0 } },
      can: {
        decisions: ['dismiss', 'warn', 'hide_request', 'suspend', 'ban', 'restore'],
        lift: ['dismiss', 'warn', 'hide_request'],
        notifies: ['warn', 'hide_request', 'suspend', 'ban', 'restore'],
        ownItem: false,
      },
    });
    expect(item.trail.map((row) => row.action)).toContain('account_frozen_auto');
    expect(JSON.stringify(item)).not.toMatch(PHONE);
  });

  it('nobody decides an item about themselves', async () => {
    const s = await scene();
    await s.family.mutation(api.reports.create, { subjectId: s.admin.profileId, reason: 'harassment', block: false });
    const itemId = (await itemsOf(s.t))[0]!._id;
    const view = await s.admin.as.query(api.admin.moderation.get, { itemId });
    expect(view.can).toMatchObject({ decisions: [], ownItem: true });
    expect(
      await codeOf(
        s.admin.as.mutation(api.admin.moderation.decide, {
          itemId,
          decision: 'dismiss',
          reason: 'About me, so I close it',
        }),
      ),
    ).toBe('ERR_FORBIDDEN');
    // Another admin may; only a super-admin could change an admin's status.
    const other = await s.boss.as.query(api.admin.moderation.get, { itemId });
    expect(other.can.decisions).toEqual(['dismiss', 'warn', 'suspend', 'ban']);
  });
});

describe('SCR-A03 decisions', () => {
  it('Dismiss lifts this report’s freeze when chosen: active again, told, audited; decided once', async () => {
    const s = await scene();
    const itemId = await report(s, 'money');
    await s.admin.as.mutation(api.admin.moderation.decide, {
      itemId,
      decision: 'dismiss',
      reason: 'The family explained; no money asked',
      lift: true,
    });
    expect(await profileOf(s.t, s.familyId)).toMatchObject({ status: 'active' });
    expect((await itemsOf(s.t))[0]).toMatchObject({
      status: 'decided',
      decision: 'dismiss',
      decisionReason: 'The family explained; no money asked',
      decidedBy: s.admin.profileId,
    });
    const [push] = await pushesTo(s.t, s.familyId);
    expect(push?.title).toBe('Message from UDVASITO');
    expect(push?.body).toBe('Your account is active again: The family explained; no money asked');
    expect(push?.data).toMatchObject({ url: '/account-status' });
    expect((await audits(s.t, 'moderation_decided')).map((r) => [r.targetId, r.meta])).toEqual([
      [
        itemId,
        expect.objectContaining({ decision: 'dismiss', kind: 'money', accountLifted: true, revealsLifted: false }),
      ],
    ]);
    expect((await audits(s.t, 'status_changed')).map((r) => r.meta)).toEqual([
      { from: 'frozen', to: 'active', moderationItemId: itemId },
    ]);
    const events = await s.t.run((ctx) => ctx.db.query('events').collect());
    expect(events.filter((e) => e.name === 'moderation_decided').map((e) => e.props)).toEqual([
      { decision: 'dismiss' },
    ]);

    const again = s.boss.as.mutation(api.admin.moderation.decide, { itemId, decision: 'ban', reason: 'Second look' });
    expect(await codeOf(again)).toBe('ERR_VALIDATION');
    expect(await s.admin.as.query(api.admin.moderation.list, { status: 'decided' })).toMatchObject([
      { itemId, decision: 'dismiss' },
    ]);
  });

  it('Dismiss that lifts nothing tells nobody (the person never learns they were reported)', async () => {
    const s = await scene();
    const itemId = await report(s, 'other');
    await s.admin.as.mutation(api.admin.moderation.decide, { itemId, decision: 'dismiss', reason: 'Nothing wrong' });
    expect(await alerts(s.t, s.familyId, 'NTF-14')).toEqual([]);
    expect(await audits(s.t, 'moderation_decided')).toHaveLength(1);

    // Kept frozen when the admin chooses not to lift.
    const money = await report(s, 'money');
    await s.admin.as.mutation(api.admin.moderation.decide, {
      itemId: money,
      decision: 'dismiss',
      reason: 'Waiting for the other report',
      lift: false,
    });
    expect(await profileOf(s.t, s.familyId)).toMatchObject({ status: 'frozen' });
    expect(await alerts(s.t, s.familyId, 'NTF-14')).toEqual([]);
  });

  it('Warn on a "fake request" report: told; contact details stay paused unless lifted', async () => {
    const s = await scene();
    const itemId = await report(s, 'fake');
    expect((await requestOf(s.t, s.requestId)).revealsFrozen).toBe(true);
    await s.admin.as.mutation(api.admin.moderation.decide, {
      itemId,
      decision: 'warn',
      reason: 'Please give the real hospital',
      lift: false,
    });
    expect((await requestOf(s.t, s.requestId)).revealsFrozen).toBe(true);
    const [push] = await pushesTo(s.t, s.familyId);
    expect(push?.body).toBe('Warning: Please give the real hospital');

    const second = await report(s, 'other');
    await s.admin.as.mutation(api.admin.moderation.decide, { itemId: second, decision: 'warn', reason: 'Second' });
    // The pause came from the first item, so the second cannot lift it.
    expect((await requestOf(s.t, s.requestId)).revealsFrozen).toBe(true);
  });

  it('Hide request closes it as removed, tells donors and the family; it cannot be reopened', async () => {
    const s = await scene();
    const itemId = await report(s, 'fake');
    await s.admin.as.mutation(api.admin.moderation.decide, {
      itemId,
      decision: 'hide_request',
      reason: 'Not a real patient',
    });
    expect(await requestOf(s.t, s.requestId)).toMatchObject({
      status: 'closed',
      closeReason: 'removed',
      hiddenByModerator: true,
    });
    expect(await alerts(s.t, s.a.profileId, 'NTF-09')).toHaveLength(1);
    expect(await alerts(s.t, s.b.profileId, 'NTF-09')).toHaveLength(1);
    const [push] = await pushesTo(s.t, s.familyId);
    expect(push?.body).toBe('Your request was removed: Not a real patient');
    expect(push?.data).toMatchObject({ url: `/request/${s.requestId}` });
    expect(await codeOf(s.family.mutation(api.requests.reopen, { requestId: s.requestId }))).toBe('ERR_REQUEST_CLOSED');
    // No "Did the donation happen?" for a removed request.
    vi.advanceTimersByTime(3 * DAY);
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await alerts(s.t, s.familyId, 'NTF-12')).toEqual([]);
  });

  it('Suspend for 1–30 days; only the decisions allowed now; an admin only by a super-admin', async () => {
    const s = await scene();
    const itemId = await report(s, 'money');
    const decide = (as: typeof s.admin.as, args: Record<string, unknown>) =>
      as.mutation(api.admin.moderation.decide, { itemId, reason: 'Asked two donors for bKash', ...args } as never);
    expect(await codeOf(decide(s.admin.as, { decision: 'suspend' }))).toBe('ERR_VALIDATION');
    expect(await codeOf(decide(s.admin.as, { decision: 'suspend', suspendDays: 31 }))).toBe('ERR_VALIDATION');
    expect(await codeOf(decide(s.admin.as, { decision: 'suspend', reason: '  ' }))).toBe('ERR_VALIDATION');

    await decide(s.admin.as, { decision: 'suspend', suspendDays: 7 });
    const family = await profileOf(s.t, s.familyId);
    expect(family).toMatchObject({ status: 'suspended', statusReason: 'Asked two donors for bKash' });
    // convex-test may move its clock on by a millisecond between writes.
    expect(family.statusUntil! - (Date.now() + 7 * DAY)).toBeLessThan(SEC);
    expect(family.statusUntil! - (Date.now() + 7 * DAY)).toBeGreaterThanOrEqual(-SEC);
    const [push] = await pushesTo(s.t, s.familyId);
    expect(push?.body).toBe('Your account is suspended: Asked two donors for bKash');

    // An item about an admin: an admin cannot ban them, a super-admin can.
    await s.b.as.mutation(api.reports.create, { subjectId: s.admin.profileId, reason: 'other', block: false });
    const aboutAdmin = (await itemsOf(s.t)).find((i) => i.subjectId === s.admin.profileId)!._id;
    const other = await signedIn(s.t, 'admin');
    const ban = { itemId: aboutAdmin, decision: 'ban' as const, reason: 'Abuse of the panel' };
    expect(await codeOf(other.as.mutation(api.admin.moderation.decide, ban))).toBe('ERR_VALIDATION');
    await s.boss.as.mutation(api.admin.moderation.decide, ban);
    expect(await profileOf(s.t, s.admin.profileId)).toMatchObject({ status: 'banned' });
  });

  it('Restore: active again, request shown again, contact details back', async () => {
    const s = await scene();
    const fake = await report(s, 'fake');
    await s.t.run((ctx) => ctx.db.patch(s.familyId, { status: 'suspended', statusUntil: Date.now() + DAY }));
    await s.admin.as.mutation(api.admin.moderation.decide, { itemId: fake, decision: 'restore', reason: 'Mistake' });
    expect(await profileOf(s.t, s.familyId)).toMatchObject({ status: 'active' });
    expect((await profileOf(s.t, s.familyId)).statusUntil).toBeUndefined();
    expect((await requestOf(s.t, s.requestId)).revealsFrozen).toBe(false);
    expect((await audits(s.t, 'moderation_decided'))[0]?.meta).toMatchObject({
      decision: 'restore',
      revealsLifted: true,
    });
  });
});
