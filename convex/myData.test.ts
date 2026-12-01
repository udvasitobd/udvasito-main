/**
 * Privacy & my data (SCR-M07, F-603, story D07, PRD §5.9, Q-049): `profiles.whoHasMyNumber`, `profiles.exportMyData`
 * (own data only, a 24-hour link, 2 a day), `profiles.requestDeletion` / `cancelDeletion`, and the purge S-27 days
 * later (`retention.purge`, `retention.daily`) — which removes exactly the personal data PRD §5.9 lists and keeps the
 * anonymous counts, reveal records, consents and audit log.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, components, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { pushNotifications } from './_lib/push';
import type { MutationCtx } from './_generated/server';
import {
  approvedVolunteer,
  donor,
  insertProfile,
  postRequest,
  setupMatching,
  signIn,
  withPushToken,
  type MatchPlaces,
  type T,
} from './test.setup';

const NOW = Date.UTC(2026, 10, 29, 4, 0); // 10:00 in Dhaka
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const PHONE = /\+?8801\d{9}|01\d{9}/;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return readAppError(error)?.code ?? `non-app error: ${String(error)}`;
  }
  return 'no error';
}

let people = 0;
async function signedInDonor(t: T, where: MatchPlaces, firstName: string) {
  people += 1;
  const { as, userId } = await signIn(t, `mydata-donor${people}@example.com`);
  const ids = await donor(t, where, { authUserId: userId, profile: { firstName, name: `${firstName} Akter` } });
  return { as, userId, ...ids };
}

let taps = 0;
const acceptArgs = (requestId: Id<'requests'>) => {
  taps += 1;
  return {
    requestId,
    clientId: `mydata-tap-${String(taps).padStart(4, '0')}`,
    selfCheck: true as const,
    callMode: 'mutual' as const,
  };
};

/** Karim's 1-bag request (patient Amina, ward, note, his contact number); Nasrin said yes and holds the place. */
async function scene() {
  const { t, where } = await setupMatching();
  const nasrin = await signedInDonor(t, where, 'Nasrin');
  const { requestId, as: karim } = await postRequest(t, where, {
    unitsNeeded: 1,
    note: 'Second floor.',
    ward: 'Ward 4',
  });
  await t.mutation(internal.matching.startRequest, { requestId });
  await nasrin.as.mutation(api.responses.accept, acceptArgs(requestId));
  const karimId = (await t.run((ctx) => ctx.db.get(requestId)))!.requesterId;
  return { t, where, nasrin, karim, karimId, requestId };
}

/**
 * Moves the clock a minute past `ms` and runs what fell due (the push component's own timers too). The test backend
 * moves its own clock by a millisecond per call, so a job planned for "exactly 30 days" is a few ms later.
 */
async function later(t: T, ms: number) {
  vi.advanceTimersByTime(ms + MINUTE);
  await t.finishInProgressScheduledFunctions();
  await t.finishInProgressScheduledFunctions();
}

/**
 * The 03:00 retention run. Waits past ~24.8 days cannot be held by the test's fake timers (they fire at once — the
 * purge then finds the deletion not due and does nothing), so 30-day tests check the outcome after the daily run.
 */
async function dailyRun(t: T) {
  await t.mutation(internal.retention.daily, {});
  await later(t, 0);
}

/** A time the server took from its clock "now + ms" (within the test backend's few milliseconds). */
const about = (at: number) => expect.toSatisfy((value: number) => value >= at && value < at + 5 * MINUTE);

const fileText = (t: T, fileId: Id<'_storage'>) =>
  t.run(async (ctx) => {
    const blob = await ctx.storage.get(fileId);
    return blob ? await blob.text() : null;
  });

const auditOf = (t: T, action: string) =>
  t.run(async (ctx) => (await ctx.db.query('auditLog').collect()).filter((row) => row.action === action));

describe('access', () => {
  it('signed out is refused everywhere; cancelling needs an account that is being deleted', async () => {
    const { t, karim } = await scene();
    expect(await codeOf(t.query(api.profiles.whoHasMyNumber, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.action(api.profiles.exportMyData, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' }))).toBe(
      'ERR_UNAUTHENTICATED',
    );
    expect(await codeOf(t.mutation(api.profiles.cancelDeletion, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(karim.mutation(api.profiles.cancelDeletion, {}))).toBe('ERR_FORBIDDEN');
  });

  it('onboarding not finished → ERR_CONSENT_REQUIRED; a suspended account cannot start a deletion', async () => {
    const { t } = await setupMatching();
    const fresh = await signIn(t, 'mydata-fresh@example.com');
    expect(await codeOf(fresh.as.query(api.profiles.whoHasMyNumber, {}))).toBe('ERR_CONSENT_REQUIRED');
    expect(await codeOf(fresh.as.action(api.profiles.exportMyData, {}))).toBe('ERR_CONSENT_REQUIRED');
    const suspended = await signIn(t, 'mydata-suspended@example.com');
    await insertProfile(t, suspended.userId, { status: 'suspended', statusUntil: NOW + DAY });
    expect(await codeOf(suspended.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' }))).toBe(
      'ERR_FORBIDDEN',
    );
  });
});

describe('the last admin (review of PR #13)', () => {
  it('cannot delete their own account; with another active admin, or in the practice area, they can', async () => {
    const { t } = await setupMatching();
    const adminOf = async (n: number, overrides: Record<string, unknown> = {}) => {
      const { as, userId } = await signIn(t, `mydata-admin${n}@example.com`);
      const profileId = await insertProfile(t, userId, {
        role: n === 1 ? 'superadmin' : 'admin',
        phone: `+8801600000${String(n).padStart(3, '0')}`,
        ...overrides,
      });
      return { as, profileId };
    };
    const first = await adminOf(1);
    const second = await adminOf(2);
    const practice = await adminOf(3, { isDemo: true });

    await second.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' });
    expect(await codeOf(first.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' }))).toBe(
      'ERR_LAST_ADMIN',
    );
    expect((await t.run((ctx) => ctx.db.get(first.profileId)))?.status).toBe('active');
    await practice.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' });
    expect((await t.run((ctx) => ctx.db.get(practice.profileId)))?.status).toBe('deletion_pending');
  });
});

describe('profiles.whoHasMyNumber', () => {
  it('lists who saw my number — first name, role, request date, hospital, until — and never a number', async () => {
    const { t, nasrin, karim, requestId } = await scene();
    const created = (await t.run((ctx) => ctx.db.get(requestId)))!._creationTime;

    const karimSees = await karim.query(api.profiles.whoHasMyNumber, {});
    expect(karimSees).toHaveLength(1);
    expect(karimSees[0]).toMatchObject({
      viewerFirstName: 'Nasrin',
      viewerRole: 'donor',
      requestDate: created,
      hospitalName: { en: 'Max Hospital, Mehedibag', bn: 'Max Hospital, Mehedibag' },
    });
    expect(karimSees[0]!.until).toBeGreaterThan(NOW);

    const nasrinSees = await nasrin.as.query(api.profiles.whoHasMyNumber, {});
    expect(nasrinSees).toHaveLength(1);
    expect(nasrinSees[0]).toMatchObject({ viewerFirstName: 'Karim', viewerRole: 'requester' });
    expect(JSON.stringify([karimSees, nasrinSees])).not.toMatch(PHONE);
  });

  it('is empty for someone whose number nobody got; an admin look-up shows as an admin with no request', async () => {
    const { t, where } = await setupMatching();
    const quiet = await signedInDonor(t, where, 'Mitu');
    expect(await quiet.as.query(api.profiles.whoHasMyNumber, {})).toEqual([]);
    const admin = await approvedVolunteer(t, where, { profile: { role: 'admin', firstName: 'Shila' } });
    await t.run((ctx) =>
      ctx.db.insert('contactReveals', {
        viewerId: admin.profileId,
        subjectId: quiet.profileId,
        subjectRole: 'member',
        reason: 'admin_reveal',
        reasonText: 'Checking a report.',
        expiresAt: NOW + 10 * MINUTE,
        isDemo: false,
      }),
    );
    expect(await quiet.as.query(api.profiles.whoHasMyNumber, {})).toEqual([
      expect.objectContaining({ viewerFirstName: 'Shila', viewerRole: 'admin', requestDate: null, hospitalName: null }),
    ]);
  });
});

describe('profiles.exportMyData', () => {
  it('the file holds the caller’s own data only; the link lives 24 hours; audit-logged', async () => {
    const { t, nasrin, karim, karimId, requestId } = await scene();
    await t.run((ctx) =>
      ctx.db.insert('consents', {
        profileId: karimId,
        kind: 'terms_privacy',
        version: '2026-11-28-pilot',
        lang: 'en',
        acceptedAt: NOW,
      }),
    );

    const { url, expiresAt } = await karim.action(api.profiles.exportMyData, {});
    expect(url).toEqual(expect.any(String));
    expect(expiresAt).toEqual(about(NOW + DAY));
    const [row] = await t.run((ctx) => ctx.db.query('exports').collect());
    expect(row).toMatchObject({ kind: 'my_data', requestedBy: karimId, expiresAt });

    const text = (await fileText(t, row!.fileId))!;
    const file = JSON.parse(text);
    expect(file.profile).toMatchObject({ name: 'Karim Hossain', firstName: 'Karim', phone: '+8801712345678' });
    expect(file.donorProfile).toBeNull();
    expect(file.requests).toHaveLength(1);
    expect(file.requests[0]).toMatchObject({
      patientName: 'Amina Begum',
      ward: 'Ward 4',
      note: 'Second floor.',
      contactPhone: '+8801812345678',
      bloodGroup: 'B+',
      place: { en: 'Max Hospital, Mehedibag' },
    });
    expect(file.responses).toEqual([]);
    expect(file.consents).toEqual([expect.objectContaining({ kind: 'terms_privacy', version: '2026-11-28-pilot' })]);
    // Nobody else: not the donor's name, number or ids, not the request's or anyone's internal ids.
    for (const other of ['Nasrin', nasrin.profileId, nasrin.donorProfileId, requestId, karimId])
      expect(text).not.toContain(other);
    const nasrinPhone = (await t.run((ctx) => ctx.db.get(nasrin.profileId)))!.phone;
    expect(text).not.toContain(nasrinPhone);

    expect(await auditOf(t, 'export_created')).toEqual([
      expect.objectContaining({ actorId: karimId, targetId: karimId }),
    ]);

    // 24 hours later the file and the row are gone.
    await later(t, DAY);
    expect(await t.run((ctx) => ctx.db.query('exports').collect())).toEqual([]);
    expect(await fileText(t, row!.fileId)).toBeNull();
  });

  it('a donor’s file has their donor profile and responses, never the family’s details', async () => {
    const { t, nasrin } = await scene();
    await nasrin.as.action(api.profiles.exportMyData, {});
    const [row] = await t.run((ctx) => ctx.db.query('exports').collect());
    const text = (await fileText(t, row!.fileId))!;
    const file = JSON.parse(text);
    expect(file.profile).toMatchObject({ firstName: 'Nasrin' });
    expect(file.donorProfile).toMatchObject({ bloodGroup: 'B+', thana: { en: 'Kotwali' } });
    expect(file.responses).toEqual([
      expect.objectContaining({ state: 'confirmed', request: expect.objectContaining({ bloodGroup: 'B+' }) }),
    ]);
    expect(file.requests).toEqual([]);
    for (const family of ['Karim', 'Amina', 'Ward 4', 'Second floor', '01812345678'])
      expect(text).not.toContain(family);
  });

  it('two a day: the third is ERR_RATE_LIMITED', async () => {
    const { karim } = await scene();
    await karim.action(api.profiles.exportMyData, {});
    await karim.action(api.profiles.exportMyData, {});
    expect(await codeOf(karim.action(api.profiles.exportMyData, {}))).toBe('ERR_RATE_LIMITED');
  });
});

describe('profiles.requestDeletion', () => {
  it('needs exactly DELETE or মুছুন (VAL-25); then the account is being deleted, due in S-27 days', async () => {
    const { t, nasrin, karim, karimId } = await scene();
    for (const word of ['delete', 'DELETE!', '', 'মুছে'])
      expect(await codeOf(karim.mutation(api.profiles.requestDeletion, { confirmWord: word }))).toBe('ERR_VALIDATION');
    expect((await t.run((ctx) => ctx.db.get(karimId)))!.status).toBe('active');

    const { deleteBy } = await karim.mutation(api.profiles.requestDeletion, { confirmWord: ' DELETE ' });
    expect(deleteBy).toEqual(about(NOW + 30 * DAY));
    const me = await karim.query(api.profiles.me, {});
    expect(me.profile).toMatchObject({
      status: 'deletion_pending',
      deletionRequestedAt: about(NOW),
      deletionDueAt: deleteBy,
    });
    expect(await auditOf(t, 'deletion_requested')).toEqual([
      expect.objectContaining({ actorId: karimId, targetId: karimId }),
    ]);

    // Bangla works the same way.
    const { deleteBy: second } = await nasrin.as.mutation(api.profiles.requestDeletion, { confirmWord: 'মুছুন' });
    expect(second).toEqual(about(NOW + 30 * DAY));
  });

  it('a requester: open requests close as not needed and their number stops showing at once', async () => {
    const { t, nasrin, karim, requestId } = await scene();
    expect((await nasrin.as.query(api.responses.getForDonor, { requestId })).requester?.phone).toMatch(PHONE);
    await karim.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' });
    const request = (await t.run((ctx) => ctx.db.get(requestId)))!;
    expect(request).toMatchObject({ status: 'closed', closeReason: 'not_needed' });
    expect((await nasrin.as.query(api.responses.getForDonor, { requestId })).requester?.phone ?? null).toBeNull();
  });

  it('a donor: no longer matched, the confirmed place goes, and the family no longer sees the number', async () => {
    const { t, nasrin, karim, requestId } = await scene();
    expect((await karim.query(api.requests.getForOwner, { requestId })).confirmedDonors[0]?.phone).toMatch(PHONE);
    await nasrin.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' });
    const [response] = await t.run((ctx) =>
      ctx.db
        .query('responses')
        .withIndex('by_donor_state', (q) => q.eq('donorId', nasrin.profileId))
        .collect(),
    );
    expect(response!.state).toBe('withdrew');
    expect((await t.run((ctx) => ctx.db.get(nasrin.donorProfileId)))!.live).toBe(false);
    expect((await karim.query(api.requests.getForOwner, { requestId })).confirmedDonors).toEqual([]);
  });

  it('a volunteer: off duty and every claim released', async () => {
    const { t, where, requestId } = await scene();
    const volunteer = await approvedVolunteer(t, where, { volunteer: { onDuty: true, onDutySince: NOW } });
    await volunteer.as.mutation(api.volunteers.claim, { requestId });
    expect((await t.run((ctx) => ctx.db.get(volunteer.volunteerProfileId)))!.activeClaims).toBe(1);
    await volunteer.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' });
    expect(await t.run((ctx) => ctx.db.get(volunteer.volunteerProfileId))).toMatchObject({
      onDuty: false,
      activeClaims: 0,
    });
    expect((await t.run((ctx) => ctx.db.get(requestId)))!.claimedByVolunteerId).toBeUndefined();
  });
});

describe('profiles.cancelDeletion', () => {
  it('back to active before the purge; the planned purge then does nothing', async () => {
    const { t, nasrin } = await scene();
    await nasrin.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' });
    await later(t, 3 * DAY);
    await nasrin.as.mutation(api.profiles.cancelDeletion, {});
    expect(await t.run((ctx) => ctx.db.get(nasrin.profileId))).toMatchObject({ status: 'active' });
    expect((await t.run((ctx) => ctx.db.get(nasrin.profileId)))!.deletionRequestedAt).toBeUndefined();
    expect((await t.run((ctx) => ctx.db.get(nasrin.donorProfileId)))!.live).toBe(true);
    expect(await auditOf(t, 'status_changed')).toEqual([
      expect.objectContaining({ actorId: nasrin.profileId, meta: { from: 'deletion_pending', to: 'active' } }),
    ]);

    await later(t, 30 * DAY);
    await dailyRun(t);
    expect(await t.run((ctx) => ctx.db.get(nasrin.profileId))).not.toBeNull();
    expect(await auditOf(t, 'deletion_completed')).toEqual([]);
  });

  it('cancelled and asked again: the first plan does not purge early, the second one does', async () => {
    const { t, nasrin } = await scene();
    await nasrin.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' });
    const first = (await t.run((ctx) => ctx.db.get(nasrin.profileId)))!.deletionRequestedAt!;
    await nasrin.as.mutation(api.profiles.cancelDeletion, {});
    await later(t, 10 * DAY);
    await nasrin.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' });
    await later(t, 20 * DAY); // day 30 of the first request: its plan fires and finds a newer request
    await t.mutation(internal.retention.purge, { profileId: nasrin.profileId, requestedAt: first });
    await dailyRun(t);
    expect(await t.run((ctx) => ctx.db.get(nasrin.profileId))).not.toBeNull();
    await later(t, 10 * DAY); // day 30 of the second
    await dailyRun(t);
    expect(await t.run((ctx) => ctx.db.get(nasrin.profileId))).toBeNull();
  });
});

describe('the purge (PRD §5.9)', () => {
  it('removes the personal data and the sign-in; keeps anonymous counts, reveal records, consents and the audit log', async () => {
    const { t, nasrin, karim, karimId, requestId } = await scene();
    await t.run(async (ctx) => {
      await ctx.db.insert('consents', {
        profileId: nasrin.profileId,
        kind: 'donor_health_contact',
        version: 'v1',
        lang: 'en',
        acceptedAt: NOW,
      });
      await ctx.db.insert('blocks', { blockerId: nasrin.profileId, blockedId: karimId });
      await ctx.db.insert('webPushSubscriptions', {
        profileId: nasrin.profileId,
        endpoint: 'https://push.example/1',
        p256dh: 'k',
        auth: 'a',
        failures: 0,
      });
      await ctx.db.insert('phoneVerifications', {
        profileId: nasrin.profileId,
        method: 'telegram',
        status: 'verified',
        token: 'tok-1',
        expiresAt: NOW,
      });
    });
    await withPushToken(t, nasrin.profileId);
    // Nasrin said “Yes, I donated” on a day she chose (Q-083).
    await t.run(async (ctx) => {
      const [response] = await ctx.db.query('responses').collect();
      await ctx.db.patch(response!._id, { outcomeDonor: 'donated', outcomeDonorAt: NOW, donatedOn: '2026-11-29' });
    });
    await nasrin.as.action(api.profiles.exportMyData, {});
    await karim.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' });
    await nasrin.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' });
    const revealsBefore = await t.run((ctx) => ctx.db.query('contactReveals').collect());

    await later(t, 30 * DAY);
    await dailyRun(t);

    // Gone: profiles, donor profile, phone checks, blocks, devices, downloads, notifications, the sign-in.
    expect(await t.run((ctx) => ctx.db.get(nasrin.profileId))).toBeNull();
    expect(await t.run((ctx) => ctx.db.get(karimId))).toBeNull();
    expect(await t.run((ctx) => ctx.db.get(nasrin.donorProfileId))).toBeNull();
    const left = await t.run(async (ctx) => ({
      phoneVerifications: await ctx.db.query('phoneVerifications').collect(),
      blocks: await ctx.db.query('blocks').collect(),
      webPush: await ctx.db.query('webPushSubscriptions').collect(),
      exports: await ctx.db.query('exports').collect(),
      notifications: (await ctx.db.query('notifications').collect()).filter((n) => n.recipientId === nasrin.profileId),
      device: await pushNotifications.getStatusForUser(ctx as unknown as MutationCtx, { userId: nasrin.profileId }),
      user: await ctx.runQuery(components.betterAuth.adapter.findOne, {
        model: 'user',
        where: [{ field: '_id', value: nasrin.userId }],
      }),
      sessions: await ctx.runQuery(components.betterAuth.adapter.findMany, {
        model: 'session',
        where: [{ field: 'userId', value: nasrin.userId }],
        paginationOpts: { numItems: 10, cursor: null },
      }),
    }));
    expect(left).toMatchObject({ phoneVerifications: [], blocks: [], webPush: [], exports: [], notifications: [] });
    expect(left.device).toMatchObject({ hasToken: false });
    expect(left.user).toBeNull();
    expect(left.sessions.page).toEqual([]);
    expect(await codeOf(nasrin.as.query(api.profiles.whoHasMyNumber, {}))).toBe('ERR_UNAUTHENTICATED');

    // The request stays for statistics without a single personal field.
    const request = (await t.run((ctx) => ctx.db.get(requestId)))!;
    expect(request).toMatchObject({ status: 'closed', contactPhone: '', personalDataPurgedAt: about(NOW + 30 * DAY) });
    expect(request.patientName).toBeUndefined();
    expect(request.ward).toBeUndefined();
    expect(request.note).toBeUndefined();
    expect(JSON.stringify(request)).not.toMatch(PHONE);

    // Kept (ids only): the response as an anonymous count, reveal records, consents, the audit log.
    const kept = await t.run(async (ctx) => ({
      responses: await ctx.db.query('responses').collect(),
      reveals: await ctx.db.query('contactReveals').collect(),
      consents: await ctx.db.query('consents').collect(),
    }));
    expect(kept.responses).toHaveLength(1);
    // …the answer counts on, without the day of the donation — health data that goes with the person (Q-083).
    expect(kept.responses[0]).toMatchObject({ outcomeDonor: 'donated' });
    expect(kept.responses[0]?.donatedOn).toBeUndefined();
    expect(kept.reveals).toHaveLength(revealsBefore.length);
    expect(kept.consents).toHaveLength(1);
    expect(await auditOf(t, 'deletion_requested')).toHaveLength(2);
    const completed = await auditOf(t, 'deletion_completed');
    expect(completed.map((row) => row.targetId).sort()).toEqual([karimId, nasrin.profileId].sort());
    for (const row of completed) expect(row).toMatchObject({ actorRole: 'system', targetType: 'profile' });
    expect(completed.every((row) => row.actorId === undefined)).toBe(true);
  });

  it('the daily job purges accounts that are due and leaves the rest', async () => {
    const { t } = await setupMatching();
    const due = await signIn(t, 'mydata-due@example.com');
    const dueId = await insertProfile(t, due.userId, {
      status: 'deletion_pending',
      deletionRequestedAt: NOW - 31 * DAY,
    });
    const notYet = await signIn(t, 'mydata-notyet@example.com');
    const notYetId = await insertProfile(t, notYet.userId, {
      status: 'deletion_pending',
      deletionRequestedAt: NOW - 29 * DAY,
    });
    const active = await signIn(t, 'mydata-active@example.com');
    const activeId = await insertProfile(t, active.userId);

    await dailyRun(t);
    expect(await t.run((ctx) => ctx.db.get(dueId))).toBeNull();
    expect(await t.run((ctx) => ctx.db.get(notYetId))).not.toBeNull();
    expect(await t.run((ctx) => ctx.db.get(activeId))).not.toBeNull();
  });
});
