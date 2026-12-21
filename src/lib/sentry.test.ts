/**
 * The Sentry set-up (CLAUDE.md rule 3; roadmap P6 "Sentry scrubber check"): off without a DSN; when on, no default
 * personal data, no tracing, no screenshots, and every event and breadcrumb goes through the scrubber.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({ init: vi.fn(), captureException: vi.fn() }));
vi.mock('@sentry/react-native', () => sdk);

/** Any Bangladeshi mobile number, national or international. */
const PHONE = /(?:\+?880|0)1[3-9]\d{8}/;

async function loadWith(dsn: string) {
  vi.resetModules();
  vi.stubEnv('EXPO_PUBLIC_SENTRY_DSN', dsn);
  return import('./sentry');
}

afterEach(() => {
  vi.unstubAllEnvs();
  sdk.init.mockClear();
  sdk.captureException.mockClear();
});

describe('Sentry', () => {
  it('stays off without a DSN', async () => {
    const sentry = await loadWith('');
    sentry.initSentry();
    sentry.reportError(new Error('boom'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sdk.init).not.toHaveBeenCalled();
    expect(sdk.captureException).not.toHaveBeenCalled();
  });

  it('starts without personal data or tracing and scrubs every event and breadcrumb', async () => {
    const sentry = await loadWith('https://public@o0.ingest.sentry.io/0');
    sentry.initSentry();
    // Reported before the SDK has loaded: queued, then sent once.
    sentry.reportError(new Error('first'));
    await vi.waitFor(() => expect(sdk.init).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(sdk.captureException).toHaveBeenCalledTimes(1));

    const options = sdk.init.mock.calls[0]?.[0] as {
      sendDefaultPii: boolean;
      tracesSampleRate: number;
      attachScreenshot: boolean;
      attachViewHierarchy: boolean;
      beforeSend: (event: Record<string, unknown>) => unknown;
      beforeBreadcrumb: (crumb: Record<string, unknown>) => unknown;
    };
    expect(options).toMatchObject({
      sendDefaultPii: false,
      tracesSampleRate: 0,
      attachScreenshot: false,
      attachViewHierarchy: false,
    });

    const event = options.beforeSend({
      message: 'Could not call 01711000001',
      exception: { values: [{ type: 'Error', value: 'Bad number +8801811000002' }] },
      user: { id: 'u1', username: 'Rahim', phone: '01911000003' },
      request: { url: 'https://udvasito.com/r/abc?phone=01611000004', data: 'phone=01611000004' },
    });
    expect(JSON.stringify(event)).not.toMatch(PHONE);
    expect(JSON.stringify(event)).not.toContain('Rahim');

    const crumb = options.beforeBreadcrumb({ category: 'console', message: 'typed 01511000005' });
    expect(JSON.stringify(crumb)).not.toMatch(PHONE);
  });
});
