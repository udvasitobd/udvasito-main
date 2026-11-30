/**
 * Secrets audit (roadmap P6 "secrets audit of git history"; CLAUDE.md rule 18 — the repository is public). Finds
 * keys, tokens and private keys in the added lines of `git log -p`, files that must never be committed, and phone
 * numbers outside the tests (rule 3; PRD §3.3). A finding names the kind, the file and the commit — never the value,
 * so the report itself is safe to print in a public CI log.
 */

export type SecretFinding = { kind: string; file: string; commit: string };

const SECRET_PATTERNS: readonly { kind: string; pattern: RegExp }[] = [
  { kind: 'google-api-key', pattern: /AIza[0-9A-Za-z_-]{35}/ },
  { kind: 'github-token', pattern: /\bgh[pousr]_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{40,}/ },
  { kind: 'private-key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { kind: 'convex-deploy-key', pattern: /\b(?:prod|dev|preview|project):[a-z]+-[a-z]+-\d+\|[A-Za-z0-9=_-]{20,}/ },
  { kind: 'telegram-bot-token', pattern: /\b\d{8,10}:AA[A-Za-z0-9_-]{33}\b/ },
  { kind: 'sentry-token', pattern: /\bsntry[su]_[A-Za-z0-9=_-]{20,}/ },
  { kind: 'expo-token', pattern: /\bexpo_[A-Za-z0-9_-]{30,}/ },
  { kind: 'cloudinary-url', pattern: /cloudinary:\/\/\d+:[A-Za-z0-9_-]+@/ },
  { kind: 'jwt', pattern: /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/ },
];

/** `password: "…"`, `SECRET = '…'`: a long literal given to a secret-sounding name, unless it says it is made up. */
const ASSIGNED_SECRET = /(?:secret|api[_-]?key|token|password|pin)\s*[:=]\s*["']([A-Za-z0-9_\-+/=:]{24,})["']/gi;
const MADE_UP = /test|fake|example|dummy|placeholder/i;

/** Bangladeshi mobile numbers, national or with +880 (VAL-03) — standing alone, not inside a hash or an ID. */
const PHONE = /(?<![0-9A-Za-z])(?:\+?880|0)1[3-9]\d{8}(?![0-9A-Za-z])/g;

/** The format example used in copy and docs (VAL-03: 01712345678), for any operator prefix. */
function isExampleNumber(raw: string): boolean {
  return /^01[3-9]12345678$/.test(`0${raw.replace(/\D/g, '').slice(-10)}`);
}

/** Test files hold made-up numbers on purpose; everything else may only show the format example. */
function isTestFile(file: string): boolean {
  return /\.test\.tsx?$/.test(file) || /(^|\/)test\.setup\.ts$/.test(file) || file.startsWith('e2e/');
}

/** Files that must never be in the repository (CLAUDE.md rule 18). `.env.example` (names only) is allowed. */
export function isForbiddenFile(file: string): boolean {
  return /(^|\/)(\.env(\.local|\.production|\.development)?|google-services\.json|[^/]+\.(keystore|jks|p12|pem))$/.test(
    file,
  );
}

/**
 * A path as git prints it in a diff header or a `--name-only` list: without the `b/` prefix, the tab git adds after a
 * name with a space, and the quotes (with their escapes) around a name with a quote or a control character.
 */
export function gitPath(raw: string, prefixed: boolean): string {
  let path = raw.replace(/\t$/, '');
  if (path.length > 1 && path.startsWith('"') && path.endsWith('"')) {
    path = path.slice(1, -1).replace(/\\(["\\])/g, '$1');
  }
  return prefixed && path.startsWith('b/') ? path.slice(2) : path;
}

/**
 * Scans `git log -p --cc --format=COMMIT %H` output; only added lines count. With `--cc`, a merge commit shows the
 * lines that are in neither parent (`++…`), so a key typed while resolving a conflict is found too.
 */
export function findSecrets(log: string): SecretFinding[] {
  const found = new Map<string, SecretFinding>();
  let commit = '';
  let file = '';
  let previous = '';
  const add = (kind: string) => {
    const key = `${kind}\u0000${file}\u0000${commit}`;
    if (!found.has(key)) found.set(key, { kind, file, commit });
  };
  for (const line of log.split('\n')) {
    const afterOldName = previous.startsWith('--- ');
    previous = line;
    if (line.startsWith('COMMIT ')) {
      commit = line.slice(7, 15);
      continue;
    }
    // A file header comes right after its `--- ` line; an added line that begins with "++ " is content.
    if (afterOldName && line.startsWith('+++ ')) {
      file = gitPath(line.slice(4), true);
      continue;
    }
    if (!line.startsWith('+')) continue;
    const added = line.slice(1);
    for (const { kind, pattern } of SECRET_PATTERNS) if (pattern.test(added)) add(kind);
    if ([...added.matchAll(ASSIGNED_SECRET)].some((m) => !MADE_UP.test(m[1] ?? ''))) add('assigned-secret');
    if (!isTestFile(file) && [...added.matchAll(PHONE)].some((m) => !isExampleNumber(m[0]))) add('phone-number');
  }
  return [...found.values()];
}
