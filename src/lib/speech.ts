/**
 * Voice input (ADR-011, SCR-M02 "Speak") — the pure parts. The phone's or browser's own speech service turns speech
 * into text (on many phones and in Chrome that is Google's); UDVASITO never receives the audio. Only the text the
 * person sees, and can edit, goes on. Languages bn-BD and en-US. The hook that drives the recogniser is `useVoice`.
 */
import type { ExpoSpeechRecognitionErrorCode } from 'expo-speech-recognition';

import type { Language } from './language';

export type SpeechLang = 'bn-BD' | 'en-US';

/** The recognition language for the app language. */
export const speechLang = (language: Language): SpeechLang => (language === 'bn' ? 'bn-BD' : 'en-US');

/**
 * What a recognition error means for the person: `none` — stopped or nothing heard, say nothing; `retry` — this time
 * it failed (no microphone permission, no network, busy), so explain but keep the button; `off` — this device or
 * browser cannot recognise the language at all, so hide the button and explain.
 */
export type VoiceTrouble = 'none' | 'retry' | 'off';

export function voiceTrouble(code: ExpoSpeechRecognitionErrorCode): VoiceTrouble {
  switch (code) {
    case 'aborted':
    case 'no-speech':
    case 'speech-timeout':
    case 'interrupted':
      return 'none';
    case 'service-not-allowed':
    case 'language-not-supported':
      return 'off';
    default:
      return 'retry';
  }
}

/** The box text while speaking: what was there before, then what was said. */
export function joinTranscript(before: string, transcript: string): string {
  const said = transcript.trim();
  if (said === '') return before;
  const base = before.trimEnd();
  return base === '' ? said : `${base} ${said}`;
}

/** On-device recognition only when this language is installed for it (`installedLocales`, Android 13+). */
export function onDeviceFor(lang: SpeechLang, installed: readonly string[]): boolean {
  const norm = (locale: string) => locale.replace('_', '-').toLowerCase();
  const want = norm(lang);
  const base = want.split('-')[0];
  return installed.some((locale) => norm(locale) === want || norm(locale) === base);
}
