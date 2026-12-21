/**
 * SCR-A12 · FAQ · `/admin/faq` (F-907, US-A09, Q-090; while `features.faqUi` is on). The questions and answers the
 * "Can I donate?" assistant will answer from: Drafts and Approved tabs (newest first), **Add question**, and a tap on
 * an entry to change it, approve it (super-admin), move it back to Drafts or delete a draft (`FaqSheet`). While entries
 * of data/faq.csv are missing, Drafts offers to add them (Q-101). Gate: admins (G-admin); the server answers nothing while the switch is off or for a practice account.
 */
import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Chip, Screen, SegmentedTabs, SkeletonCard, Text, useLanguage, useToast } from '@/components';
import { FileText, Plus } from '@/components/icons';
import { formatDhakaDate, toBanglaDigits } from '@/lib/dates';
import { errorMessage, errorText } from '@/lib/errors';

import { FaqSheet, type FaqEntry } from './FaqSheet';

type Tab = 'draft' | 'approved';

export function FaqScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('draft');
  const [editing, setEditing] = useState<FaqEntry | 'new' | null>(null);
  const data = useQuery(api.admin.faq.list, { status: tab });

  if (data === null) {
    return (
      <Screen title={t('admin.faq.title')}>
        <Banner kind="info" text={t('errors.ERR_NOT_FOUND')} />
      </Screen>
    );
  }

  let content;
  if (data === undefined) {
    content = (
      <>
        <SkeletonCard />
        <SkeletonCard />
      </>
    );
  } else if (data.entries.length === 0) {
    content = <Text tone="muted">{tab === 'draft' ? t('admin.faq.emptyDrafts') : t('admin.faq.emptyApproved')}</Text>;
  } else {
    content = (
      <View className="gap-s3">
        {data.entries.map((entry) => (
          <FaqRow key={entry._id} entry={entry} onEdit={() => setEditing(entry)} />
        ))}
      </View>
    );
  }

  return (
    <Screen title={t('admin.faq.title')}>
      <Text>{t('admin.faq.intro')}</Text>
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'draft', label: t('admin.faq.drafts') },
          { value: 'approved', label: t('admin.faq.approved') },
        ]}
      />
      <Button label={t('admin.faq.add')} icon={Plus} onPress={() => setEditing('new')} />
      {tab === 'draft' && data && data.prepared > 0 ? <AddPrepared count={data.prepared} /> : null}
      {content}
      {editing && data ? (
        <FaqSheet
          onClose={() => setEditing(null)}
          canApprove={data.canApprove}
          {...(editing === 'new' ? {} : { entry: editing })}
        />
      ) : null}
    </Screen>
  );
}

/** Q-101: the prepared questions (data/faq.csv), all at once, as drafts. */
function AddPrepared({ count }: { count: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const add = useMutation(api.admin.faq.addPrepared);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const label = t('admin.faq.addPrepared', { count });

  const run = async () => {
    setFailure(null);
    setBusy(true);
    try {
      await add({});
      toast.show(t('admin.faq.preparedAdded'));
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-s2">
      <Button
        label={language === 'bn' ? toBanglaDigits(label) : label}
        variant="secondary"
        icon={FileText}
        loading={busy}
        onPress={() => void run()}
      />
      <Text variant="small" tone="muted">
        {t('admin.faq.preparedNote')}
      </Text>
      {failure ? <Banner kind="error" text={failure} /> : null}
    </View>
  );
}

function FaqRow({ entry, onEdit }: { entry: FaqEntry; onEdit: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [main, other, noMain, noOther] =
    language === 'bn'
      ? [entry.questionBn, entry.questionEn, t('admin.faq.noBangla'), t('admin.faq.noEnglish')]
      : [entry.questionEn, entry.questionBn, t('admin.faq.noEnglish'), t('admin.faq.noBangla')];
  // VAL-36: every entry has a question in at least one language.
  const title = main || other;
  const second = main ? other || noOther : noMain;
  const approvedBy =
    entry.approvedAt !== null
      ? t('admin.faq.approvedBy', {
          name: entry.approvedByName ?? '—',
          date: formatDhakaDate(entry.approvedAt, language),
        })
      : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[t('common.edit'), title, second, approvedBy].filter(Boolean).join(', ')}
      onPress={onEdit}
      className="gap-s2 rounded-md border border-line bg-app p-s4 active:bg-surface web:hover:bg-surface"
    >
      <Text variant="bodyStrong">{title}</Text>
      <Text tone="muted">{second}</Text>
      {entry.tags.length > 0 ? (
        <View className="flex-row flex-wrap gap-s2">
          {entry.tags.map((tag) => (
            <Chip key={tag} label={tag} />
          ))}
        </View>
      ) : null}
      {approvedBy ? <Text variant="small">{approvedBy}</Text> : null}
    </Pressable>
  );
}
