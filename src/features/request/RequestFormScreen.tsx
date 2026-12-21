/**
 * SCR-M02 · Request blood (specs §3.2, stories R01–R03, F-201–F-207) — and SCR-V05 · Post for a family (`family`,
 * Q-080), the same form for a volunteer. One scrolling screen:
 * Part A "Tell us quickly" (write or paste → "Fill the form for me"), Part B the request details (group, whole
 * blood/platelets + dengue, bags, place, needed by, contact, more details) and Part C the "Check and post" summary.
 *
 * "Fill the form for me": the rules parser runs on this device first; only if a required field is still empty does
 * the app call `intake.parse` (server lists, redaction, AI). The form stays editable meanwhile, and a field the person
 * changed by hand is never overwritten. Fields the AI filled carry "AI suggested" until edited.
 *
 * Post goes through the outbox (F-207, Q-056): the request is kept on this device until the server answers. With no
 * connection the button reads "Saving…" with "Waiting for network" under it, and the request is sent when the
 * connection returns — also after the app was closed meanwhile (the outbox runner then opens the request). The same
 * `clientId` is sent every time, so a request is never posted twice; it also counts the AI calls of this draft
 * (S-29).
 *
 * `family` (SCR-V05): the title and body of "Post for a family", the paste box always open (no voice), the contact
 * number from the post (it starts empty), and Post only after a fill. The request is sent with
 * `source: "volunteer_paste"`; `intake.parse` still reads it as a paste. The pasted text is never stored. Its words are
 * admin copy (Q-071), so the volunteer screen, which loads that copy, passes them in.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import type { RequiredIntakeField } from '@convex/rules/intakeParser';
import { UNITS_MAX, UNITS_MIN } from '@convex/rules/request';
import { useAction, useConvex, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  AiSuggested,
  AiSuggestedTag,
  Banner,
  BloodGroupPicker,
  Button,
  Checkbox,
  ChoiceGroup,
  DateField,
  Dialog,
  HelplineButton,
  Input,
  ListGroup,
  ListRow,
  Screen,
  Stepper,
  Text,
  TimeField,
  groupLabel,
  useLanguage,
  useToast,
  WaitingForNetwork,
} from '@/components';
import { TextLink } from '@/components/TextLink';
import { timeAgoWords } from '@/features/alerts/words';
import {
  applyIntake,
  fillFromRules,
  fillFromServer,
  fillKeyOf,
  missingIn,
  type FillKey,
  type IntakeFill,
} from '@/features/request/intakeFill';
import { PlacePicker } from '@/features/request/PlacePicker';
import { QuickIntake, type IntakeSource } from '@/features/request/QuickIntake';
import {
  NEEDED_BY_MODES,
  defaultPick,
  errorCount,
  formErrors,
  neededByOf,
  toCreateArgs,
  type FormErrors,
  type FormField,
  type ChosenHospital,
  type NeededByMode,
  type RequestForm,
} from '@/features/request/requestForm';
import { useAppConfig } from '@/lib/appConfig';
import { newClientId } from '@/lib/clientId';
import { useConnected } from '@/lib/connection';
import { formatDhakaDateTime, toBanglaDigits, todayInDhaka } from '@/lib/dates';
import { errorMessage, type ErrorMessage } from '@/lib/errors';
import { intlLocale } from '@/lib/language';
import { useLearnPages } from '@/lib/learnPages';
import { useOutboxSend } from '@/lib/outbox';
import { displayPhone, normalisePhone } from '@/lib/phone';
import { useNow } from '@/lib/useNow';
import { canVerify } from '@/lib/verification';
import { within } from '@/lib/within';

/** VAL-09 / VAL-10 / VAL-11 field limits (the counters under the fields). */
const PATIENT_NAME_MAX = 60;
const WARD_MAX = 40;
const NOTE_MAX = 300;
/** VAL-08: at most 30 days ahead (the last day the date picker offers). */
const PICK_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The "needed by" line refreshes this often while the form is open. */
const CLOCK_MS = 30_000;
/** "Fill the form for me" waits this long for `intake.parse`: its 8 s AI timeout plus the round trip. */
const INTAKE_WAIT_MS = 10_000;
/**
 * "This may already be posted" (F-208, Q-076) waits at most this long; posting is never held up longer. A network
 * bound, not a rule number (Q-076 review).
 */
const DUPLICATE_WAIT_MS = 3_000;

type DuplicateMatch = NonNullable<FunctionReturnType<typeof api.requests.checkDuplicate>['match']>;

/** SCR-V05's words (the admin copy's volunteer-post keys), already translated. */
export type FamilyPostCopy = { title: string; body: string; paste: string; contactHelp: string; pasteFirst: string };

/** What the last "Fill the form for me" could not do. */
type IntakeNotice = { unavailable: boolean; missing: RequiredIntakeField[]; error: ErrorMessage | null };

let rulesParser: Promise<typeof import('@convex/rules/intakeParser')> | null = null;
/**
 * The device's rules parser is only needed for "Fill the form for me", so on the web it is its own chunk (specs §7.1
 * budget). The screen starts loading it when it opens — ready by the time someone taps, and still there if the
 * network drops afterwards. A failed load is tried again next time.
 */
function loadRulesParser() {
  rulesParser ??= import('@convex/rules/intakeParser').catch((error: unknown) => {
    rulesParser = null;
    throw error;
  });
  return rulesParser;
}

const URGENCY_KEY: Record<NeededByMode, string> = {
  now: 'urgency.now',
  today: 'urgency.today',
  tomorrow: 'urgency.tomorrow',
  pick: 'urgency.pick',
};

function SummaryRow({ label, value, ai = false }: { label: string; value: string; ai?: boolean }) {
  return (
    <View className="gap-s1 border-b border-line py-s2">
      <Text variant="small" tone="muted">
        {label}
      </Text>
      <Text variant="bodyStrong">{value}</Text>
      {ai ? <AiSuggestedTag /> : null}
    </View>
  );
}

function Section({ children }: { children: ReactNode }) {
  return <View className="gap-s4">{children}</View>;
}

export function RequestFormScreen({
  initial,
  phoneVerified,
  family,
  kept,
  onEdit,
}: {
  initial: RequestForm;
  phoneVerified: boolean;
  /** SCR-V05: a volunteer posting a family's public post (Q-080) — its words. */
  family?: FamilyPostCopy | undefined;
  /** Parts that came filled and count as the person's own ("Request again", Q-082): the intake keeps them. */
  kept?: readonly FillKey[] | undefined;
  /** Any change to the form, by hand or by "Fill the form for me". */
  onEdit?: (() => void) | undefined;
}) {
  const forFamily = family !== undefined;
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const config = useAppConfig();
  const learn = useLearnPages();
  const { send } = useOutboxSend();
  const connected = useConnected();
  // The answer can arrive after the person left this screen: the outbox runner reports it then, not this screen.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const parseText = useAction(api.intake.parse);
  const convex = useConvex();
  useEffect(() => void loadRulesParser().catch(() => undefined), []);
  const now = useNow(CLOCK_MS);
  const [clientId] = useState(newClientId);
  const [form, setForm] = useState<RequestForm>(initial);
  // The latest form, for "Fill the form for me" after its server answer (the person may edit meanwhile). Every
  // change goes through `update` or the fill, which keep it current.
  const formRef = useRef(initial);
  /** The parts the person changed by hand (or that came as theirs) — the intake never overwrites them. */
  const touched = useRef(new Set<FillKey>(kept));
  const [aiKeys, setAiKeys] = useState<ReadonlySet<FillKey>>(new Set());
  const [choices, setChoices] = useState<ChosenHospital[]>([]);
  const [filling, setFilling] = useState(false);
  const [notice, setNotice] = useState<IntakeNotice | null>(null);
  const [intake, setIntake] = useState<{ source: IntakeSource; aiAssisted: boolean } | null>(null);
  const aiOn = config?.aiFeatures.intake ?? false;
  const [errors, setErrors] = useState<FormErrors>({});
  const [checked, setChecked] = useState(false);
  // Open when the form came filled with patient details ("Request again", Q-082).
  const [moreOpen, setMoreOpen] = useState(() => Boolean(initial.patientName || initial.ward || initial.note));
  const [posting, setPosting] = useState(false);
  const [serverError, setServerError] = useState<ErrorMessage | null>(null);
  const [duplicate, setDuplicate] = useState<DuplicateMatch | null>(null);
  /** SCR-V05: Post was tapped before "Fill the form for me". */
  const [pasteFirst, setPasteFirst] = useState(false);
  /** The request the person already said is not theirs ("No, post mine") — not asked about again. */
  const notSame = useRef<string | null>(null);

  const upazilas = useQuery(
    api.places.list,
    form.districtId && !form.hospital ? { level: 'upazila', parentId: form.districtId as Id<'places'> } : 'skip',
  );

  /** Every change re-checks the form once Post has been tapped (errors disappear as they are fixed). */
  const update = (change: (f: RequestForm) => RequestForm) => {
    formRef.current = change(formRef.current);
    setForm(formRef.current);
    setServerError(null);
    onEdit?.();
  };
  /** A change by hand to one part: kept from then on, and no longer "AI suggested". */
  const edit = (key: FillKey) => (change: (f: RequestForm) => RequestForm) => {
    touched.current.add(key);
    setAiKeys((keys) => {
      if (!keys.has(key)) return keys;
      const next = new Set(keys);
      next.delete(key);
      return next;
    });
    if (key === 'place') setChoices([]);
    update(change);
  };

  const fillForm = async (text: string, source: IntakeSource) => {
    setFilling(true);
    setPasteFirst(false);
    // Whatever happens below, the button never stays busy.
    try {
      setNotice(null);
      const filled = new Set<FillKey>();
      const fromAi = new Set<FillKey>();
      const apply = (fill: IntakeFill) => {
        const result = applyIntake(formRef.current, fill, touched.current);
        formRef.current = result.form;
        setForm(result.form);
        setServerError(null);
        if (result.filled.length > 0) onEdit?.();
        for (const key of result.filled) filled.add(key);
        return result.filled;
      };
      // 1. The rules parser on this device (no lists: the place comes from the server). Not loaded (offline since the
      //    screen opened) or failing: the server's parse below covers it.
      const rules = await loadRulesParser().catch(() => null);
      try {
        if (rules) apply(fillFromRules(rules.parseIntake(text, rules.NO_REF_DATA, Date.now()).fields));
      } catch {
        // step 2 reads the text
      }
      let unavailable = false;
      let error: ErrorMessage | null = null;
      // 2. The server (hospital and place lists, then the AI) only for what is still empty.
      if (missingIn(formRef.current).length > 0) {
        try {
          const reply = await within(parseText({ text, lang: language, source, clientId }), INTAKE_WAIT_MS);
          if (reply === null) unavailable = aiOn;
          else {
            const ai = new Set(reply.aiFields.map(fillKeyOf));
            for (const key of apply(fillFromServer(reply.fields, reply.hospitalCandidates, reply.extractedPhone))) {
              if (ai.has(key)) fromAi.add(key);
            }
            const open = !formRef.current.hospital && !touched.current.has('place');
            setChoices(open && reply.hospitalCandidates.length > 1 ? reply.hospitalCandidates : []);
            unavailable = reply.aiError === 'quota' || reply.aiError === 'unavailable';
          }
        } catch (caught) {
          const message = errorMessage(caught);
          if (message.code === 'ERR_RATE_LIMITED' || message.code === 'ERR_VALIDATION') error = message;
          else unavailable = aiOn;
        }
      }
      setAiKeys((keys) => new Set([...[...keys].filter((key) => !filled.has(key)), ...fromAi]));
      setIntake((last) => ({ source, aiAssisted: (last?.aiAssisted ?? false) || fromAi.size > 0 }));
      if (filled.size > 0) {
        const done = t('request.aiFilled', { count: filled.size });
        toast.show(language === 'bn' ? toBanglaDigits(done) : done);
      }
      setNotice({ unavailable, missing: missingIn(formRef.current), error });
    } finally {
      setFilling(false);
    }
  };

  const shownErrors = checked ? formErrors(form, now) : errors;
  const errorText = (field: FormField) => (shownErrors[field] ? t(shownErrors[field]) : undefined);
  const count = errorCount(shownErrors);

  const neededBy = neededByOf(form, now);
  // "{{count}} bags": the count picks the plural form; Bangla shows Bangla digits (specs §1.6 rule 3).
  const unitsLatin = t('request.unitsCount', { count: form.units });
  const unitsText = language === 'bn' ? toBanglaDigits(unitsLatin) : unitsLatin;

  /**
   * F-208 (Q-076): an open request with the same group at the same place, posted within S-31? Never blocks posting —
   * offline, on an error or after DUPLICATE_WAIT_MS the answer is "no".
   */
  const findDuplicate = async (args: {
    bloodGroup: RequestForm['bloodGroup'];
    hospitalId?: string;
    upazilaId: string;
  }) => {
    if (!connected || !args.bloodGroup || args.bloodGroup === 'not_sure') return null;
    const check = convex.query(api.requests.checkDuplicate, {
      bloodGroup: args.bloodGroup,
      ...(args.hospitalId ? { hospitalId: args.hospitalId as Id<'hospitals'> } : {}),
      upazilaId: args.upazilaId as Id<'places'>,
    });
    const reply = await within(check, DUPLICATE_WAIT_MS).catch(() => null);
    const match = reply?.match;
    return match && match.slug !== notSame.current ? match : null;
  };

  const post = async ({ checkDuplicate = true } = {}) => {
    if (forFamily && !intake) {
      setPasteFirst(true);
      return;
    }
    const at = Date.now();
    const found = formErrors(form, at);
    setChecked(true);
    setErrors(found);
    setServerError(null);
    if (errorCount(found) > 0) return;
    setPosting(true);
    try {
      const { hospitalId, divisionId, districtId, upazilaId, ...rest } = toCreateArgs(
        form,
        at,
        clientId,
        language,
        intake ? { source: forFamily ? 'volunteer_paste' : intake.source, aiAssisted: intake.aiAssisted } : undefined,
      );
      if (checkDuplicate) {
        const match = await findDuplicate({ bloodGroup: rest.bloodGroup, hospitalId, upazilaId });
        if (!open.current) return;
        if (match) {
          setDuplicate(match);
          return;
        }
      }
      const result = await send('requests.create', clientId, {
        ...rest,
        ...(hospitalId ? { hospitalId: hospitalId as Id<'hospitals'> } : {}),
        divisionId: divisionId as Id<'places'>,
        districtId: districtId as Id<'places'>,
        upazilaId: upazilaId as Id<'places'>,
      });
      if (!open.current) return;
      toast.show(t('common.sent'));
      // A volunteer's retry after the family took the post over (Q-080): it is followed on SCR-V03 now.
      if ('handedOver' in result)
        router.replace({ pathname: '/volunteer/request/[id]', params: { id: result.requestId } });
      else router.replace({ pathname: '/request/[id]', params: { id: result.requestId } });
    } catch (error) {
      if (!open.current) return;
      const message = errorMessage(error);
      const field = (error as { data?: { field?: string } }).data?.field as FormField | undefined;
      if (message.code === 'ERR_VALIDATION' && field) {
        setChecked(false);
        setErrors({ [field]: message.key });
      } else {
        setServerError(message);
      }
    } finally {
      setPosting(false);
    }
  };

  const groupText =
    form.bloodGroup === 'any'
      ? t('blood.any')
      : form.bloodGroup === 'not_sure'
        ? t('blood.notSure')
        : form.bloodGroup
          ? groupLabel(form.bloodGroup)
          : '';
  const componentText = [
    form.component === 'platelets' ? t('blood.platelets') : t('blood.wholeBlood'),
    form.isDengue ? t('request.dengue') : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const upazila = upazilas?.find((u) => u._id === form.upazilaId);
  const placeSummary = form.hospital
    ? language === 'bn'
      ? form.hospital.nameBn
      : form.hospital.nameEn
    : [form.placeText.trim(), upazila ? (language === 'bn' ? upazila.nameBn : upazila.nameEn) : '']
        .filter(Boolean)
        .join(', ');
  const phone = normalisePhone(form.contactPhone);

  const footer = (
    <View className="gap-s3">
      {pasteFirst && family ? <Banner kind="error" text={family.pasteFirst} /> : null}
      {count > 0 ? (
        <Banner
          kind="error"
          text={t('validation.summary', { count: new Intl.NumberFormat(intlLocale(language)).format(count) })}
        />
      ) : null}
      {serverError?.code === 'ERR_MONTHLY_REQUEST_LIMIT' ? (
        <Banner kind="error" text={t('request.monthlyLimit')} action={<HelplineButton labelKey="common.getHelp" />} />
      ) : serverError ? (
        <Banner
          kind="error"
          text={t(serverError.key, serverError.params ?? {})}
          action={
            serverError.code === 'ERR_OPEN_REQUEST_LIMIT' && !phoneVerified && canVerify(config) ? (
              <Button
                label={t('home.verifyCta')}
                variant="secondary"
                size="sm"
                onPress={() => router.push(`/verify-phone?next=${forFamily ? '/volunteer/post' : '/request/new'}`)}
              />
            ) : undefined
          }
        />
      ) : null}
      <Button
        label={posting ? t(connected ? 'request.posting' : 'common.saving') : t('request.post')}
        block
        loading={posting}
        disabled={posting}
        onPress={() => void post()}
      />
      <WaitingForNetwork active={posting} />
    </View>
  );

  return (
    <Screen title={family?.title ?? t('request.new.title')} footer={footer}>
      {duplicate ? (
        <DuplicateDialog
          match={duplicate}
          group={groupText}
          now={now}
          onJoin={() => {
            setDuplicate(null);
            if (duplicate.requestId) router.replace({ pathname: '/request/[id]', params: { id: duplicate.requestId } });
            else router.replace({ pathname: '/r/[slug]', params: { slug: duplicate.slug } });
          }}
          onPostMine={() => {
            notSame.current = duplicate.slug;
            setDuplicate(null);
            void post({ checkDuplicate: false });
          }}
          onClose={() => setDuplicate(null)}
        />
      ) : null}
      <View className="gap-s8 py-s4">
        {family ? <Text>{family.body}</Text> : null}
        <QuickIntake
          familyLabel={family?.paste}
          aiOn={aiOn}
          busy={filling}
          notice={notice ? <IntakeNoticeView notice={notice} /> : null}
          onFill={(text, source) => void fillForm(text, source)}
        />

        <Text variant="title" accessibilityRole="header">
          {t('request.details')}
        </Text>

        <AiSuggested suggested={aiKeys.has('bloodGroup')}>
          <Section>
            <BloodGroupPicker
              label={t('request.bloodGroup')}
              labelVariant="title"
              value={form.bloodGroup}
              extras={[
                { value: 'any', label: t('blood.any') },
                { value: 'not_sure', label: t('blood.notSure') },
              ]}
              onChange={(bloodGroup) => edit('bloodGroup')((f) => ({ ...f, bloodGroup }))}
              error={errorText('bloodGroup')}
            />
            {form.bloodGroup === 'not_sure' ? <Banner kind="info" text={t('request.notSureNote')} /> : null}
          </Section>
        </AiSuggested>

        <AiSuggested suggested={aiKeys.has('component')}>
          <Section>
            <ChoiceGroup
              label={t('request.whatNeeded')}
              value={form.component}
              options={[
                { value: 'whole_blood', label: t('blood.wholeBlood') },
                { value: 'platelets', label: t('blood.platelets') },
              ]}
              onChange={(component) => edit('component')((f) => ({ ...f, component }))}
              error={errorText('component')}
            />
            <Checkbox
              label={t('request.dengue')}
              checked={form.isDengue}
              onChange={(isDengue) => edit('component')((f) => ({ ...f, isDengue }))}
            />
            {learn && form.component === 'platelets' ? (
              <TextLink href="/learn/dengue">{t('more.dengue')}</TextLink>
            ) : null}
          </Section>
        </AiSuggested>

        <AiSuggested suggested={aiKeys.has('units')}>
          <Stepper
            label={t('request.units')}
            value={form.units}
            min={UNITS_MIN}
            max={UNITS_MAX}
            onStep={(delta) =>
              edit('units')((f) => ({ ...f, units: Math.min(UNITS_MAX, Math.max(UNITS_MIN, f.units + delta)) }))
            }
            valueText={unitsText}
            increaseLabel={t('request.unitsIncrease')}
            decreaseLabel={t('request.unitsDecrease')}
            error={errorText('unitsNeeded')}
          />
        </AiSuggested>

        <AiSuggested suggested={aiKeys.has('place')}>
          <PlacePicker
            form={form}
            update={edit('place')}
            placeError={shownErrors.place}
            placeTextError={shownErrors.placeText}
            choices={choices}
          />
        </AiSuggested>

        <AiSuggested suggested={aiKeys.has('neededBy')}>
          <Section>
            <ChoiceGroup
              label={t('request.when')}
              value={form.neededBy}
              options={NEEDED_BY_MODES.map((mode) => ({ value: mode, label: t(URGENCY_KEY[mode]) }))}
              onChange={(mode) =>
                edit('neededBy')((f) => ({
                  ...f,
                  neededBy: mode,
                  ...(mode === 'pick' && !f.pickDate ? defaultPick(Date.now()) : {}),
                }))
              }
              error={errorText('neededBy')}
            />
            {form.neededBy === 'pick' ? (
              <View className="gap-s4">
                <DateField
                  label={t('request.pickDate')}
                  value={form.pickDate}
                  onChange={(pickDate) => edit('neededBy')((f) => ({ ...f, pickDate }))}
                  min={todayInDhaka(now)}
                  max={todayInDhaka(now + PICK_DAYS * DAY_MS)}
                />
                <TimeField
                  label={t('request.pickTime')}
                  value={form.pickTime}
                  onChange={(pickTime) => edit('neededBy')((f) => ({ ...f, pickTime }))}
                />
              </View>
            ) : null}
            {neededBy !== null ? (
              <Text tone="muted" accessibilityLiveRegion="polite">
                {t('request.neededByAt', { when: formatDhakaDateTime(neededBy, language) })}
              </Text>
            ) : null}
          </Section>
        </AiSuggested>

        <Input
          label={t('request.contact')}
          value={form.contactPhone}
          onChangeText={(contactPhone) => edit('contactPhone')((f) => ({ ...f, contactPhone }))}
          keyboardType="phone-pad"
          autoComplete={forFamily ? 'off' : 'tel'}
          helper={family?.contactHelp ?? t('request.contactHelp')}
          error={errorText('contactPhone')}
        />

        <Section>
          <ListGroup>
            <ListRow
              label={t('request.more')}
              kind="expand"
              expanded={moreOpen}
              onPress={() => setMoreOpen((o) => !o)}
            />
          </ListGroup>
          {moreOpen || shownErrors.patientName || shownErrors.ward || shownErrors.note ? (
            <View className="gap-s4">
              <Input
                label={t('request.patientName')}
                value={form.patientName}
                onChangeText={(patientName) => update((f) => ({ ...f, patientName }))}
                helper={t('request.patientNameHelp')}
                maxLength={PATIENT_NAME_MAX}
                counter
                autoComplete="off"
                error={errorText('patientName')}
              />
              <Input
                label={t('request.ward')}
                value={form.ward}
                onChangeText={(ward) => update((f) => ({ ...f, ward }))}
                maxLength={WARD_MAX}
                counter
                error={errorText('ward')}
              />
              <Input
                label={t('request.note')}
                value={form.note}
                onChangeText={(note) => update((f) => ({ ...f, note }))}
                maxLength={NOTE_MAX}
                counter
                multiline
                error={errorText('note')}
              />
            </View>
          ) : null}
        </Section>

        <View className="gap-s3 rounded-md border border-line bg-surface p-s4">
          <Text variant="title" accessibilityRole="header">
            {t('request.review')}
          </Text>
          <View>
            {groupText ? (
              <SummaryRow label={t('request.bloodGroup')} value={groupText} ai={aiKeys.has('bloodGroup')} />
            ) : null}
            <SummaryRow label={t('request.whatNeeded')} value={componentText} ai={aiKeys.has('component')} />
            <SummaryRow label={t('request.units')} value={unitsText} ai={aiKeys.has('units')} />
            {placeSummary ? (
              <SummaryRow label={t('request.where')} value={placeSummary} ai={aiKeys.has('place')} />
            ) : null}
            {neededBy !== null ? (
              <SummaryRow
                label={t('request.when')}
                value={formatDhakaDateTime(neededBy, language)}
                ai={aiKeys.has('neededBy')}
              />
            ) : null}
            {phone.ok ? <SummaryRow label={t('request.contact')} value={displayPhone(phone.phone)} /> : null}
          </View>
          <Text variant="small" tone="muted">
            {t('common.notBloodBank')}
          </Text>
        </View>
      </View>
    </Screen>
  );
}

/** "This may already be posted" (SCR-M02, F-208): open that request, or post this one. */
function DuplicateDialog({
  match,
  group,
  now,
  onJoin,
  onPostMine,
  onClose,
}: {
  match: DuplicateMatch;
  group: string;
  now: number;
  onJoin: () => void;
  onPostMine: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('request.duplicate.title')}
      footer={
        <View className="gap-s2">
          <Button label={t('request.duplicate.join')} onPress={onJoin} block />
          <Button label={t('request.duplicate.postAnyway')} variant="secondary" onPress={onPostMine} block />
        </View>
      }
    >
      <Text>
        {t('request.duplicate.body', {
          group,
          hospital: match.hospitalName[language] || match.hospitalName.en,
          time: timeAgoWords(match.createdAt, now, language, t),
        })}
      </Text>
    </Dialog>
  );
}

/** Below "Fill the form for me": what it could not do (an error, the AI helper down, the fields still empty). */
function IntakeNoticeView({ notice }: { notice: IntakeNotice }) {
  const { t } = useTranslation();
  const fields = notice.missing.map((field) => t(`request.missing.${field}`)).join(', ');
  return (
    <View className="gap-s2" accessibilityLiveRegion="polite">
      {notice.error ? <Banner kind="error" text={t(notice.error.key, notice.error.params ?? {})} /> : null}
      {notice.unavailable ? <Banner kind="warning" text={t('request.aiUnavailable')} /> : null}
      {notice.missing.length > 0 ? <Banner kind="info" text={t('request.aiMissing', { fields })} /> : null}
    </View>
  );
}
