/**
 * SCR-A12's editor (Q-090): add a question or change one, approve it (super-admin, VAL-24), move it back to Drafts or
 * delete a draft. VAL-36 / VAL-37 are checked here (`checkFaqFields`, the server's own rules) and again on the server.
 * Approving acts on the saved entry, so it is offered only with no unsaved change. Deleting asks first, inside the
 * sheet. Mount it only while open, so it starts from the entry.
 */
import { api } from '@convex/_generated/api';
import { checkFaqFields, FAQ_ANSWER_MAX, FAQ_QUESTION_MAX, type FaqInput } from '@convex/rules/faq';
import { useMutation } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Input, Sheet, Text, useLanguage, useToast } from '@/components';
import { errorMessage, errorText } from '@/lib/errors';

type Listed = NonNullable<FunctionReturnType<typeof api.admin.faq.list>>;
export type FaqEntry = Listed['entries'][number];

type Field = keyof FaqInput;
const FIELDS: readonly string[] = ['questionEn', 'questionBn', 'answerEn', 'answerBn', 'tags'];

type Props = {
  onClose: () => void;
  /** Whether the reader is a super-admin (the server checks it again). */
  canApprove: boolean;
  /** The entry being changed; without it the sheet adds one. */
  entry?: FaqEntry;
};

const draftOf = (entry?: FaqEntry): FaqInput => ({
  questionEn: entry?.questionEn ?? '',
  questionBn: entry?.questionBn ?? '',
  answerEn: entry?.answerEn ?? '',
  answerBn: entry?.answerBn ?? '',
  tags: entry?.tags.join(', ') ?? '',
});

export function FaqSheet({ onClose, canApprove, entry }: Props) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const save = useMutation(api.admin.faq.save);
  const setApproved = useMutation(api.admin.faq.setApproved);
  const remove = useMutation(api.admin.faq.remove);
  const [draft, setDraft] = useState<FaqInput>(() => draftOf(entry));
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const saved = draftOf(entry);
  const dirty = (Object.keys(draft) as Field[]).some((field) => draft[field] !== saved[field]);
  const set = (field: Field) => (value: string) => setDraft((current) => ({ ...current, [field]: value }));

  /** Runs a server call; a field error goes on its field, anything else in the banner. */
  const run = async (action: () => Promise<unknown>, done: string) => {
    setFailure(null);
    setBusy(true);
    try {
      await action();
      toast.show(done);
      onClose();
    } catch (error) {
      const text = errorText(errorMessage(error), t, language);
      const field = (error as { data?: { field?: string } }).data?.field;
      if (field && FIELDS.includes(field)) setErrors({ [field]: text });
      else setFailure(text);
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    const checked = checkFaqFields(draft);
    const found: Partial<Record<Field, string>> = {};
    if (!checked.ok) for (const error of checked.errors) found[error.field as Field] ??= t(error.messageKey);
    setErrors(found);
    if (!checked.ok) return;
    void run(() => save({ ...(entry ? { faqId: entry._id } : {}), ...draft }), t('admin.faq.saved'));
  };

  if (entry && deleting) {
    return (
      <Sheet
        open
        onClose={onClose}
        title={t('admin.faq.delete')}
        footer={
          <>
            <Button
              block
              variant="danger"
              label={t('admin.faq.delete')}
              loading={busy}
              onPress={() => void run(() => remove({ faqId: entry._id }), t('admin.faq.deleted'))}
            />
            <Button block variant="secondary" label={t('common.cancel')} onPress={() => setDeleting(false)} />
          </>
        }
      >
        <Text>{t('admin.faq.deleteConfirm')}</Text>
        {failure ? <Banner kind="error" text={failure} /> : null}
      </Sheet>
    );
  }

  const approved = entry?.status === 'approved';
  let approval = null;
  if (entry && !approved) {
    if (!canApprove) approval = <Text tone="muted">{t('admin.faq.superadminOnly')}</Text>;
    else if (!entry.ready) approval = <Text tone="muted">{t('validation.VAL-24.invalid')}</Text>;
    else if (!dirty) {
      approval = (
        <View className="gap-s2">
          <Text tone="muted">{t('admin.faq.approveNote')}</Text>
          <Button
            label={t('admin.faq.approve')}
            variant="secondary"
            loading={busy}
            onPress={() =>
              void run(() => setApproved({ faqId: entry._id, approved: true }), t('admin.faq.approvedToast'))
            }
          />
        </View>
      );
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={entry ? t('common.edit') : t('admin.faq.add')}
      footer={<Button label={t('common.save')} block loading={busy} onPress={submit} />}
    >
      <View className="gap-s4">
        {approved ? <Banner kind="info" text={t('admin.faq.editApprovedNote')} /> : null}
        <Input
          label={t('admin.faq.questionEn')}
          value={draft.questionEn}
          onChangeText={set('questionEn')}
          error={errors.questionEn}
          maxLength={FAQ_QUESTION_MAX}
          multiline
        />
        <Input
          label={t('admin.faq.questionBn')}
          value={draft.questionBn}
          onChangeText={set('questionBn')}
          error={errors.questionBn}
          maxLength={FAQ_QUESTION_MAX}
          multiline
        />
        <Input
          label={t('admin.faq.answerEn')}
          value={draft.answerEn}
          onChangeText={set('answerEn')}
          error={errors.answerEn}
          maxLength={FAQ_ANSWER_MAX}
          counter
          multiline
        />
        <Input
          label={t('admin.faq.answerBn')}
          value={draft.answerBn}
          onChangeText={set('answerBn')}
          error={errors.answerBn}
          maxLength={FAQ_ANSWER_MAX}
          counter
          multiline
        />
        <Input
          label={t('admin.faq.tags')}
          value={draft.tags}
          onChangeText={set('tags')}
          helper={t('admin.faq.tagsHelper')}
          error={errors.tags}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {failure ? <Banner kind="error" text={failure} /> : null}
        {approval}
        {approved && canApprove ? (
          <Button
            label={t('admin.faq.unapprove')}
            variant="secondary"
            loading={busy}
            onPress={() =>
              void run(() => setApproved({ faqId: entry._id, approved: false }), t('admin.faq.unapprovedToast'))
            }
          />
        ) : null}
        {entry && !approved ? (
          <Button label={t('admin.faq.delete')} variant="danger" onPress={() => setDeleting(true)} />
        ) : null}
      </View>
    </Sheet>
  );
}
