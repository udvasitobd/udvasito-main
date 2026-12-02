import { describe, expect, it } from 'vitest';

import { draftOf, editShape, valueOf, VALUE, type EditShape } from './settingEdit';

describe('editShape — the fields a setting is changed with (Q-088)', () => {
  it('from the shape of the current value', () => {
    expect(editShape('waveCount', 3)).toEqual({ kind: 'number' });
    expect(editShape('compatibleInFinalWave', true)).toEqual({ kind: 'switch' });
    expect(editShape('waveSizes', [10, 25, 50])).toEqual({ kind: 'list' });
    expect(editShape('waveIntervalMin', { now: 5, today: 15, later: 30 })).toEqual({
      kind: 'numbers',
      fields: ['now', 'today', 'later'],
    });
    expect(editShape('quietHours', { start: '00:00', end: '07:00' })).toEqual({
      kind: 'clocks',
      fields: ['start', 'end'],
    });
    expect(editShape('ai.features', { intake: true, assistant: false })).toEqual({
      kind: 'switches',
      fields: ['intake', 'assistant'],
    });
  });

  it('never the screen’s own switch', () => {
    expect(editShape('features', { slips: false, settingsEdit: true, alertLimits: true })).toEqual({
      kind: 'switches',
      fields: ['slips', 'alertLimits'],
    });
  });

  it('no fields for text, mixed groups, lists of words or nothing', () => {
    for (const value of ['1.0.0', null, undefined, {}, ['bkash*'], { name: '', reviewedAt: null }, { a: 1, b: true }])
      expect(editShape('x', value), JSON.stringify(value)).toBeNull();
  });
});

describe('draftOf / valueOf', () => {
  const round = (key: string, value: unknown) => {
    const shape = editShape(key, value) as EditShape;
    return valueOf(shape, draftOf(shape, value), value);
  };

  it('give the same value back', () => {
    for (const [key, value] of [
      ['waveCount', 3],
      ['compatibleInFinalWave', false],
      ['waveSizes', [10, 25, 50]],
      ['noShowPenalty', { count: 2, days: 90 }],
      ['quietHours', { start: '22:30', end: '06:00' }],
      ['ai.features', { intake: true, assistant: false }],
    ] as const)
      expect(round(key, value), key).toEqual({ ok: true, value });
  });

  it('read typed numbers, Bangla digits and spaces too; a list by commas', () => {
    expect(valueOf({ kind: 'number' }, { [VALUE]: ' ৪ ' }, 3)).toEqual({ ok: true, value: 4 });
    expect(valueOf({ kind: 'list' }, { [VALUE]: '5,10 , ২০,40' }, [])).toEqual({ ok: true, value: [5, 10, 20, 40] });
    expect(valueOf({ kind: 'switch' }, { [VALUE]: true }, false)).toEqual({ ok: true, value: true });
  });

  it('name the fields that hold no number or no clock time', () => {
    expect(valueOf({ kind: 'number' }, { [VALUE]: '' }, 3)).toEqual({ ok: false, fields: [VALUE] });
    expect(valueOf({ kind: 'number' }, { [VALUE]: 'ten' }, 3)).toEqual({ ok: false, fields: [VALUE] });
    expect(valueOf({ kind: 'list' }, { [VALUE]: '5,,10' }, [])).toEqual({ ok: false, fields: [VALUE] });
    expect(valueOf({ kind: 'list' }, { [VALUE]: '' }, [])).toEqual({ ok: false, fields: [VALUE] });
    expect(
      valueOf({ kind: 'numbers', fields: ['count', 'days'] }, { count: 'x', days: '90' }, { count: 2, days: 90 }),
    ).toEqual({ ok: false, fields: ['count'] });
    expect(
      valueOf(
        { kind: 'clocks', fields: ['start', 'end'] },
        { start: '', end: '07:00' },
        { start: '00:00', end: '07:00' },
      ),
    ).toEqual({ ok: false, fields: ['start'] });
  });

  it('keep the fields the screen does not show (the screen’s own switch)', () => {
    const current = { slips: false, settingsEdit: true };
    const shape = editShape('features', current) as EditShape;
    expect(valueOf(shape, { slips: true }, current)).toEqual({ ok: true, value: { slips: true, settingsEdit: true } });
  });
});
