/**
 * The words a shared request goes out with (SCR-M05, F-1002, Q-077): the editable text (`share.template`), the link
 * preview's title and description, and the lines on the appeal card. All from the public facts — what is needed, the
 * hospital or only the thana, by when — so **no name and no phone number** can ever be in them (CLAUDE.md rule 2; the
 * owner's own number is added on their phone, `share.myNumber`). A "Not sure" request leaves the group out (Q-077 #8).
 * A practice request starts with "PRACTICE ·" (`common.demo`), so a practice share can never pass for a real appeal.
 */
import { formatDhakaDateTime, toBanglaDigits } from '../../src/lib/dates';
import { componentText, fill, groupText, type Language } from './alertText';
import { copyText } from './copy';
import type { PublicFacts } from './sharedLinks';

/** `https://udvasito.com/r/<slug>` — the site's own origin, whatever path SITE_URL has. */
export function shareLink(siteUrl: string, slug: string): string {
  return `${new URL(siteUrl).origin}/r/${slug}`;
}

/** "udvasito.com/r/<slug>" — the link as the card prints it. */
export function shortLink(link: string): string {
  return link.replace(/^https?:\/\//, '');
}

const digits = (text: string, language: Language) => (language === 'bn' ? toBanglaDigits(text) : text);

/** Two spaces left by a missing group become one; nothing else changes. */
const tidy = (text: string) => text.replace(/ {2,}/g, ' ').trim();

/** "PRACTICE · " before a practice request's words (CLAUDE.md rule 6); nothing for a real one. */
const practiceMark = (facts: PublicFacts, language: Language) =>
  facts.practice ? `${copyText('common.demo', language)} · ` : '';

/** The bags still needed — at least one while anyone is asked to help. */
const bagsWanted = (facts: PublicFacts) => Math.max(facts.unitsNeeded - facts.unitsConfirmed, 1);

/** Group (empty for "Not sure"), component, place (hospital, else the thana) and area (thana, else the district). */
export function shareWords(facts: PublicFacts, language: Language) {
  const named = (name: { en: string; bn: string }) => name[language] || name.en;
  const group = facts.bloodGroup === 'not_sure' ? '' : groupText(facts.bloodGroup, language);
  const thana = named(facts.areaName);
  return {
    group,
    component: componentText(facts.component, language),
    place: facts.hospitalName ? named(facts.hospitalName) : thana,
    area: facts.hospitalName ? thana : named(facts.districtName),
    time: formatDhakaDateTime(facts.neededBy, language),
  };
}

/** "2 bags" / "২ ব্যাগ". */
export function bagsText(count: number, language: Language): string {
  return fill(copyText(count === 1 ? 'units_one' : 'units_other', language), {
    count: digits(String(count), language),
  });
}

/** `share.template` filled in: the text the owner can edit before sharing. */
export function shareText(facts: PublicFacts, link: string, language: Language): string {
  const words = shareWords(facts, language);
  return tidy(
    practiceMark(facts, language) +
      fill(copyText('share.template', language), {
        units: digits(String(bagsWanted(facts)), language),
        group: words.group,
        component: words.component,
        hospital: words.place,
        area: words.area,
        time: words.time,
        link,
      }),
  );
}

/**
 * The link preview (`og:title`, `og:description`): what is needed where, then the bags and the time — or that every
 * bag is arranged, or that it is closed.
 */
export function previewText(facts: PublicFacts, language: Language): { title: string; description: string } {
  const words = shareWords(facts, language);
  const title = tidy(
    fill(copyText('publicRequest.ogTitle', language), {
      group: words.group,
      component: words.component,
      hospital: words.place,
    }),
  );
  if (facts.status === 'closed') return { title, description: copyText('publicRequest.closed', language) };
  if (facts.status === 'covered') return { title, description: copyText('requestStatus.covered', language) };
  const neededBy = fill(copyText('alert.neededBy', language), { time: words.time });
  return { title, description: `${bagsText(bagsWanted(facts), language)} · ${words.area} · ${neededBy}` };
}

/** The appeal card's lines, top to bottom (`_lib/cloudinary.ts` draws them). */
export function cardLines(facts: PublicFacts, link: string, language: Language) {
  const words = shareWords(facts, language);
  return {
    headline: tidy(`${practiceMark(facts, language)}${words.group} ${words.component}`),
    bags: bagsText(bagsWanted(facts), language),
    place: words.place,
    area: words.area,
    neededBy: fill(copyText('alert.neededBy', language), { time: words.time }),
    link: shortLink(link),
  };
}
