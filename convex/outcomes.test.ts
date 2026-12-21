/**
 * "Did the donation happen?" (specs SCR-M09, §6.3 `responses.recordOutcome`, §6.6 `confirmationPrompt`; PRD F-502,
 * §5.5; G-19; Q-033): the prompt and its one reminder, the answers of the family and of the donor, the rest period
 * and the no-show for silence. The real scheduler runs here (fake timers).
 * Setup: S-08 sizes [3, 5, 8]; S-12 = 1 extra slot; S-15 10 min; S-16 5 min; S-17 6 h; S-18 7 days; S-19 / S-19b
 * 24 h; S-21 00:00–07:00. A "Now" request is posted at 10:00 Dhaka time and needed by 12:00.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { getSettings } from './_lib/settings';
import { computeEligibility } from './rules/eligibility';
import { dhakaDate } from './rules/time';
import {
  donor,
  insertProfile,
  postRequest,
  setupMatching,
  signIn,
  type DonorOptions,
  type MatchPlaces,
  type T,
} from './test.setup';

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

/** Moves the clock to `at` and lets every job that came due finish. */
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
const promptsTo = (t: T, recipientId: Id<'profiles'>) =>
  t.run(async (ctx) =>
    (
      await ctx.db
        .query('notifications')
        .withIndex('by_recipient', (q) => q.eq('recipientId', recipientId))
        .collect()
    ).filter((n) => n.template === 'NTF-10'),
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
const donorProfileOf = async (t: T, d: Donor) => (await t.run((ctx) => ctx.db.get(d.donorProfileId)))!;

type Donor = Awaited<ReturnType<typeof signedInDonor>>;
let people = 0;
async function signedInDonor(t: T, where: MatchPlaces, options: DonorOptions = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `outcome${people}@example.com`);
  const ids = await donor(t, where, { authUserId: userId, ...options });
  return { as, ...ids };
}

let taps = 0;
const yes = (d: Donor, requestId: Id<'requests'>) => {
  taps += 1;
  return d.as.mutation(api.responses.accept, {
    requestId,
    clientId: `outcome-${String(taps).padStart(4, '0')}`,
    selfCheck: true,
    callMode: 'mutual',
  });
};
const responseOf = async (t: T, requestId: Id<'requests'>, d: Donor) =>
  (await responsesOf(t, requestId)).find((r) => r.donorProfileId === d.donorProfileId)!;

/** Three donors, then a 1-bag "Now" request from Karim, published (wave 1 reaches all three, in a fixed order). */
async function scene(overrides: Record<string, unknown> = {}, options: DonorOptions = {}) {
  const { t, where } = await setupMatching();
  const all: Donor[] = [];
  for (let i = 0; i < 3; i++) all.push(await signedInDonor(t, where, options));
  const { requestId, as: family } = await postRequest(t, where, { unitsNeeded: 1, ...overrides });
  await advanceTo(t, Date.now() + SEC);
  const alerted = new Set((await responsesOf(t, requestId)).map((r) => r.donorProfileId));
  const reached = all.filter((d) => alerted.has(d.donorProfileId));
  const request = await requestOf(t, requestId);
  return { t, where, requestId, family, familyId: request.requesterId, reached };
}

describe('access', () => {
  it('signed in; only the family and a donor who held a confirmed place; the same area only', async () => {
    const { t, requestId, family, reached } = await scene();
    const [a, b] = reached as [Donor, Donor];
    await yes(a, requestId);
    const { _id: responseId } = await responseOf(t, requestId, a);
    const asked = { requestId, outcome: 'donated' as const };

    expect(await codeOf(t.query(api.responses.outcomeView, { requestId }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.query(api.responses.pendingOutcomes, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.mutation(api.responses.recordOutcome, asked))).toBe('ERR_UNAUTHENTICATED');

    // b was alerted but holds no place.
    expect(await codeOf(b.as.query(api.responses.outcomeView, { requestId }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(b.as.mutation(api.responses.recordOutcome, asked))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(b.as.mutation(api.responses.recordOutcome, { ...asked, responseId }))).toBe('ERR_NOT_FOUND');
    // The family answers about a donor, so it names one.
    expect(await codeOf(family.mutation(api.responses.recordOutcome, asked))).toBe('ERR_NOT_FOUND');

    const { as: practice, userId } = await signIn(t, 'practice-outcome@example.com');
    await insertProfile(t, userId, { isDemo: true });
    expect(await codeOf(practice.query(api.responses.outcomeView, { requestId }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(practice.mutation(api.responses.recordOutcome, { ...asked, responseId }))).toBe(
      'ERR_NOT_FOUND',
    );
    expect(await practice.query(api.responses.pendingOutcomes, {})).toEqual([]);

    expect((await responseOf(t, requestId, a)).outcomeDonor).toBeUndefined();
    expect((await responseOf(t, requestId, a)).outcomeRequester).toBeUndefined();
  });
});

describe('internal.lifecycle.confirmationPrompt (S-19, S-19b)', () => {
  it('after "All bags arranged": S-19 after the close to the family and the donor; one reminder to whoever owes an answer', async () => {
    const { t, requestId, family, familyId, reached } = await scene();
    const [a] = reached as [Donor];
    await yes(a, requestId);
    await advanceTo(t, Date.now() + HOUR);
    await family.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    const { closedAt } = await requestOf(t, requestId);

    await advanceTo(t, closedAt! + 24 * HOUR - SEC);
    expect(await promptsTo(t, familyId)).toEqual([]);
    expect(await promptsTo(t, a.profileId)).toEqual([]);
    await advanceTo(t, closedAt! + 24 * HOUR + SEC);
    const [prompt] = await promptsTo(t, a.profileId);
    expect(prompt).toMatchObject({ requestId, template: 'NTF-10' });
    expect(await promptsTo(t, familyId)).toHaveLength(1);
    expect(await family.query(api.responses.pendingOutcomes, {})).toMatchObject([{ requestId, bloodGroup: 'B+' }]);
    expect(await a.as.query(api.responses.pendingOutcomes, {})).toMatchObject([{ requestId }]);
    // Many newer alerts (an active donor, an admin) do not push the question off Home (Q-037).
    await t.run(async (ctx) => {
      for (let i = 0; i < 60; i++)
        await ctx.db.insert('notifications', {
          recipientId: a.profileId,
          template: 'NTF-01',
          channel: 'expo',
          status: 'sent',
          isDemo: false,
        });
    });
    expect(await a.as.query(api.responses.pendingOutcomes, {})).toMatchObject([{ requestId }]);

    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated' });
    expect(await a.as.query(api.responses.pendingOutcomes, {})).toEqual([]);
    await advanceTo(t, closedAt! + 48 * HOUR + SEC);
    expect(await promptsTo(t, familyId)).toHaveLength(2);
    expect(await promptsTo(t, a.profileId)).toHaveLength(1);
    await advanceTo(t, closedAt! + 10 * DAY);
    expect(await promptsTo(t, familyId)).toHaveLength(2);
  });

  it('auto-close asks the family at once; the donor S-19 after needed-by; then one reminder each', async () => {
    const { t, requestId, familyId, reached } = await scene();
    const [a] = reached as [Donor];
    await yes(a, requestId);
    const { neededBy } = await requestOf(t, requestId);

    await advanceTo(t, neededBy + 6 * HOUR + SEC);
    expect((await requestOf(t, requestId)).closeReason).toBe('expired');
    expect(await promptsTo(t, familyId)).toHaveLength(1);
    expect(await promptsTo(t, a.profileId)).toEqual([]);

    await advanceTo(t, neededBy + 24 * HOUR + SEC);
    expect(await promptsTo(t, a.profileId)).toHaveLength(1);
    expect(await promptsTo(t, familyId)).toHaveLength(1);
    await advanceTo(t, neededBy + 48 * HOUR + MIN); // S-19b after the prompt went out
    expect(await promptsTo(t, a.profileId)).toHaveLength(2);
    expect(await promptsTo(t, familyId)).toHaveLength(2);
  });

  it('nobody is asked when no donor held a place', async () => {
    const { t, requestId, family, familyId, reached } = await scene();
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    await advanceTo(t, Date.now() + 3 * DAY);
    expect(await promptsTo(t, familyId)).toEqual([]);
    for (const d of reached) expect(await promptsTo(t, d.profileId)).toEqual([]);
  });

  it('closed, reopened and closed again: still one prompt and one reminder', async () => {
    const { t, requestId, family, familyId, reached } = await scene();
    const [a] = reached as [Donor];
    await yes(a, requestId);
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    await advanceTo(t, Date.now() + MIN);
    await family.mutation(api.requests.reopen, { requestId });
    await advanceTo(t, Date.now() + MIN);
    await a.as.mutation(api.responses.answerStillComing, {
      responseId: (await responseOf(t, requestId, a))._id,
      answer: 'yes',
    });
    await family.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    // Step through each due time: a job runs at the end of a clock jump, and plans the reminder from then.
    await advanceTo(t, Date.now() + 24 * HOUR + 5 * MIN); // both prompts (one sends, the other finds them sent)
    await advanceTo(t, Date.now() + 24 * HOUR + 5 * MIN); // both reminders (likewise)
    await advanceTo(t, Date.now() + 3 * DAY);
    expect(await promptsTo(t, familyId)).toHaveLength(2);
    expect(await promptsTo(t, a.profileId)).toHaveLength(2);
  });

  it('a prompt due at night waits for the morning (S-21)', async () => {
    // Posted at 10:00 and needed by 01:00 the next night: the prompt falls at 01:00 → 07:00.
    const { t, requestId, familyId, reached } = await scene({ neededBy: Date.now() + 15 * HOUR });
    const [a] = reached as [Donor];
    await yes(a, requestId);
    const { neededBy } = await requestOf(t, requestId);
    await advanceTo(t, neededBy + 6 * HOUR + SEC); // auto-close at 07:00: the family is asked
    expect(await promptsTo(t, familyId)).toHaveLength(1);
    await advanceTo(t, neededBy + 24 * HOUR + SEC); // 01:00
    expect(await promptsTo(t, a.profileId)).toEqual([]);
    await advanceTo(t, neededBy + 30 * HOUR + SEC); // 07:00
    expect(await promptsTo(t, a.profileId)).toHaveLength(1);
  });
});

describe('responses.recordOutcome — the donor', () => {
  it('"Yes, donated": the rest period starts today for the request component; a repeat changes nothing', async () => {
    const { t, requestId, reached } = await scene({ component: 'platelets' }, { plateletOptIn: true });
    const [a] = reached as [Donor];
    await yes(a, requestId);
    await advanceTo(t, Date.now() + DAY);

    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated' });
    const today = dhakaDate(Date.now());
    const settings = await t.run((ctx) => getSettings(ctx));
    const profile = await donorProfileOf(t, a);
    expect(profile).toMatchObject({ neverDonated: false, lastDonationDate: today, lastDonationType: 'platelets' });
    const rest = computeEligibility(
      { gender: profile.gender, neverDonated: false, lastDonationDate: today, lastDonationType: 'platelets' },
      settings,
    );
    expect(profile.eligibleFrom).toBe(rest.eligibleFrom);
    expect(profile.eligibleFromPlatelets).toBe(rest.eligibleFromPlatelets);
    expect(await eventsOf(t, requestId, 'donation_confirmed_by_donor')).toMatchObject([
      { actorRole: 'member', props: { outcome: 'donated', changed: false, was: 'none' } },
    ]);

    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated' });
    expect(await eventsOf(t, requestId, 'donation_confirmed_by_donor')).toHaveLength(1);
    expect(await a.as.query(api.responses.outcomeView, { requestId })).toMatchObject({
      as: 'donor',
      request: { requestId, component: 'platelets' },
      mine: { outcome: 'donated', canChange: true },
      practice: false,
    });
  });

  it('a donation date from the day of the confirmation to today; never in the future', async () => {
    const { t, requestId, reached } = await scene();
    const [a] = reached as [Donor];
    await yes(a, requestId);
    await advanceTo(t, Date.now() + 2 * DAY);
    const confirmedDay = dhakaDate((await responseOf(t, requestId, a)).confirmedAt!);
    for (const donationDate of ['2026-11-26', '2026-12-31', 'yesterday'])
      expect(
        await codeOf(a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated', donationDate })),
        donationDate,
      ).toBe('ERR_VALIDATION');
    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated', donationDate: confirmedDay });
    expect((await donorProfileOf(t, a)).lastDonationDate).toBe(confirmedDay);
  });

  it('a later known donation date is kept', async () => {
    const { t, requestId, reached } = await scene();
    const [a] = reached as [Donor];
    await yes(a, requestId);
    const confirmedDay = dhakaDate((await responseOf(t, requestId, a)).confirmedAt!);
    await advanceTo(t, Date.now() + 2 * DAY);
    const today = dhakaDate(Date.now());
    await t.run((ctx) =>
      ctx.db.patch(a.donorProfileId, {
        neverDonated: false,
        lastDonationDate: today,
        lastDonationType: 'platelets',
      }),
    );
    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated', donationDate: confirmedDay });
    expect(await donorProfileOf(t, a)).toMatchObject({ lastDonationDate: today, lastDonationType: 'platelets' });
  });

  it('a final answer can be changed for S-18 days ("Not yet" always); the rest period stays', async () => {
    const { t, requestId, reached } = await scene();
    const [a] = reached as [Donor];
    await yes(a, requestId);
    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'not_yet' });
    await advanceTo(t, Date.now() + 10 * DAY);
    expect((await a.as.query(api.responses.outcomeView, { requestId })).as).toBe('donor');
    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated' });
    const donatedOn = (await donorProfileOf(t, a)).lastDonationDate;

    await advanceTo(t, Date.now() + 6 * DAY);
    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'did_not_donate' });
    expect((await donorProfileOf(t, a)).lastDonationDate).toBe(donatedOn);
    expect((await eventsOf(t, requestId, 'donation_confirmed_by_donor')).map((e) => e.props)).toEqual([
      { outcome: 'not_yet', changed: false, was: 'none' },
      { outcome: 'donated', changed: true, was: 'not_yet' },
      { outcome: 'did_not_donate', changed: true, was: 'donated' },
    ]);

    await advanceTo(t, Date.now() + 7 * DAY);
    const view = await a.as.query(api.responses.outcomeView, { requestId });
    expect(view.as === 'donor' && view.mine).toMatchObject({ outcome: 'did_not_donate', canChange: false });
    expect(await codeOf(a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated' }))).toBe(
      'ERR_ALREADY_RESPONDED',
    );
    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'did_not_donate' });
  });

  it('a donor marked "not responding" can still say they donated', async () => {
    const { t, requestId, family, reached } = await scene();
    const [a] = reached as [Donor];
    await yes(a, requestId);
    const { _id: responseId } = await responseOf(t, requestId, a);
    await family.mutation(api.requests.markDonorNotResponding, { requestId, responseId });
    await a.as.mutation(api.responses.recordOutcome, { requestId, responseId, outcome: 'donated' });
    expect((await responseOf(t, requestId, a)).outcomeDonor).toBe('donated');
  });
});

describe('responses.recordOutcome — the family', () => {
  it('answers about each donor; it never starts a rest period (G-19)', async () => {
    const { t, requestId, family, reached } = await scene();
    const [a, b] = reached as [Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId); // the extra place
    const before = await donorProfileOf(t, a);
    const responseId = (await responseOf(t, requestId, a))._id;

    await family.mutation(api.responses.recordOutcome, { requestId, responseId, outcome: 'donated' });
    expect(await donorProfileOf(t, a)).toMatchObject({
      neverDonated: before.neverDonated,
      eligibleFrom: before.eligibleFrom,
    });
    expect((await donorProfileOf(t, a)).lastDonationDate).toBe(before.lastDonationDate);
    const view = await family.query(api.responses.outcomeView, { requestId });
    expect(view).toMatchObject({ as: 'requester', request: { requestId, bloodGroup: 'B+' } });
    expect(view.as === 'requester' && view.donors).toMatchObject([
      { responseId, outcome: 'donated', canChange: true },
      { outcome: null, canChange: true },
    ]);
    expect(JSON.stringify(view)).not.toMatch(/\+880/);

    await family.mutation(api.responses.recordOutcome, { requestId, responseId, outcome: 'did_not_donate' });
    expect((await eventsOf(t, requestId, 'donation_reported_by_requester')).map((e) => e.props)).toEqual([
      { outcome: 'donated', changed: false, was: 'none' },
      { outcome: 'did_not_donate', changed: true, was: 'donated' },
    ]);
    expect((await responseOf(t, requestId, a)).outcomeDonor).toBeUndefined();

    await advanceTo(t, Date.now() + 7 * DAY);
    expect(
      await codeOf(family.mutation(api.responses.recordOutcome, { requestId, responseId, outcome: 'donated' })),
    ).toBe('ERR_ALREADY_RESPONDED');
  });
});

describe('the no-show for silence (PRD §5.5, S-37)', () => {
  it('a confirmed donor silent at "Still coming?" gets one no-show once another donor confirms a donation', async () => {
    const { t, requestId, reached } = await scene();
    const [a, b] = reached as [Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId);
    const confirmedAt = (await responseOf(t, requestId, b)).confirmedAt!;
    await advanceTo(t, confirmedAt + 10 * MIN + SEC); // both are asked "Still coming?"
    await a.as.mutation(api.responses.answerStillComing, {
      responseId: (await responseOf(t, requestId, a))._id,
      answer: 'yes',
    });
    await advanceTo(t, Date.now() + 6 * MIN); // b stays silent

    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated' });
    expect((await donorProfileOf(t, b)).noShowAt).toHaveLength(1);
    expect((await donorProfileOf(t, a)).noShowAt).toHaveLength(0);

    // The same request never counts it twice.
    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'did_not_donate' });
    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated' });
    expect((await donorProfileOf(t, b)).noShowAt).toHaveLength(1);
  });

  it('not when the silent donor said they donated first, and not from the family’s report', async () => {
    const { t, requestId, family, reached } = await scene();
    const [a, b] = reached as [Donor, Donor];
    await yes(a, requestId);
    await yes(b, requestId);
    await advanceTo(t, (await responseOf(t, requestId, b)).confirmedAt! + 16 * MIN); // both silent

    const aId = (await responseOf(t, requestId, a))._id;
    await family.mutation(api.responses.recordOutcome, { requestId, responseId: aId, outcome: 'donated' });
    expect((await donorProfileOf(t, b)).noShowAt).toHaveLength(0);

    await b.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated' });
    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated' });
    expect((await donorProfileOf(t, b)).noShowAt).toHaveLength(0);
    expect((await donorProfileOf(t, a)).noShowAt).toHaveLength(1);
  });
});
