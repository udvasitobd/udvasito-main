/**
 * The access matrix (CLAUDE.md rule 11; roadmap P6 "access tests for every role").
 * 1. Every public Convex function is built with an auth wrapper from convex/_lib/auth.ts (lint forbids the bare
 *    builders anywhere else) and is called in at least one other test.
 * 2. Each kind of wrapper lets exactly the right people in — a visitor, a new sign-in, member, donor, volunteer, admin,
 *    super-admin and practice accounts — and practice accounts count as signed out once the practice area is off.
 */
import { describe, expect, it } from 'vitest';

import { api } from './_generated/api';
import * as auth from './_lib/auth';
import { readAppError } from './_lib/errors';
import { donor, insertPlaces, insertProfile, makeT, modules, signIn, type MatchPlaces, type T } from './test.setup';

const sources = import.meta.glob(['./**/*.ts', '!./_generated/**', '!./**/*.test.ts', '!./**/*.d.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const testSources = import.meta.glob(['./**/*.test.ts', '!./access.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** The wrappers of convex/_lib/auth.ts that make a public function. */
const WRAPPERS = [
  'publicQuery',
  'signedInQuery',
  'signedInMutation',
  'memberQuery',
  'memberMutation',
  'memberQueryWith',
  'memberMutationWith',
  'donorQuery',
  'donorMutation',
  'memberAction',
  'volunteerQuery',
  'volunteerMutation',
  'adminQuery',
  'adminMutation',
  'superadminMutation',
  'superadminAction',
];

type Registered = { isPublic?: boolean; isQuery?: boolean; isMutation?: boolean; isAction?: boolean };

/** Every public query, mutation and action the deployment would register, as `module.name`. */
async function publicFunctions(): Promise<{ module: string; name: string }[]> {
  const found: { module: string; name: string }[] = [];
  for (const [path, load] of Object.entries(modules)) {
    if (path.startsWith('./_generated/')) continue;
    const exported = (await load()) as Record<string, unknown>;
    for (const [name, value] of Object.entries(exported)) {
      const fn = value as Registered | null;
      if (fn?.isPublic && (fn.isQuery || fn.isMutation || fn.isAction)) found.push({ module: path.slice(2, -3), name });
    }
  }
  return found;
}

describe('every public function', () => {
  it('starts with an auth wrapper from convex/_lib/auth.ts and is called in at least one test', async () => {
    const functions = await publicFunctions();
    expect(functions.length).toBeGreaterThan(80);
    const tests = Object.values(testSources).join('\n');
    const problems: string[] = [];
    for (const { module, name } of functions) {
      const source = sources[`./${module}.ts`] ?? '';
      // `export const x = memberQuery(`, also when formatted across lines or with a type argument.
      const wrapper = new RegExp(`^export const ${name}\\s*=\\s*(\\w+)\\s*(?:<[^>]*>)?\\s*\\(`, 'm').exec(source)?.[1];
      if (!wrapper || !WRAPPERS.includes(wrapper)) problems.push(`${module}.${name} is built with ${wrapper ?? '?'}`);
      if (!tests.includes(`api.${module.replace(/\//g, '.')}.${name}`)) problems.push(`${module}.${name} has no test`);
    }
    expect(problems).toEqual([]);
  });

  it('uses wrapper names that convex/_lib/auth.ts really exports', () => {
    const exported = auth as Record<string, unknown>;
    expect(WRAPPERS.filter((name) => typeof exported[name] !== 'function')).toEqual([]);
  });
});

type Who =
  | 'visitor'
  | 'new sign-in'
  | 'member'
  | 'donor'
  | 'volunteer'
  | 'admin'
  | 'superadmin'
  | 'practice member'
  | 'practice donor'
  | 'practice volunteer';
type Client = Pick<T, 'query' | 'mutation'>;

const setPracticeArea = (t: T, enabled: boolean) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'demoAreaEnabled'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value: enabled });
    else await ctx.db.insert('settings', { key: 'demoAreaEnabled', value: enabled });
  });

async function clientFor(t: T, who: Who, practiceId: string): Promise<Client> {
  if (who === 'visitor') return t;
  const { userId, as } = await signIn(t, `${who.replace(' ', '-')}@example.com`);
  if (who === 'new sign-in') return as;
  const isDemo = who.startsWith('practice ');
  const practice = isDemo ? { isDemo, practiceId } : {};
  if (who === 'donor' || who === 'practice donor') {
    const where = (await insertPlaces(t)) as MatchPlaces;
    await donor(t, where, { authUserId: userId, isDemo, profile: practice });
  } else {
    const role = who === 'practice volunteer' ? 'volunteer' : who === 'practice member' ? 'member' : who;
    await insertProfile(t, userId, { role, ...practice });
  }
  return as;
}

/** One function per kind of wrapper; none of them changes anything for the people who get in. */
const DOORS: Record<string, (client: Client) => Promise<unknown>> = {
  public: (c) => c.query(api.public.appConfig, {}),
  signedIn: (c) => c.query(api.support.helpline, {}),
  member: (c) => c.query(api.donors.getMine, {}),
  // A donor's own availability, set to what it already is ("the same choice again changes nothing").
  donor: (c) => c.mutation(api.donors.setAvailability, { availability: 'available' }),
  volunteer: (c) => c.query(api.phoneVerification.inPersonToday, {}),
  admin: (c) => c.query(api.admin.settings.list, {}),
  // A super-admin gets in and finds no such practice account (ERR_NOT_FOUND).
  superadmin: (c) => c.mutation(api.admin.demo.removeAccount, { practiceId: 'P-99' }),
};

const SHORT: Record<string, string> = {
  ERR_UNAUTHENTICATED: 'signed out',
  ERR_CONSENT_REQUIRED: 'onboarding',
  ERR_FORBIDDEN: 'forbidden',
  ERR_NOT_FOUND: 'in',
};

async function knock(client: Client, door: (client: Client) => Promise<unknown>): Promise<string> {
  try {
    await door(client);
    return 'in';
  } catch (error) {
    const code = readAppError(error)?.code;
    return (code && SHORT[code]) ?? `unexpected: ${code ?? String(error)}`;
  }
}

/** What each person gets at each door: public, signed-in, member, donor, volunteer, admin, super-admin. */
const EXPECTED: Record<Who, string[]> = {
  visitor: ['in', 'signed out', 'signed out', 'signed out', 'signed out', 'signed out', 'signed out'],
  'new sign-in': ['in', 'in', 'onboarding', 'onboarding', 'onboarding', 'onboarding', 'onboarding'],
  member: ['in', 'in', 'in', 'forbidden', 'forbidden', 'forbidden', 'forbidden'],
  donor: ['in', 'in', 'in', 'in', 'forbidden', 'forbidden', 'forbidden'],
  volunteer: ['in', 'in', 'in', 'forbidden', 'in', 'forbidden', 'forbidden'],
  admin: ['in', 'in', 'in', 'forbidden', 'in', 'in', 'forbidden'],
  superadmin: ['in', 'in', 'in', 'forbidden', 'in', 'in', 'in'],
  'practice member': ['in', 'in', 'in', 'forbidden', 'forbidden', 'forbidden', 'forbidden'],
  'practice donor': ['in', 'in', 'in', 'in', 'forbidden', 'forbidden', 'forbidden'],
  'practice volunteer': ['in', 'in', 'in', 'forbidden', 'in', 'forbidden', 'forbidden'],
};

describe('the access matrix', () => {
  it.each(Object.keys(EXPECTED) as Who[])('%s', async (who) => {
    const t = makeT();
    await setPracticeArea(t, true);
    const client = await clientFor(t, who, 'P-01');
    const got: string[] = [];
    for (const door of Object.values(DOORS)) got.push(await knock(client, door));
    expect(got).toEqual(EXPECTED[who]);
  });

  it('practice accounts count as signed out while the practice area is off (Q-059)', async () => {
    const t = makeT();
    await setPracticeArea(t, false);
    for (const [n, who] of (['practice member', 'practice donor', 'practice volunteer'] as const).entries()) {
      const client = await clientFor(t, who, `P-0${n + 1}`);
      const got: string[] = [];
      for (const door of Object.values(DOORS)) got.push(await knock(client, door));
      expect(got, who).toEqual([
        'in',
        'signed out',
        'signed out',
        'signed out',
        'signed out',
        'signed out',
        'signed out',
      ]);
    }
  });
});
