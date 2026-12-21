/** ADR-011 voice input: language, error meaning, the box text while speaking, on-device choice. */
import { describe, expect, it } from 'vitest';

import { joinTranscript, onDeviceFor, speechLang, voiceTrouble } from './speech';

describe('speech', () => {
  it('speaks Bangla in the Bangla app, English otherwise', () => {
    expect(speechLang('bn')).toBe('bn-BD');
    expect(speechLang('en')).toBe('en-US');
  });

  it('an error is silent, a retry, or voice off on this device', () => {
    expect(['aborted', 'no-speech', 'speech-timeout', 'interrupted'].map((c) => voiceTrouble(c as never))).toEqual([
      'none',
      'none',
      'none',
      'none',
    ]);
    expect(
      ['not-allowed', 'network', 'busy', 'audio-capture', 'client', 'unknown'].map((c) => voiceTrouble(c as never)),
    ).toEqual(['retry', 'retry', 'retry', 'retry', 'retry', 'retry']);
    expect(voiceTrouble('service-not-allowed')).toBe('off');
    expect(voiceTrouble('language-not-supported')).toBe('off');
  });

  it('what was said follows what the box held before', () => {
    expect(joinTranscript('', ' দুই ব্যাগ বি পজিটিভ ')).toBe('দুই ব্যাগ বি পজিটিভ');
    expect(joinTranscript('CMCH e  ', '2 bag B+')).toBe('CMCH e 2 bag B+');
    expect(joinTranscript('kept', '   ')).toBe('kept');
  });

  it('on-device only when the language is installed', () => {
    expect(onDeviceFor('bn-BD', ['en-US', 'bn_BD'])).toBe(true);
    expect(onDeviceFor('bn-BD', ['bn'])).toBe(true);
    expect(onDeviceFor('bn-BD', ['bn-IN', 'en-US'])).toBe(false);
    expect(onDeviceFor('en-US', [])).toBe(false);
  });
});
