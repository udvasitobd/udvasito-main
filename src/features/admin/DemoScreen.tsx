/**
 * SCR-A09 · Practice area (specs SCR-A09, PRD F-912 and §2.3, ADRs D-R4; Q-059–Q-061, Q-068). The switch, the
 * practice accounts (a real super-admin creates one and sees its Practice ID + PIN once, gives a new PIN, removes
 * one), the practice hospital (moved to the venue by a real super-admin), "Reset practice data", the walkthrough for
 * judges and the practice funnel — kept apart from the real numbers.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { BLOOD_GROUPS, type BloodGroup } from '@convex/rules/compatibility';
import { useAction, useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useMemo, useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  ChoiceGroup,
  Chip,
  Dialog,
  Input,
  Screen,
  Select,
  SkeletonCard,
  SwitchRow,
  Text,
  useLanguage,
  useToast,
  type SelectOption,
} from '@/components';
import { groupLabel } from '@/components/BloodGroupPicker';
import { formatDhakaDateTime } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { intlLocale } from '@/lib/language';
import { breakpoints } from '@/theme/tokens';

import { Funnel } from './dashboardParts';

export type DemoStatus = FunctionReturnType<typeof api.admin.demo.status>;
type Account = DemoStatus['accounts'][number];
type PracticeFunnel = NonNullable<FunctionReturnType<typeof api.admin.dashboard.get>>['stats']['practiceFunnel'];
type Shown = { practiceId: string; pin: string };

const WALKTHROUGH = [1, 2, 3, 4, 5] as const;
const PHONE_TONE = { not_signed_in: 'neutral', unverified: 'warning', verified: 'success' } as const;

/** The translated message of a failed call. */
function useFailure() {
  const { t } = useTranslation();
  return (e: unknown) => {
    const message = errorMessage(e);
    return t(message.key, message.params ?? {});
  };
}

export function DemoScreen() {
  const status = useQuery(api.admin.demo.status, {});
  const dashboard = useQuery(api.admin.dashboard.get, {});
  const funnel = dashboard === undefined ? undefined : (dashboard?.stats.practiceFunnel ?? null);
  return status === undefined ? <DemoLoading /> : <DemoView status={status} funnel={funnel} />;
}

function DemoLoading() {
  const { t } = useTranslation();
  return (
    <Screen title={t('admin.demo')} wide>
      <SkeletonCard />
      <SkeletonCard />
    </Screen>
  );
}

/** `funnel`: undefined while loading, null before the first stats run. */
export function DemoView({ status, funnel }: { status: DemoStatus; funnel: PracticeFunnel | null | undefined }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.lg;
  const left = (
    <>
      <AreaSwitch status={status} />
      <Accounts status={status} />
      <Walkthrough />
    </>
  );
  const right = (
    <>
      <PracticeFunnelCard funnel={funnel} />
      <Hospital status={status} />
      {status.canChange ? <Reset /> : null}
    </>
  );
  return (
    <Screen title={t('admin.demo')} wide>
      <Text tone="muted">{t('admin.demoNote')}</Text>
      {status.canChange ? null : <Banner kind="info" text={t('admin.demoPracticeView')} />}
      {wide ? (
        <View className="flex-row items-start gap-s4">
          <View className="min-w-0 flex-1 gap-s4">{left}</View>
          <View className="min-w-0 flex-1 gap-s4">{right}</View>
        </View>
      ) : (
        <View className="gap-s4">
          {left}
          {right}
        </View>
      )}
    </Screen>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

/** Asks before an action that cannot be undone or signs people out; shows the failure in place. */
function Confirm({
  open,
  title,
  body,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const failureOf = useFailure();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const close = () => {
    setFailure(null);
    onClose();
  };
  const confirm = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await onConfirm();
      close();
    } catch (e) {
      setFailure(failureOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      footer={
        <View className="gap-s2">
          <Button label={confirmLabel} onPress={() => void confirm()} loading={busy} block />
          <Button label={t('common.cancel')} variant="ghost" onPress={close} block />
        </View>
      }
    >
      <View className="gap-s4">
        <Text>{body}</Text>
        {failure ? <Banner kind="error" text={failure} /> : null}
      </View>
    </Dialog>
  );
}

// ── The switch ──────────────────────────────────────────────────────────────

function AreaSwitch({ status }: { status: DemoStatus }) {
  const { t } = useTranslation();
  const toast = useToast();
  const failureOf = useFailure();
  const setEnabled = useMutation(api.admin.demo.setEnabled);
  const [asking, setAsking] = useState(false);

  const turnOn = async () => {
    try {
      await setEnabled({ enabled: true });
      toast.show(t('admin.done'));
    } catch (e) {
      toast.show(failureOf(e));
    }
  };

  return (
    <Card title={t('admin.demo')}>
      {status.canChange ? (
        <SwitchRow
          label={t('admin.demoEnabled')}
          helper={t('admin.demoEnabledHelp')}
          value={status.enabled}
          onChange={(on) => (on ? void turnOn() : setAsking(true))}
        />
      ) : (
        <Text variant="bodyStrong">{t('admin.demoEnabled')}</Text>
      )}
      <Confirm
        open={asking}
        title={t('admin.demoOffTitle')}
        body={t('admin.demoOffBody')}
        confirmLabel={t('admin.demoOff')}
        onConfirm={async () => {
          await setEnabled({ enabled: false });
          toast.show(t('admin.done'));
        }}
        onClose={() => setAsking(false)}
      />
    </Card>
  );
}

// ── Practice accounts ───────────────────────────────────────────────────────

function Accounts({ status }: { status: DemoStatus }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const number = new Intl.NumberFormat(intlLocale(language));
  const [shown, setShown] = useState<Shown | null>(null);
  const full = status.accounts.length >= status.max;
  return (
    <Card title={t('admin.demoAccounts')}>
      <Text variant="small" tone="muted">
        {t('admin.demoAccountsNote', { max: number.format(status.max) })}
      </Text>
      {status.accounts.length === 0 ? <Text>{t('admin.demoNoAccounts')}</Text> : null}
      {status.accounts.map((account) => (
        <AccountRow key={account.practiceId} account={account} canManage={status.canManage} onPin={setShown} />
      ))}
      {status.canManage ? (
        full ? (
          <Text variant="small" tone="warning">
            {t('admin.demoFull', { max: number.format(status.max) })}
          </Text>
        ) : (
          <CreateAccount onCreated={setShown} />
        )
      ) : null}
      <PinDialog shown={shown} onClose={() => setShown(null)} />
    </Card>
  );
}

function AccountRow({
  account,
  canManage,
  onPin,
}: {
  account: Account;
  canManage: boolean;
  onPin: (shown: Shown) => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const newPin = useAction(api.admin.demo.newPin);
  const remove = useMutation(api.admin.demo.removeAccount);
  const [asking, setAsking] = useState<'pin' | 'remove' | null>(null);
  const details = [
    account.donorGroup && account.donorGroup !== 'unknown' ? groupLabel(account.donorGroup) : t('admin.demoNoGroup'),
    ...(account.lastUsedAt !== null
      ? [t('admin.demoLastUsed', { time: formatDhakaDateTime(account.lastUsedAt, language) })]
      : []),
  ];

  return (
    <View className="gap-s2 border-t border-line pt-s3">
      <Text variant="bodyStrong">{`${account.practiceId} · ${account.name}`}</Text>
      <View className="flex-row flex-wrap gap-s2">
        <Chip label={t(`roles.${account.role}`)} />
        <Chip label={t(`admin.demoPhone.${account.phone}`)} tone={PHONE_TONE[account.phone]} />
      </View>
      <Text variant="small" tone="muted">
        {details.join(' · ')}
      </Text>
      {canManage ? (
        <View className="flex-row flex-wrap gap-s2">
          <Button
            label={t('admin.demoNewPin')}
            accessibilityLabel={`${t('admin.demoNewPin')}: ${account.practiceId}`}
            variant="secondary"
            size="sm"
            onPress={() => setAsking('pin')}
          />
          <Button
            label={t('admin.demoRemove')}
            accessibilityLabel={`${t('admin.demoRemove')}: ${account.practiceId}`}
            variant="danger"
            size="sm"
            onPress={() => setAsking('remove')}
          />
        </View>
      ) : null}
      <Confirm
        open={asking === 'pin'}
        title={t('admin.demoNewPinTitle', { id: account.practiceId })}
        body={t('admin.demoNewPinBody')}
        confirmLabel={t('admin.demoNewPin')}
        onConfirm={async () => onPin(await newPin({ practiceId: account.practiceId }))}
        onClose={() => setAsking(null)}
      />
      <Confirm
        open={asking === 'remove'}
        title={t('admin.demoRemoveTitle', { id: account.practiceId })}
        body={t('admin.demoRemoveBody')}
        confirmLabel={t('admin.demoRemove')}
        onConfirm={async () => {
          await remove({ practiceId: account.practiceId });
        }}
        onClose={() => setAsking(null)}
      />
    </View>
  );
}

function CreateAccount({ onCreated }: { onCreated: (shown: Shown) => void }) {
  const { t } = useTranslation();
  const failureOf = useFailure();
  const create = useAction(api.admin.demo.createAccount);
  const [name, setName] = useState('');
  const [role, setRole] = useState<'member' | 'volunteer'>('member');
  const [group, setGroup] = useState<BloodGroup | 'none'>('none');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const groups = useMemo<SelectOption<BloodGroup | 'none'>[]>(
    () => [
      { value: 'none', label: t('admin.demoGroupNone') },
      ...BLOOD_GROUPS.map((g) => ({ value: g, label: groupLabel(g) })),
    ],
    [t],
  );

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const shown = await create({ name: name.trim(), role, ...(group === 'none' ? {} : { donorGroup: group }) });
      setName('');
      setGroup('none');
      onCreated(shown);
    } catch (e) {
      setError(failureOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-s3 border-t border-line pt-s3">
      <Text variant="bodyStrong">{t('admin.demoCreate')}</Text>
      <Input
        label={t('admin.demoName')}
        value={name}
        onChangeText={setName}
        autoComplete="off"
        {...(error ? { error } : {})}
      />
      <ChoiceGroup
        label={t('admin.demoRoleLabel')}
        value={role}
        onChange={setRole}
        layout="row"
        options={[
          { value: 'member', label: t('roles.member') },
          { value: 'volunteer', label: t('roles.volunteer') },
        ]}
      />
      <Select label={t('admin.demoGroupLabel')} value={group} options={groups} onChange={setGroup} />
      <Button label={t('admin.demoCreate')} loading={busy} onPress={() => void submit()} />
    </View>
  );
}

/** The Practice ID and PIN, shown this once (the PIN is never stored in plain text). */
function PinDialog({ shown, onClose }: { shown: Shown | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={shown !== null}
      onClose={onClose}
      title={t('admin.demoPinTitle')}
      footer={<Button label={t('admin.demoPinDone')} onPress={onClose} block />}
    >
      {shown ? (
        <View className="gap-s4">
          <View className="gap-s1">
            <Text variant="small" tone="muted">
              {t('signin.practiceId')}
            </Text>
            <Text variant="title" selectable>
              {shown.practiceId}
            </Text>
          </View>
          <View className="gap-s1">
            <Text variant="small" tone="muted">
              {t('signin.practicePin')}
            </Text>
            <Text variant="title" selectable accessibilityLabel={shown.pin.split('').join(' ')}>
              {`${shown.pin.slice(0, 3)} ${shown.pin.slice(3)}`}
            </Text>
          </View>
          <Banner kind="warning" text={t('admin.practicePinOnce')} />
        </View>
      ) : null}
    </Dialog>
  );
}

// ── Practice hospital ───────────────────────────────────────────────────────

function Hospital({ status }: { status: DemoStatus }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { hospital } = status;
  const place = hospital ? (language === 'bn' ? hospital.placeBn : hospital.placeEn) : null;
  return (
    <Card title={t('admin.demoHospital')}>
      <Text variant="small" tone="muted">
        {t('admin.demoHospitalNote')}
      </Text>
      {hospital ? (
        <View className="gap-s1">
          <Text variant="bodyStrong">{language === 'bn' ? hospital.nameBn : hospital.nameEn}</Text>
          <Text variant="small">{[place, `${hospital.lat}, ${hospital.lng}`].filter(Boolean).join(' · ')}</Text>
        </View>
      ) : (
        <Text variant="small">{t('admin.demoHospitalNone')}</Text>
      )}
      {hospital && status.canManage && status.pilotDistrictId ? (
        <MoveHospital status={status} districtId={status.pilotDistrictId} />
      ) : null}
    </Card>
  );
}

/** Bangla digits and a decimal comma accepted; NaN when it is not a number. */
function coordinate(text: string): number {
  const latin = text
    .trim()
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(latin) ? Number(latin) : Number.NaN;
}

function MoveHospital({ status, districtId }: { status: DemoStatus; districtId: Id<'places'> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const failureOf = useFailure();
  const place = useMutation(api.admin.demo.placeHospital);
  const thanas = useQuery(api.places.list, { level: 'upazila', parentId: districtId });
  const [thana, setThana] = useState<string | null>(status.hospital?.upazilaId ?? null);
  const [lat, setLat] = useState(status.hospital ? String(status.hospital.lat) : '');
  const [lng, setLng] = useState(status.hospital ? String(status.hospital.lng) : '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const options = useMemo<SelectOption<string>[]>(() => {
    const locale = intlLocale(language);
    return (thanas ?? [])
      .map((p) => ({ value: p._id, label: language === 'bn' ? p.nameBn : p.nameEn, names: [p.nameEn, p.nameBn] }))
      .sort((a, b) => a.label.localeCompare(b.label, locale));
  }, [thanas, language]);

  const submit = async () => {
    const point = { lat: coordinate(lat), lng: coordinate(lng) };
    if (!thana) {
      setError(t('admin.demoThanaInvalid'));
      return;
    }
    if (Number.isNaN(point.lat) || Number.isNaN(point.lng)) {
      setError(t('admin.demoPointInvalid'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await place({ upazilaId: thana as Id<'places'>, ...point });
      toast.show(t('admin.done'));
    } catch (e) {
      setError(failureOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-s3 border-t border-line pt-s3">
      <Text variant="bodyStrong">{t('admin.demoMove')}</Text>
      <Select label={t('donor.setup.upazila')} value={thana} options={options} onChange={setThana} />
      <Text variant="small" tone="muted">
        {t('admin.demoPointHelp')}
      </Text>
      <Input label={t('admin.demoLat')} value={lat} onChangeText={setLat} keyboardType="decimal-pad" />
      <Input label={t('admin.demoLng')} value={lng} onChangeText={setLng} keyboardType="decimal-pad" />
      {error ? <Banner kind="error" text={error} /> : null}
      <Button label={t('admin.demoMove')} variant="secondary" loading={busy} onPress={() => void submit()} />
    </View>
  );
}

// ── Reset, walkthrough, funnel ──────────────────────────────────────────────

function Reset() {
  const { t } = useTranslation();
  const toast = useToast();
  const reset = useMutation(api.admin.demo.reset);
  const [asking, setAsking] = useState(false);
  return (
    <Card title={t('admin.demoReset')}>
      <Text variant="small">{t('admin.demoResetNote')}</Text>
      <Button label={t('admin.demoReset')} variant="danger" onPress={() => setAsking(true)} />
      <Confirm
        open={asking}
        title={t('admin.demoResetTitle')}
        body={t('admin.demoResetBody')}
        confirmLabel={t('admin.demoReset')}
        onConfirm={async () => {
          await reset({});
          toast.show(t('admin.demoResetStarted'));
        }}
        onClose={() => setAsking(false)}
      />
    </Card>
  );
}

function Walkthrough() {
  const { t } = useTranslation();
  const language = useLanguage();
  const number = new Intl.NumberFormat(intlLocale(language));
  return (
    <Card title={t('admin.demoWalkthrough')}>
      <View className="gap-s2" accessibilityRole="list">
        {WALKTHROUGH.map((step) => (
          <Text key={step} variant="small" role="listitem">
            {number.format(step)}. {t(`admin.demoStep.${step}`)}
          </Text>
        ))}
      </View>
    </Card>
  );
}

function PracticeFunnelCard({ funnel }: { funnel: PracticeFunnel | null | undefined }) {
  const { t } = useTranslation();
  if (funnel === undefined) return <SkeletonCard />;
  if (funnel === null)
    return (
      <Card title={t('admin.demoFunnel')}>
        <Text variant="small">{t('admin.demoFunnelWaiting')}</Text>
      </Card>
    );
  return <Funnel funnel={funnel} title={t('admin.demoFunnel')} note={t('admin.demoFunnelNote')} />;
}
