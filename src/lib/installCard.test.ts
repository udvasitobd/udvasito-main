import { describe, expect, it } from 'vitest';

import { installKind } from './installCard';

const none = { installed: false, ios: false, android: false, apk: false, offer: false };

describe('installKind (Q-094)', () => {
  it('nothing in the installed app, whatever else is true', () => {
    expect(installKind({ installed: true, ios: true, android: true, apk: true, offer: true })).toBeNull();
  });

  it('iPhone first, then the Android app when its link is set, then the browser’s own install', () => {
    expect(installKind({ ...none, ios: true, offer: true })).toBe('ios');
    expect(installKind({ ...none, android: true, apk: true, offer: true })).toBe('apk');
    expect(installKind({ ...none, android: true, offer: true })).toBe('browser');
    expect(installKind({ ...none, offer: true })).toBe('browser');
  });

  it('nothing to offer: an Android browser without the APK link and no browser install, or a plain computer', () => {
    expect(installKind({ ...none, android: true })).toBeNull();
    expect(installKind(none)).toBeNull();
  });
});
