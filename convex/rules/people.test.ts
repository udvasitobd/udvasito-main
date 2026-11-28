import { describe, expect, it } from 'vitest';

import { grantableRoles, mayManage, suspensionEndValid } from './people';

const superadmin = { id: 's', role: 'superadmin' as const };
const admin = { id: 'a', role: 'admin' as const };
const otherAdmin = { id: 'a2', role: 'admin' as const };
const volunteer = { id: 'v', role: 'volunteer' as const };
const member = { id: 'm', role: 'member' as const };

describe('SCR-A05 permissions', () => {
  it('nobody manages themselves or a super-admin; only a super-admin manages admins', () => {
    expect(mayManage(admin, admin)).toBe(false);
    expect(mayManage(superadmin, superadmin)).toBe(false);
    expect(mayManage(superadmin, { id: 's2', role: 'superadmin' })).toBe(false);
    expect(mayManage(admin, otherAdmin)).toBe(false);
    expect(mayManage(superadmin, admin)).toBe(true);
    expect(mayManage(admin, member)).toBe(true);
    expect(mayManage(admin, volunteer)).toBe(true);
    expect(mayManage(volunteer, member)).toBe(false);
    expect(mayManage(member, volunteer)).toBe(false);
  });

  it('only a super-admin grants admin', () => {
    expect(grantableRoles(admin, member)).toEqual(['member', 'volunteer']);
    expect(grantableRoles(superadmin, member)).toEqual(['member', 'volunteer', 'admin']);
    expect(grantableRoles(superadmin, admin)).toEqual(['member', 'volunteer', 'admin']);
    expect(grantableRoles(admin, otherAdmin)).toEqual([]);
  });

  it('a suspension ends after now and within 30 days', () => {
    const now = Date.UTC(2026, 10, 28);
    const day = 24 * 60 * 60 * 1000;
    expect(suspensionEndValid(now, now)).toBe(false);
    expect(suspensionEndValid(now + 3 * day, now)).toBe(true);
    expect(suspensionEndValid(now + 30 * day + 30_000, now)).toBe(true);
    expect(suspensionEndValid(now + 31 * day, now)).toBe(false);
  });
});
