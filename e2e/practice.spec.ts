/**
 * Practice-area smoke test (build-prompts P6 item 6; roadmap P6): post → match → accept on a deployed website, with
 * two practice accounts (D-R4) — a requester and a B+ donor — in two separate browsers. The request is closed again as
 * "No longer needed" at the end, so no donation is ever recorded. Also runs axe on the signed-in pages.
 *
 * Runs only when these are set (GitHub: the "Practice smoke" workflow; never committed — CLAUDE.md rule 18):
 *   E2E_BASE_URL                                   e.g. https://staging.udvasito.com
 *   E2E_PRACTICE_REQUESTER_ID / _REQUESTER_PIN     a practice member, onboarded once by hand
 *   E2E_PRACTICE_DONOR_ID / _DONOR_PIN             a practice donor: onboarded, B+, number verified, available,
 *                                                  in the pilot district
 * What can stop the alert (convex/rules): quiet hours 00:00–07:00 Dhaka (the test skips then), the donor's 3 alerts a
 * day, and the requester's 5 requests a month — an admin's "Reset practice data" frees the last two.
 */
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';

const env = {
  baseURL: process.env.E2E_BASE_URL ?? '',
  requesterId: process.env.E2E_PRACTICE_REQUESTER_ID ?? '',
  requesterPin: process.env.E2E_PRACTICE_REQUESTER_PIN ?? '',
  donorId: process.env.E2E_PRACTICE_DONOR_ID ?? '',
  donorPin: process.env.E2E_PRACTICE_DONOR_PIN ?? '',
};
const configured = Object.values(env).every((value) => value !== '');

/** Donor alerts pause 00:00–07:00 Asia/Dhaka (UTC+6; the `quietHours` setting's default, S-21). */
const dhakaHour = (new Date().getUTCHours() + 6) % 24;
const quietHours = dhakaHour < 7;

const PRACTICE_HOSPITAL = 'UDVASITO Practice Hospital';

async function expectNoSeriousAxe(page: Page, where: string) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const serious = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${where} ${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
}

/** A fresh browser, signed in with a practice ID and PIN; ends on Home. */
async function signIn(browser: Browser, id: string, pin: string): Promise<Page> {
  const context = await browser.newContext({ baseURL: env.baseURL, locale: 'en-US' });
  const page = await context.newPage();
  await page.goto('/sign-in');
  await page.getByRole('button', { name: 'Practice sign-in (for judges and training)' }).click();
  const sheet = page.getByRole('dialog', { name: 'Practice sign-in (for judges and training)' });
  await sheet.getByLabel('Practice ID').fill(id);
  await sheet.getByLabel('6-digit PIN').fill(pin);
  await sheet.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page, `practice sign-in failed for ${id}: check the ID and PIN`).toHaveURL(/\/(home|welcome)/, {
    timeout: 30_000,
  });
  // After a new consent version (G3) the account agrees once more, then goes on to Home.
  if (/\/welcome/.test(page.url())) {
    await page.getByRole('checkbox', { name: 'I am 18 or older and I agree to the Terms and Privacy notice.' }).check();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
  }
  await expect(page).toHaveURL(/\/home$/, { timeout: 30_000 });
  return page;
}

/** Closes the open request on its own page as "No longer needed" (never as fulfilled: no donation is recorded). */
async function closeAsNotNeeded(page: Page) {
  await page.getByRole('button', { name: 'No longer needed', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'No longer needed' });
  await expect(
    dialog.getByText("Close this request? Donors still deciding will be told it's no longer needed."),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('button', { name: 'No longer needed', exact: true })).toHaveCount(0, { timeout: 15_000 });
}

/** A run that failed half-way may have left a request open; an unverified requester may have only one. */
async function closeLeftovers(page: Page) {
  const open = page.getByRole('button', { name: new RegExp(PRACTICE_HOSPITAL) });
  const none = page.getByText("You haven't requested blood. We hope you never need to.", { exact: true });
  for (;;) {
    await page.goto('/requests');
    // The Active tab has loaded once it shows either a request or the empty message.
    await expect(open.first().or(none)).toBeVisible({ timeout: 30_000 });
    if ((await open.count()) === 0) return;
    await open.first().click();
    await expect(page).toHaveURL(/\/request\/(?!new)[^/]+$/);
    await closeAsNotNeeded(page);
  }
}

test.describe('practice area: post → match → accept', () => {
  // A retry would post a second request (5 a month per requester), so a failure is reported, not retried.
  test.describe.configure({ retries: 0 });
  test.skip(!configured, 'Set E2E_BASE_URL and the E2E_PRACTICE_* practice accounts to run (for_me.md).');
  test.skip(quietHours, 'Donor alerts pause 00:00–07:00 Bangladesh time (quiet hours).');

  test('a practice request reaches the practice donor, who accepts; the requester sees help coming', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const requester = await signIn(browser, env.requesterId, env.requesterPin);
    const donor = await signIn(browser, env.donorId, env.donorPin);
    await expectNoSeriousAxe(requester, '/home');
    await closeLeftovers(requester);

    // ── The requester posts ──
    await requester.goto('/home');
    await requester.getByRole('button', { name: 'Request blood now' }).click();
    await expect(requester).toHaveURL(/\/request\/new/);
    await expectNoSeriousAxe(requester, '/request/new');
    await requester.getByRole('radio', { name: 'B+', exact: true }).click();
    await requester.getByLabel('Search hospital or area').fill('UDVASITO Practice');
    await requester
      .getByRole('button', { name: new RegExp(PRACTICE_HOSPITAL) })
      .first()
      .click();
    await requester.getByRole('radio', { name: 'Now (urgent)' }).click();
    await requester.getByRole('button', { name: 'Post request', exact: true }).click();
    await expect(requester, 'the request was not posted').toHaveURL(/\/request\/(?!new)[^/]+$/, { timeout: 30_000 });
    let open = true;

    try {
      await expect(requester.getByText('PRACTICE', { exact: true }).first()).toBeVisible();
      await expect(requester.getByText('Searching for donors', { exact: true }).first()).toBeVisible();
      await expectNoSeriousAxe(requester, '/request/[id]');

      // ── The donor gets it (wave 1 goes out at once) and says yes ──
      await donor.goto('/alerts');
      const card = donor.getByRole('button', { name: /^B\+ Whole blood needed, .*, New(, |$)/ }).first();
      await expect(
        card,
        "no alert for the practice donor: is the donor B+, available, verified, in the pilot district, and under 3 alerts today? (Admin → Practice area → Reset practice data frees today's alerts)",
      ).toBeVisible({ timeout: 90_000 });
      await expectNoSeriousAxe(donor, '/alerts');
      await card.click();
      await expect(donor).toHaveURL(/\/alerts\/[^/]+$/);
      await expectNoSeriousAxe(donor, '/alerts/[requestId]');
      await donor.getByRole('button', { name: 'I can help', exact: true }).click();
      const sheet = donor.getByRole('dialog', { name: 'I can help' });
      await sheet
        .getByRole('checkbox', { name: "I feel well today, weigh at least 50 kg and haven't donated recently." })
        .check();
      await sheet.getByRole('button', { name: 'Confirm', exact: true }).click();
      await expect(donor.getByText("You're confirmed. Please contact the family now.", { exact: true })).toBeVisible({
        timeout: 30_000,
      });

      // ── The requester sees the donor (one bag: the first yes covers it) ──
      await expect(requester.getByText('Help is on the way', { exact: true }).first()).toBeVisible({ timeout: 30_000 });

      // ── Close it again: the donor is told it's no longer needed ──
      await closeAsNotNeeded(requester);
      open = false;
      await expect(donor.getByText('No longer needed', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    } finally {
      if (open) await closeAsNotNeeded(requester).catch(() => undefined);
    }
  });
});
