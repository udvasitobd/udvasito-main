import { describe, expect, it } from 'vitest';

import { coversArea } from './duty';

describe('coversArea', () => {
  const area = { upazilaId: 'kotwali', districtId: 'chattogram' };

  it('covers a ticked thana', () => {
    expect(coversArea({ upazilaIds: ['kotwali'], districtIds: [] }, area)).toBe(true);
  });

  it('covers every thana of a whole district', () => {
    expect(coversArea({ upazilaIds: [], districtIds: ['chattogram'] }, area)).toBe(true);
  });

  it('does not cover another thana or district', () => {
    expect(coversArea({ upazilaIds: ['panchlaish'], districtIds: ['coxs_bazar'] }, area)).toBe(false);
    expect(coversArea({ upazilaIds: [], districtIds: [] }, area)).toBe(false);
  });
});
