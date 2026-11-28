/**
 * The last two limits of F-802 (PRD §5.8, story X06, Q-036):
 * - S-23: a requester is shown at most `revealsPerRequesterPerDay` donors' numbers a Dhaka day; past it the donor is
 *   still confirmed, gets the family's number and calls them; the family sees "{{name}} will call you".
 * - S-24: a volunteer's or admin's reveal past `revealFlagPerDay` in a Dhaka day puts one `reveal_volume` flag in the
 *   moderation queue; nothing is blocked.
 * Fake timers keep the push component from calling Expo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import type { MutationCtx } from './_generated/server';
import { grantReveal } from './_lib/visibility';
import { donor, insertProfile, postRequest, setupMatching, signIn, type MatchPlaces, type T } from './test.setup';

const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 27, 4, 0); // 10:00 in Dhaka
const NEXT_DHAKA_DAY = Date.UTC(2026, 10, 27, 18, 30); // 00:30 on 28 Nov in Dhaka

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const setSetting = (t: T, key: string, value: unknown) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key, value });
  });

let people = 0;
async function signedInDonor(t: T, where: MatchPlaces, firstName: string) {
  people += 1;
  const { as, userId } = await signIn(t, `reveal-limit-donor${people}@example.com`);
  const ids = await donor(t, where, { authUserId: userId, profile: { firstName } });
  return { as, ...ids };
}

let taps = 0;
const acceptArgs = (requestId: Id<'requests'>, callMode: 'mutual' | 'donor_calls' = 'mutual') => {
  taps += 1;
  return { requestId, clientId: `limit-tap-${String(taps).padStart(4, '0')}`, selfCheck: true as const, callMode };
};

/** S-23 lowered to 2; four donors; a 4-bag request from Karim needed tomorrow evening, wave 1 sent to all four. */
async function scene() {
  const { t, where } = await setupMatching();
  await setSetting(t, 'waveSizes', [5, 5, 8]);
  await setSetting(t, 'revealsPerRequesterPerDay', 2);
  const donors = [];
  for (const name of ['Nasrin', 'Tanvir', 'Sabbir', 'Mitu']) donors.push(await signedInDonor(t, where, name));
  const { requestId, as: owner } = await postRequest(t, where, { unitsNeeded: 4, neededBy: NOW + 36 * HOUR });
  await t.mutation(internal.matching.startRequest, { requestId });
  return { t, owner, requestId, donors };
}

const eventsNamed = (t: T, name: string) =>
  t.run(async (ctx) => (await ctx.db.query('events').collect()).filter((e) => e.name === name));

describe('S-23 donors’ numbers shown to a requester per day', () => {
  it('past the limit the donor is confirmed and calls the family; the family sees "will call you"', async () => {
    const { t, owner, requestId, donors } = await scene();
    for (const d of donors.slice(0, 3)) await d.as.mutation(api.responses.accept, acceptArgs(requestId));

    const view = await owner.query(api.requests.getForOwner, { requestId });
    expect(view.confirmedDonors.map((d) => [d.firstName, d.callMode, d.phone !== null])).toEqual([
      ['Nasrin', 'mutual', true],
      ['Tanvir', 'mutual', true],
      ['Sabbir', 'donor_calls', false],
    ]);
    expect(view.request.unitsConfirmed).toBe(3);

    // The held-back donor still has the family's number and is told to contact them.
    const sabbir = await donors[2]!.as.query(api.responses.getForDonor, { requestId });
    expect(sabbir.requester?.phone).toBeTruthy();
    expect(sabbir.myResponse.callMode).toBe('mutual');

    // The family is told of each donor (NTF-04); the text follows what was shared ("{{name}} will call you soon.",
    // donorConfirmedText — the same value the event records; texts are never stored).
    const ntf04 = await t.run(async (ctx) =>
      (await ctx.db.query('notifications').collect()).filter((n) => n.template === 'NTF-04'),
    );
    expect(ntf04).toHaveLength(3);
    expect((await eventsNamed(t, 'contact_shared')).map((e) => e.props?.mode)).toEqual([
      'mutual',
      'mutual',
      'donor_calls',
    ]);
    const reveals = await t.run((ctx) => ctx.db.query('contactReveals').collect());
    expect(reveals.filter((r) => r.subjectRole === 'donor')).toHaveLength(2);
    expect(reveals.filter((r) => r.subjectRole === 'requester')).toHaveLength(3);
  });

  it('a donor who chose to call does not use up the day’s numbers', async () => {
    const { owner, requestId, donors } = await scene();
    await donors[0]!.as.mutation(api.responses.accept, acceptArgs(requestId, 'donor_calls'));
    await donors[1]!.as.mutation(api.responses.accept, acceptArgs(requestId));
    await donors[2]!.as.mutation(api.responses.accept, acceptArgs(requestId));
    const view = await owner.query(api.requests.getForOwner, { requestId });
    expect(view.confirmedDonors.map((d) => [d.callMode, d.phone !== null])).toEqual([
      ['donor_calls', false],
      ['mutual', true],
      ['mutual', true],
    ]);
  });

  it('counts a Dhaka day: the next day numbers are shown again', async () => {
    const { owner, requestId, donors } = await scene();
    for (const d of donors.slice(0, 3)) await d.as.mutation(api.responses.accept, acceptArgs(requestId));
    vi.setSystemTime(NEXT_DHAKA_DAY);
    await donors[3]!.as.mutation(api.responses.accept, acceptArgs(requestId));
    const view = await owner.query(api.requests.getForOwner, { requestId });
    expect(view.confirmedDonors.map((d) => [d.firstName, d.callMode, d.phone !== null])).toEqual([
      ['Nasrin', 'mutual', true],
      ['Tanvir', 'mutual', true],
      ['Sabbir', 'donor_calls', false],
      ['Mitu', 'mutual', true],
    ]);
  });

  it('a request with contact details paused still shows "share numbers" donors as they chose', async () => {
    const { t, owner, requestId, donors } = await scene();
    await t.run((ctx) => ctx.db.patch(requestId, { revealsFrozen: true }));
    await donors[0]!.as.mutation(api.responses.accept, acceptArgs(requestId));
    const view = await owner.query(api.requests.getForOwner, { requestId });
    expect(view.confirmedDonors.map((d) => [d.callMode, d.phone])).toEqual([['mutual', null]]);
  });
});

describe('S-24 reveal-volume flag', () => {
  /** An admin, a request to hang the reveals on, and `count` members whose numbers the admin looks up. */
  async function staffScene(count: number, isDemo = false) {
    const { t, where } = await setupMatching();
    await setSetting(t, 'revealFlagPerDay', 5);
    const { requestId } = await postRequest(t, where, { unitsNeeded: 1 }, { isDemo });
    const admin = await insertProfile(t, 'auth-reveal-admin', { role: 'admin', firstName: 'Admin', isDemo });
    const subjects: Id<'profiles'>[] = [];
    for (let i = 0; i < count; i += 1) {
      subjects.push(await insertProfile(t, `auth-reveal-subject-${i}`, { firstName: `Member ${i}`, isDemo }));
    }
    const reveal = (subjectId: Id<'profiles'>, reason: 'admin_reveal' | 'confirmed_slot' = 'admin_reveal') =>
      t.run(async (ctx) => {
        const [viewer, subject] = await Promise.all([ctx.db.get(admin), ctx.db.get(subjectId)]);
        await grantReveal(ctx as unknown as MutationCtx, {
          viewer: viewer!,
          subject: subject!,
          subjectRole: 'donor',
          requestId,
          reason,
          ...(reason === 'admin_reveal' ? { reasonText: 'Checking a report' } : {}),
          expiresAt: Date.now() + HOUR,
        });
      });
    const flags = () =>
      t.run(async (ctx) => (await ctx.db.query('moderationItems').collect()).filter((m) => m.kind === 'reveal_volume'));
    return { t, admin, subjects, reveal, flags };
  }

  it('one flag on the first reveal past the line; nothing is blocked', async () => {
    const { admin, subjects, reveal, flags } = await staffScene(8);
    for (const s of subjects.slice(0, 5)) await reveal(s);
    expect(await flags()).toEqual([]);
    await reveal(subjects[5]!);
    expect(await flags()).toMatchObject([
      { type: 'flag', kind: 'reveal_volume', subjectId: admin, severity: 'medium', status: 'open', isDemo: false },
    ]);
    await reveal(subjects[6]!);
    await reveal(subjects[7]!);
    expect(await flags()).toHaveLength(1);
  });

  it('the same number twice and confirmed slots do not count; a new Dhaka day starts again', async () => {
    const { subjects, reveal, flags } = await staffScene(8);
    for (const s of subjects.slice(0, 5)) await reveal(s);
    await reveal(subjects[0]!);
    await reveal(subjects[5]!, 'confirmed_slot');
    expect(await flags()).toEqual([]);
    vi.setSystemTime(NEXT_DHAKA_DAY);
    for (const s of subjects.slice(0, 6)) await reveal(s);
    // Re-reveals of yesterday's numbers only move their expiry; today's new ones are 0 → no flag.
    expect(await flags()).toEqual([]);
  });

  it('a practice-area admin’s flag stays in the practice area', async () => {
    const { reveal, subjects, flags } = await staffScene(6, true);
    for (const s of subjects) await reveal(s);
    expect((await flags()).map((f) => f.isDemo)).toEqual([true]);
  });
});
