import { describe, expect, it } from 'vitest';

import { defaultSettings } from './settings';
import { afterWave, escalateAtWithoutWaves, isFinalWave, nextWaveSize, waveIntervalMs } from './waves';

const S = defaultSettings(); // S-08 [10, 25, 50], S-09 {now 5, today 15, later 30} min, S-10 3 waves
const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 10, 27, 4, 0);

describe('nextWaveSize (PRD §5.4)', () => {
  it('uses the S-08 size of each wave', () => {
    expect([1, 2, 3].map((wave) => nextWaveSize(wave, 0, S))).toEqual(S.waveSizes.slice(0, 3));
  });

  it('subtracts donors who opened but have not answered, never below 0', () => {
    expect(nextWaveSize(2, 5, S)).toBe(S.waveSizes[1]! - 5);
    expect(nextWaveSize(1, 999, S)).toBe(0);
    expect(nextWaveSize(1, -3, S)).toBe(S.waveSizes[0]);
  });

  it('is 0 outside waves 1…S-10', () => {
    expect(nextWaveSize(0, 0, S)).toBe(0);
    expect(nextWaveSize(S.waveCount + 1, 0, S)).toBe(0);
    expect(nextWaveSize(1.5, 0, S)).toBe(0);
    expect(nextWaveSize(2, 0, { waveSizes: [10], waveCount: 2 })).toBe(0);
  });
});

describe('wave timing (S-09, S-10)', () => {
  it('waits 5 / 15 / 30 minutes between waves for now / today / later', () => {
    expect(waveIntervalMs('now', S)).toBe(5 * MIN);
    expect(waveIntervalMs('today', S)).toBe(15 * MIN);
    expect(waveIntervalMs('later', S)).toBe(30 * MIN);
  });

  it('wave 1 → 2 → 3, then escalation one interval after the final wave', () => {
    expect(afterWave(1, T0, 'now', S)).toEqual({ kind: 'wave', wave: 2, at: T0 + 5 * MIN });
    expect(afterWave(2, T0, 'today', S)).toEqual({ kind: 'wave', wave: 3, at: T0 + 15 * MIN });
    expect(afterWave(3, T0, 'later', S)).toEqual({ kind: 'escalate', at: T0 + 30 * MIN });
    expect(afterWave(1, T0, 'now', { ...S, waveCount: 1 })).toEqual({ kind: 'escalate', at: T0 + 5 * MIN });
  });

  it('only wave S-10 is the final wave', () => {
    expect([1, 2, 3, 4].map((wave) => isFinalWave(wave, S))).toEqual([false, false, true, true]);
  });

  it('"Not sure" requests escalate when the final wave interval would have ended', () => {
    expect(escalateAtWithoutWaves(T0, 'now', S)).toBe(T0 + 15 * MIN);
    expect(escalateAtWithoutWaves(T0, 'later', S)).toBe(T0 + 90 * MIN);
  });
});
