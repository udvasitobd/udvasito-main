/**
 * `npx tsx scripts/audit-secrets.ts` — the secrets audit of roadmap P6 over the whole git history (CI runs it on
 * every push, with the full history checked out). Fails on a key, token, private key, forbidden file or a phone
 * number outside the tests. Prints the kind, file and commit only, never the value. A leaked key must be revoked
 * at its provider at once — removing it from history does not make it secret again.
 */
import { execFileSync } from 'node:child_process';

import { findSecrets, gitPath, isForbiddenFile } from './lib/secrets';

// Paths as they are, without octal escapes for Bangla or other non-ASCII names.
const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 });

const commits = Number(git('rev-list', '--all', '--count').trim());
// `--cc`: merge commits too — what was added while resolving a conflict is in no other commit.
const findings = findSecrets(git('log', '--all', '-p', '--cc', '--no-color', '--no-ext-diff', '--format=COMMIT %H'));
const files = git('log', '--all', '--name-only', '--cc', '--format=')
  .split('\n')
  .map((line) => gitPath(line, false));
const forbidden = [...new Set(files.filter(isForbiddenFile))];

for (const f of findings) console.error(`✗ ${f.kind} in ${f.file} (commit ${f.commit})`);
for (const file of forbidden) console.error(`✗ forbidden file in history: ${file}`);
if (findings.length > 0 || forbidden.length > 0) {
  console.error('Revoke the key at its provider first, then remove it from the repository.');
  process.exit(1);
}
console.log(`✓ Secrets audit passed: ${commits} commit(s), no keys, tokens, forbidden files or phone numbers.`);
