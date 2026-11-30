import { describe, expect, it } from 'vitest';

import { findSecrets, isForbiddenFile } from './secrets';

// Built from parts so this file never holds a whole fake secret itself.
const fakeGoogleKey = ['AI', 'za', 'B'.repeat(35)].join('');
const fakeTelegram = ['123456789', ':AA', 'x'.repeat(33)].join('');

function diff(file: string, ...added: string[]) {
  return ['COMMIT 0123456789abcdef', 'diff --git a/x b/x', `+++ b/${file}`, ...added.map((l) => `+${l}`)].join('\n');
}

describe('findSecrets', () => {
  it('finds keys and tokens in added lines, naming kind, file and commit — never the value', () => {
    const found = findSecrets(diff('src/config.ts', `const key = '${fakeGoogleKey}';`, `bot ${fakeTelegram}`));
    expect(found).toEqual([
      { kind: 'google-api-key', file: 'src/config.ts', commit: '01234567' },
      { kind: 'telegram-bot-token', file: 'src/config.ts', commit: '01234567' },
    ]);
    expect(JSON.stringify(found)).not.toContain(fakeGoogleKey);
  });

  it('ignores removed and context lines', () => {
    const log = ['COMMIT 0123456789abcdef', '+++ b/a.ts', `-${fakeGoogleKey}`, ` ${fakeGoogleKey}`].join('\n');
    expect(findSecrets(log)).toEqual([]);
  });

  it('finds a private key header and an assigned secret', () => {
    const kinds = findSecrets(
      diff('k.ts', ['-----BEGIN', 'PRIVATE KEY-----'].join(' '), `password: "${'a1'.repeat(16)}"`),
    ).map((f) => f.kind);
    expect(kinds).toEqual(['private-key', 'assigned-secret']);
  });

  it('lets a value that says it is made up through (test fixtures)', () => {
    expect(findSecrets(diff('convex/telegram.test.ts', `const SECRET = 'test-${'w'.repeat(24)}';`))).toEqual([]);
  });

  it('allows the VAL-03 format example anywhere and made-up numbers only in tests', () => {
    expect(findSecrets(diff('src/i18n/en.json', '"Enter a number like 01712345678."'))).toEqual([]);
    expect(findSecrets(diff('convex/rules/redaction.ts', '"01812345678 (Rahim)"'))).toEqual([]);
    expect(findSecrets(diff('convex/requests.test.ts', "phone: '01711000001'"))).toEqual([]);
    expect(findSecrets(diff('docs/notes.md', 'call +8801711000001')).map((f) => f.kind)).toEqual(['phone-number']);
  });
});

describe('isForbiddenFile', () => {
  it('flags env files, Firebase config and signing keys, but not .env.example', () => {
    expect(
      ['.env', '.env.local', 'android/app/google-services.json', 'release.keystore', 'a/key.pem'].map(isForbiddenFile),
    ).toEqual([true, true, true, true, true]);
    expect(['.env.example', 'src/env.ts', 'docs/keystore.md'].map(isForbiddenFile)).toEqual([false, false, false]);
  });
});
