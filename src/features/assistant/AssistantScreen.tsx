/**
 * SCR-M08 · Can I donate? (F-604, US-D10, Q-101; `features.assistant`). The reader asks in their own words or taps a
 * common question; every answer is an approved FAQ entry word for word, or a fixed reply. The FAQ's own questions and
 * ones that name an illness are answered on the phone; the rest go to `assistant.ask` only while the assistant's AI is
 * on, and the phone searches the FAQ itself whenever that gives nothing (AI off or busy, no network). Answers stay
 * until the screen closes; nothing is stored.
 */
import { api } from '@convex/_generated/api';
import { answerWithoutAi, checkQuestion, QUESTION, type FaqItem } from '@convex/rules/assistant';
import { useAction, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { Fragment, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  AiSuggestedTag,
  Banner,
  Button,
  Input,
  ListGroup,
  ListRow,
  Screen,
  SkeletonCard,
  Text,
  useLanguage,
} from '@/components';
import { Search } from '@/components/icons';
import { NotFound } from '@/components/NotFound';
import { useAppConfig } from '@/lib/appConfig';
import { toBanglaDigits } from '@/lib/dates';
import type { Language } from '@/lib/language';

/** SCR-M08: five suggestions; the rest open with "See all questions". */
const SUGGESTED = 5;

type AssistantReply = FunctionReturnType<typeof api.assistant.ask>;
type Answer =
  | { mode: 'faq'; entry: Pick<FaqItem, '_id' | 'question' | 'answer'>; byAi: boolean }
  | { mode: 'results'; entries: FaqItem[] }
  | { mode: 'doctor' }
  | { mode: 'nomatch' }
  | { mode: 'limit'; perDay: number };
type Asked = { id: number; question: string; answer: Answer | null };

const onThePhone = (question: string, faq: readonly FaqItem[]): Answer => {
  const found = answerWithoutAi(question, faq);
  return found.mode === 'faq' ? { ...found, byAi: false } : found;
};

export function AssistantScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const config = useAppConfig();
  const faq = useQuery(api.assistant.faqList, { lang: language });
  const ask = useAction(api.assistant.ask);

  if (faq === null) return <NotFound />;

  let content;
  if (faq === undefined || config === undefined) {
    content = (
      <View aria-busy className="gap-s4">
        <SkeletonCard />
        <SkeletonCard />
      </View>
    );
  } else if (faq.length === 0) {
    content = <Text tone="muted">{t('assistant.empty')}</Text>;
  } else {
    content = <AssistantView faq={faq} aiOn={config.aiFeatures.assistant} ask={ask} />;
  }
  return (
    <Screen title={t('assistant.title')} backHref="/more">
      {content}
    </Screen>
  );
}

type ViewProps = {
  faq: readonly FaqItem[];
  aiOn: boolean;
  ask: (args: { question: string; lang: Language }) => Promise<AssistantReply>;
};

export function AssistantView({ faq, aiOn, ask }: ViewProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [asked, setAsked] = useState<Asked[]>([]);
  const [showAll, setShowAll] = useState(false);
  const nextId = useRef(0);

  const waiting = asked.some((turn) => turn.answer === null);

  /** The answer, or null when only AI can tell. */
  const now = (question: string): Answer | null => {
    const answer = onThePhone(question, faq);
    return aiOn && (answer.mode === 'results' || answer.mode === 'nomatch') ? null : answer;
  };

  const withAi = async (question: string): Promise<Answer> => {
    try {
      const reply = await ask({ question, lang: language });
      if (reply.mode === 'search') return onThePhone(question, faq);
      if (reply.mode !== 'faq') return reply;
      const { faqId, byAi, ...entry } = reply;
      return { mode: 'faq', entry: { _id: faqId, question: entry.question, answer: entry.answer }, byAi };
    } catch {
      return onThePhone(question, faq);
    }
  };

  const submit = async () => {
    if (waiting) return;
    const question = checkQuestion(text);
    if (!question.ok) {
      setError(t(question.error.messageKey));
      return;
    }
    setError(undefined);
    setText('');
    nextId.current += 1;
    const id = nextId.current;
    const answer = now(question.value);
    // Newest first, right under the box, so the answer is on the screen the person is looking at.
    setAsked((turns) => [{ id, question: question.value, answer }, ...turns]);
    if (answer) return;
    const found = await withAi(question.value);
    setAsked((turns) => turns.map((turn) => (turn.id === id ? { ...turn, answer: found } : turn)));
  };

  const listed = showAll ? faq : faq.slice(0, SUGGESTED);
  return (
    <>
      <Banner kind="info" text={t('assistant.banner')} />
      <View className="gap-s3">
        <Input
          label={t('assistant.question')}
          value={text}
          onChangeText={(value) => {
            setText(value);
            setError(undefined);
          }}
          {...(error ? { error } : {})}
          maxLength={QUESTION.max}
          counter
          returnKeyType="search"
          submitBehavior="submit"
          onSubmitEditing={() => void submit()}
        />
        {aiOn ? (
          <Text variant="small" tone="muted">
            {t('assistant.aiNote')}
          </Text>
        ) : null}
        <Button label={t('assistant.ask')} icon={Search} block loading={waiting} onPress={() => void submit()} />
      </View>

      <View accessibilityLiveRegion="polite" className="gap-s4">
        {asked.map((turn) => (
          <Turn key={turn.id} turn={turn} />
        ))}
      </View>

      <QuestionList title={t('assistant.suggested')} entries={listed} />
      {faq.length > listed.length ? (
        <Button label={t('assistant.all')} variant="secondary" block onPress={() => setShowAll(true)} />
      ) : null}
    </>
  );
}

function Turn({ turn: { question, answer } }: { turn: Asked }) {
  const { t } = useTranslation();
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4" aria-busy={answer === null}>
      <Text variant="bodyStrong">{t('assistant.asked', { question })}</Text>
      {answer === null ? <Text tone="muted">{t('assistant.searching')}</Text> : <AnswerView answer={answer} />}
    </View>
  );
}

function AnswerView({ answer }: { answer: Answer }) {
  const { t } = useTranslation();
  const language = useLanguage();
  switch (answer.mode) {
    case 'faq':
      return (
        <>
          {answer.byAi ? <AiSuggestedTag /> : null}
          <Text>{answer.entry.answer}</Text>
          <Text variant="small" tone="muted">
            {t('assistant.source', { question: answer.entry.question })}
          </Text>
          <NotMedicalAdvice />
        </>
      );
    case 'results':
      return (
        <>
          <Text>{t('assistant.results')}</Text>
          <QuestionList entries={answer.entries} openFirst={answer.entries.length === 1} />
        </>
      );
    case 'doctor':
      return <Banner kind="warning" text={t('assistant.askDoctor')} />;
    case 'limit': {
      const n = String(answer.perDay);
      return <Banner kind="info" text={t('assistant.limit', { n: language === 'bn' ? toBanglaDigits(n) : n })} />;
    }
    case 'nomatch':
      return <Text>{t('assistant.noMatch')}</Text>;
  }
}

function NotMedicalAdvice() {
  const { t } = useTranslation();
  return (
    <Text variant="small" tone="muted">
      {t('common.notMedicalAdvice')}
    </Text>
  );
}

type ListProps = { title?: string; entries: readonly FaqItem[]; openFirst?: boolean };

/** Questions that open their answer in place; a search that found one shows it at once. */
function QuestionList({ title, entries, openFirst = false }: ListProps) {
  const [open, setOpen] = useState<string | null>(openFirst ? (entries[0]?._id ?? null) : null);
  return (
    <ListGroup {...(title ? { title } : {})}>
      {entries.map((entry) => (
        <Fragment key={entry._id}>
          <ListRow
            kind="expand"
            label={entry.question}
            expanded={open === entry._id}
            onPress={() => setOpen(open === entry._id ? null : entry._id)}
          />
          {open === entry._id ? (
            <View className="gap-s2 px-s4 pb-s4">
              <Text>{entry.answer}</Text>
              <NotMedicalAdvice />
            </View>
          ) : null}
        </Fragment>
      ))}
    </ListGroup>
  );
}
