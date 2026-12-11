/**
 * Runtime-version fingerprint (app.config.ts `runtimeVersion: { policy: 'fingerprint' }`).
 *
 * `google-services.json` is an EAS file secret (GOOGLE_SERVICES_JSON, roadmap RB-6): it exists only on the EAS build
 * machine, so counting it made the local and EAS fingerprints differ and EAS build #1 stopped at "Configure
 * expo-updates" (2026-11-28). It is skipped here. Consequence: changing the Firebase file does not change the runtime
 * version — any Firebase change needs a new native build anyway, and JS updates never depend on it.
 *
 * package.json "scripts" are skipped too (since the map build, 2026-12-12): they never reach the phone, but counting
 * them meant a new npm script cut every installed app off from updates.
 */
const { SourceSkips } = require('@expo/fingerprint');

/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  ignorePaths: ['../eas-environment-secrets/**'],
  sourceSkips: SourceSkips.PackageJsonScriptsAll,
};
