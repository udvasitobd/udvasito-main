import { describe, expect, it } from 'vitest';

import { deletionDue, deletionDueAt, EXPORT_LINK_MS, viewerRoleOf } from './myData';
import { DAY_MS } from './time';

describe('viewerRoleOf', () => {
  it.each([
    ['confirmed_slot', 'donor', 'requester'],
    ['confirmed_slot', 'requester', 'donor'],
    ['volunteer_hotline', 'volunteer', 'requester'],
    ['volunteer_case', 'requester', 'volunteer'],
    ['volunteer_optin_call', 'donor', 'volunteer'],
    ['admin_reveal', 'member', 'admin'],
    ['admin_reveal', 'donor', 'admin'],
  ] as const)('%s about a %s → seen by a %s', (reason, subjectRole, viewer) => {
    expect(viewerRoleOf(reason, subjectRole)).toBe(viewer);
  });
});

describe('deletion timing (S-27)', () => {
  const requestedAt = Date.UTC(2026, 10, 29, 4, 0);

  it('falls due S-27 days after the request, not a moment before', () => {
    expect(deletionDueAt(requestedAt, 30)).toBe(requestedAt + 30 * DAY_MS);
    expect(deletionDue(requestedAt, 30, requestedAt + 30 * DAY_MS - 1)).toBe(false);
    expect(deletionDue(requestedAt, 30, requestedAt + 30 * DAY_MS)).toBe(true);
    expect(deletionDue(requestedAt, 1, requestedAt + DAY_MS)).toBe(true);
  });

  it('a download link lives one day', () => {
    expect(EXPORT_LINK_MS).toBe(DAY_MS);
  });
});
