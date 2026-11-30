/**
 * SCR-C01 · Report & block (sheet), CMP-ReportSheet (specs §1.3, §4; VAL-17; story D08; Q-035): a reason (required),
 * what happened (optional, ≤ 500), "Block this person" (starts on for money and harassment until the person changes
 * it), Send. On success: `report.thanks`. The automatic freezes happen on the server (`reports.create`).
 * The same form is a page for "Report a problem" on a shared link (`/report/<slug>`, `reports.createForLink`, Q-077).
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { blockByDefault } from '@convex/rules/reports';
import { checkReportDetails, REPORT_DETAILS_MAX, type ReportReason } from '@convex/rules/validation';
import { useMutation } from 'convex/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Banner, Button, ChoiceGroup, Input, Sheet, SwitchRow, useLanguage, useToast } from '@/components';
import { errorMessage, errorText } from '@/lib/errors';

export type ReportInput = { reason: ReportReason; details?: string; block: boolean };

/** The report's fields and its Send, for a sheet or a page; `submit` files it, `onDone` follows the thanks. */
export function useReportForm(submit: (input: ReportInput) => Promise<unknown>, onDone: () => void) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [block, setBlock] = useState<boolean | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const blocking = block ?? (reason !== null && blockByDefault(reason));
  const checked = checkReportDetails(details);

  const send = async () => {
    setTried(true);
    if (reason === null || !checked.ok) return;
    setBusy(true);
    setFailure(null);
    try {
      await submit({ reason, ...(checked.value !== undefined ? { details: checked.value } : {}), block: blocking });
      toast.show(t('report.thanks'));
      onDone();
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  const fields = (
    <View className="gap-s4">
      <ChoiceGroup<ReportReason>
        label={t('report.title')}
        labelHidden
        layout="column"
        value={reason}
        options={[
          { value: 'fake', label: t('report.fake') },
          { value: 'money', label: t('report.money') },
          { value: 'harassment', label: t('report.harassment') },
          { value: 'other', label: t('report.other') },
        ]}
        onChange={setReason}
        {...(tried && reason === null ? { error: t('validation.VAL-17.reason') } : {})}
      />
      <Input
        label={t('report.details')}
        value={details}
        onChangeText={setDetails}
        maxLength={REPORT_DETAILS_MAX}
        counter
        multiline
        {...(checked.ok ? {} : { error: t('validation.VAL-17.long') })}
      />
      <SwitchRow label={t('report.block')} value={blocking} onChange={setBlock} />
      {failure ? <Banner kind="error" text={failure} /> : null}
    </View>
  );
  return { fields, send: () => void send(), busy };
}

export function ReportSheet({
  open,
  onClose,
  subjectId,
  requestId,
}: {
  open: boolean;
  onClose: () => void;
  /** Who the report is about. */
  subjectId: Id<'profiles'>;
  requestId: Id<'requests'>;
}) {
  const { t } = useTranslation();
  const create = useMutation(api.reports.create);
  const form = useReportForm((input) => create({ subjectId, requestId, ...input }), onClose);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('report.title')}
      footer={
        <View className="gap-s2">
          <Button label={t('report.send')} block loading={form.busy} onPress={form.send} />
          <Button label={t('common.cancel')} variant="ghost" block onPress={onClose} />
        </View>
      }
    >
      {form.fields}
    </Sheet>
  );
}
