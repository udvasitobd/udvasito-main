/**
 * Voice input for SCR-M02 "Speak" (ADR-011) over `expo-speech-recognition`: Android's speech recogniser in the app,
 * the Web Speech API in the browser. The live transcript goes to `onText` (interim results) — never any audio. Where
 * the language is installed for on-device recognition, that is used.
 *
 * `available` is false where the device or browser has no recogniser (Firefox, phones without Google's speech
 * services) or cannot do this language — the screen then hides the button and explains (`request.voiceUnavailable`).
 * `trouble` is true after a failed attempt (microphone refused, no network): the button stays, with the same note.
 */
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import type { Language } from './language';
import { onDeviceFor, speechLang, voiceTrouble, type SpeechLang } from './speech';
import { within } from './within';

export type VoiceStatus = 'idle' | 'starting' | 'listening';

/** How long to wait for the installed-languages list before using the normal (network) recogniser. */
const LOCALES_WAIT_MS = 1500;

function recogniserPresent(): boolean {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

async function onDeviceReady(lang: SpeechLang): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (!ExpoSpeechRecognitionModule.supportsOnDeviceRecognition()) return false;
    const locales = await within(ExpoSpeechRecognitionModule.getSupportedLocales({}), LOCALES_WAIT_MS);
    return locales ? onDeviceFor(lang, locales.installedLocales) : false;
  } catch {
    return false;
  }
}

export function useVoice(language: Language, onText: (transcript: string) => void) {
  const [available, setAvailable] = useState(recogniserPresent);
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [trouble, setTrouble] = useState(false);
  // Whether this screen started the recogniser (so leaving the screen stops it).
  const session = useRef({ active: false });

  const finish = () => {
    session.current.active = false;
    setStatus('idle');
  };

  useSpeechRecognitionEvent('start', () => setStatus('listening'));
  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results[0]?.transcript;
    if (session.current.active && transcript) onText(transcript);
  });
  useSpeechRecognitionEvent('end', finish);
  useSpeechRecognitionEvent('error', (event) => {
    const kind = voiceTrouble(event.error);
    if (kind === 'off') setAvailable(false);
    if (kind !== 'none') setTrouble(true);
    finish();
  });

  useEffect(() => {
    const current = session.current;
    return () => {
      if (!current.active) return;
      current.active = false;
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // Already stopped.
      }
    };
  }, []);

  const start = async () => {
    if (session.current.active) return;
    session.current.active = true;
    setTrouble(false);
    setStatus('starting');
    try {
      // The browser asks for the microphone itself when recognition starts.
      if (Platform.OS !== 'web') {
        const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (!permission.granted) {
          setTrouble(true);
          finish();
          return;
        }
      }
      const lang = speechLang(language);
      ExpoSpeechRecognitionModule.start({
        lang,
        interimResults: true,
        continuous: false,
        requiresOnDeviceRecognition: await onDeviceReady(lang),
        addsPunctuation: false,
      });
    } catch {
      setTrouble(true);
      finish();
    }
  };

  const stop = () => {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      finish();
    }
  };

  return { available, status, trouble, start, stop };
}
