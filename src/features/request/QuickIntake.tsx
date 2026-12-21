/**
 * SCR-M02 Part A · "Tell us quickly (optional)": "Speak" (ADR-011) and "Write or paste" open one box (VAL-13), then
 * "Fill the form for me". Speaking puts the live transcript into the box after what it already held; the person can
 * edit it before filling. Where the device has no speech recogniser the Speak button is hidden with a note.
 * The AI notice shows only while the AI helper is on (`aiFeatures.intake`); when it is off the button still fills
 * the form from the rules parser, with no AI wording (Q-052). What the fill found is reported by the screen below
 * the button (`notice`). The text stays in the box whatever happens ("Your text is saved").
 *
 * `familyLabel` (SCR-V05, Q-080): only the box for the family's public post, under that label, always open, with
 * "Only use posts the family made public." under it — no voice. It is filled as a paste.
 */
import { checkIntakeText } from '@convex/rules/request';
import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Input, Text, useLanguage } from '@/components';
import { Mic, Pencil, Sparkles } from '@/components/icons';
import { joinTranscript } from '@/lib/speech';
import { useVoice } from '@/lib/useVoice';

export type IntakeSource = 'voice' | 'text' | 'paste';

/** One change that adds this many characters at once is a paste (the box cannot see the clipboard itself). */
const PASTE_CHARS = 15;

export function QuickIntake({
  aiOn,
  busy,
  notice,
  onFill,
  familyLabel,
}: {
  aiOn: boolean;
  busy: boolean;
  notice: ReactNode;
  onFill: (text: string, source: IntakeSource) => void;
  familyLabel?: string | undefined;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [source, setSource] = useState<IntakeSource>('text');
  const [error, setError] = useState<string | null>(null);
  // The box text when speaking started; what is said goes after it.
  const before = useRef('');
  const voice = useVoice(useLanguage(), (transcript) => {
    setText(joinTranscript(before.current, transcript));
    setSource('voice');
    setError(null);
  });
  const listening = voice.status === 'listening';

  const speak = () => {
    if (voice.status !== 'idle') {
      voice.stop();
      return;
    }
    before.current = text;
    setOpen(true);
    void voice.start();
  };

  const change = (value: string) => {
    if (value.trim() === '') setSource('text');
    else if (value.length - text.length >= PASTE_CHARS) setSource('paste');
    setText(value);
    setError(null);
  };

  const fill = () => {
    const checked = checkIntakeText(text);
    if (!checked.ok) {
      setError(checked.error.messageKey);
      return;
    }
    onFill(checked.value, familyLabel === undefined ? source : 'paste');
  };

  const box = (
    <View className="gap-s3">
      <Input
        label={familyLabel ?? t('request.writeLabel')}
        helper={t(familyLabel === undefined ? 'request.writePlaceholder' : 'volunteerPost.sourceNote')}
        value={text}
        onChangeText={change}
        multiline
        numberOfLines={familyLabel === undefined ? 4 : 6}
        textAlignVertical="top"
        autoCorrect={false}
        error={error ? t(error) : undefined}
      />
      {aiOn ? (
        <Text variant="small" tone="muted">
          {t('request.aiNotice')}
        </Text>
      ) : null}
      <Button
        label={t('request.fillForm')}
        icon={aiOn ? Sparkles : undefined}
        block
        loading={busy}
        disabled={busy}
        onPress={fill}
      />
      {notice}
    </View>
  );

  if (familyLabel !== undefined) return <View className="rounded-md border border-line bg-surface p-s4">{box}</View>;

  return (
    <View className="gap-s4 rounded-md border border-line bg-surface p-s4">
      <Text variant="title" accessibilityRole="header">
        {t('request.quick')}
      </Text>
      {voice.available ? (
        <View accessibilityLiveRegion="polite">
          <Button
            label={listening ? t('request.listening') : t('request.speak')}
            icon={Mic}
            variant={listening ? 'primary' : 'secondary'}
            block
            loading={voice.status === 'starting'}
            accessibilityState={{ busy: listening }}
            onPress={speak}
          />
        </View>
      ) : (
        <Text variant="small" tone="muted">
          {t('request.voiceUnavailable')}
        </Text>
      )}
      {voice.available && voice.trouble ? <Banner kind="warning" text={t('request.voiceUnavailable')} /> : null}
      <Button
        label={t('request.write')}
        icon={Pencil}
        variant="secondary"
        block
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
      />
      {open ? box : null}
    </View>
  );
}
