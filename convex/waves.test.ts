/**
 * Waves 2…S-10 and escalation (build prompt P2 items 2–3; specs §6.6 `runWave`, `escalate`; PRD §5.4). The real
 * scheduler runs here: fake timers move the clock and `finishInProgressScheduledFunctions` waits for the jobs that came
 * due. convex-test gives every transaction its own later timestamp, so a job is due a few milliseconds after the clock
 * that scheduled it — the tests step to each due time read from the database, ± 1 second.
 * Setup: S-08 sizes [3, 5, 8], S-09 {now 5, today 15, later 30} min, S-10 = 3 waves (defaults except the sizes).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { donor, insertProfile, postRequest, setupMatching as setup, type MatchPlaces, type T } from './test.setup';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 10, 27, 4, 0)); // 10:00 in Dhaka
});
afterEach(() => {
  vi.useRealTimers();
});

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
const inWave = async (t: T, requestId: Id<'requests'>, wave: number) =>
  (await responsesOf(t, requestId)).filter((r) => r.wave === wave);
const alertsTo = (t: T, recipientId: Id<'profiles'>, template: string) =>
  t.run(async (ctx) =>
    (
      await ctx.db
        .query('notifications')
        .withIndex('by_recipient', (q) => q.eq('recipientId', recipientId))
        .collect()
    ).filter((n) => n.template === template),
  );
/** When a job for this request is due (`matching:escalate`, `matching:volunteerHotline`, …). */
const dueAt = async (t: T, name: string, requestId: Id<'requests'>) =>
  (await t.run((ctx) => ctx.db.system.query('_scheduled_functions').collect())).find(
    (s) => s.name === name && (s.args[0] as { requestId?: string }).requestId === requestId,
  )?.scheduledTime;

async function donors(t: T, where: MatchPlaces, count: number, options: Parameters<typeof donor>[2] = {}) {
  const ids: Id<'donorProfiles'>[] = [];
  for (let i = 0; i < count; i++) ids.push((await donor(t, where, options)).donorProfileId);
  return ids;
}

/** Posts a request and runs the publish job (`requests.create` schedules `startRequest` straight away). */
async function publish(t: T, where: MatchPlaces, overrides: Record<string, unknown> = {}, profile = {}) {
  const posted = await postRequest(t, where, overrides, profile);
  await advanceTo(t, Date.now() + SEC);
  return posted;
}

/** Steps to the request's next wave and returns the new wave number. */
async function nextWave(t: T, requestId: Id<'requests'>) {
  const { nextWaveAt } = await requestOf(t, requestId);
  await advanceTo(t, nextWaveAt! + SEC);
  return (await requestOf(t, requestId)).wave;
}

const NEEDED_BY = { now: 2 * HOUR, today: 5 * HOUR, later: 30 * HOUR } as const;

describe('waves 1 → 2 → 3 (S-08, S-09, S-10)', () => {
  for (const [urgency, minutes] of [
    ['now', 5],
    ['today', 15],
    ['later', 30],
  ] as const) {
    it(`"${urgency}": each wave ${minutes} min after the one before; the final wave adds compatible groups`, async () => {
      const { t, where } = await setup();
      const exact = await donors(t, where, 10);
      const compatible = await donors(t, where, 2, { bloodGroup: 'O-' });
      await donors(t, where, 1, { bloodGroup: 'A+' }); // never compatible with B+
      const { requestId } = await publish(t, where, { neededBy: Date.now() + NEEDED_BY[urgency] });

      const one = await requestOf(t, requestId);
      expect(one.urgency).toBe(urgency);
      expect(one.wave).toBe(1);
      const wave1 = await inWave(t, requestId, 1);
      expect(wave1).toHaveLength(3);
      expect(one.nextWaveAt).toBe(wave1[0]!.notifiedAt + minutes * MIN);

      // Not a second early.
      await advanceTo(t, one.nextWaveAt! - SEC);
      expect((await requestOf(t, requestId)).wave).toBe(1);
      expect(await nextWave(t, requestId)).toBe(2);
      const wave2 = await inWave(t, requestId, 2);
      expect(wave2).toHaveLength(5);
      expect((await requestOf(t, requestId)).nextWaveAt).toBe(wave2[0]!.notifiedAt + minutes * MIN);

      expect(await nextWave(t, requestId)).toBe(3);
      const three = await requestOf(t, requestId);
      expect(three.nextWaveAt).toBeUndefined();
      // Wave 3 (size 8): the last 2 exact-group donors, then the 2 O− donors; never A+.
      const wave3 = await inWave(t, requestId, 3);
      expect(wave3.map((r) => r.donorProfileId).sort()).toEqual([...exact.slice(8), ...compatible].sort());
      const earlier = [...wave1, ...wave2].map((r) => r.donorProfileId);
      expect(earlier.every((id) => exact.includes(id))).toBe(true);

      // After the final wave only escalation follows, one interval later.
      expect(await dueAt(t, 'matching:escalate', requestId)).toBe(wave3[0]!.notifiedAt + minutes * MIN);
      await advanceTo(t, wave3[0]!.notifiedAt + minutes * MIN + SEC);
      expect(await responsesOf(t, requestId)).toHaveLength(12);
      expect((await requestOf(t, requestId)).escalatedAt).toBeDefined();
    });
  }

  it('the next wave shrinks by donors who opened an alert but have not answered', async () => {
    const { t, where } = await setup();
    await donors(t, where, 12);
    const { requestId } = await publish(t, where);
    const first = await responsesOf(t, requestId);
    await t.run(async (ctx) => {
      for (const r of first.slice(0, 2)) await ctx.db.patch(r._id, { state: 'opened', openedAt: Date.now() });
    });
    await nextWave(t, requestId);
    expect(await inWave(t, requestId, 2)).toHaveLength(5 - 2);
  });

  it('wave 2 still comes when wave 1 found nobody (the final wave may find compatible groups)', async () => {
    const { t, where } = await setup();
    const { requestId } = await publish(t, where);
    expect(await requestOf(t, requestId)).toMatchObject({ wave: 1, zeroEligibleAtPublish: true });
    const oNeg = await donor(t, where, { bloodGroup: 'O-' });
    expect(await nextWave(t, requestId)).toBe(2);
    expect(await responsesOf(t, requestId)).toEqual([]);
    expect(await nextWave(t, requestId)).toBe(3);
    expect((await responsesOf(t, requestId)).map((r) => r.donorProfileId)).toEqual([oNeg.donorProfileId]);
  });

  it('a covered request sends no more waves and nothing else stays waiting', async () => {
    const { t, where } = await setup();
    await donors(t, where, 12);
    const { requestId } = await publish(t, where);
    await t.run((ctx) => ctx.db.patch(requestId, { status: 'covered' }));
    expect(await nextWave(t, requestId)).toBe(1);
    await advanceTo(t, Date.now() + HOUR);
    expect(await responsesOf(t, requestId)).toHaveLength(3);
    expect((await requestOf(t, requestId)).escalatedAt).toBeUndefined();
  });

  it('a wave runs once: a late or repeated job sends nobody twice, and there is no wave after S-10', async () => {
    const { t, where } = await setup();
    await donors(t, where, 20);
    const { requestId } = await publish(t, where);
    const scheduledWave2 = (await requestOf(t, requestId)).nextWaveAt!;
    await advanceTo(t, Date.now() + MIN);
    await t.mutation(internal.matching.runWave, { requestId, wave: 1 });
    await t.mutation(internal.matching.runWave, { requestId, wave: 2 });
    await t.mutation(internal.matching.runWave, { requestId, wave: 2 });
    expect(await responsesOf(t, requestId)).toHaveLength(3 + 5);
    await advanceTo(t, scheduledWave2 + SEC); // the job wave 1 scheduled finds wave 2 already sent
    expect(await responsesOf(t, requestId)).toHaveLength(3 + 5);
    await t.mutation(internal.matching.runWave, { requestId, wave: 3 });
    await t.mutation(internal.matching.runWave, { requestId, wave: 4 });
    expect(await responsesOf(t, requestId)).toHaveLength(3 + 5 + 8);
    expect((await requestOf(t, requestId)).wave).toBe(3);
  });

  it('"Not sure" sends no wave', async () => {
    const { t, where } = await setup();
    await donors(t, where, 3);
    const { requestId } = await publish(t, where, { bloodGroup: 'not_sure' });
    await advanceTo(t, Date.now() + HOUR);
    expect((await requestOf(t, requestId)).wave).toBe(0);
    expect(await responsesOf(t, requestId)).toEqual([]);
  });
});

describe('escalation (F-704, NTF-07)', () => {
  async function admins(t: T) {
    return {
      admin: await insertProfile(t, 'auth-admin', { role: 'admin', language: 'bn' }),
      superadmin: await insertProfile(t, 'auth-superadmin', { role: 'superadmin' }),
      frozen: await insertProfile(t, 'auth-admin-frozen', { role: 'admin', status: 'frozen' }),
      practice: await insertProfile(t, 'auth-admin-practice', { role: 'admin', isDemo: true, practiceId: 'P-09' }),
      member: await insertProfile(t, 'auth-member'),
    };
  }

  /** Runs waves 2 and 3, then returns when the escalation is due. */
  async function throughFinalWave(t: T, requestId: Id<'requests'>) {
    await nextWave(t, requestId);
    await nextWave(t, requestId);
    return (await dueAt(t, 'matching:escalate', requestId))!;
  }

  it('one S-09 interval after the final wave with no donor confirmed: NTF-07 to active admins, once', async () => {
    const { t, where } = await setup();
    const people = await admins(t);
    await donors(t, where, 2);
    const { requestId } = await publish(t, where);
    const due = await throughFinalWave(t, requestId);
    await advanceTo(t, due - SEC);
    expect((await requestOf(t, requestId)).escalatedAt).toBeUndefined();
    await advanceTo(t, due + SEC);
    expect((await requestOf(t, requestId)).escalatedAt).toBeGreaterThanOrEqual(due);

    const [toAdmin] = await alertsTo(t, people.admin, 'NTF-07');
    expect(toAdmin).toMatchObject({ requestId, status: 'sent', isDemo: false });
    expect(await alertsTo(t, people.superadmin, 'NTF-07')).toHaveLength(1);
    for (const nobody of [people.frozen, people.practice, people.member])
      expect(await alertsTo(t, nobody, 'NTF-07')).toEqual([]);
    // The words (group, place, minutes, in the admin's language) are checked in alertText.test.ts — rows hold no text.
    const events = await t.run((ctx) =>
      ctx.db
        .query('events')
        .withIndex('by_request', (q) => q.eq('requestId', requestId))
        .collect(),
    );
    expect(events.filter((e) => e.name === 'notification_sent' && e.props?.template === 'NTF-07')).toHaveLength(2);

    // A retry does nothing twice.
    await t.mutation(internal.matching.escalate, { requestId });
    expect(await alertsTo(t, people.admin, 'NTF-07')).toHaveLength(1);
  });

  it('no escalation once a donor is confirmed, or when the request is closed', async () => {
    const { t, where } = await setup();
    await admins(t);
    await donors(t, where, 2);
    const confirmed = await publish(t, where);
    const [first] = await responsesOf(t, confirmed.requestId);
    await t.run((ctx) => ctx.db.patch(first!._id, { state: 'confirmed', confirmedAt: Date.now() }));
    const due = await throughFinalWave(t, confirmed.requestId);
    await advanceTo(t, due + SEC);
    expect((await requestOf(t, confirmed.requestId)).escalatedAt).toBeUndefined();

    const closed = await publish(t, where);
    await t.run((ctx) =>
      ctx.db.patch(closed.requestId, { status: 'closed', closeReason: 'not_needed', closedAt: Date.now() }),
    );
    await t.mutation(internal.matching.escalate, { requestId: closed.requestId });
    expect((await requestOf(t, closed.requestId)).escalatedAt).toBeUndefined();
  });

  it('"Not sure" escalates when the final wave would have ended; practice requests reach practice admins only', async () => {
    const { t, where } = await setup();
    const people = await admins(t);
    const unsure = await publish(t, where, { bloodGroup: 'not_sure' });
    // Published when the S-13 helpline check was scheduled; 3 intervals of 5 min later comes escalation.
    const published = (await dueAt(t, 'matching:volunteerHotline', unsure.requestId))! - 30 * SEC;
    const due = (await dueAt(t, 'matching:escalate', unsure.requestId))!;
    expect(due).toBe(published + 15 * MIN);
    await advanceTo(t, due + SEC);
    expect((await requestOf(t, unsure.requestId)).escalatedAt).toBeDefined();
    expect((await alertsTo(t, people.admin, 'NTF-07')).map((n) => n.requestId)).toEqual([unsure.requestId]);

    const practice = await publish(t, where, {}, { isDemo: true, practiceId: 'P-01' });
    await advanceTo(t, (await throughFinalWave(t, practice.requestId)) + SEC);
    expect((await requestOf(t, practice.requestId)).escalatedAt).toBeDefined();
    expect((await alertsTo(t, people.practice, 'NTF-07')).map((n) => n.requestId)).toEqual([practice.requestId]);
    expect(await alertsTo(t, people.admin, 'NTF-07')).toHaveLength(1);
  });
});
