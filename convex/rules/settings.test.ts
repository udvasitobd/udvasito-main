import { describe, expect, it } from 'vitest';

import {
  ALERT_CAP_RANGE,
  checkSetting,
  checkStored,
  crossCheck,
  defaultSettings,
  FEATURE_KEYS,
  isSettingKey,
  resolveSettings,
  settingLock,
  SETTING_DEFS,
  SETTING_KEYS,
  seedValues,
  type SettingKey,
} from './settings';

describe('a donor’s own limits (SCR-D05, Q-087)', () => {
  it('the alert cap range is S-20’s range', () => {
    expect(SETTING_DEFS.donorAlertCapPerDay.range).toEqual(ALERT_CAP_RANGE);
    expect(ALERT_CAP_RANGE).toEqual({ min: 1, max: 10 });
  });
});

describe('settingLock — what the admin screen may change (SCR-A10, Q-088)', () => {
  it('rule numbers, switches and groups of numbers: any admin', () => {
    const keys = ['waveSizes', 'waveIntervalMin', 'donorAlertCapPerDay', 'quietHours', 'features'] as const;
    for (const key of keys) {
      expect(settingLock(key, false), key).toBeNull();
      expect(settingLock(key, true), key).toBeNull();
    }
  });

  it('🩺 values: only a super-admin', () => {
    const medical = SETTING_KEYS.filter((key) => (SETTING_DEFS[key] as { medical?: boolean }).medical === true);
    expect(medical).toEqual([
      'maxDonorAge',
      'minWeightKg',
      'intervalWholeMaleDays',
      'intervalWholeOtherDays',
      'intervalPlateletDays',
      'intervalPlateletToWholeDays',
      'compatibleInFinalWave',
    ]);
    for (const key of medical) {
      expect(settingLock(key, false), key).toBe('medical');
      expect(settingLock(key, true), key).toBeNull();
    }
  });

  it('legal, release, phone, provider and place values: the developer’s tool only, even for a super-admin', () => {
    for (const key of [
      'minAge',
      'consentVersion',
      'minimumAppVersion',
      'latestAppVersion',
      'apkUrl',
      'apkSha256',
      'apkSizeMb',
      'apkDate',
      'fallbackContactPhone',
      'verification',
      'contactEmail',
      'medicalReviewer',
      'emailSignInEnabled',
      'moneyWords',
      'pilotDistrictIds',
      'ai.models',
      'ai.limits',
      'usage.limits',
    ] as const)
      expect(settingLock(key, true), key).toBe('cli');
  });

  it('the practice area has its own switch screen', () => {
    expect(settingLock('demoAreaEnabled', true)).toBe('practice');
  });
});

describe('settings definitions (specs §5.2)', () => {
  it('has every key of §5.2 (60 rows, grouped rows split → 75 keys)', () => {
    expect(SETTING_KEYS).toHaveLength(75);
    for (const key of [
      'minAge', 'maxDonorAge', 'minWeightKg', 'intervalWholeMaleDays', 'intervalWholeOtherDays',
      'intervalPlateletDays', 'intervalPlateletToWholeDays', 'waveSizes', 'waveIntervalMin', 'waveCount',
      'compatibleInFinalWave', 'extraConfirmedSlots', 'volunteerHotlineDelaySec', 'maxVolunteersShown',
      'stillComingAfterMin', 'stillComingBeforeNeededMin', 'stillComingAnswerMin', 'autoCloseAfterNeededHours',
      'contactVisibleAfterCloseDays', 'confirmPromptHours', 'confirmReminderHours', 'donorAlertCapPerDay',
      'quietHours', 'openRequestsUnverified', 'openRequestsVerified', 'requestsPerMonth',
      'volunteerRequestsPerMonth', 'revealsPerRequesterPerDay', 'revealFlagPerDay', 'signupsPerDevicePerHour',
      'slipDeleteMaxDaysAfterClose', 'deletionDays', 'availabilityNudgeDays', 'aiIntakeCallsPerRequest',
      'assistantQuestionsPerDay', 'usageWarnPct', 'usageCriticalPct', 'duplicateWindowHours', 'neighbourKm',
      'realtimeFallbackSec', 'reopenWindowHours', 'purgePersonalFieldsDays', 'aiLogRetentionDays', 'noShowPenalty',
      'tripMaxMinutes', 'tripUpdateSec', 'tripArriveMeters', 'mapCountMin', 'tripStartHideMeters',
      'moneyWords', 'requestFarmingFlag', 'volunteerDonorSearchesPerHour', 'askDonorPerRequest',
      'consentVersion', 'minimumAppVersion', 'latestAppVersion', 'apkUrl', 'apkSha256', 'apkSizeMb', 'apkDate',
      'fallbackContactPhone',
      'contactEmail', 'medicalReviewer', 'ai.features', 'ai.models', 'ai.limits', 'usage.limits', 'verification',
      'inPersonVerificationsPerDay', 'emailSignInEnabled', 'demoAreaEnabled', 'practiceAccountsMax', 'pilotDistrictIds',
      'features',
    ]) {
      expect(isSettingKey(key), key).toBe(true);
    }
  });

  it('every default passes its own range', () => {
    for (const key of SETTING_KEYS) {
      expect(checkSetting(key, SETTING_DEFS[key].default).ok, key).toBe(true);
    }
    expect(crossCheck(defaultSettings())).toEqual([]);
  });

  it('keeps the §5.2 defaults', () => {
    const s = defaultSettings();
    expect(s.minAge).toBe(18);
    expect(s.maxDonorAge).toBe(65);
    expect(s.minWeightKg).toBe(50);
    expect([s.intervalWholeMaleDays, s.intervalWholeOtherDays, s.intervalPlateletDays, s.intervalPlateletToWholeDays]).toEqual([
      90, 120, 14, 14,
    ]);
    expect(s.waveSizes).toEqual([10, 25, 50]);
    expect(s.waveIntervalMin).toEqual({ now: 5, today: 15, later: 30 });
    expect(s.waveCount).toBe(3);
    expect(s.volunteerHotlineDelaySec).toBe(30);
    expect(s.stillComingAfterMin).toEqual({ now: 10, other: 20 });
    expect(s.quietHours).toEqual({ start: '00:00', end: '07:00' });
    expect([s.openRequestsUnverified, s.openRequestsVerified, s.requestsPerMonth, s.volunteerRequestsPerMonth]).toEqual([
      1, 2, 5, 20,
    ]);
    expect(s.noShowPenalty).toEqual({ count: 2, days: 90 });
    expect(s.consentVersion).toBe('2026-11-28-pilot');
    expect(s['ai.limits']).toEqual({ liteDaily: 500, liteRpm: 15, flashDaily: 20 });
    expect(s.verification).toMatchObject({ telegram: true, whatsapp: false, inPerson: true });
    expect(s.inPersonVerificationsPerDay).toBe(60);
    expect(s.emailSignInEnabled).toBe(false);
    expect(Object.keys(s.features).sort()).toEqual([...FEATURE_KEYS].sort());
    expect(Object.values(s.features).every((on) => on === false)).toBe(true);
    // The assistant's AI waits for the privacy notice that names it (Q-101).
    expect(s['ai.features']).toEqual({ intake: true, duplicate: true, assistant: false, appeal: true, summary: true });
  });

  it('a switch missing from a stored row is off and leaves the others as they are (Q-096)', () => {
    const { mapView: _map, liveTrip: _trip, ...before } = { ...defaultSettings().features, slips: true };
    expect(checkStored('features', before)).toEqual({
      ok: true,
      value: { ...defaultSettings().features, slips: true },
    });
    const { settings, invalid } = resolveSettings([{ key: 'features', value: before }]);
    expect(invalid).toEqual([]);
    expect(settings.features).toMatchObject({ slips: true, mapView: false, liveTrip: false });
    expect(checkStored('features', { ...before, slips: 'yes' }).ok).toBe(false);
    expect(checkStored('features', { ...before, unknownSwitch: true }).ok).toBe(false);
    expect(checkStored('features', null).ok).toBe(false);
    expect(checkStored('features', [true]).ok).toBe(false);
    expect(checkSetting('features', before).ok).toBe(false); // a new value names every switch
  });

  it('never invents a phone number: the helpline starts empty', () => {
    expect(defaultSettings().fallbackContactPhone).toBe('');
  });

  it.each<[SettingKey, unknown]>([
    ['minAge', 17],
    ['minAge', 19],
    ['maxDonorAge', 59],
    ['maxDonorAge', 71],
    ['minWeightKg', 44],
    ['intervalWholeMaleDays', 55],
    ['intervalPlateletDays', 31],
    ['waveSizes', [0, 25]],
    ['waveSizes', [201]],
    ['waveSizes', []],
    ['waveIntervalMin', { now: 0, today: 15, later: 30 }],
    ['waveIntervalMin', { now: 5, today: 15 }],
    ['waveCount', 6],
    ['waveCount', 2.5],
    ['quietHours', { start: '24:00', end: '07:00' }],
    ['usageWarnPct', 100],
    ['noShowPenalty', { count: 2, days: 20 }],
    ['minimumAppVersion', 'v1'],
    ['apkUrl', 'http://example.com/app.apk'],
    ['apkSha256', 'xyz'],
    ['apkSizeMb', -1],
    ['apkSizeMb', 250],
    ['apkDate', '2026-13-01'],
    ['apkDate', '1 Dec 2026'],
    ['fallbackContactPhone', '01712345678'],
    ['contactEmail', 'not-an-email'],
    ['features', { pinMap: true }],
    ['compatibleInFinalWave', 'yes'],
  ])('rejects %s = %j', (key, value) => {
    expect(checkSetting(key, value).ok).toBe(false);
  });

  it('reports the range for VAL-19', () => {
    expect(checkSetting('maxDonorAge', 80)).toEqual({ ok: false, range: { min: 60, max: 70 } });
  });

  it('accepts a stored phone in the VAL-03 form', () => {
    expect(checkSetting('fallbackContactPhone', '+8801812345678').ok).toBe(true);
  });

  it('flags waveSizes shorter than waveCount', () => {
    const s = defaultSettings();
    s.waveCount = 4;
    expect(crossCheck(s)).toEqual(['waveSizes']);
  });

  it('flags a usage warning level at or above the critical level (S-30)', () => {
    const s = defaultSettings();
    s.usageWarnPct = 90;
    expect(crossCheck(s)).toEqual(['usageCriticalPct']);
  });
});

describe('resolveSettings', () => {
  it('uses stored values and falls back to defaults for missing or invalid rows', () => {
    const { settings, missing, invalid } = resolveSettings([
      { key: 'waveCount', value: 2 },
      { key: 'maxDonorAge', value: 99 },
      { key: 'unknownKey', value: 1 },
    ]);
    expect(settings.waveCount).toBe(2);
    expect(settings.maxDonorAge).toBe(65);
    expect(invalid).toEqual(['maxDonorAge']);
    expect(missing).toHaveLength(73);
  });

  it('returns copies that callers can mutate safely', () => {
    const a = resolveSettings([]).settings;
    a.waveSizes.push(99);
    expect(resolveSettings([]).settings.waveSizes).toEqual([10, 25, 50]);
  });
});

describe('seedValues', () => {
  it('practice area on in staging, off in production; pilot app versions 0.1.0', () => {
    expect(seedValues('staging').demoAreaEnabled).toBe(true);
    expect(seedValues('production').demoAreaEnabled).toBe(false);
    expect(seedValues('production').minimumAppVersion).toBe('0.1.0');
    expect(seedValues('production').latestAppVersion).toBe('0.1.0');
  });

  it('takes the bot username and pilot district', () => {
    const s = seedValues('staging', { telegramBot: 'udvasito_staging_bot', pilotDistrictIds: ['abc'] });
    expect(s.verification.telegramBot).toBe('udvasito_staging_bot');
    expect(s.pilotDistrictIds).toEqual(['abc']);
  });

  it('every seeded value is in range', () => {
    for (const env of ['staging', 'production'] as const) {
      const s = seedValues(env);
      for (const key of SETTING_KEYS) expect(checkSetting(key, s[key]).ok, `${env}:${key}`).toBe(true);
    }
  });
});
