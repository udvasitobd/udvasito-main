/**
 * Shared links (`/r/<slug>`, F-1002, Q-076, Q-077): the request a slug leads to, and the facts anyone may see about it
 * — what is needed, the hospital (or only the thana — never text someone typed, P-12), by when, its status. **No
 * people data.** The same facts make SCR-P02, the link preview (`GET /public/request/<slug>`) and the appeal card.
 */
import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import { followMerges } from './duplicates';
import { appError } from './errors';
import { volunteerPosted } from './requestFacts';
import type { Named } from './requestPlace';
import { getSetting } from './settings';

/** The web app's address (Convex env SITE_URL): share links and the card's base picture come from it. */
export const siteUrl = (): string => process.env.SITE_URL?.trim() || 'https://udvasito.com';

/** `any`: the page shows with either switch on (the duplicate warning links to it); `sharedLinks`: only with that one. */
export type LinkSwitch = 'any' | 'sharedLinks';

/**
 * The request behind a slug — the one it was merged into, if any — or ERR_NOT_FOUND: unknown, removed by a moderator,
 * from the other area (practice / real, CLAUDE.md rule 6) or while its switch is off.
 */
export async function linkedRequest(
  ctx: QueryCtx,
  slug: string,
  isDemo: boolean,
  needs: LinkSwitch,
): Promise<Doc<'requests'>> {
  const request = await findLinkedRequest(ctx, slug, isDemo, needs);
  if (!request) throw appError('ERR_NOT_FOUND');
  return request;
}

/** `linkedRequest`, with null for "not found" (the link preview answers 404 rather than throwing). */
export async function findLinkedRequest(
  ctx: QueryCtx,
  slug: string,
  isDemo: boolean,
  needs: LinkSwitch,
): Promise<Doc<'requests'> | null> {
  return (await findLink(ctx, slug, isDemo, needs))?.request ?? null;
}

/**
 * The request a slug was posted as (`posted`: whoever shared the link posted it) and the one it leads to (`request`:
 * the same, or the request it was merged into) — or ERR_NOT_FOUND, as `linkedRequest`.
 */
export async function linkedPost(
  ctx: QueryCtx,
  slug: string,
  isDemo: boolean,
  needs: LinkSwitch,
): Promise<{ posted: Doc<'requests'>; request: Doc<'requests'> }> {
  const link = await findLink(ctx, slug, isDemo, needs);
  if (!link) throw appError('ERR_NOT_FOUND');
  return link;
}

/**
 * The viewer's own request behind a link: the one it leads to, or the one they posted that was merged into another
 * family's (their "My request" explains the merge). Null when neither is theirs.
 */
export function ownLinked(
  link: { posted: Doc<'requests'>; request: Doc<'requests'> },
  profileId: Id<'profiles'> | null,
): Id<'requests'> | null {
  if (profileId === null) return null;
  if (link.request.requesterId === profileId) return link.request._id;
  return link.posted.requesterId === profileId ? link.posted._id : null;
}

async function findLink(
  ctx: QueryCtx,
  slug: string,
  isDemo: boolean,
  needs: LinkSwitch,
): Promise<{ posted: Doc<'requests'>; request: Doc<'requests'> } | null> {
  const features = await getSetting(ctx, 'features');
  const on = needs === 'sharedLinks' ? features.sharedLinks : features.duplicateWarning || features.sharedLinks;
  if (!on) return null;
  const posted = await ctx.db
    .query('requests')
    .withIndex('by_publicSlug', (q) => q.eq('publicSlug', slug))
    .unique();
  const request = posted ? await followMerges(ctx, posted) : null;
  if (!posted || !request || request.isDemo !== isDemo || request.hiddenByModerator) return null;
  return { posted, request };
}

export type PublicFacts = {
  slug: string;
  bloodGroup: Doc<'requests'>['bloodGroup'];
  component: Doc<'requests'>['component'];
  isDengue: boolean;
  unitsNeeded: number;
  unitsConfirmed: number;
  hospitalName: Named | null;
  /** The thana. */
  areaName: Named;
  districtName: Named;
  neededBy: number;
  status: Doc<'requests'>['status'];
  /** The language the request was posted in — a link without `?lang` opens in it. */
  lang: Doc<'requests'>['lang'];
  practice: boolean;
  /** "Posted by a volunteer from a public post" (Q-080). */
  volunteerPosted: boolean;
};

export async function publicFacts(ctx: Pick<QueryCtx, 'db'>, request: Doc<'requests'>): Promise<PublicFacts> {
  const [hospital, thana, district] = await Promise.all([
    request.hospitalId ? ctx.db.get(request.hospitalId) : null,
    ctx.db.get(request.upazilaId),
    ctx.db.get(request.districtId),
  ]);
  return {
    slug: request.publicSlug,
    bloodGroup: request.bloodGroup,
    component: request.component,
    isDengue: request.isDengue,
    unitsNeeded: request.unitsNeeded,
    unitsConfirmed: request.unitsConfirmed,
    hospitalName: hospital ? { en: hospital.nameEn, bn: hospital.nameBn } : null,
    areaName: { en: thana?.nameEn ?? '', bn: thana?.nameBn ?? '' },
    districtName: { en: district?.nameEn ?? '', bn: district?.nameBn ?? '' },
    neededBy: request.neededBy,
    status: request.status,
    lang: request.lang,
    practice: request.isDemo,
    volunteerPosted: volunteerPosted(request),
  };
}
