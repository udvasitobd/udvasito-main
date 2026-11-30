/**
 * `npx tsx scripts/audit-secrets.ts` — the secrets audit of roadmap P6 over the whole git history (CI runs it on
 * every push, with the full history checked out). Fails on a key, token, private key, forbidden file or a phone
 * number outside the tests. Prints the kind, file and commit only, never the value. A leaked key must be revoked
 * at its provider at once — removing it from history does not make it secret again.
 */
import { execFileSync } from 'node:child_process';

import { findSecrets, isForbiddenFile } from './lib/secrets';

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 });

const commits = Number(git('rev-list', '--all', '--count').trim());
const findings = findSecrets(git('log', '--all', '-p', '--no-color', '--no-ext-diff', '--format=COMMIT %H'));
const forbidden = [...new Set(git('log', '--all', '--name-only', '--format=').split('\n').filter(isForbiddenFile))];

for (const f of findings) console.error(`✗ ${f.kind} in ${f.file} (commit ${f.commit})`);
for (const file of forbidden) console.error(`✗ forbidden file in history: ${file}`);
if (findings.length > 0 || forbidden.length > 0) {
  console.error('Revoke the key at its provider first, then remove it from the repository.');
  process.exit(1);
}
console.log(`✓ Secrets audit passed: ${commits} commit(s), no keys, tokens, forbidden files or phone numbers.`);
