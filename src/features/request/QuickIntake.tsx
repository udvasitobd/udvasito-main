/**
 * SCR-M02 Part A · "Tell us quickly (optional)": "Write or paste" opens a box (VAL-13) and "Fill the form for me".
 * The AI notice shows only while the AI helper is on (`aiFeatures.intake`); when it is off the button still fills
 * the form from the rules parser, with no AI wording (Q-052). What the fill found is reported by the screen below
 * the button (`notice`). The text stays in the box whatever happens ("Your text is saved").
 */
import { checkIntakeText } from '@convex/rules/request';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Input, Text } from '@/components';
import { Pencil, Sparkles } from '@/components/icons';

export type IntakeSource = 'voice' | 'text' | 'paste';

/** One change that adds this many characters at once is a paste (the box cannot see the clipboard itself). */
const PASTE_CHARS = 15;

export function QuickIntake({
  aiOn,
  busy,
  notice,
  onFill,
}: {
  aiOn: boolean;
  busy: boolean;
  notice: ReactNode;
  onFill: (text: string, source: IntakeSource) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [source, setSource] = useState<IntakeSource>('text');
  const [error, setError] = useState<string | null>(null);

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
    onFill(checked.value, source);
  };

  return (
    <View className="gap-s4 rounded-md border border-line bg-surface p-s4">
      <Text variant="title" accessibilityRole="header">
        {t('request.quick')}
      </Text>
      <Button
        label={t('request.write')}
        icon={Pencil}
        variant="secondary"
        block
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
      />
      {open ? (
        <View className="gap-s3">
          <Input
            label={t('request.writeLabel')}
            helper={t('request.writePlaceholder')}
            value={text}
            onChangeText={change}
            multiline
            numberOfLines={4}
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
      ) : null}
    </View>
  );
}
