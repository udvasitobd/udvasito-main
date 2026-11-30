import { describe, expect, it, vi } from 'vitest';

import { injectPreview, previewTarget, readPreview, withPreview, type Preview } from './preview';

const CONVEX = 'https://example-123.eu-west-1.convex.site';
const PAGE = 'https://udvasito.com/r/abcd2345ef';
const CARD = 'https://res.cloudinary.com/test-cloud/image/upload/s--abcdefgh--/w_1200,h_630,c_fill/v1/udvasito/x.png';
const SHELL = [
  '<!DOCTYPE html>',
  '<html lang="en">',
  '  <head>',
  '    <title>UDVASITO</title>',
  '    <meta name="description" content="Site description" />',
  '    <meta property="og:title" content="Site title" />',
  '    <meta property="og:description" content="Site description" />',
  '    <meta property="og:image" content="https://udvasito.com/og-image.png" />',
  '    <meta name="twitter:card" content="summary_large_image" />',
  '  </head>',
  '  <body><div id="root"></div></body>',
  '</html>',
].join('\n');

const preview = (overrides: Partial<Preview> = {}): Preview => ({
  title: 'B+ Whole blood needed · Chittagong Medical College Hospital',
  description: '2 bags · Panchlaish · Needed by 28 Nov 2026, 4:00 PM',
  imageUrl: CARD,
  lang: 'en',
  ...overrides,
});

const count = (html: string, pattern: RegExp) => html.match(new RegExp(pattern, 'g'))?.length ?? 0;

describe('previewTarget', () => {
  it('maps /r/<slug> to the Convex preview, passing on only ?lang=en|bn', () => {
    expect(previewTarget(PAGE, CONVEX)?.href).toBe(`${CONVEX}/public/request/abcd2345ef`);
    expect(previewTarget(`${PAGE}/?lang=bn&x=1`, CONVEX)?.href).toBe(`${CONVEX}/public/request/abcd2345ef?lang=bn`);
    expect(previewTarget(`${PAGE}?lang=fr`, CONVEX)?.href).toBe(`${CONVEX}/public/request/abcd2345ef`);
  });

  it.each([
    ['another page', 'https://udvasito.com/learn/dengue'],
    ['the bare prefix', 'https://udvasito.com/r/'],
    ['a deeper path', 'https://udvasito.com/r/abc/def'],
    ['capital letters', 'https://udvasito.com/r/ABCD2345EF'],
    ['dot segments', 'https://udvasito.com/r/%2e%2e'],
    ['a slug too long', `https://udvasito.com/r/${'a'.repeat(33)}`],
  ])('ignores %s', (_, url) => {
    expect(previewTarget(url, CONVEX)).toBeNull();
  });

  it.each([[undefined], [''], ['not a url'], ['http://example.convex.site']])(
    'fails closed when CONVEX_SITE_URL is %j',
    (convexSiteUrl) => {
      expect(previewTarget(PAGE, convexSiteUrl)).toBeNull();
    },
  );
});

describe('readPreview', () => {
  it('keeps a well-formed answer and drops a card that is not ours', () => {
    expect(readPreview(preview())).toEqual(preview());
    expect(readPreview({ ...preview(), imageUrl: 'https://evil.example/x.png' })).toEqual(preview({ imageUrl: null }));
    expect(readPreview({ ...preview(), imageUrl: null })).toEqual(preview({ imageUrl: null }));
  });

  it.each([
    ['nothing', null],
    ['an error answer', { error: 'ERR_NOT_FOUND' }],
    ['an empty title', { ...preview(), title: ' ' }],
    ['a title too long', { ...preview(), title: 'x'.repeat(301) }],
    ['another language', { ...preview(), lang: 'fr' }],
  ])('rejects %s', (_, body) => {
    expect(readPreview(body)).toBeNull();
  });
});

describe('injectPreview', () => {
  it('replaces the site’s title, description and picture with the request’s, once each', () => {
    const html = injectPreview(SHELL, preview(), `${PAGE}?lang=en`);
    expect(html).toContain('<title>B+ Whole blood needed · Chittagong Medical College Hospital</title>');
    expect(html).toContain(
      '<meta property="og:description" content="2 bags · Panchlaish · Needed by 28 Nov 2026, 4:00 PM" />',
    );
    expect(html).toContain(`<meta property="og:url" content="${PAGE}" />`);
    expect(html).toContain(`<meta property="og:image" content="${CARD}" />`);
    expect(html).toContain('<meta property="og:image:width" content="1200" />');
    for (const tag of [
      /<title>/,
      /name="description"/,
      /og:title/,
      /og:description/,
      /property="og:image"/,
      /twitter:card/,
    ]) {
      expect(count(html, tag)).toBe(1);
    }
    expect(html).not.toContain('Site title');
    expect(html).not.toContain('og-image.png');
    expect(html).toContain('<div id="root"></div>');
  });

  it('keeps the site’s picture when the request has no card, and sets the page language', () => {
    const html = injectPreview(SHELL, preview({ imageUrl: null, lang: 'bn' }), PAGE);
    expect(html).toContain('og-image.png');
    expect(count(html, /twitter:card/)).toBe(1);
    expect(html).not.toContain('og:image:width');
    expect(html).toContain('<html lang="bn">');
  });

  it('escapes every value', () => {
    const html = injectPreview(SHELL, preview({ title: '<script>"a" & \'b\'</script>' }), PAGE);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;');
  });

  it('leaves a page without a head as it is', () => {
    expect(injectPreview('<p>hi</p>', preview(), PAGE)).toBe('<p>hi</p>');
  });
});

describe('withPreview', () => {
  const shell = () =>
    new Response(SHELL, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"x"', 'Content-Length': '1' },
    });
  const answering = (status: number, body: unknown) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it('writes the preview into a shared request’s page', async () => {
    const fetcher = answering(200, preview());
    const response = await withPreview(shell(), PAGE, CONVEX, fetcher);
    expect(await response.text()).toContain(`<meta property="og:image" content="${CARD}" />`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('etag')).toBeNull();
    expect(response.headers.get('content-length')).toBeNull();
    const [target] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [URL];
    expect(target.href).toBe(`${CONVEX}/public/request/abcd2345ef`);
  });

  it('serves the page unchanged when the request can’t be previewed', async () => {
    for (const fetcher of [
      answering(404, { error: 'ERR_NOT_FOUND' }),
      answering(200, { nope: true }),
      vi.fn(async () => {
        throw new Error('offline');
      }) as unknown as typeof fetch,
    ]) {
      const page = shell();
      expect(await withPreview(page, PAGE, CONVEX, fetcher)).toBe(page);
    }
  });

  it('never calls out for another page, a failed page or a page that is not HTML', async () => {
    const fetcher = answering(200, preview());
    const other = shell();
    expect(await withPreview(other, 'https://udvasito.com/learn/dengue', CONVEX, fetcher)).toBe(other);
    const missing = new Response('x', { status: 404, headers: { 'Content-Type': 'text/html' } });
    expect(await withPreview(missing, PAGE, CONVEX, fetcher)).toBe(missing);
    const plain = new Response('x', { status: 200, headers: { 'Content-Type': 'text/plain' } });
    expect(await withPreview(plain, PAGE, CONVEX, fetcher)).toBe(plain);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
