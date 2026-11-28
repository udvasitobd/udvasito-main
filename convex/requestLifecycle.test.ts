/**
 * The request lifecycle (build prompt P2 item 5; specs §6.2 `update` / `reopen`, §6.6 `autoClose`; PRD §5.6; Q-032):
 * "Need more bags", a new needed-by, auto-close at needed-by + S-17 and reopen within S-34. The real scheduler runs
 * here: fake timers move the clock and `finishInProgressScheduledFunctions` waits for the jobs that came due.
 * Setup: S-08 sizes [3, 5, 8]; S-09 "now" 5 min; S-12 = 1 extra slot; S-15 10 min, S-15c 30 min; S-17 6 h; S-18 7 days;
 * S-34 24 h. A "Now" request is needed 2 hours after it is posted.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { UNITS_MAX } from './rules/request';
import { defaultSettings } from './rules/settings';
import { escalateAtWithoutWaves } from './rules/waves';
import { donor, postRequest, setupMatching, signIn, type MatchPlaces, type T } from './test.setup';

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
const revealsOf = (t: T, requestId: Id<'requests'>) =>
  t.run((ctx) =>
    ctx.db
      .query('contactReveals')
      .withIndex('by_request', (q) => q.eq('requestId', requestId))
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
  const { as, userId } = await signIn(t, `cycle${people}@example.com`);
  const ids = await donor(t, where, { authUserId: userId });
  return { as, ...ids };
}

let taps = 0;
const yes = (d: Donor, requestId: Id<'requests'>) => {
  taps += 1;
  return d.as.mutation(api.responses.accept, {
    requestId,
    clientId: `cycle-${String(taps).padStart(4, '0')}`,
    selfCheck: true,
    callMode: 'mutual',
  });
};
const responseOf = async (t: T, requestId: Id<'requests'>, d: Donor) =>
  (await responsesOf(t, requestId)).find((r) => r.donorProfileId === d.donorProfileId)!;

/**
 * `count` signed-in donors, then a 1-bag "Now" request from Karim, published (wave 1 alerts 3). Returns the donors
 * wave 1 reached, in a fixed order, and the rest.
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
  return { t, requestId, family, familyId: request.requesterId, reached, others };
}

describe('access', () => {
  it('update and reopen need the request owner', async () => {
    const { t, requestId, reached } = await scene(3);
    const [a] = reached as [Donor];
    expect(await codeOf(t.mutation(api.requests.update, { requestId, unitsNeeded: 2 }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.mutation(api.requests.reopen, { requestId }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(a.as.mutation(api.requests.update, { requestId, unitsNeeded: 2 }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(a.as.mutation(api.requests.reopen, { requestId }))).toBe('ERR_NOT_FOUND');
    expect((await requestOf(t, requestId)).unitsNeeded).toBe(1);
  });
});

describe('requests.update', () => {
  it('checks the new values; nothing changed → no event; a closed request is not changed', async () => {
    const { t, requestId, family } = await scene(3);
    for (const args of [
      { unitsNeeded: 0 },
      { unitsNeeded: UNITS_MAX + 1 },
      { neededBy: Date.now() - HOUR },
      { note: 'Call 01812345678' },
    ])
      expect(await codeOf(family.mutation(api.requests.update, { requestId, ...args }))).toBe('ERR_VALIDATION');
    await family.mutation(api.requests.update, { requestId, unitsNeeded: 1 });
    expect(await eventsOf(t, requestId, 'request_updated')).toEqual([]);

    await family.mutation(api.requests.update, { requestId, note: '  Ward 5, ask at the desk ' });
    expect((await requestOf(t, requestId)).note).toBe('Ward 5, ask at the desk');
    await family.mutation(api.requests.update, { requestId, note: '' });
    expect((await requestOf(t, requestId)).note).toBeUndefined();

    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect(await codeOf(family.mutation(api.requests.update, { requestId, unitsNeeded: 2 }))).toBe(
      'ERR_REQUEST_CLOSED',
    );
  });

  it('more bags: the first standby donor moves up (NTF-16, NTF-04 to the family) — still covered, no new wave', async () => {
    const { t, requestId, family, familyId, reached } = await scene(3);
    const [a, b, c] = reached as [Donor, Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId); // the extra place (S-12)
    await yes(c, requestId);
    expect((await responseOf(t, requestId, c)).state).toBe('standby');

    await family.mutation(api.requests.update, { requestId, unitsNeeded: 2 });
    expect((await responseOf(t, requestId, c)).state).toBe('confirmed');
    expect(await alertsTo(t, c.profileId, 'NTF-16')).toHaveLength(1);
    expect(await alertsTo(t, familyId, 'NTF-04')).toHaveLength(3);
    expect(await requestOf(t, requestId)).toMatchObject({ unitsNeeded: 2, unitsConfirmed: 2, status: 'covered' });
    await advanceTo(t, Date.now() + SEC);
    expect(await responsesOf(t, requestId)).toHaveLength(3);
    const [updated] = await eventsOf(t, requestId, 'request_updated');
    expect(updated).toMatchObject({ actorRole: 'member', props: { units: 2, unitsBefore: 1, neededByMoved: false } });
  });

  it('more bags on a covered request with nobody on standby: live again and the next wave now', async () => {
    const { t, requestId, family, reached, others } = await scene(8);
    const [a] = reached as [Donor];
    await yes(a, requestId);
    const planned = await requestOf(t, requestId);
    expect(planned.status).toBe('covered');
    await advanceTo(t, Date.now() + 2 * MIN);

    await family.mutation(api.requests.update, { requestId, unitsNeeded: 2 });
    expect((await requestOf(t, requestId)).status).toBe('live');
    await advanceTo(t, Date.now() + SEC);
    const request = await requestOf(t, requestId);
    const wave2 = (await responsesOf(t, requestId)).filter((r) => r.wave === 2);
    expect(request.wave).toBe(2);
    expect(wave2).toHaveLength(others.length);
    expect(request.nextWaveAt).toBe(wave2[0]!.notifiedAt + 5 * MIN);
    // The wave 2 planned before (S-09 after wave 1) does nothing when its time comes.
    await advanceTo(t, planned.nextWaveAt! + SEC);
    expect((await requestOf(t, requestId)).wave).toBe(2);
  });

  it('more bags while the search is still running: the waves keep their times', async () => {
    const { t, requestId, family } = await scene(8);
    const before = await requestOf(t, requestId);
    await family.mutation(api.requests.update, { requestId, unitsNeeded: 3 });
    await advanceTo(t, Date.now() + SEC);
    expect(await requestOf(t, requestId)).toMatchObject({
      unitsNeeded: 3,
      status: 'live',
      wave: 1,
      nextWaveAt: before.nextWaveAt,
    });
  });

  it('fewer bags: covered once enough donors are confirmed; no confirmed donor is removed', async () => {
    const { t, requestId, family, reached } = await scene(3, { unitsNeeded: 3 });
    const [a, b] = reached as [Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId);
    expect((await requestOf(t, requestId)).status).toBe('live');
    await family.mutation(api.requests.update, { requestId, unitsNeeded: 1 });
    expect(await requestOf(t, requestId)).toMatchObject({ status: 'covered', unitsConfirmed: 1 });
    expect((await responsesOf(t, requestId)).filter((r) => r.state === 'confirmed')).toHaveLength(2);
  });

  it('a later needed-by: urgency, contact expiry, the "Still coming?" check before it and auto-close move with it', async () => {
    const { t, requestId, family, reached } = await scene(3);
    const [a] = reached as [Donor];
    await yes(a, requestId);
    const { _id: responseId, confirmedAt } = await responseOf(t, requestId, a);
    const old = await requestOf(t, requestId);
    const neededBy = old.neededBy + 3 * HOUR; // 15:00, the same day

    await family.mutation(api.requests.update, { requestId, neededBy });
    expect(await requestOf(t, requestId)).toMatchObject({ neededBy, urgency: 'today' });
    const reveals = await revealsOf(t, requestId);
    expect(reveals).toHaveLength(2);
    for (const reveal of reveals) expect(reveal.expiresAt).toBe(neededBy + 6 * HOUR + 7 * DAY);
    expect((await eventsOf(t, requestId, 'request_updated'))[0]?.props).toMatchObject({ neededByMoved: true });

    await advanceTo(t, confirmedAt! + 10 * MIN + SEC);
    expect(await alertsTo(t, a.profileId, 'NTF-08')).toHaveLength(1);
    await a.as.mutation(api.responses.answerStillComing, { responseId, answer: 'yes' });
    await advanceTo(t, old.neededBy - 30 * MIN + SEC); // the old check before needed-by does nothing
    expect(await alertsTo(t, a.profileId, 'NTF-08')).toHaveLength(1);
    await advanceTo(t, neededBy - 30 * MIN + SEC);
    expect(await alertsTo(t, a.profileId, 'NTF-08')).toHaveLength(2);
    await a.as.mutation(api.responses.answerStillComing, { responseId, answer: 'yes' });

    await advanceTo(t, old.neededBy + 6 * HOUR + SEC);
    expect((await requestOf(t, requestId)).status).toBe('covered');
    await advanceTo(t, neededBy + 6 * HOUR + SEC);
    expect(await requestOf(t, requestId)).toMatchObject({ status: 'closed', closeReason: 'expired' });
    expect(await eventsOf(t, requestId, 'request_closed')).toHaveLength(1);
  });

  it('an earlier needed-by closes it sooner', async () => {
    const { t, requestId, family } = await scene(3);
    const neededBy = (await requestOf(t, requestId)).neededBy - HOUR;
    await family.mutation(api.requests.update, { requestId, neededBy });
    await advanceTo(t, neededBy + 6 * HOUR + SEC);
    expect((await requestOf(t, requestId)).closeReason).toBe('expired');
  });
});

describe('internal.lifecycle.autoClose (S-17)', () => {
  it('still open S-17 after needed-by → expired: no donor pushed, contact details S-18 days from then, by the system', async () => {
    const { t, requestId, family, reached } = await scene(3);
    const [a, b, c] = reached as [Donor, Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId);
    await yes(c, requestId); // standby
    const { neededBy } = await requestOf(t, requestId);
    await advanceTo(t, neededBy + 6 * HOUR - SEC);
    expect((await requestOf(t, requestId)).status).not.toBe('closed');

    await advanceTo(t, neededBy + 6 * HOUR + SEC);
    const closed = await requestOf(t, requestId);
    expect(closed).toMatchObject({ status: 'closed', closeReason: 'expired' });
    for (const d of reached) expect(await alertsTo(t, d.profileId, 'NTF-09')).toEqual([]);
    expect(await eventsOf(t, requestId, 'request_closed')).toMatchObject([
      { actorRole: 'system', props: { reason: 'expired' } },
    ]);
    // S-18 days from the close, never longer than they already were (open: auto-close + S-18).
    for (const reveal of await revealsOf(t, requestId))
      expect(reveal.expiresAt).toBe(Math.min(neededBy + 6 * HOUR, closed.closedAt!) + 7 * DAY);

    // An auto-closed request cannot be reopened (Q-032); a retry closes nothing twice.
    expect((await family.query(api.requests.getForOwner, { requestId })).reopenUntil).toBeNull();
    expect(await codeOf(family.mutation(api.requests.reopen, { requestId }))).toBe('ERR_REQUEST_CLOSED');
    await t.mutation(internal.lifecycle.autoClose, { requestId });
    expect(await eventsOf(t, requestId, 'request_closed')).toHaveLength(1);
  });

  it('a request the family closed stays as they closed it', async () => {
    const { t, requestId, family } = await scene(3);
    await family.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    await advanceTo(t, (await requestOf(t, requestId)).neededBy + 6 * HOUR + SEC);
    expect((await requestOf(t, requestId)).closeReason).toBe('fulfilled');
    expect(await eventsOf(t, requestId, 'request_closed')).toHaveLength(1);
  });
});

describe('requests.reopen (S-34)', () => {
  it('after "All bags arranged": live, wave 1 for donors not yet alerted; confirmed donors keep their place', async () => {
    const { t, requestId, family, reached, others } = await scene(9, { unitsNeeded: 2 });
    const [a] = reached as [Donor];
    await yes(a, requestId);
    await family.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    const closed = await requestOf(t, requestId);
    // Needed in 2 hours: the window ends at needed-by, before S-34 does.
    expect((await family.query(api.requests.getForOwner, { requestId })).reopenUntil).toBe(closed.neededBy);

    await advanceTo(t, Date.now() + MIN);
    await family.mutation(api.requests.reopen, { requestId });
    expect(await requestOf(t, requestId)).toMatchObject({ status: 'live', wave: 0 });
    expect((await requestOf(t, requestId)).closedAt).toBeUndefined();
    await advanceTo(t, Date.now() + SEC);

    const again = (await responsesOf(t, requestId)).filter((r) => r.notifiedAt > closed.closedAt!);
    expect(again).toHaveLength(3);
    for (const response of again) {
      expect(response.wave).toBe(1);
      expect(others.some((d) => d.donorProfileId === response.donorProfileId)).toBe(true);
    }
    expect((await requestOf(t, requestId)).wave).toBe(1);
    expect((await responseOf(t, requestId, a)).state).toBe('confirmed');
    expect(await alertsTo(t, a.profileId, 'NTF-08')).toEqual([]);
    for (const reveal of await revealsOf(t, requestId))
      expect(reveal.expiresAt).toBe(closed.neededBy + 6 * HOUR + 7 * DAY);
    expect((await family.query(api.requests.getForOwner, { requestId })).reopenUntil).toBeNull();
    expect(await eventsOf(t, requestId, 'request_updated')).toMatchObject([
      { actorRole: 'member', props: { reopened: true, closedAs: 'fulfilled' } },
    ]);
  });

  it('after "No longer needed": each confirmed donor is asked "Still coming?" at once; covered → nobody new is alerted', async () => {
    const { t, requestId, family, reached } = await scene(6);
    const [a] = reached as [Donor];
    await yes(a, requestId);
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect(await alertsTo(t, a.profileId, 'NTF-09')).toHaveLength(1);

    await family.mutation(api.requests.reopen, { requestId });
    await advanceTo(t, Date.now() + SEC);
    expect((await requestOf(t, requestId)).status).toBe('covered');
    expect(await alertsTo(t, a.profileId, 'NTF-08')).toHaveLength(1);
    expect((await responseOf(t, requestId, a)).stillComingAskedAt).toBeDefined();
    expect(await eventsOf(t, requestId, 'still_coming_asked')).toHaveLength(1);
    expect(await responsesOf(t, requestId)).toHaveLength(3);
  });

  it('a wave planned before the close does nothing after a reopen', async () => {
    const { t, requestId, family } = await scene(12);
    const first = await requestOf(t, requestId);
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    await advanceTo(t, Date.now() + 2 * MIN);
    await family.mutation(api.requests.reopen, { requestId });
    await advanceTo(t, Date.now() + SEC);
    const reopened = await requestOf(t, requestId);
    expect(reopened.wave).toBe(1);

    await advanceTo(t, first.nextWaveAt! + SEC);
    expect((await requestOf(t, requestId)).wave).toBe(1);
    await advanceTo(t, reopened.nextWaveAt! + SEC);
    expect((await requestOf(t, requestId)).wave).toBe(2);
  });

  it('an escalation planned before the close waits for the new final wave', async () => {
    const { t, requestId, family } = await scene(3);
    for (let i = 0; i < 2; i++) await advanceTo(t, (await requestOf(t, requestId)).nextWaveAt! + SEC);
    expect((await requestOf(t, requestId)).wave).toBe(3); // the escalation is due S-09 from now
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    await family.mutation(api.requests.reopen, { requestId });
    await advanceTo(t, Date.now() + SEC); // wave 1 again
    await advanceTo(t, Date.now() + 6 * MIN); // the old escalation came due here
    const meanwhile = await requestOf(t, requestId);
    expect(meanwhile.wave).toBe(2);
    expect(meanwhile.escalatedAt).toBeUndefined();

    await advanceTo(t, (await requestOf(t, requestId)).nextWaveAt! + SEC);
    await advanceTo(t, Date.now() + 5 * MIN + SEC);
    expect((await requestOf(t, requestId)).escalatedAt).toBeDefined();
  });

  it('a reopen checks the helpline again: hidden until S-13 after the reopen with no "yes" (Q-037)', async () => {
    const { t, requestId, family } = await scene(3);
    await advanceTo(t, Date.now() + 31 * SEC); // S-13 = 30 s, nobody said yes
    expect((await requestOf(t, requestId)).fallbackShown).toBe(true);
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    await family.mutation(api.requests.reopen, { requestId });
    expect((await family.query(api.requests.getForOwner, { requestId })).fallbackShown).toBe(false);
    await advanceTo(t, Date.now() + SEC); // the search starts again: wave 1, and the S-13 check is planned
    await advanceTo(t, Date.now() + 31 * SEC);
    expect((await family.query(api.requests.getForOwner, { requestId })).fallbackShown).toBe(true);
  });

  it('"Not sure": an escalation planned before the close does nothing; the new one counts from the reopen', async () => {
    const { t, requestId, family } = await scene(3, { bloodGroup: 'not_sure' });
    const first = await requestOf(t, requestId);
    // Planned when the search started (≈ 1 s after the post); the fake clock moves 1 ms per write, so allow a margin.
    const firstEscalation = escalateAtWithoutWaves(first._creationTime + SEC, first.urgency, defaultSettings());
    await advanceTo(t, Date.now() + 10 * MIN);
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    await family.mutation(api.requests.reopen, { requestId });
    const reopened = await requestOf(t, requestId);
    expect(reopened.liveSince).toBeGreaterThan(first._creationTime + 10 * MIN);
    await advanceTo(t, Date.now() + SEC); // the search starts again and plans its own escalation
    await advanceTo(t, firstEscalation + 5 * SEC);
    expect((await requestOf(t, requestId)).escalatedAt).toBeUndefined();

    await advanceTo(
      t,
      escalateAtWithoutWaves(reopened.liveSince! + SEC, reopened.urgency, defaultSettings()) + 5 * SEC,
    );
    expect((await requestOf(t, requestId)).escalatedAt).toBeDefined();
  });

  it('within S-34 only; an open request is left alone', async () => {
    const { t, requestId, family } = await scene(3, { neededBy: Date.now() + 3 * DAY });
    // S-34 = 1 h here: a sign-in session does not outlive a day of fake time.
    await t.run((ctx) => ctx.db.insert('settings', { key: 'reopenWindowHours', value: 1 }));
    await family.mutation(api.requests.reopen, { requestId });
    expect(await eventsOf(t, requestId, 'request_updated')).toEqual([]);

    await family.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    const { closedAt } = await requestOf(t, requestId);
    expect((await family.query(api.requests.getForOwner, { requestId })).reopenUntil).toBe(closedAt! + HOUR);
    await advanceTo(t, closedAt! + HOUR);
    expect(await codeOf(family.mutation(api.requests.reopen, { requestId }))).toBe('ERR_REQUEST_CLOSED');
    expect((await requestOf(t, requestId)).status).toBe('closed');
  });

  it('not once needed-by has passed', async () => {
    const { t, requestId, family } = await scene(3);
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    await advanceTo(t, (await requestOf(t, requestId)).neededBy + SEC);
    expect(await codeOf(family.mutation(api.requests.reopen, { requestId }))).toBe('ERR_REQUEST_CLOSED');
  });
});
