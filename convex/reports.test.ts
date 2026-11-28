/**
 * Report & block (specs SCR-C01, §6 `reports.create`, `blocks.create` / `remove`; PRD §5.8, F-801; story D08; G6;
 * Q-035): the automatic freezes, the moderation queue and NTF-17, what a block does, and that a frozen account cannot
 * post but can still view its own request (P2 Definition of Done).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import {
  donor,
  insertProfile,
  postRequest,
  requestArgs,
  setupMatching,
  signIn,
  type DonorOptions,
  type MatchPlaces,
  type T,
} from './test.setup';

const SEC = 1000;
const DAY = 24 * 60 * 60 * SEC;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 10, 28, 4, 0)); // Sat 28 Nov, 10:00 in Dhaka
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

async function advanceTo(t: T, at: number) {
  vi.advanceTimersByTime(Math.max(0, at - Date.now()));
  await t.finishInProgressScheduledFunctions();
}

type Donor = Awaited<ReturnType<typeof signedInDonor>>;
let people = 0;
async function signedInDonor(t: T, where: MatchPlaces, options: DonorOptions = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `report${people}@example.com`);
  return { as, ...(await donor(t, where, { authUserId: userId, ...options })) };
}

async function signedInAdmin(t: T, isDemo = false) {
  people += 1;
  const { as, userId } = await signIn(t, `admin${people}@example.com`);
  const profileId = await insertProfile(t, userId, { role: 'admin', isDemo });
  return { as, profileId };
}

let taps = 0;
const yes = (d: Donor, requestId: Id<'requests'>) => {
  taps += 1;
  return d.as.mutation(api.responses.accept, {
    requestId,
    clientId: `report-${String(taps).padStart(4, '0')}`,
    selfCheck: true,
    callMode: 'mutual',
  });
};

const profileOf = async (t: T, id: Id<'profiles'>) => (await t.run((ctx) => ctx.db.get(id)))!;
const requestOf = async (t: T, id: Id<'requests'>) => (await t.run((ctx) => ctx.db.get(id)))!;
const rows = <N extends 'reports' | 'moderationItems' | 'blocks' | 'auditLog'>(t: T, table: N) =>
  t.run((ctx) => ctx.db.query(table).collect());
const alertsTo = (t: T, recipientId: Id<'profiles'>, template: string) =>
  t.run(async (ctx) =>
    (
      await ctx.db
        .query('notifications')
        .withIndex('by_recipient', (q) => q.eq('recipientId', recipientId))
        .collect()
    ).filter((n) => n.template === template),
  );
const eventNames = (t: T) => t.run(async (ctx) => (await ctx.db.query('events').collect()).map((e) => e.name));

/**
 * Two donors, then a 1-bag "Now" request from Karim, published: `a` says yes (confirmed, numbers shared both ways),
 * `b` is alerted and has not answered. An admin is on the team.
 */
async function scene(options: { isDemo?: boolean } = {}) {
  const { t, where } = await setupMatching();
  const isDemo = options.isDemo ?? false;
  const donorOptions: DonorOptions = isDemo ? { isDemo: true, profile: { isDemo: true } } : {};
  const a = await signedInDonor(t, where, donorOptions);
  const b = await signedInDonor(t, where, donorOptions);
  const admin = await signedInAdmin(t, isDemo);
  const { requestId, as: family } = await postRequest(t, where, { unitsNeeded: 1 }, { isDemo });
  await advanceTo(t, Date.now() + SEC);
  await yes(a, requestId);
  const familyId = (await requestOf(t, requestId)).requesterId;
  return { t, where, a, b, admin, requestId, family, familyId };
}

describe('reports.create — access and links', () => {
  it('needs a signed-in, active member; a report naming a request is about someone met through it', async () => {
    const { t, where, a, b, requestId, family, familyId } = await scene();
    const report = { subjectId: familyId, requestId, reason: 'other' as const, block: false };
    expect(await codeOf(t.mutation(api.reports.create, report))).toBe('ERR_UNAUTHENTICATED');

    // Not about yourself; not about someone from the other request (c was never alerted to it).
    expect(await codeOf(family.mutation(api.reports.create, report))).toBe('ERR_NOT_FOUND');
    const c = await signedInDonor(t, where, { bloodGroup: 'O-' });
    expect(await codeOf(c.as.mutation(api.reports.create, report))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(family.mutation(api.reports.create, { ...report, subjectId: c.profileId }))).toBe(
      'ERR_NOT_FOUND',
    );
    // b reports a: two donors are not linked through the request.
    expect(await codeOf(b.as.mutation(api.reports.create, { ...report, subjectId: a.profileId }))).toBe(
      'ERR_NOT_FOUND',
    );

    // The practice area never reaches real people.
    const { as: practice, userId } = await signIn(t, 'practice-report@example.com');
    await insertProfile(t, userId, { isDemo: true });
    expect(await codeOf(practice.mutation(api.reports.create, report))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(practice.mutation(api.reports.create, { ...report, requestId: undefined }))).toBe(
      'ERR_NOT_FOUND',
    );

    // VAL-17: details at most 500 characters.
    expect(await codeOf(b.as.mutation(api.reports.create, { ...report, details: 'x'.repeat(501) }))).toBe(
      'ERR_VALIDATION',
    );
    expect(await rows(t, 'reports')).toEqual([]);

    // A frozen account cannot report.
    await t.run((ctx) => ctx.db.patch(b.profileId, { status: 'frozen' }));
    expect(await codeOf(b.as.mutation(api.reports.create, report))).toBe('ERR_FROZEN');
  });

  it('10 reports a day per person', async () => {
    const { t, b, familyId } = await scene();
    const report = { subjectId: familyId, reason: 'other' as const, block: false };
    for (let i = 0; i < 10; i++) await b.as.mutation(api.reports.create, report);
    expect(await codeOf(b.as.mutation(api.reports.create, report))).toBe('ERR_RATE_LIMITED');
    vi.advanceTimersByTime(DAY);
    expect(await b.as.mutation(api.reports.create, report)).toEqual({});
    expect(await rows(t, 'reports')).toHaveLength(11);
  });
});

describe('"Asked for money" → the account is frozen at once (G-10)', () => {
  it('freezes the requester, queues a high item, tells the admins, blocks; nothing else changes', async () => {
    const { t, a, admin, requestId, familyId } = await scene();
    const result = await a.as.mutation(api.reports.create, {
      subjectId: familyId,
      requestId,
      reason: 'money',
      details: '  Asked me to send bKash first  ',
      block: true,
    });
    expect(result).toEqual({ autoAction: 'account_frozen' });
    expect((await profileOf(t, familyId)).status).toBe('frozen');

    const [item] = await rows(t, 'moderationItems');
    expect(item).toMatchObject({
      type: 'report',
      kind: 'money',
      subjectId: familyId,
      requestId,
      severity: 'high',
      status: 'open',
      isDemo: false,
    });
    expect(await rows(t, 'reports')).toMatchObject([
      {
        reporterId: a.profileId,
        subjectId: familyId,
        requestId,
        reason: 'money',
        details: 'Asked me to send bKash first',
        autoAction: 'account_frozen',
        moderationItemId: item!._id,
        isDemo: false,
      },
    ]);
    expect(await rows(t, 'blocks')).toMatchObject([{ blockerId: a.profileId, blockedId: familyId }]);
    expect((await rows(t, 'auditLog')).filter((r) => r.action === 'account_frozen_auto')).toMatchObject([
      { actorRole: 'system', targetType: 'profile', targetId: familyId },
    ]);
    expect(await eventNames(t)).toEqual(expect.arrayContaining(['account_frozen', 'report_filed']));
    const [ntf] = await alertsTo(t, admin.profileId, 'NTF-17');
    expect(ntf).toMatchObject({ requestId, isDemo: false });
    // The reporter is not told about their own report; only money and fake freeze.
    expect(await alertsTo(t, a.profileId, 'NTF-17')).toEqual([]);
    expect((await requestOf(t, requestId)).revealsFrozen).toBe(false);
  });

  it('a frozen account cannot post but can view its own request — read-only, without numbers', async () => {
    const { where, a, requestId, family, familyId } = await scene();
    expect((await family.query(api.requests.getForOwner, { requestId })).confirmedDonors[0]?.phone).not.toBeNull();
    await a.as.mutation(api.reports.create, { subjectId: familyId, requestId, reason: 'money', block: false });

    expect(await codeOf(family.mutation(api.requests.create, requestArgs(where)))).toBe('ERR_FROZEN');
    expect(await codeOf(family.mutation(api.requests.close, { requestId, reason: 'fulfilled' }))).toBe('ERR_FROZEN');
    const view = await family.query(api.requests.getForOwner, { requestId });
    expect(view.readOnly).toBe(true);
    expect(view.request.requestId).toBe(requestId);
    expect(view.confirmedDonors.map((d) => d.phone)).toEqual([null]);
    const mine = await family.query(api.requests.listMine, {
      status: 'active',
      paginationOpts: { numItems: 1, cursor: null },
    });
    expect(mine.page.map((r) => r.requestId)).toEqual([requestId]);
    // The request itself keeps going, and the confirmed donor still has the family's number.
    expect((await a.as.query(api.responses.getForDonor, { requestId })).requester?.phone).not.toBeNull();
  });

  it('a donor who asked for money is frozen too; a second report freezes nothing more', async () => {
    const { t, a, b, requestId, family, familyId } = await scene();
    expect(
      await family.mutation(api.reports.create, { subjectId: a.profileId, requestId, reason: 'money', block: false }),
    ).toEqual({ autoAction: 'account_frozen' });
    expect((await profileOf(t, a.profileId)).status).toBe('frozen');
    expect(await codeOf(yes(b, requestId))).toBeNull();

    expect(
      await family.mutation(api.reports.create, { subjectId: a.profileId, requestId, reason: 'money', block: false }),
    ).toEqual({});
    expect((await rows(t, 'reports')).map((r) => r.autoAction)).toEqual(['account_frozen', undefined]);
    expect((await rows(t, 'moderationItems')).map((r) => r.subjectId)).toEqual([a.profileId, a.profileId]);
    expect(familyId).not.toBe(a.profileId);
  });

  it('without a request it only goes to the queue', async () => {
    const { t, b, familyId } = await scene();
    expect(await b.as.mutation(api.reports.create, { subjectId: familyId, reason: 'money', block: false })).toEqual({});
    expect((await profileOf(t, familyId)).status).toBe('active');
    expect(await rows(t, 'moderationItems')).toMatchObject([{ kind: 'money', severity: 'high' }]);
  });
});

describe('"Fake request" from a confirmed donor → contact details paused on that request (G-09)', () => {
  it('only a confirmed donor pauses them; the numbers disappear on both sides', async () => {
    const { t, a, b, requestId, family, familyId } = await scene();
    expect(
      await b.as.mutation(api.reports.create, { subjectId: familyId, requestId, reason: 'fake', block: false }),
    ).toEqual({});
    expect((await requestOf(t, requestId)).revealsFrozen).toBe(false);
    expect((await rows(t, 'moderationItems'))[0]).toMatchObject({ kind: 'fake', severity: 'medium' });

    expect(
      await a.as.mutation(api.reports.create, { subjectId: familyId, requestId, reason: 'fake', block: false }),
    ).toEqual({ autoAction: 'reveals_frozen' });
    expect((await requestOf(t, requestId)).revealsFrozen).toBe(true);
    expect((await rows(t, 'moderationItems'))[1]).toMatchObject({ kind: 'fake', severity: 'high' });
    expect((await rows(t, 'auditLog')).filter((r) => r.action === 'reveals_frozen_auto')).toMatchObject([
      { actorRole: 'system', targetType: 'request', targetId: requestId },
    ]);
    const forDonor = await a.as.query(api.responses.getForDonor, { requestId });
    expect(forDonor).toMatchObject({ contactsPaused: true, requester: { phone: null } });
    expect(await family.query(api.requests.getForOwner, { requestId })).toMatchObject({
      revealsFrozen: true,
      confirmedDonors: [{ phone: null }],
    });
    expect((await profileOf(t, familyId)).status).toBe('active');
  });
});

describe('blocks', () => {
  it('blocks.create / remove: signed in, not yourself, same area; twice keeps one row', async () => {
    const { t, a, family, familyId } = await scene();
    expect(await codeOf(t.mutation(api.blocks.create, { profileId: familyId }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.mutation(api.blocks.remove, { profileId: familyId }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(family.mutation(api.blocks.create, { profileId: familyId }))).toBe('ERR_NOT_FOUND');
    const { as: practice, userId } = await signIn(t, 'practice-block@example.com');
    await insertProfile(t, userId, { isDemo: true });
    expect(await codeOf(practice.mutation(api.blocks.create, { profileId: familyId }))).toBe('ERR_NOT_FOUND');

    await a.as.mutation(api.blocks.create, { profileId: familyId });
    await a.as.mutation(api.blocks.create, { profileId: familyId });
    expect(await rows(t, 'blocks')).toHaveLength(1);
    // Lifting someone else's block does nothing.
    await family.mutation(api.blocks.remove, { profileId: a.profileId });
    expect(await rows(t, 'blocks')).toHaveLength(1);
    await a.as.mutation(api.blocks.remove, { profileId: familyId });
    expect(await rows(t, 'blocks')).toEqual([]);
  });

  it('a blocked donor cannot accept (ERR_BLOCKED); their screen says so', async () => {
    const { t, b, requestId, family, familyId } = await scene();
    // The family blocks b from the report sheet ("Harassment", block on).
    expect(
      await family.mutation(api.reports.create, {
        subjectId: b.profileId,
        requestId,
        reason: 'harassment',
        block: true,
      }),
    ).toEqual({});
    expect(await rows(t, 'blocks')).toMatchObject([{ blockerId: familyId, blockedId: b.profileId }]);
    expect(await codeOf(yes(b, requestId))).toBe('ERR_BLOCKED');
    expect((await b.as.query(api.responses.getForDonor, { requestId })).blocked).toBe(true);
  });

  it('a block frees the confirmed place: the first standby donor moves up, nobody blocked does (Q-037)', async () => {
    const { t, where, a, b, requestId, family, familyId } = await scene();
    await yes(b, requestId); // the extra place (S-12)
    const c = await signedInDonor(t, where);
    await t.run(async (ctx) => {
      const response = await ctx.db
        .query('responses')
        .withIndex('by_request_donor', (q) => q.eq('requestId', requestId).eq('donorProfileId', b.donorProfileId))
        .unique();
      // c waits on standby; b is on standby too, behind c, after a block made elsewhere.
      await ctx.db.insert('responses', {
        ...response!,
        _id: undefined,
        _creationTime: undefined,
        donorProfileId: c.donorProfileId,
        donorId: c.profileId,
        state: 'standby',
        acceptedAt: Date.now(),
        confirmedAt: undefined,
      } as never);
      await ctx.db.patch(response!._id, { state: 'standby', acceptedAt: Date.now() + 1, confirmedAt: undefined });
      await ctx.db.insert('blocks', { blockerId: c.profileId, blockedId: familyId });
    });
    // The family blocks a (confirmed) from the report sheet.
    await family.mutation(api.reports.create, { subjectId: a.profileId, requestId, reason: 'other', block: true });

    const states = Object.fromEntries(
      (await t.run((ctx) => ctx.db.query('responses').collect())).map((r) => [r.donorId, r.state]),
    );
    expect(states[a.profileId]).toBe('withdrew'); // released
    expect(states[c.profileId]).toBe('standby'); // blocked: never moves up
    expect(states[b.profileId]).toBe('confirmed'); // the first standby donor nobody blocked
    expect((await eventNames(t)).filter((n) => n === 'donor_withdrew')).toHaveLength(1);
    const view = await family.query(api.requests.getForOwner, { requestId });
    expect(view.confirmedDonors.map((d) => d.profileId)).toEqual([b.profileId]);
    expect(await a.as.query(api.responses.getForDonor, { requestId })).toMatchObject({
      blocked: true,
      requester: null,
    });
  });

  it('a donor who blocks the family leaves their place; the search goes on', async () => {
    const { t, a, requestId, family, familyId } = await scene();
    expect((await requestOf(t, requestId)).status).toBe('covered');
    await a.as.mutation(api.blocks.create, { profileId: familyId });
    expect((await requestOf(t, requestId)).status).toBe('live');
    expect((await family.query(api.requests.getForOwner, { requestId })).confirmedDonors).toEqual([]);
    expect((await a.as.query(api.responses.getForDonor, { requestId })).blocked).toBe(true);
  });

  it('on a closed request the place stays; the two stop seeing each other’s numbers until unblocked', async () => {
    const { a, requestId, family, familyId } = await scene();
    await family.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    expect((await a.as.query(api.responses.getForDonor, { requestId })).requester?.phone).not.toBeNull();
    await a.as.mutation(api.blocks.create, { profileId: familyId });
    expect((await a.as.query(api.responses.getForDonor, { requestId })).requester?.phone).toBeNull();
    expect((await family.query(api.requests.getForOwner, { requestId })).confirmedDonors[0]?.phone).toBeNull();
    await a.as.mutation(api.blocks.remove, { profileId: familyId });
    expect((await family.query(api.requests.getForOwner, { requestId })).confirmedDonors[0]?.phone).not.toBeNull();
  });
});

describe('practice area', () => {
  it('practice reports stay practice: rows marked, practice admins told, real admins not', async () => {
    const { t, a, admin, requestId, familyId } = await scene({ isDemo: true });
    const real = await signedInAdmin(t, false);
    await a.as.mutation(api.reports.create, { subjectId: familyId, requestId, reason: 'money', block: true });
    expect((await profileOf(t, familyId)).status).toBe('frozen');
    expect((await rows(t, 'reports')).map((r) => r.isDemo)).toEqual([true]);
    expect((await rows(t, 'moderationItems')).map((r) => r.isDemo)).toEqual([true]);
    expect(await alertsTo(t, admin.profileId, 'NTF-17')).toMatchObject([{ isDemo: true }]);
    expect(await alertsTo(t, real.profileId, 'NTF-17')).toEqual([]);
  });
});
