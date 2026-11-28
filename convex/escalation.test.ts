/**
 * Escalation reaches the district's on-duty volunteers (story V03, F-704, specs §6.6 `escalate`, NTF-07, Q-047): one
 * S-09 interval after the final wave, with no donor confirmed and nobody on the case, NTF-07 goes to every on-duty
 * volunteer anywhere in the request's district (as their board) and to the admins — each once, never the requester.
 * A claim holds it back; releasing the claim lets it run (straight away if its time has passed). "Not sure" requests
 * keep the tests short: they have no waves and escalate S-10 intervals after publish.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import {
  approvedVolunteer,
  insertProfile,
  postRequest,
  pushesTo,
  setupMatching,
  withPushToken,
  type MatchPlaces,
  type ProfileOverrides,
  type T,
  type VolunteerOptions,
} from './test.setup';

const NOW = Date.UTC(2026, 10, 29, 4, 0); // 10:00 in Dhaka
const SEC = 1000;
const MINUTE = 60 * SEC;
const HOUR = 60 * MINUTE;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Moves the clock to `at` and lets every job that came due finish. */
async function advanceTo(t: T, at: number) {
  vi.advanceTimersByTime(Math.max(0, at - Date.now()));
  await t.finishInProgressScheduledFunctions();
}

const requestOf = async (t: T, requestId: Id<'requests'>) => (await t.run((ctx) => ctx.db.get(requestId)))!;
/** NTF-07 rows for this person (the rows keep no words). */
const escalationsTo = (t: T, recipientId: Id<'profiles'>) =>
  t.run(async (ctx) =>
    (
      await ctx.db
        .query('notifications')
        .withIndex('by_recipient', (q) => q.eq('recipientId', recipientId))
        .collect()
    ).filter((n) => n.template === 'NTF-07'),
  );

/** An approved volunteer covering Kotwali who went on duty an hour ago. */
const onDuty = (t: T, where: MatchPlaces, options: VolunteerOptions = {}) =>
  approvedVolunteer(t, where, {
    ...options,
    volunteer: { onDuty: true, onDutySince: NOW - HOUR, ...options.volunteer },
  });

/** Posts a "Not sure" request (Karim) in Kotwali, runs its publish job, and says when its escalation is due. */
async function notSure(t: T, where: MatchPlaces, profile: ProfileOverrides = {}) {
  const { requestId } = await postRequest(t, where, { bloodGroup: 'not_sure' }, profile);
  await advanceTo(t, Date.now() + SEC);
  const due = (await t.run((ctx) => ctx.db.system.query('_scheduled_functions').collect())).find(
    (job) => job.name === 'matching:escalate' && (job.args[0] as { requestId?: string }).requestId === requestId,
  )?.scheduledTime;
  return { requestId, requesterId: (await requestOf(t, requestId)).requesterId, due: due! };
}

describe('who hears NTF-07', () => {
  it('every on-duty volunteer in the district and the admins, each once — nobody else', async () => {
    const { t, where } = await setupMatching();
    const kotwali = await onDuty(t, where);
    // Panchlaish is another thana of the same district: not the request's area, but on the volunteer's board.
    const panchlaish = await onDuty(t, where, {
      profile: { language: 'bn' },
      volunteer: { upazilaIds: [where.panchlaish] },
    });
    const wholeDistrict = await onDuty(t, where, { volunteer: { upazilaIds: [], districtIds: [where.districtId] } });
    const adminOnDuty = await onDuty(t, where, { profile: { role: 'admin' } });
    const admin = await insertProfile(t, 'auth-escalation-admin', { role: 'admin' });
    const offDuty = await approvedVolunteer(t, where);
    const coxsBazar = await onDuty(t, where, { volunteer: { upazilaIds: [], districtIds: [where.otherDistrict] } });
    const practice = await onDuty(t, where, { profile: { isDemo: true }, volunteer: { isDemo: true } });
    const pending = await onDuty(t, where, { volunteer: { status: 'pending' } });
    const blocked = await onDuty(t, where);
    await withPushToken(t, panchlaish.profileId);

    const { requestId, requesterId } = await notSure(t, where);
    await t.run((ctx) => ctx.db.insert('blocks', { blockerId: requesterId, blockedId: blocked.profileId }));
    await t.mutation(internal.matching.escalate, { requestId });

    for (const reached of [kotwali, panchlaish, wholeDistrict, adminOnDuty])
      expect(await escalationsTo(t, reached.profileId)).toHaveLength(1);
    expect(await escalationsTo(t, admin)).toHaveLength(1);
    for (const missed of [offDuty, coxsBazar, practice, pending, blocked])
      expect(await escalationsTo(t, missed.profileId)).toEqual([]);
    expect(await escalationsTo(t, requesterId)).toEqual([]);
    expect((await requestOf(t, requestId)).escalatedAt).toBeDefined();

    // In the volunteer's language, opening the volunteer's request view.
    const [push] = (await pushesTo(t, panchlaish.profileId)).filter((p) => p.data?.url?.includes('/volunteer/'));
    expect(push?.title).toMatch(/^এখনো রক্তদাতা নেই/);
    expect(push?.data).toMatchObject({ url: `/volunteer/request/${requestId}` });

    // A retry sends nothing twice.
    await t.mutation(internal.matching.escalate, { requestId });
    expect(await escalationsTo(t, kotwali.profileId)).toHaveLength(1);
  });

  it('an admin who posted the request is not alerted about their own request', async () => {
    const { t, where } = await setupMatching();
    const otherAdmin = await insertProfile(t, 'auth-escalation-other-admin', { role: 'admin' });
    const { requestId, requesterId } = await notSure(t, where, { role: 'admin' });
    await t.mutation(internal.matching.escalate, { requestId });
    expect(await escalationsTo(t, requesterId)).toEqual([]);
    expect(await escalationsTo(t, otherAdmin)).toHaveLength(1);
  });
});

describe('claims and escalation', () => {
  it('a claim holds it back; released after its time, the request escalates straight away, once', async () => {
    const { t, where } = await setupMatching();
    const volunteer = await onDuty(t, where);
    const { requestId, due } = await notSure(t, where);
    await volunteer.as.mutation(api.volunteers.claim, { requestId });

    await advanceTo(t, due + SEC);
    expect((await requestOf(t, requestId)).escalatedAt).toBeUndefined();
    expect(await escalationsTo(t, volunteer.profileId)).toEqual([]);

    await advanceTo(t, due + 10 * MINUTE);
    await volunteer.as.mutation(api.volunteers.unclaim, { requestId });
    await advanceTo(t, Date.now() + SEC);
    expect((await requestOf(t, requestId)).escalatedAt).toBeDefined();
    expect(await escalationsTo(t, volunteer.profileId)).toHaveLength(1);

    // Claimed and released again: it has escalated already.
    await volunteer.as.mutation(api.volunteers.claim, { requestId });
    await volunteer.as.mutation(api.volunteers.unclaim, { requestId });
    await advanceTo(t, Date.now() + SEC);
    expect(await escalationsTo(t, volunteer.profileId)).toHaveLength(1);
  });

  it('released before its time: it escalates when due, once', async () => {
    const { t, where } = await setupMatching();
    const volunteer = await onDuty(t, where);
    const { requestId, due } = await notSure(t, where);
    await volunteer.as.mutation(api.volunteers.claim, { requestId });
    await volunteer.as.mutation(api.volunteers.unclaim, { requestId });

    // A few seconds early: the test clock moves 1 ms per backend call, so "due" here and the release's own due time
    // differ by about that much.
    await advanceTo(t, due - 5 * SEC);
    expect((await requestOf(t, requestId)).escalatedAt).toBeUndefined();
    await advanceTo(t, due + SEC);
    expect((await requestOf(t, requestId)).escalatedAt).toBeDefined();
    expect(await escalationsTo(t, volunteer.profileId)).toHaveLength(1);
  });

  it('another volunteer on the case when it is due holds it back again', async () => {
    const { t, where } = await setupMatching();
    const first = await onDuty(t, where);
    const second = await onDuty(t, where);
    const { requestId, due } = await notSure(t, where);
    await first.as.mutation(api.volunteers.claim, { requestId });
    await first.as.mutation(api.volunteers.unclaim, { requestId });
    await second.as.mutation(api.volunteers.claim, { requestId });

    await advanceTo(t, due + SEC);
    expect((await requestOf(t, requestId)).escalatedAt).toBeUndefined();
    expect(await escalationsTo(t, first.profileId)).toEqual([]);
  });
});
