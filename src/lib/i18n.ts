/**
 * i18next set-up — specs §1.6. Flat keys (`common.back`, `validation.VAL-03.invalid`), so `keySeparator` is off.
 * Every user-facing string comes from src/i18n/en.json and bn.json, generated from docs/specs.md
 * (`npm run copy:extract`).
 *
 * Only the language in use is loaded: on the web each dictionary is its own chunk (specs §7.1 budget — a Bangla
 * reader never downloads the English one, and the other way round); on Android both are in the bundle and load at
 * once. The two dictionaries always have the same keys (scripts/lib/copy.test.ts), so no fallback is needed.
 * Copy few people need is in its own pairs of files, loaded with the screens that use it: the admin copy (`admin.*`
 * keys, Q-071) and the map copy (`map.*` and `trip.*` keys, Q-096).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { Platform } from 'react-native';

import { isLanguage, pickLanguage, type Language } from './language';

export type { Language } from './language';

const STORAGE_KEY = 'udvasito.language';

/** The app’s one i18next instance (react-i18next picks it up through `initReactI18next`). */
const i18n = createInstance();

function urlLanguage(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('lang');
}

function deviceLanguages(): string[] {
  try {
    return getLocales().map((l) => l.languageTag);
  } catch {
    return [];
  }
}

async function storedLanguage(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Web: the `lang` attribute follows the language (§1.7), so screen readers pronounce Bangla correctly. */
function applyDocumentLanguage(language: Language) {
  if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.lang = language;
}

type Dictionary = Record<string, string>;

const DICTIONARIES: Record<Language, () => Promise<Dictionary>> = {
  en: () => import('@/i18n/en.json').then((m) => m.default),
  bn: () => import('@/i18n/bn.json').then((m) => m.default),
};

/** The copy loaded later, by part (`COPY_PARTS` in scripts/lib/copy.ts decides which keys are in which). */
type LaterPart = 'admin' | 'map' | 'info';
const LATER: Record<LaterPart, Record<Language, () => Promise<Dictionary>>> = {
  admin: {
    en: () => import('@/i18n/en.admin.json').then((m) => m.default),
    bn: () => import('@/i18n/bn.admin.json').then((m) => m.default),
  },
  map: {
    en: () => import('@/i18n/en.map.json').then((m) => m.default),
    bn: () => import('@/i18n/bn.map.json').then((m) => m.default),
  },
  info: {
    en: () => import('@/i18n/en.info.json').then((m) => m.default),
    bn: () => import('@/i18n/bn.info.json').then((m) => m.default),
  },
};

/** Loads a dictionary, trying once more if the network dropped; `null` when it can't be fetched. */
async function fetchDictionary(
  language: Language,
  sources: Record<Language, () => Promise<Dictionary>> = DICTIONARIES,
): Promise<Dictionary | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await sources[language]();
    } catch {
      // A chunk that failed is fetched again on the next import().
    }
  }
  return null;
}

/** Makes sure the language's strings are loaded; false when they can't be fetched (the screen stays as it is). */
async function ensureLanguage(language: Language): Promise<boolean> {
  if (i18n.hasResourceBundle(language, 'translation')) return true;
  const dictionary = await fetchDictionary(language);
  if (!dictionary) return false;
  i18n.addResourceBundle(language, 'translation', dictionary);
  return true;
}

/** What is loaded (`part:language`); once a screen has asked for a part, a language switch loads it too. */
const laterLoaded = new Set<string>();
const laterWanted = new Set<LaterPart>();

async function ensureLaterCopy(part: LaterPart, language: Language): Promise<boolean> {
  if (laterLoaded.has(`${part}:${language}`)) return true;
  const dictionary = await fetchDictionary(language, LATER[part]);
  if (!dictionary) return false;
  i18n.addResourceBundle(language, 'translation', dictionary, true, false);
  laterLoaded.add(`${part}:${language}`);
  return true;
}

let ready: Promise<Language> | null = null;

/** Starts i18n once. Resolves with the chosen language; never rejects (falls back to the other language). */
export function initI18n(): Promise<Language> {
  ready ??= (async () => {
    const wanted = pickLanguage({
      urlLang: urlLanguage(),
      stored: await storedLanguage(),
      deviceLanguages: deviceLanguages(),
    });
    const other: Language = wanted === 'bn' ? 'en' : 'bn';
    let language = wanted;
    let dictionary = await fetchDictionary(wanted);
    if (!dictionary) {
      dictionary = await fetchDictionary(other);
      if (dictionary) language = other;
    }
    await i18n.use(initReactI18next).init({
      resources: dictionary ? { [language]: { translation: dictionary } } : {},
      lng: language,
      fallbackLng: false,
      supportedLngs: ['en', 'bn'],
      keySeparator: false,
      nsSeparator: false,
      interpolation: { escapeValue: false }, // React already escapes
      returnNull: false,
    });
    applyDocumentLanguage(language);
    return language;
  })();
  return ready;
}

export function currentLanguage(): Language {
  return isLanguage(i18n.language) ? i18n.language : 'en';
}

/** A screen that needs a later part of the copy loads it with its code (Q-071, Q-096). Rejects when it can't be
 * fetched (offline), so the screen's error boundary offers "Try again" instead of showing bare keys. */
export async function loadCopyPart(part: LaterPart): Promise<void> {
  laterWanted.add(part);
  await initI18n();
  if (!(await ensureLaterCopy(part, currentLanguage()))) throw new Error(`The ${part} copy could not be loaded.`);
}

/** The person picked a language: load its strings, switch and remember it on this device. Offline and not yet
 * loaded → nothing changes (the toggle stays on the current language). */
export async function setLanguage(language: Language): Promise<boolean> {
  if (!(await ensureLanguage(language))) return false;
  for (const part of laterWanted) if (!(await ensureLaterCopy(part, language))) return false;
  await i18n.changeLanguage(language);
  applyDocumentLanguage(language);
  try {
    await AsyncStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Storage can fail in private browsing; the switch still works for this visit.
  }
  return true;
}

type PickListener = (language: Language) => void;
const pickListeners = new Set<PickListener>();

/** Listen for a language the person chose (not the device default) — saved to the profile by `profiles.updateLanguage`. */
export function onLanguagePicked(listener: PickListener): () => void {
  pickListeners.add(listener);
  return () => {
    pickListeners.delete(listener);
  };
}

/** The language toggle: switch now and tell the listeners. False when the strings couldn't be loaded (offline). */
export async function chooseLanguage(language: Language): Promise<boolean> {
  if (!(await setLanguage(language))) return false;
  pickListeners.forEach((listener) => listener(language));
  return true;
}

export { i18n };
