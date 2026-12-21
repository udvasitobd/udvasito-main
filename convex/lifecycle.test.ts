/**
 * After a "yes" (build prompt P2 item 4; specs §6.3 `answerStillComing` / `withdraw`, §6.2 `markDonorNotResponding`,
 * §6.6 `stillComingCheck` / `stillComingTimeout`; PRD §5.5–§5.6; Q-031). The real scheduler runs here: fake timers
 * move the clock and `finishInProgressScheduledFunctions` waits for the jobs that came due (see waves.test.ts).
 * Setup: S-08 sizes [3, 5, 8]; S-15 {now 10, other 20} min, S-15c 30 min, S-16 5 min, S-12 = 1 extra slot.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { donor, insertProfile, postRequest, setupMatching, signIn, type MatchPlaces, type T } from './test.setup';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 10, 27, 4, 0)); // 10:00 in Dhaka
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

/** Moves the clock to `at` and lets every job that came due finish (jobs a job schedules wait for their own time). */
async function advanceTo(t: T, at: number) {
  vi.advanceTimersByTime(Math.max(0, at - Date.now()));
  await t.finishInProgressScheduledFunctions();
}

const requestOf = async (t: T, requestId: Id<'requests'>) => (await t.run((ctx) => ctx.db.get(requestId)))!;
const responsesOf = (t: T, requestId: Id<'requests'>) =>
  t.run((ctx) =>
    ctx.db
      .query('responses')
      .withIndex('by_request_donor', (q) => q.eq('requestId', requestId))
      .collect(),
  );
const alertsTo = (t: T, recipientId: Id<'profiles'>, template: string) =>
  t.run(async (ctx) =>
    (
      await ctx.db
        .query('notifications')
        .withIndex('by_recipient', (q) => q.eq('recipientId', recipientId))
        .collect()
    ).filter((n) => n.template === template),
  );
const eventsOf = (t: T, requestId: Id<'requests'>, name: string) =>
  t.run(async (ctx) =>
    (
      await ctx.db
        .query('events')
        .withIndex('by_request', (q) => q.eq('requestId', requestId))
        .collect()
    ).filter((e) => e.name === name),
  );

type Donor = Awaited<ReturnType<typeof signedInDonor>>;
let people = 0;
async function signedInDonor(t: T, where: MatchPlaces) {
  people += 1;
  const { as, userId } = await signIn(t, `life${people}@example.com`);
  const ids = await donor(t, where, { authUserId: userId });
  return { as, ...ids };
}

let taps = 0;
const yes = (d: Donor, requestId: Id<'requests'>) => {
  taps += 1;
  return d.as.mutation(api.responses.accept, {
    requestId,
    clientId: `life-${String(taps).padStart(4, '0')}`,
    selfCheck: true,
    callMode: 'mutual',
  });
};
const responseOf = async (t: T, requestId: Id<'requests'>, d: Donor) =>
  (await responsesOf(t, requestId)).find((r) => r.donorProfileId === d.donorProfileId)!;

/**
 * `count` signed-in donors, then a 1-bag "Now" request (needed in 2 hours) from Karim, published (wave 1 alerts 3).
 * Returns the donors wave 1 reached, in a fixed order, and the rest.
 */
async function scene(count: number, overrides: Record<string, unknown> = {}) {
  const { t, where } = await setupMatching();
  const all: Donor[] = [];
  for (let i = 0; i < count; i++) all.push(await signedInDonor(t, where));
  const { requestId, as: family } = await postRequest(t, where, { unitsNeeded: 1, ...overrides });
  await advanceTo(t, Date.now() + SEC);
  const alerted = new Set((await responsesOf(t, requestId)).map((r) => r.donorProfileId));
  const reached = all.filter((d) => alerted.has(d.donorProfileId));
  const others = all.filter((d) => !alerted.has(d.donorProfileId));
  const request = await requestOf(t, requestId);
  return { t, where, requestId, family, familyId: request.requesterId, reached, others };
}

describe('access', () => {
  it('needs a signed-in donor with their own response, or the request owner', async () => {
    const { t, requestId, reached } = await scene(3);
    const [a, b] = reached as [Donor, Donor];
    await yes(a, requestId);
    const responseId = (await responseOf(t, requestId, a))._id;

    expect(await codeOf(t.mutation(api.responses.withdraw, { responseId }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.mutation(api.responses.answerStillComing, { responseId, answer: 'yes' }))).toBe(
      'ERR_UNAUTHENTICATED',
    );
    expect(await codeOf(t.mutation(api.requests.markDonorNotResponding, { requestId, responseId }))).toBe(
      'ERR_UNAUTHENTICATED',
    );

    // Another donor can't touch a's answer; another member can't mark a donor on someone else's request.
    expect(await codeOf(b.as.mutation(api.responses.withdraw, { responseId }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(b.as.mutation(api.responses.answerStillComing, { responseId, answer: 'cant' }))).toBe(
      'ERR_NOT_FOUND',
    );
    expect(await codeOf(b.as.mutation(api.requests.markDonorNotResponding, { requestId, responseId }))).toBe(
      'ERR_NOT_FOUND',
    );
    expect((await responseOf(t, requestId, a)).state).toBe('confirmed');
  });

  it('the owner can only mark a response of this request', async () => {
    const { t, where, requestId, family, reached } = await scene(3);
    const [a] = reached as [Donor];
    await yes(a, requestId);
    const { requestId: otherId } = await postRequest(t, where, { unitsNeeded: 1 });
    const responseId = (await responseOf(t, requestId, a))._id;
    expect(await codeOf(family.mutation(api.requests.markDonorNotResponding, { requestId: otherId, responseId }))).toBe(
      'ERR_NOT_FOUND',
    );
  });
});

describe('"Still coming?" (S-15, S-15c, S-16)', () => {
  it('asks at S-15 after the confirmation; "Yes, on my way" ends the wait; asked again S-15c before needed-by', async () => {
    const { t, requestId, reached } = await scene(3);
    const [a] = reached as [Donor];
    await yes(a, requestId);
    const { confirmedAt, _id: responseId } = await responseOf(t, requestId, a);
    const { neededBy } = await requestOf(t, requestId);

    await advanceTo(t, confirmedAt! + 10 * MIN - SEC);
    expect(await alertsTo(t, a.profileId, 'NTF-08')).toHaveLength(0);
    await advanceTo(t, confirmedAt! + 10 * MIN + SEC);
    const [asked] = await alertsTo(t, a.profileId, 'NTF-08');
    expect(asked).toBeDefined();
    let view = await a.as.query(api.responses.getForDonor, { requestId });
    expect(view.myResponse).toMatchObject({ responseId, state: 'confirmed', stillComingAsked: true });

    await a.as.mutation(api.responses.answerStillComing, { responseId, answer: 'yes' });
    view = await a.as.query(api.responses.getForDonor, { requestId });
    expect(view.myResponse.stillComingAsked).toBe(false);
    expect(await eventsOf(t, requestId, 'still_coming_answered')).toEqual([
      expect.objectContaining({ props: { answer: 'yes' } }),
    ]);

    // The answer window passes: nothing moves.
    await advanceTo(t, Date.now() + 6 * MIN);
    expect((await responseOf(t, requestId, a)).state).toBe('confirmed');
    expect((await requestOf(t, requestId)).wave).toBe(1);

    // 30 min before needed-by: a new question.
    await advanceTo(t, neededBy - 30 * MIN + SEC);
    expect(await alertsTo(t, a.profileId, 'NTF-08')).toHaveLength(2);
    view = await a.as.query(api.responses.getForDonor, { requestId });
    expect(view.myResponse.stillComingAsked).toBe(true);
  });

  it('silence: the first standby donor is confirmed in addition (NTF-16, NTF-04); the silent donor stays', async () => {
    const { t, requestId, familyId, reached } = await scene(3);
    const [a, b, c] = reached as [Donor, Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId);
    await yes(c, requestId); // 1 bag + S-12: a and b confirmed, c on standby
    expect((await responseOf(t, requestId, c)).state).toBe('standby');
    const bResponse = await responseOf(t, requestId, b);
    const familyAlerts = (await alertsTo(t, familyId, 'NTF-04')).length;

    await advanceTo(t, bResponse.confirmedAt! + 10 * MIN + SEC); // both asked
    await b.as.mutation(api.responses.answerStillComing, { responseId: bResponse._id, answer: 'yes' });
    // a's answer window (S-16) ends 5 min after the question.
    const { stillComingAskedAt } = await responseOf(t, requestId, a);
    await advanceTo(t, stillComingAskedAt! + 5 * MIN + SEC);

    expect((await responseOf(t, requestId, a)).state).toBe('confirmed');
    expect((await responseOf(t, requestId, b)).state).toBe('confirmed');
    expect((await responseOf(t, requestId, c)).state).toBe('confirmed');
    expect(await alertsTo(t, c.profileId, 'NTF-16')).toHaveLength(1);
    expect(await alertsTo(t, familyId, 'NTF-04')).toHaveLength(familyAlerts + 1);
    expect(await eventsOf(t, requestId, 'donor_confirmed')).toContainEqual(
      expect.objectContaining({ props: { from: 'standby' } }),
    );
    const request = await requestOf(t, requestId);
    expect(request).toMatchObject({ status: 'covered', unitsConfirmed: 1, wave: 1 });
    // The donor who moved up gets the family's number and their own "Still coming?" checks.
    const cView = await c.as.query(api.responses.getForDonor, { requestId });
    expect(cView.requester?.phone).toBe('+8801812345678');
  });

  it('silence on a covered request with nobody on standby: the next wave goes out as a backup', async () => {
    const { t, requestId, reached, others } = await scene(6);
    const [a] = reached as [Donor];
    await yes(a, requestId);
    expect(await requestOf(t, requestId)).toMatchObject({ status: 'covered', wave: 1 });
    const { confirmedAt } = await responseOf(t, requestId, a);

    await advanceTo(t, confirmedAt! + 10 * MIN + SEC);
    await advanceTo(t, confirmedAt! + 15 * MIN + 2 * SEC);
    await advanceTo(t, Date.now() + SEC);

    const request = await requestOf(t, requestId);
    expect(request).toMatchObject({ status: 'covered', wave: 2, unitsConfirmed: 1 });
    expect((await responseOf(t, requestId, a)).state).toBe('confirmed');
    const wave2 = (await responsesOf(t, requestId)).filter((r) => r.wave === 2).map((r) => r.donorProfileId);
    expect(wave2.sort()).toEqual(others.map((d) => d.donorProfileId).sort());
  });

  it('no question for a donor who already withdrew, or on a closed request', async () => {
    const { t, requestId, family, reached } = await scene(3);
    const [a, b] = reached as [Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId);
    await a.as.mutation(api.responses.withdraw, { responseId: (await responseOf(t, requestId, a))._id });
    await family.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    await advanceTo(t, Date.now() + 11 * MIN);
    expect(await alertsTo(t, a.profileId, 'NTF-08')).toHaveLength(0);
    expect(await alertsTo(t, b.profileId, 'NTF-08')).toHaveLength(0);
  });
});

describe('"I can\'t make it anymore" (responses.withdraw)', () => {
  it('a confirmed donor withdraws: the first standby donor moves up; a repeated tap changes nothing', async () => {
    const { t, requestId, familyId, reached } = await scene(3);
    const [a, b, c] = reached as [Donor, Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId);
    await yes(c, requestId);
    const responseId = (await responseOf(t, requestId, a))._id;
    const familyAlerts = (await alertsTo(t, familyId, 'NTF-04')).length;

    await a.as.mutation(api.responses.withdraw, { responseId });
    await a.as.mutation(api.responses.withdraw, { responseId });

    expect((await responseOf(t, requestId, a)).state).toBe('withdrew');
    expect((await responseOf(t, requestId, c)).state).toBe('confirmed');
    expect(await alertsTo(t, c.profileId, 'NTF-16')).toHaveLength(1);
    expect(await alertsTo(t, familyId, 'NTF-04')).toHaveLength(familyAlerts + 1);
    expect(await eventsOf(t, requestId, 'donor_withdrew')).toEqual([
      expect.objectContaining({ props: { from: 'confirmed' } }),
    ]);
    expect(await requestOf(t, requestId)).toMatchObject({ status: 'covered', unitsConfirmed: 1 });
    // The withdrawn donor's screen: a read-only summary, no contact.
    const view = await a.as.query(api.responses.getForDonor, { requestId });
    expect(view.myResponse.state).toBe('withdrew');
    expect(view.requester).toBeNull();
  });

  it('nobody on standby: covered → live and the next wave runs now', async () => {
    const { t, requestId, reached, others } = await scene(6);
    const [a] = reached as [Donor];
    await yes(a, requestId);
    expect((await requestOf(t, requestId)).status).toBe('covered');

    await a.as.mutation(api.responses.withdraw, { responseId: (await responseOf(t, requestId, a))._id });
    expect(await requestOf(t, requestId)).toMatchObject({ status: 'live', unitsConfirmed: 0 });
    await advanceTo(t, Date.now() + SEC);

    const request = await requestOf(t, requestId);
    expect(request.wave).toBe(2);
    const wave2 = (await responsesOf(t, requestId)).filter((r) => r.wave === 2);
    expect(wave2.map((r) => r.donorProfileId).sort()).toEqual(others.map((d) => d.donorProfileId).sort());
    expect(request.nextWaveAt).toBe(wave2[0]!.notifiedAt + 5 * MIN);
  });

  it('after the last wave with nobody on standby: the escalation runs now', async () => {
    const { t, requestId, reached } = await scene(3);
    const [a] = reached as [Donor];
    const { userId } = await signIn(t, 'admin@example.com');
    const admin = await insertProfile(t, userId, { role: 'admin' });
    await yes(a, requestId);
    await t.run((ctx) => ctx.db.patch(requestId, { wave: 3, nextWaveAt: undefined }));

    await a.as.mutation(api.responses.withdraw, { responseId: (await responseOf(t, requestId, a))._id });
    await advanceTo(t, Date.now() + SEC);
    expect(await alertsTo(t, admin, 'NTF-07')).toHaveLength(1);
    expect((await requestOf(t, requestId)).escalatedAt).toBeDefined();
  });

  it('"I can\'t make it" answered to "Still coming?" is the same withdrawal', async () => {
    const { t, requestId, reached } = await scene(3);
    const [a, b, c] = reached as [Donor, Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId);
    await yes(c, requestId);
    const responseId = (await responseOf(t, requestId, a))._id;
    await a.as.mutation(api.responses.answerStillComing, { responseId, answer: 'cant' });
    expect(await responseOf(t, requestId, a)).toMatchObject({ state: 'withdrew', stillComingAnswer: 'cant' });
    expect((await responseOf(t, requestId, c)).state).toBe('confirmed');
    expect(await eventsOf(t, requestId, 'still_coming_answered')).toHaveLength(1);
    expect(await eventsOf(t, requestId, 'donor_withdrew')).toHaveLength(1);
  });

  it('a standby donor withdraws: nobody else moves; nothing after the request closed', async () => {
    const { t, requestId, family, reached } = await scene(4);
    const [a, b, c] = reached as [Donor, Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId);
    await yes(c, requestId);
    await c.as.mutation(api.responses.withdraw, { responseId: (await responseOf(t, requestId, c))._id });
    expect((await responseOf(t, requestId, c)).state).toBe('withdrew');
    expect(await eventsOf(t, requestId, 'donor_withdrew')).toEqual([
      expect.objectContaining({ props: { from: 'standby' } }),
    ]);
    expect(await requestOf(t, requestId)).toMatchObject({ status: 'covered', wave: 1 });

    await family.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    await a.as.mutation(api.responses.withdraw, { responseId: (await responseOf(t, requestId, a))._id });
    expect((await responseOf(t, requestId, a)).state).toBe('confirmed');
  });
});

describe('"Donor not responding" (requests.markDonorNotResponding)', () => {
  it('the donor stays listed with their number; no-show counted; the standby donor moves up', async () => {
    const { t, requestId, family, reached } = await scene(3);
    const [a, b, c] = reached as [Donor, Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId);
    await yes(c, requestId);
    const responseId = (await responseOf(t, requestId, a))._id;
    const old = Date.now() - 100 * DAY;
    await t.run((ctx) => ctx.db.patch(a.donorProfileId, { noShowAt: [old] }));

    await family.mutation(api.requests.markDonorNotResponding, { requestId, responseId });
    const markedAt = (await t.run((ctx) => ctx.db.get(a.donorProfileId)))!.noShowAt;
    await family.mutation(api.requests.markDonorNotResponding, { requestId, responseId }); // repeated tap

    expect((await responseOf(t, requestId, a)).state).toBe('not_responding');
    expect(markedAt).toHaveLength(1); // the 100-day-old one is past S-37
    expect((await t.run((ctx) => ctx.db.get(a.donorProfileId)))!.noShowAt).toEqual(markedAt);
    expect(await eventsOf(t, requestId, 'donor_not_responding_marked')).toHaveLength(1);
    expect((await responseOf(t, requestId, c)).state).toBe('confirmed');
    expect(await alertsTo(t, c.profileId, 'NTF-16')).toHaveLength(1);

    const view = await family.query(api.requests.getForOwner, { requestId });
    expect(view.confirmedDonors.map((d) => [d.responseId, d.notResponding])).toEqual([
      [(await responseOf(t, requestId, b))._id, false],
      [(await responseOf(t, requestId, c))._id, false],
      [responseId, true],
    ]);
    expect(view.confirmedDonors[2]!.phone).toMatch(/^\+8801/);
    expect(view.request).toMatchObject({ status: 'covered', unitsConfirmed: 1 });
  });

  it('nothing on a closed request', async () => {
    const { t, requestId, family, reached } = await scene(3);
    const [a] = reached as [Donor];
    await yes(a, requestId);
    await family.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    const responseId = (await responseOf(t, requestId, a))._id;
    await family.mutation(api.requests.markDonorNotResponding, { requestId, responseId });
    expect((await responseOf(t, requestId, a)).state).toBe('confirmed');
    expect((await t.run((ctx) => ctx.db.get(a.donorProfileId)))!.noShowAt).toEqual([]);
  });
});

describe('jobs re-check state', () => {
  it('a repeated check or a stale timeout changes nothing', async () => {
    const { t, requestId, reached } = await scene(3);
    const [a, b, c] = reached as [Donor, Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId);
    await yes(c, requestId);
    const response = await responseOf(t, requestId, a);
    const at = response.confirmedAt! + 10 * MIN;
    await advanceTo(t, at + SEC);
    await t.mutation(internal.lifecycle.stillComingCheck, { responseId: response._id, at });
    expect(await alertsTo(t, a.profileId, 'NTF-08')).toHaveLength(1);
    await t.mutation(internal.lifecycle.stillComingTimeout, { responseId: response._id, askedAt: at - MIN });
    expect((await responseOf(t, requestId, c)).state).toBe('standby');
  });
});
