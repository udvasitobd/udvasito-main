/**
 * Shared links (F-1002, Q-077): "I can help" from `/r/<slug>` (`responses.linkCheck`, `responses.acceptFromLink`),
 * "Report a problem" there (`reports.createForLink`), the owner's share screen (`requests.shareInfo`, `shareCard`,
 * `markShared`), the page itself (`requests.publicView`) and the link preview — access, the `sharedLinks` switch,
 * practice-area isolation, merged requests, and that a donor who only looked leaves nothing behind.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { defaultSettings } from './rules/settings';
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

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 10, 27, 4, 0)); // 10:00 in Dhaka
});
afterEach(() => {
  vi.useRealTimers();
});

async function failure(promise: Promise<unknown>) {
  try {
    await promise;
    return null;
  } catch (error) {
    const data = readAppError(error);
    return data ? { code: data.code, params: data.params } : { code: `non-app error: ${String(error)}` };
  }
}
const codeOf = async (promise: Promise<unknown>) => (await failure(promise))?.code ?? null;

const setSetting = (t: T, key: string, value: unknown) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key, value });
  });

const switchOn = (t: T, ...names: (keyof ReturnType<typeof defaultSettings>['features'])[]) =>
  setSetting(t, 'features', { ...defaultSettings().features, ...Object.fromEntries(names.map((n) => [n, true])) });

let people = 0;
async function signedInDonor(t: T, where: MatchPlaces, options: DonorOptions = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `link${people}@example.com`);
  const ids = await donor(t, where, { authUserId: userId, ...options });
  return { as, ...ids };
}

async function signedInMember(t: T, isDemo = false) {
  people += 1;
  const { as, userId } = await signIn(t, `member${people}@example.com`);
  const profileId = await insertProfile(t, userId, { isDemo });
  return { as, profileId };
}

/** A posted request (not yet alerted) with the sharedLinks switch on; its slug. */
async function shared(t: T, where: MatchPlaces, overrides: Record<string, unknown> = {}) {
  await switchOn(t, 'sharedLinks');
  const { requestId, as } = await postRequest(t, where, overrides);
  const request = await t.run((ctx) => ctx.db.get(requestId));
  return { requestId, slug: request!.publicSlug, requesterId: request!.requesterId, owner: as };
}

/** Family X's shared request, merged into family Y's (the link now shows Y's). */
async function mergedLink(t: T, where: MatchPlaces) {
  const into = await shared(t, where, { unitsNeeded: 3 });
  const from = await shared(t, where);
  await t.run((ctx) =>
    ctx.db.patch(from.requestId, { status: 'closed', closeReason: 'merged', mergedIntoId: into.requestId }),
  );
  return { slug: from.slug, posted: from, into };
}

let taps = 0;
const tap = () => {
  taps += 1;
  return `link-${String(taps).padStart(4, '0')}`;
};
const acceptArgs = (slug: string) => ({ slug, clientId: tap(), selfCheck: true as const, callMode: 'mutual' as const });

const responsesOf = (t: T, requestId: Id<'requests'>) =>
  t.run((ctx) =>
    ctx.db
      .query('responses')
      .withIndex('by_request_state', (q) => q.eq('requestId', requestId))
      .collect(),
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

describe('responses.linkCheck (F-1002)', () => {
  it('needs a signed-in member and the sharedLinks switch', async () => {
    const { t, where } = await setupMatching();
    const { slug } = await shared(t, where);
    const helper = await signedInDonor(t, where);
    expect(await codeOf(t.query(api.responses.linkCheck, { slug }))).toBe('ERR_UNAUTHENTICATED');
    await switchOn(t, 'duplicateWarning');
    expect(await codeOf(helper.as.query(api.responses.linkCheck, { slug }))).toBe('ERR_NOT_FOUND');
    await switchOn(t, 'sharedLinks');
    expect(await codeOf(helper.as.query(api.responses.linkCheck, { slug: 'nope' }))).toBe('ERR_NOT_FOUND');
  });

  it('a donor who may help gets the card facts — no names, no numbers — and their call mode', async () => {
    const { t, where } = await setupMatching();
    const { slug } = await shared(t, where);
    const helper = await signedInDonor(t, where, { callMode: 'donor_calls' });
    const out = await helper.as.query(api.responses.linkCheck, { slug });
    expect(out).toMatchObject({ kind: 'ready', defaultCallMode: 'donor_calls', facts: { slug, bloodGroup: 'B+' } });
    expect(JSON.stringify(out)).not.toMatch(/Amina|Karim|01[3-9]\d{8}|Mehedibag|Max Hospital/i);
  });

  it('says why not: own request, closed, blocked, not a donor, alerted already, the rules', async () => {
    const { t, where } = await setupMatching();
    const { slug, requestId, requesterId, owner } = await shared(t, where);
    expect(await owner.query(api.responses.linkCheck, { slug })).toEqual({ kind: 'own', requestId });

    const notDonor = await signedInMember(t);
    expect(await notDonor.as.query(api.responses.linkCheck, { slug })).toEqual({ kind: 'noDonor', bloodGroup: 'B+' });

    const wrongGroup = await signedInDonor(t, where, { bloodGroup: 'O+' });
    expect(await wrongGroup.as.query(api.responses.linkCheck, { slug })).toMatchObject({
      kind: 'notEligible',
      params: { reason: 'group' },
    });
    const hidden = await signedInDonor(t, where, { hidden: true, live: false });
    expect(await hidden.as.query(api.responses.linkCheck, { slug })).toMatchObject({
      kind: 'notEligible',
      notLiveReasons: ['hidden'],
    });

    const blocked = await signedInDonor(t, where);
    await t.run((ctx) => ctx.db.insert('blocks', { blockerId: requesterId, blockedId: blocked.profileId }));
    expect(await blocked.as.query(api.responses.linkCheck, { slug })).toEqual({ kind: 'blocked' });

    const alertedDonor = await signedInDonor(t, where);
    await t.mutation(internal.matching.startRequest, { requestId });
    expect(await alertedDonor.as.query(api.responses.linkCheck, { slug })).toEqual({ kind: 'answered', requestId });

    await t.run((ctx) => ctx.db.patch(requestId, { status: 'closed' }));
    expect(await alertedDonor.as.query(api.responses.linkCheck, { slug })).toEqual({ kind: 'closed' });
  });

  it('a "Not sure" request sends nobody through donor setup: no donor can match it yet', async () => {
    const { t, where } = await setupMatching();
    const { slug } = await shared(t, where, { bloodGroup: 'not_sure' });
    const notDonor = await signedInMember(t);
    const helper = await signedInDonor(t, where);
    for (const who of [notDonor, helper]) {
      expect(await who.as.query(api.responses.linkCheck, { slug })).toMatchObject({
        kind: 'notEligible',
        params: { reason: 'group' },
      });
    }
  });

  it('a link to a request merged into another family’s: its poster gets their own request', async () => {
    const { t, where } = await setupMatching();
    const { slug, posted, into } = await mergedLink(t, where);
    expect(await posted.owner.query(api.responses.linkCheck, { slug })).toEqual({
      kind: 'own',
      requestId: posted.requestId,
    });
    expect(await into.owner.query(api.responses.linkCheck, { slug })).toEqual({
      kind: 'own',
      requestId: into.requestId,
    });
    expect(await codeOf(posted.owner.mutation(api.responses.acceptFromLink, acceptArgs(slug)))).toBe('ERR_FORBIDDEN');
  });

  it('practice and real links never meet (CLAUDE.md rule 6)', async () => {
    const { t, where } = await setupMatching();
    await setSetting(t, 'demoAreaEnabled', true);
    const { slug } = await shared(t, where);
    const practice = await signedInMember(t, true);
    expect(await codeOf(practice.as.query(api.responses.linkCheck, { slug }))).toBe('ERR_NOT_FOUND');
  });
});

describe('responses.acceptFromLink (F-1002)', () => {
  it('needs a signed-in donor, the switch, and not their own request', async () => {
    const { t, where } = await setupMatching();
    const { slug, owner } = await shared(t, where);
    expect(await codeOf(t.mutation(api.responses.acceptFromLink, acceptArgs(slug)))).toBe('ERR_UNAUTHENTICATED');
    const notDonor = await signedInMember(t);
    expect(await codeOf(notDonor.as.mutation(api.responses.acceptFromLink, acceptArgs(slug)))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(owner.mutation(api.responses.acceptFromLink, acceptArgs(slug)))).toBe('ERR_FORBIDDEN');
    await switchOn(t);
    const helper = await signedInDonor(t, where);
    expect(await codeOf(helper.as.mutation(api.responses.acceptFromLink, acceptArgs(slug)))).toBe('ERR_NOT_FOUND');
  });

  it('a "yes" joins the request as wave 0 with no volunteer, shares contacts, and a retry changes nothing', async () => {
    const { t, where } = await setupMatching();
    const { slug, requestId } = await shared(t, where);
    const helper = await signedInDonor(t, where);
    const args = acceptArgs(slug);
    expect(await helper.as.mutation(api.responses.acceptFromLink, args)).toEqual({
      requestId,
      state: 'confirmed',
      contactsPaused: false,
    });
    expect(await helper.as.mutation(api.responses.acceptFromLink, args)).toEqual({
      requestId,
      state: 'confirmed',
      contactsPaused: false,
    });
    const rows = await responsesOf(t, requestId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ donorProfileId: helper.donorProfileId, wave: 0, state: 'confirmed' });
    expect(rows[0]!.viaVolunteerId).toBeUndefined();
    expect((await eventsOf(t, requestId, 'donor_accepted')).map((e) => e.props)).toEqual([{ wave: 0, viaLink: true }]);
    const reveals = await t.run((ctx) =>
      ctx.db
        .query('contactReveals')
        .withIndex('by_request', (q) => q.eq('requestId', requestId))
        .collect(),
    );
    expect(reveals.length).toBeGreaterThan(0);
    expect((await t.run((ctx) => ctx.db.get(requestId)))!.unitsConfirmed).toBe(1);
  });

  it('a refused "yes" leaves no answer behind — the next wave stays full size', async () => {
    const { t, where } = await setupMatching();
    const { slug, requestId, requesterId } = await shared(t, where);
    const wrongGroup = await signedInDonor(t, where, { bloodGroup: 'O+' });
    const refused = await failure(wrongGroup.as.mutation(api.responses.acceptFromLink, acceptArgs(slug)));
    expect(refused).toEqual({ code: 'ERR_NOT_ELIGIBLE', params: { reason: 'group' } });
    const blocked = await signedInDonor(t, where);
    await t.run((ctx) => ctx.db.insert('blocks', { blockerId: blocked.profileId, blockedId: requesterId }));
    expect(await codeOf(blocked.as.mutation(api.responses.acceptFromLink, acceptArgs(slug)))).toBe('ERR_BLOCKED');
    expect(await responsesOf(t, requestId)).toHaveLength(0);

    await t.run((ctx) => ctx.db.patch(requestId, { status: 'closed' }));
    const late = await signedInDonor(t, where);
    expect(await codeOf(late.as.mutation(api.responses.acceptFromLink, acceptArgs(slug)))).toBe('ERR_REQUEST_CLOSED');
    expect(await responsesOf(t, requestId)).toHaveLength(0);
  });

  it('a donor the request alerted answers on that alert; a joined donor is never alerted again', async () => {
    const { t, where } = await setupMatching();
    const { slug, requestId } = await shared(t, where);
    const joiner = await signedInDonor(t, where);
    await joiner.as.mutation(api.responses.acceptFromLink, acceptArgs(slug));
    const alertedDonor = await signedInDonor(t, where);
    await t.mutation(internal.matching.startRequest, { requestId });
    const before = await responsesOf(t, requestId);
    const mine = (id: Id<'donorProfiles'>) => before.filter((r) => r.donorProfileId === id);
    expect(mine(joiner.donorProfileId)).toHaveLength(1);
    expect(mine(alertedDonor.donorProfileId)[0]).toMatchObject({ wave: 1, state: 'notified' });

    await alertedDonor.as.mutation(api.responses.acceptFromLink, acceptArgs(slug));
    const after = (await responsesOf(t, requestId)).filter((r) => r.donorProfileId === alertedDonor.donorProfileId);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ wave: 1, state: 'confirmed' });
    // `viaLink` counts only the donors a link brought: the alerted one was reached by their alert.
    expect((await eventsOf(t, requestId, 'donor_accepted')).map((e) => e.props)).toEqual([
      { wave: 0, viaLink: true },
      { wave: 1 },
    ]);
  });

  it('a practice donor cannot answer a real link', async () => {
    const { t, where } = await setupMatching();
    await setSetting(t, 'demoAreaEnabled', true);
    const { slug, requestId } = await shared(t, where);
    const practice = await signedInDonor(t, where, { isDemo: true });
    expect(await codeOf(practice.as.mutation(api.responses.acceptFromLink, acceptArgs(slug)))).toBe('ERR_NOT_FOUND');
    expect(await responsesOf(t, requestId)).toHaveLength(0);
  });
});

describe('reports.createForLink (F-1002)', () => {
  const reportArgs = (slug: string) => ({ slug, reason: 'money' as const, block: false });

  it('needs a signed-in member and the switch; one cannot report their own request', async () => {
    const { t, where } = await setupMatching();
    const { slug, owner } = await shared(t, where);
    expect(await codeOf(t.mutation(api.reports.createForLink, reportArgs(slug)))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(owner.mutation(api.reports.createForLink, reportArgs(slug)))).toBe('ERR_NOT_FOUND');
    await switchOn(t, 'duplicateWarning');
    const visitor = await signedInMember(t);
    expect(await codeOf(visitor.as.mutation(api.reports.createForLink, reportArgs(slug)))).toBe('ERR_NOT_FOUND');
  });

  it('files a report about the person who posted it — no automatic freeze from a stranger', async () => {
    const { t, where } = await setupMatching();
    const { slug, requestId, requesterId } = await shared(t, where);
    const visitor = await signedInMember(t);
    expect(await visitor.as.mutation(api.reports.createForLink, { ...reportArgs(slug), block: true })).toEqual({});
    const report = await t.run((ctx) => ctx.db.query('reports').first());
    expect(report).toMatchObject({ reporterId: visitor.profileId, subjectId: requesterId, requestId, reason: 'money' });
    expect(report!.autoAction).toBeUndefined();
    expect((await t.run((ctx) => ctx.db.get(requesterId)))!.status).toBe('active');
    const block = await t.run((ctx) => ctx.db.query('blocks').first());
    expect(block).toMatchObject({ blockerId: visitor.profileId, blockedId: requesterId });
  });

  it('a donor the request alerted who reports money freezes the account, as reports.create does', async () => {
    const { t, where } = await setupMatching();
    const { slug, requestId, requesterId } = await shared(t, where);
    const alertedDonor = await signedInDonor(t, where);
    await t.mutation(internal.matching.startRequest, { requestId });
    expect(await alertedDonor.as.mutation(api.reports.createForLink, reportArgs(slug))).toEqual({
      autoAction: 'account_frozen',
    });
    expect((await t.run((ctx) => ctx.db.get(requesterId)))!.status).toBe('frozen');
  });

  it('someone who answered the link freezes nothing on their own — anyone can answer a link (Q-077)', async () => {
    const { t, where } = await setupMatching();
    const { slug, requesterId } = await shared(t, where);
    const joiner = await signedInDonor(t, where);
    await joiner.as.mutation(api.responses.acceptFromLink, acceptArgs(slug));
    expect(await joiner.as.mutation(api.reports.createForLink, { ...reportArgs(slug), reason: 'fake' })).toEqual({});
    expect(await joiner.as.mutation(api.reports.createForLink, reportArgs(slug))).toEqual({});
    const reports = await t.run((ctx) => ctx.db.query('reports').collect());
    expect(reports.map((r) => r.autoAction)).toEqual([undefined, undefined]);
    expect((await t.run((ctx) => ctx.db.get(requesterId)))!.status).toBe('active');
  });

  it('a merged link is about the family who posted it; the other family cannot report it', async () => {
    const { t, where } = await setupMatching();
    const { slug, posted, into } = await mergedLink(t, where);
    const visitor = await signedInMember(t);
    await visitor.as.mutation(api.reports.createForLink, reportArgs(slug));
    const report = await t.run((ctx) => ctx.db.query('reports').first());
    expect(report).toMatchObject({ subjectId: posted.requesterId, requestId: posted.requestId });
    expect(await codeOf(posted.owner.mutation(api.reports.createForLink, reportArgs(slug)))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(into.owner.mutation(api.reports.createForLink, reportArgs(slug)))).toBe('ERR_NOT_FOUND');
  });

  it('a practice account cannot report a real link', async () => {
    const { t, where } = await setupMatching();
    await setSetting(t, 'demoAreaEnabled', true);
    const { slug } = await shared(t, where);
    const practice = await signedInMember(t, true);
    expect(await codeOf(practice.as.mutation(api.reports.createForLink, reportArgs(slug)))).toBe('ERR_NOT_FOUND');
  });
});

describe('requests.publicView — the family’s own link (Q-077)', () => {
  it('tells the family it is their request; nobody else', async () => {
    const { t, where } = await setupMatching();
    const { slug, requestId, owner } = await shared(t, where);
    expect((await owner.query(api.requests.publicView, { slug })).ownRequestId).toBe(requestId);
    expect((await t.query(api.requests.publicView, { slug })).ownRequestId).toBeNull();
    const visitor = await signedInMember(t);
    expect((await visitor.as.query(api.requests.publicView, { slug })).ownRequestId).toBeNull();
  });

  it('a merged link: each family gets their own request', async () => {
    const { t, where } = await setupMatching();
    const { slug, posted, into } = await mergedLink(t, where);
    const view = await posted.owner.query(api.requests.publicView, { slug });
    expect(view.unitsNeeded).toBe(3);
    expect(view.ownRequestId).toBe(posted.requestId);
    expect((await into.owner.query(api.requests.publicView, { slug })).ownRequestId).toBe(into.requestId);
  });
});

describe('requests.shareInfo, requests.shareCard and requests.markShared (SCR-M05, F-1005)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  const noCloudinary = () => {
    vi.stubEnv('SITE_URL', 'https://staging.udvasito.com');
    for (const name of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) vi.stubEnv(name, '');
  };
  const withCloudinary = () => {
    vi.stubEnv('SITE_URL', 'https://staging.udvasito.com');
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'test-cloud');
    vi.stubEnv('CLOUDINARY_API_KEY', '123456');
    vi.stubEnv('CLOUDINARY_API_SECRET', 'test-secret');
  };
  const markArgs = (requestId: Id<'requests'>) => ({ requestId, how: 'copyText' as const, withNumber: true });

  it('only for the owner, only with the switch, only while the request asks for help', async () => {
    noCloudinary();
    const { t, where } = await setupMatching();
    const { requestId, owner } = await shared(t, where);
    const stranger = await signedInMember(t);
    const infoArgs = { requestId, lang: 'en' as const };
    expect(await codeOf(t.query(api.requests.shareInfo, infoArgs))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.action(api.requests.shareCard, { requestId, lang: 'en' }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.mutation(api.requests.markShared, markArgs(requestId)))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(stranger.as.query(api.requests.shareInfo, infoArgs))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(stranger.as.action(api.requests.shareCard, { requestId, lang: 'en' }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(stranger.as.mutation(api.requests.markShared, markArgs(requestId)))).toBe('ERR_NOT_FOUND');

    await switchOn(t, 'duplicateWarning');
    expect(await codeOf(owner.query(api.requests.shareInfo, infoArgs))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(owner.action(api.requests.shareCard, { requestId, lang: 'en' }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(owner.mutation(api.requests.markShared, markArgs(requestId)))).toBe('ERR_NOT_FOUND');

    await switchOn(t, 'sharedLinks');
    await t.run((ctx) => ctx.db.patch(requestId, { hiddenByModerator: true }));
    expect(await codeOf(owner.query(api.requests.shareInfo, infoArgs))).toBe('ERR_NOT_FOUND');
    await t.run((ctx) => ctx.db.patch(requestId, { hiddenByModerator: false }));

    // Every bag arranged: nothing to ask the public for.
    await t.run((ctx) => ctx.db.patch(requestId, { status: 'covered' }));
    expect(await owner.query(api.requests.shareInfo, infoArgs)).toEqual({ state: 'covered' });
    expect(await codeOf(owner.action(api.requests.shareCard, { requestId, lang: 'en' }))).toBe('ERR_REQUEST_CLOSED');
    expect(await codeOf(owner.mutation(api.requests.markShared, markArgs(requestId)))).toBe('ERR_REQUEST_CLOSED');

    await t.run((ctx) => ctx.db.patch(requestId, { status: 'live' }));
    await owner.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect(await owner.query(api.requests.shareInfo, infoArgs)).toEqual({ state: 'closed' });
    expect(await codeOf(owner.action(api.requests.shareCard, { requestId, lang: 'en' }))).toBe('ERR_REQUEST_CLOSED');
    expect(await codeOf(owner.mutation(api.requests.markShared, markArgs(requestId)))).toBe('ERR_REQUEST_CLOSED');
  });

  it('shareInfo: the text and the link at once — never a name or a number', async () => {
    noCloudinary();
    const { t, where } = await setupMatching();
    const { requestId, slug, owner } = await shared(t, where);
    const english = await owner.query(api.requests.shareInfo, { requestId, lang: 'en' });
    if (english.state !== 'live') throw new Error('expected a live request');
    expect(english.link).toBe(`https://staging.udvasito.com/r/${slug}`);
    expect(english.text).toMatch(/^URGENT: 2 bag B\+ Whole blood needed at /);
    expect(english.text.endsWith(english.link)).toBe(true);
    const bangla = await owner.query(api.requests.shareInfo, { requestId, lang: 'bn' });
    if (bangla.state !== 'live') throw new Error('expected a live request');
    expect(bangla.text).toMatch(/^জরুরি: /);
    for (const answer of [english, bangla]) {
      const all = JSON.stringify(answer);
      for (const secret of ['Amina', 'Karim', '1812345678', 'Max Hospital']) expect(all).not.toContain(secret);
    }
    expect(await owner.action(api.requests.shareCard, { requestId, lang: 'en' })).toEqual({ imageUrl: null });
  });

  it('with Cloudinary: a signed card, its base picture and font uploaded by the first share; a failure is text only', async () => {
    withCloudinary();
    const { t, where } = await setupMatching();
    const { requestId, owner } = await shared(t, where);
    const methods: string[] = [];
    let drawn = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        methods.push(init?.method ?? 'GET');
        if (init?.method === 'POST') {
          drawn = true;
          return new Response('{}', { status: 200 });
        }
        return new Response(null, { status: drawn ? 200 : 404 });
      }),
    );
    const first = await owner.action(api.requests.shareCard, { requestId, lang: 'en' });
    expect(first.imageUrl).toMatch(
      /^https:\/\/res\.cloudinary\.com\/test-cloud\/image\/upload\/s--[\w-]{8}--\/w_1200,h_630/,
    );
    expect(first.imageUrl).not.toContain('test-secret');
    expect(methods).toEqual(['HEAD', 'POST', 'POST', 'HEAD']);
    await owner.action(api.requests.shareCard, { requestId, lang: 'en' });
    expect(methods).toHaveLength(5);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 500 })),
    );
    expect(await owner.action(api.requests.shareCard, { requestId, lang: 'bn' })).toEqual({ imageUrl: null });
  });

  it('markShared logs how it was shared — nothing else', async () => {
    const { t, where } = await setupMatching();
    const { requestId, owner } = await shared(t, where);
    expect(await owner.mutation(api.requests.markShared, markArgs(requestId))).toBeNull();
    await owner.mutation(api.requests.markShared, { requestId, how: 'share', withNumber: false });
    const events = await eventsOf(t, requestId, 'request_shared');
    expect(events.map((e) => e.props)).toEqual([
      { how: 'copyText', withNumber: true },
      { how: 'share', withNumber: false },
    ]);
    expect(events[0]).toMatchObject({ isDemo: false, actorRole: 'member' });
  });
});

describe('GET /public/request/<slug> (link preview, Q-077 #6)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  type Preview = { title: string; description: string; imageUrl: string | null; lang: string };
  const get = (t: T, path: string) => t.fetch(path, { method: 'GET' });

  it('404 while sharedLinks is off, and for an unknown, practice or hidden request', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', '');
    const { t, where } = await setupMatching();
    const { slug, requestId } = await shared(t, where);
    await switchOn(t, 'duplicateWarning');
    const off = await get(t, `/public/request/${slug}`);
    expect(off.status).toBe(404);
    expect(off.headers.get('Cache-Control')).toBe('no-store');
    await switchOn(t, 'sharedLinks');
    expect((await get(t, '/public/request/zzzzzzzzzz')).status).toBe(404);
    expect((await get(t, '/public/request/Not-A-Slug!')).status).toBe(404);
    expect((await get(t, `/public/request/${slug}`)).status).toBe(200);
    await t.run((ctx) => ctx.db.patch(requestId, { hiddenByModerator: true }));
    expect((await get(t, `/public/request/${slug}`)).status).toBe(404);
    await t.run((ctx) => ctx.db.patch(requestId, { hiddenByModerator: false, isDemo: true }));
    expect((await get(t, `/public/request/${slug}`)).status).toBe(404);
  });

  it('gives the title, description and language — in the asked language, else the request’s', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', '');
    const { t, where } = await setupMatching();
    const { slug } = await shared(t, where);
    const response = await get(t, `/public/request/${slug}`);
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=300');
    const english = (await response.json()) as Preview;
    expect(english).toMatchObject({ imageUrl: null, lang: 'en' });
    expect(english.title).toMatch(/^B\+ Whole blood needed · /);
    expect(english.description).toMatch(/^2 bags · .+ · Needed by /);
    const bangla = (await (await get(t, `/public/request/${slug}?lang=bn`)).json()) as Preview;
    expect(bangla.title).toMatch(/^B\+ সম্পূর্ণ রক্ত প্রয়োজন · /);
    expect(bangla.lang).toBe('bn');
    const odd = (await (await get(t, `/public/request/${slug}?lang=fr`)).json()) as Preview;
    expect(odd.lang).toBe('en');
    for (const preview of [english, bangla]) {
      const all = JSON.stringify(preview);
      for (const secret of ['Amina', 'Karim', '1812345678', 'Max Hospital']) expect(all).not.toContain(secret);
    }
  });

  it('with Cloudinary set up: the card only once Cloudinary shows it, only while the request asks for help', async () => {
    vi.stubEnv('SITE_URL', 'https://staging.udvasito.com');
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'test-cloud');
    vi.stubEnv('CLOUDINARY_API_KEY', '123456');
    vi.stubEnv('CLOUDINARY_API_SECRET', 'test-secret');
    const methods: string[] = [];
    let status = 200;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        methods.push(init?.method ?? 'GET');
        return new Response(null, { status });
      }),
    );
    const { t, where } = await setupMatching();
    const { slug, requestId, owner } = await shared(t, where);
    const open = (await (await get(t, `/public/request/${slug}`)).json()) as Preview;
    expect(open.imageUrl).toMatch(/^https:\/\/res\.cloudinary\.com\/test-cloud\/image\/upload\/s--/);
    expect(open.imageUrl).toContain('staging.udvasito.com%252Fr%252F');
    expect(open.imageUrl).not.toContain('test-secret');
    expect(methods).toEqual(['HEAD']);

    // Not drawn yet (the base picture or font missing): no picture — the preview never uploads.
    status = 404;
    expect(((await (await get(t, `/public/request/${slug}`)).json()) as Preview).imageUrl).toBeNull();
    expect(methods).toEqual(['HEAD', 'HEAD']);
    status = 200;

    await t.run((ctx) => ctx.db.patch(requestId, { status: 'covered' }));
    const covered = (await (await get(t, `/public/request/${slug}`)).json()) as Preview;
    expect(covered.imageUrl).toBeNull();
    expect(covered.description).toBe('All bags arranged');
    expect(methods).toHaveLength(2);
    await t.run((ctx) => ctx.db.patch(requestId, { status: 'live' }));

    await owner.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    const closed = (await (await get(t, `/public/request/${slug}`)).json()) as Preview;
    expect(closed.imageUrl).toBeNull();
    expect(closed.description).toBe('This request is no longer active. Thank you for caring.');
  });
});
