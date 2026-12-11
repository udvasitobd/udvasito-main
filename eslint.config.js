// ESLint flat config: Expo's rules + the i18n rule (CLAUDE.md rule 13 — no string literals in UI code).
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const i18next = require('eslint-plugin-i18next');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      'dist/*',
      'public/*',
      '.expo/*',
      'node_modules/*',
      'convex/_generated/*',
      'src/content/generated/*',
      'coverage/*',
      '.wrangler/*',
      'playwright-report/*',
      'test-results/*',
    ],
  },
  {
    // Every user-facing string comes from src/i18n via t('key').
    files: ['app/**/*.{ts,tsx}', 'src/**/*.tsx'],
    plugins: { i18next },
    rules: {
      'i18next/no-literal-string': [
        'error',
        {
          mode: 'jsx-only',
          'jsx-attributes': {
            include: ['^(title|label|placeholder|accessibilityLabel|accessibilityHint|aria-label|alt|text)$'],
          },
        },
      ],
    },
  },
  {
    // React Native Web leaves the Enter key of a "link" to the browser, so a link that isn't a real `<a>` does nothing
    // on a keyboard (WCAG 2.1.1, Q-005).
    files: ['app/**/*.tsx', 'src/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXAttribute[name.name=/^(role|accessibilityRole)$/] Literal[value="link"]',
          message: "Use TextLink or expo-router's Link for an address, or role \"button\" for an action.",
        },
      ],
    },
  },
  {
    // Metro does not tree-shake: the lucide barrel ships all ~1,600 icons (icons come from src/components/icons.ts), and
    // the date-fns index ships all ~300 functions (import each from its own path, e.g. 'date-fns/format').
    files: ['app/**/*.{ts,tsx}', 'src/**/*.{ts,tsx}'],
    ignores: ['src/components/icons.ts', 'src/components/lazyIcons.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'lucide-react-native', message: "Import icons from '@/components/icons' (one module per icon)." },
            { name: 'date-fns', message: "Import each function from its own path, e.g. 'date-fns/format'." },
          ],
          patterns: [{ group: ['lucide-react-native/icons'], message: "Import icons from '@/components/icons'." }],
        },
      ],
    },
  },
  {
    // CLAUDE.md rule 11: every public Convex function starts with an auth wrapper from convex/_lib/auth.ts, so only that
    // file may import the bare builders (convex/access.test.ts checks every public function).
    files: ['convex/**/*.ts'],
    ignores: ['convex/_lib/auth.ts', 'convex/rules/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'convex/server',
              importNames: ['queryGeneric', 'mutationGeneric', 'actionGeneric'],
              message: 'Use an auth wrapper from convex/_lib/auth.ts (CLAUDE.md rule 11).',
            },
          ],
          patterns: [
            {
              regex: '(^|/)_generated/server$',
              importNames: ['query', 'mutation', 'action'],
              message: 'Use an auth wrapper from convex/_lib/auth.ts, or an internal function (CLAUDE.md rule 11).',
            },
          ],
        },
      ],
    },
  },
  {
    // The app bundles convex/rules/* (shared checks). zod would add ~100 KB gzip to the web shell (specs §7.1), so only
    // the server-only settings schema may use it.
    files: ['convex/rules/**/*.ts'],
    ignores: ['convex/rules/settings.ts', 'convex/rules/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [{ name: 'zod', message: 'convex/rules is bundled into the app: write the check in plain TypeScript.' }] },
      ],
    },
  },
  {
    files: ['**/*.test.ts', '**/*.test.tsx', 'scripts/**/*.ts', 'e2e/**/*.ts'],
    rules: { 'i18next/no-literal-string': 'off' },
  },
]);
