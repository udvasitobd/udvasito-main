import { describe, expect, it } from 'vitest';

import { checkBundle, initialScripts, isLanguageChunk, SHELL_BUDGET_BYTES } from './bundle';

const file = (path: string, text: string, gzipBytes = 100, initial = true) => ({ path, text, gzipBytes, initial });

describe('checkBundle', () => {
  it('passes a small bundle with only the VAL-03 example numbers', () => {
    const report = checkBundle([
      file('index.html', '<html></html>'),
      file('entry.js', 'msg="Enter a Bangladeshi mobile number like 01712345678."; bn="০১৭১২৩৪৫৬৭৮-এর মতো"; h=7101637617190'),
    ]);
    expect(report).toEqual({ initialGzipBytes: 200, overBudget: false, phoneHits: [] });
  });

  it('flags any other phone number, in Latin or Bangla digits', () => {
    const report = checkBundle([file('entry.js', 'helpline:"+8801812345678"'), file('index.html', 'call ০১৯১২৩৪৫৬৭৮')]);
    expect(report.phoneHits).toEqual([
      { path: 'entry.js', number: '+8801812345678' },
      { path: 'index.html', number: '০১৯১২৩৪৫৬৭৮' },
    ]);
  });

  it('counts only initial files against the budget', () => {
    const report = checkBundle([file('entry.js', '', SHELL_BUDGET_BYTES), file('sentry.js', '', 300_000, false)]);
    expect(report.overBudget).toBe(false);
    expect(checkBundle([file('entry.js', '', SHELL_BUDGET_BYTES + 1)]).overBudget).toBe(true);
  });

  it('adds the larger language dictionary, which loads at start', () => {
    const report = checkBundle([
      file('index.html', ''),
      file('_expo/static/js/web/entry-abc.js', ''),
      file('_expo/static/js/web/en-59632c0adb42aa2b.js', '', 12, false),
      file('_expo/static/js/web/bn-a2aabdfc55adfac3.js', '', 17, false),
      file('_expo/static/js/web/PeopleScreen-c2991a22.js', '', 2, false),
    ]);
    expect(report.initialGzipBytes).toBe(217);
    expect(checkBundle([file('entry.js', '', SHELL_BUDGET_BYTES - 10), file('bn-a2aabdfc.js', '', 11, false)]).overBudget).toBe(true);
  });
});

describe('isLanguageChunk', () => {
  it.each([
    ['_expo/static/js/web/en-59632c0adb42aa2b55c74676a20e47ab.js', true],
    ['_expo/static/js/web/bn-a2aabdfc55adfac34cc7c7b066ac43cb.js', true],
    ['_expo/static/js/web/index-6ae2eca689c888d58eea0385eea54d79.js', false],
    ['_expo/static/js/web/Screen-bn-a2.js', false],
    ['_expo/static/js/web/when-59632c0adb42aa2b.js', false],
  ])('%s → %s', (path, expected) => {
    expect(isLanguageChunk(path)).toBe(expected);
  });
});

describe('initialScripts', () => {
  it('lists the scripts index.html loads', () => {
    expect(initialScripts('<script src="/_expo/static/js/web/entry-abc.js" defer></script><script>x</script>')).toEqual([
      '_expo/static/js/web/entry-abc.js',
    ]);
  });
});
