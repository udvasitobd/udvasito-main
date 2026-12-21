/**
 * Web smoke test (P0, P6): the public pages (landing, About, Download, privacy) and the signed-out shell work,
 * switch language, guard signed-in pages and pass axe.
 * On the web `/` is the landing page (Q-072); an app page meets the consent gate G3 (`/welcome`) before the
 * session gate G4 (`/sign-in`) — specs §1.5.
 */
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function expectNoSeriousAxe(page: Page, where: string) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const serious = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${where} ${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
}

test('a first visit sees the landing page; Need blood goes through the consent gate; sign-in works', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('One request. The right donor. Minutes, not hours.', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One request. The right donor. Minutes, not hours.');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'Need blood' }).click();
  await expect(page).toHaveURL(/\/welcome\?next=%2Frequest%2Fnew$/);
  await expect(page.getByText('Welcome to UDVASITO', { exact: true })).toBeVisible();
  await page.goto('/sign-in');
  await expect(page.getByText('Sign in', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the landing page header fits a phone: no button past the edge, in both languages', async ({ page }) => {
  for (const width of [320, 360, 412])
    for (const lang of ['en', 'bn']) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/?lang=${lang}`);
      const signIn = page.getByRole('button', { name: lang === 'en' ? 'Sign in' : 'সাইন ইন করুন' });
      await expect(signIn).toBeVisible();
      const box = await signIn.boundingBox();
      expect((box?.x ?? width) + (box?.width ?? 0), `${lang} ${width}`).toBeLessThanOrEqual(width);
    }
});

test('the first Tab stop skips to the main content, on the landing page and on a page with a header (Q-005)', async ({
  page,
}) => {
  for (const path of ['/', '/sign-in']) {
    await page.goto(path);
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).toBeAttached();
    await expect(skip).not.toBeInViewport();
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    await expect(skip).not.toBeInViewport();
  }
});

test('Space ticks a checkbox and picks a language, as on any web page', async ({ page }) => {
  await page.goto('/welcome');
  const box = page.getByRole('checkbox').first();
  await expect(box).not.toBeChecked();
  await box.focus();
  await page.keyboard.press('Space');
  await expect(box).toBeChecked();
  await page.keyboard.press('Space');
  await expect(box).not.toBeChecked();
  await page.keyboard.press('Enter');
  await expect(box).toBeChecked();

  const bangla = page.getByRole('radio', { name: /বাংলা/ }).first();
  await bangla.focus();
  await page.keyboard.press('Space');
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
});

test('the public pages — landing, About, Download, privacy — work and pass axe (WCAG 2.2 AA)', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Become a donor' })).toBeVisible();
  await expectNoSeriousAxe(page, '/');

  // A real link, followed without reloading the page.
  await page.getByRole('link', { name: 'Read all 7 commitments' }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByText('Our 7 Responsible-AI commitments', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View the code on GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/udvasitobd/udvasito-main',
  );
  await expectNoSeriousAxe(page, '/about');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.getByRole('button', { name: 'Download app' }).click();
  await expect(page).toHaveURL(/\/download$/);
  await expect(page.getByText('Get the UDVASITO app', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Open udvasito.com in Safari.', { exact: true })).toBeVisible();
  await expectNoSeriousAxe(page, '/download');

  // Opened directly, Back has no page to return to and goes to the landing page.
  await page.goto('/privacy');
  await expect(page.getByText(/^This notice explains what UDVASITO collects/)).toBeVisible();
  await expectNoSeriousAxe(page, '/privacy');
  // The other language's text loads on demand too.
  await page.getByRole('radio', { name: 'বাংলা' }).click();
  await expect(page.getByText(/^এই নীতিতে জানানো হয়েছে উদ্ভাসিত কোন তথ্য সংগ্রহ করে/)).toBeVisible();
  await page.getByRole('radio', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/welcome');
  await expect(page.getByText('Welcome to UDVASITO', { exact: true })).toBeVisible();
  await expectNoSeriousAxe(page, '/welcome');
  await page.getByRole('button', { name: 'Terms of use' }).click();
  await expect(page.getByText(/^These terms are the rules for using UDVASITO/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('the web app can be installed: a manifest with icons, linked from the page', async ({ request }) => {
  const html = await (await request.get('/')).text();
  expect(html).toContain('<link rel="manifest" href="/manifest.json"');
  const manifest = (await (await request.get('/manifest.json')).json()) as {
    start_url: string;
    display: string;
    icons: { src: string; sizes: string }[];
  };
  expect(manifest.start_url).toBe('/');
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.map((icon) => icon.sizes)).toEqual(['192x192', '512x512']);
  for (const icon of manifest.icons) expect((await request.get(icon.src)).status(), icon.src).toBe(200);
});

test('the splash shows first; the first screen does not wait for the fonts, which follow (gate G2)', async ({
  page,
  request,
}) => {
  // The splash is part of the page itself, so it shows before any of the app's code has downloaded.
  expect(await (await request.get('/')).text()).toContain('<div id="splash">');

  // Hold the six Noto font files back (expo-font gives up on them after 12 s; this test releases them sooner).
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const splashWhenFontsAsked: string[] = [];
  await page.route(/\.ttf$/, async (route) => {
    splashWhenFontsAsked.push(
      await page.evaluate(() => (document.getElementById('splash') ? 'splash' : 'first screen')).catch(() => 'unknown'),
    );
    await held;
    await route.continue();
  });

  await page.goto('/');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('One request. The right donor. Minutes, not hours.');
  await expect(page.locator('#splash')).toHaveCount(0);
  await expect(heading).not.toHaveCSS('font-family', /NotoSans/);
  // The fonts are asked for only once the first screen is showing.
  await expect.poll(() => splashWhenFontsAsked.length).toBeGreaterThanOrEqual(6);
  expect(new Set(splashWhenFontsAsked)).toEqual(new Set(['first screen']));

  release();
  await expect(heading).toHaveCSS('font-family', /NotoSans_700Bold/);
});

test('on a page whose code loads on demand (About), the fonts wait until that page is showing', async ({ page }) => {
  const title = page.getByText('Our 7 Responsible-AI commitments', { exact: true });
  const aboutWhenFontsAsked: boolean[] = [];
  await page.route(/\.ttf$/, async (route) => {
    aboutWhenFontsAsked.push(await title.isVisible().catch(() => false));
    await route.continue();
  });
  // Hold About's own code back: fonts that did not wait for it would be asked for meanwhile.
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let asked = () => {};
  const aboutAsked = new Promise<void>((resolve) => {
    asked = resolve;
  });
  await page.route(/\/AboutScreen-[^/]*\.js$/, async (route) => {
    asked();
    await held;
    await route.continue();
  });

  await page.goto('/about');
  await aboutAsked;
  await expect(page.locator('[aria-busy="true"]')).toBeVisible();
  // A few frames with the skeleton on screen: the fonts would have been asked for by now if they did not wait.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 300)))),
  );
  expect(aboutWhenFontsAsked).toEqual([]);

  release();
  await expect(title).toBeVisible();
  await expect.poll(() => aboutWhenFontsAsked.length).toBeGreaterThanOrEqual(6);
  expect(new Set(aboutWhenFontsAsked)).toEqual(new Set([true]));
});

test('the language switch changes the text and html lang, and is remembered', async ({ page }) => {
  await page.goto('/sign-in');
  const bangla = page.getByRole('radio', { name: 'বাংলা' });
  await expect(bangla).toHaveAttribute('aria-checked', 'false');
  await bangla.click();
  await expect(bangla).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
  await expect(page.getByText('সাইন ইন করুন', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('সাইন ইন করুন', { exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('a signed-in page sends a new visitor to the consent gate and keeps where they were going', async ({ page }) => {
  await page.goto('/home');
  await expect(page).toHaveURL(/\/welcome\?next=%2Fhome$/);
});

test("a newer website shows the update bar with What's new; Later hides it (CMP-UpdateBanner, Q-028)", async ({
  page,
}) => {
  const errors = collectErrors(page);
  // The live notes file says a newer release is out than the one this page was built with.
  await page.route('**/whats-new.json', async (route) => {
    const built = (await (await route.fetch()).json()) as { releases: { id: number }[] };
    const newest = Math.max(...built.releases.map((r) => r.id)) + 1;
    await route.fulfill({
      json: { releases: [{ id: newest, date: '2026-11-29', en: ['A test change'], bn: ['একটি পরীক্ষার পরিবর্তন'] }] },
    });
  });
  // The bar fades in; with "reduce motion" it shows at once, so the contrast check sees it fully drawn.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/sign-in');
  await expect(page.getByText('New version available', { exact: true })).toBeVisible();
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
  await page.getByRole('button', { name: "What's new" }).click();
  const whatsNew = page.getByRole('dialog', { name: "What's new" });
  await expect(whatsNew.getByText('A test change')).toBeVisible();
  // Escape closes it once the dialog has finished opening (react-native-web listens from then on).
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(whatsNew).toBeHidden({ timeout: 500 });
  }).toPass();
  await page.getByRole('button', { name: 'Later' }).click();
  await expect(page.getByText('New version available', { exact: true })).toBeHidden();
  expect(errors).toEqual([]);
});

test('the same website shows no update bar', async ({ page }) => {
  // Listen before the page loads: the check can finish before the sign-in screen is visible.
  const checked = page
    .waitForResponse((r) => r.url().endsWith('/whats-new.json'), { timeout: 10_000 })
    .catch(() => undefined);
  await page.goto('/sign-in');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await checked;
  await expect(page.getByText('New version available', { exact: true })).toBeHidden();
});

test('the sign-in screen has no serious accessibility problems (axe, WCAG 2.2 AA)', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const serious = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
});

test('crawlers get the app for app addresses and a 404 for missing files, with the security headers', async ({
  request,
}) => {
  // APIRequestContext sends no Sec-Fetch-Mode, like WhatsApp/Facebook previews and search bots (review of PR #2).
  const page = await request.get('/learn/dengue');
  expect(page.status()).toBe(200);
  expect(await page.text()).toContain('<div id="root">');
  expect(page.headers()['x-frame-options']).toBe('DENY');
  expect(page.headers()['strict-transport-security']).toContain('max-age=');
  for (const missing of ['/_expo/static/js/web/entry-missing.js', '/robots.txt', '/api/r/abc', '/%E0%A4.js']) {
    const response = await request.get(missing);
    expect(response.status(), missing).toBe(404);
    expect(response.headers()['x-content-type-options'], missing).toBe('nosniff');
  }
});

test('the page ships no inline scripts (CSP script-src self)', async ({ request }) => {
  const html = await (await request.get('/')).text();
  expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
});
