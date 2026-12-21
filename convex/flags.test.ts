/**
 * Automatic flags (F-803, story A02, G-09, G-10, Q-050): money words on a request and request farming put an item in
 * the moderation queue — in a job after the request is saved, so the request is live either way. Reveal volume
 * (S-24) is tested in revealLimits.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { approvedVolunteer, insertProfile, postRequest, requestArgs, setupMatching, type T } from './test.setup';

const NOW = Date.UTC(2026, 10, 29, 4, 0); // 10:00 in Dhaka
const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Runs the jobs a posting scheduled for now (the matching start and the flags). */
async function jobs(t: T) {
  vi.advanceTimersByTime(1000);
  await t.finishInProgressScheduledFunctions();
  await t.finishInProgressScheduledFunctions();
}
const queue = (t: T) => t.run((ctx) => ctx.db.query('moderationItems').collect());
const requesterOf = async (t: T, requestId: Id<'requests'>) =>
  (await t.run((ctx) => ctx.db.get(requestId)))!.requesterId;
/** Ends a request (so the person may post again), as the family did or — `expired` — as auto-close does. */
const ended = (t: T, requestId: Id<'requests'>, closeReason: 'fulfilled' | 'expired') =>
  t.run((ctx) => ctx.db.patch(requestId, { status: 'closed', closeReason, closedAt: Date.now() }));

describe('money words', () => {
  it('a request asking for bKash goes live, and one money flag waits for review', async () => {
    const { t, where } = await setupMatching();
    const { requestId } = await postRequest(t, where, { note: 'Please send bKash 500 for the blood bank.' });
    await jobs(t);

    expect(await t.run((ctx) => ctx.db.get(requestId))).toMatchObject({ status: 'live', hiddenByModerator: false });
    expect(await queue(t)).toEqual([
      expect.objectContaining({
        type: 'flag',
        kind: 'money_mention',
        subjectId: await requesterOf(t, requestId),
        requestId,
        severity: 'medium',
        status: 'open',
        isDemo: false,
      }),
    ]);
  });

  it('an ordinary request raises nothing', async () => {
    const { t, where } = await setupMatching();
    await postRequest(t, where, { note: 'Second floor, please come before noon.', ward: 'Ward 4' });
    await jobs(t);
    expect(await queue(t)).toEqual([]);
  });

  it('reads the ward, place and patient name too, in Bangla', async () => {
    const { t, where } = await setupMatching();
    const { requestId } = await postRequest(t, where, { ward: 'টাকা নিয়ে আসবেন' });
    await jobs(t);
    expect(await queue(t)).toMatchObject([{ kind: 'money_mention', requestId }]);
  });

  it('a note changed to ask for money flags that request once; each request is its own item', async () => {
    const { t, where } = await setupMatching();
    const { requestId, as } = await postRequest(t, where);
    await jobs(t);
    expect(await queue(t)).toEqual([]);

    await as.mutation(api.requests.update, { requestId, note: 'Send bkash first' });
    await jobs(t);
    await as.mutation(api.requests.update, { requestId, note: 'Nagad also works' });
    await as.mutation(api.requests.update, { requestId, unitsNeeded: 3 });
    await jobs(t);
    expect(await queue(t)).toMatchObject([{ kind: 'money_mention', requestId }]);

    await ended(t, requestId, 'fulfilled');
    const next = await as.mutation(api.requests.create, requestArgs(where, { note: '500 taka for transport' }));
    await jobs(t);
    expect((await queue(t)).map((item) => item.requestId)).toEqual([requestId, next.requestId]);
  });

  it('in the practice area the flag stays in the practice area', async () => {
    const { t, where } = await setupMatching();
    await postRequest(t, where, { note: 'send money first' }, { isDemo: true });
    await jobs(t);
    expect(await queue(t)).toMatchObject([{ kind: 'money_mention', isDemo: true }]);
  });
});

describe('request farming', () => {
  it("a member's third blood group in 30 days raises one flag, and not again while it is open", async () => {
    const { t, where } = await setupMatching();
    const first = await postRequest(t, where, { bloodGroup: 'A+' });
    await jobs(t);
    await ended(t, first.requestId, 'fulfilled');
    vi.advanceTimersByTime(DAY);
    const second = await first.as.mutation(api.requests.create, requestArgs(where, { bloodGroup: 'B+' }));
    await jobs(t);
    await ended(t, second.requestId, 'fulfilled');
    expect(await queue(t)).toEqual([]);

    vi.advanceTimersByTime(DAY);
    const third = await first.as.mutation(api.requests.create, requestArgs(where, { bloodGroup: 'O-' }));
    await jobs(t);
    expect(await t.run((ctx) => ctx.db.get(third.requestId))).toMatchObject({ status: 'live' });
    const subjectId = await requesterOf(t, first.requestId);
    expect(await queue(t)).toEqual([
      expect.objectContaining({
        type: 'flag',
        kind: 'request_farming',
        subjectId,
        requestId: third.requestId,
        severity: 'medium',
        status: 'open',
        isDemo: false,
      }),
    ]);

    await ended(t, third.requestId, 'fulfilled');
    vi.advanceTimersByTime(DAY);
    const fourth = await first.as.mutation(api.requests.create, requestArgs(where, { bloodGroup: 'AB+' }));
    await jobs(t);
    expect(await queue(t)).toHaveLength(1);

    // Decided (P5) while the pattern is still there: the next request flags again.
    const [flag] = await queue(t);
    await t.run((ctx) => ctx.db.patch(flag!._id, { status: 'decided', decision: 'warn', decidedAt: Date.now() }));
    await ended(t, fourth.requestId, 'fulfilled');
    vi.advanceTimersByTime(DAY);
    const fifth = await first.as.mutation(api.requests.create, requestArgs(where, { bloodGroup: 'A+' }));
    await jobs(t);
    expect((await queue(t)).filter((item) => item.status === 'open')).toMatchObject([
      { kind: 'request_farming', requestId: fifth.requestId },
    ]);
  });

  it('groups asked more than 30 days ago no longer count', async () => {
    const { t, where } = await setupMatching();
    const first = await postRequest(t, where, { bloodGroup: 'A+' });
    await jobs(t);
    await ended(t, first.requestId, 'fulfilled');
    vi.advanceTimersByTime(DAY);
    const second = await first.as.mutation(api.requests.create, requestArgs(where, { bloodGroup: 'B+' }));
    await jobs(t);
    await ended(t, second.requestId, 'fulfilled');
    vi.advanceTimersByTime(30 * DAY);
    await first.as.mutation(api.requests.create, requestArgs(where, { bloodGroup: 'O-' }));
    await jobs(t);
    expect(await queue(t)).toEqual([]);
  });

  it('requests left to close by themselves: the fourth posting after three flags the person', async () => {
    const { t, where } = await setupMatching();
    const first = await postRequest(t, where);
    let last = first.requestId;
    for (let i = 0; i < 3; i += 1) {
      await jobs(t);
      await ended(t, last, 'expired');
      vi.advanceTimersByTime(DAY);
      last = (await first.as.mutation(api.requests.create, requestArgs(where))).requestId;
    }
    await jobs(t);
    expect(await queue(t)).toMatchObject([{ kind: 'request_farming', requestId: last }]);
  });

  it("many donors' numbers received: confirmed slots, each donor once", async () => {
    const { t, where } = await setupMatching();
    const first = await postRequest(t, where);
    await jobs(t);
    const requesterId = await requesterOf(t, first.requestId);
    const reveal = (subjectId: Id<'profiles'>, reason: 'confirmed_slot' | 'volunteer_hotline') =>
      t.run((ctx) =>
        ctx.db.insert('contactReveals', {
          requestId: first.requestId,
          viewerId: requesterId,
          subjectId,
          subjectRole: reason === 'confirmed_slot' ? 'donor' : 'volunteer',
          reason,
          expiresAt: Date.now() + DAY,
          isDemo: false,
        }),
      );
    const donors: Id<'profiles'>[] = [];
    for (let i = 0; i < 15; i += 1) donors.push(await insertProfile(t, `farming-donor-${i}`, { firstName: `D${i}` }));
    for (const donor of donors.slice(0, 14)) await reveal(donor, 'confirmed_slot');
    await reveal(donors[0]!, 'confirmed_slot'); // the same donor again
    for (const volunteer of donors.slice(14)) await reveal(volunteer, 'volunteer_hotline');

    await ended(t, first.requestId, 'fulfilled');
    const second = await first.as.mutation(api.requests.create, requestArgs(where));
    await jobs(t);
    expect(await queue(t)).toEqual([]);

    await reveal(donors[14]!, 'confirmed_slot');
    await ended(t, second.requestId, 'fulfilled');
    const third = await first.as.mutation(api.requests.create, requestArgs(where));
    await jobs(t);
    expect(await queue(t)).toMatchObject([{ kind: 'request_farming', requestId: third.requestId }]);
  });

  it("volunteers post for many families: their requests aren't read for farming, money words still are", async () => {
    const { t, where } = await setupMatching();
    const { as } = await approvedVolunteer(t, where);
    let last: Id<'requests'> | null = null;
    for (const bloodGroup of ['A+', 'B+', 'O-'] as const) {
      if (last) await ended(t, last, 'fulfilled');
      last = (await as.mutation(api.requests.create, requestArgs(where, { bloodGroup, note: 'Call before 9' })))
        .requestId;
      await jobs(t);
    }
    expect(await queue(t)).toEqual([]);

    await ended(t, last!, 'fulfilled');
    await as.mutation(api.requests.create, requestArgs(where, { bloodGroup: 'AB-', note: 'bkash 200' }));
    await jobs(t);
    expect(await queue(t)).toMatchObject([{ kind: 'money_mention' }]);
  });
});
