/**
 * The donor's answer on SCR-D04 (F-401, F-402, D16).
 * - **I can help** → the self-check (required) and the call-mode choice, pre-set from the donor profile, then
 *   `responses.accept`. One clientId per sheet, so a retry after a dropped connection cannot answer twice.
 * - **Can't this time** → an optional reason; "Donated recently" asks the date, which moves the next eligible date.
 * Errors stay in the sheet (`ERR_NOT_ELIGIBLE` with its reason and date, `ERR_REQUEST_CLOSED`, …); the screen behind
 * updates by itself because `getForDonor` is live.
 *
 * Both answers go through the outbox (F-207, specs SCR-D04 "offline → accept goes to the outbox with state line"): with
 * no connection the sheet shows "Waiting for network" and the answer is sent when the connection returns. A sheet
 * closed meanwhile hands the answer to the outbox runner, which reports it. "I can help" from a shared link
 * (`LinkAcceptSheet`, Q-077) is the same sheet sent straight to `responses.acceptFromLink`.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation } from 'convex/react';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Checkbox, ChoiceGroup, DateField, Sheet, useLanguage, WaitingForNetwork } from '@/components';
import { newClientId } from '@/lib/clientId';
import { todayInDhaka } from '@/lib/dates';
import { errorMessage, errorText } from '@/lib/errors';
import { useOutboxSend } from '@/lib/outbox';

export type CallMode = 'mutual' | 'donor_calls';
type DeclineReason = 'busy' | 'far' | 'donated' | 'unwell' | 'other';
const REASONS: readonly DeclineReason[] = ['busy', 'far', 'donated', 'unwell', 'other'];

type SheetProps = { open: boolean; onClose: () => void; requestId: Id<'requests'> };

/** Whether the sheet is still open when its answer arrives; closing it hands the answer to the outbox runner. */
function useStillOpen(open: boolean, release: (id: string) => void, id: string) {
  const stillOpen = useRef(open);
  useEffect(() => {
    stillOpen.current = open;
    if (!open) release(id);
  }, [open, release, id]);
  return stillOpen;
}

export function AcceptSheet({ open, onClose, requestId, defaultCallMode }: SheetProps & { defaultCallMode: CallMode }) {
  const { send, release } = useOutboxSend();
  const [clientId] = useState(newClientId);
  const stillOpen = useStillOpen(open, release, clientId);
  return (
    <AcceptForm
      open={open}
      onClose={onClose}
      defaultCallMode={defaultCallMode}
      stillOpen={stillOpen}
      submit={async (callMode) => {
        await send('responses.accept', clientId, { requestId, clientId, selfCheck: true, callMode });
        if (stillOpen.current) onClose();
      }}
    />
  );
}

const keep = () => undefined;

/**
 * "I can help" from a shared link (`/help/<slug>`, Q-077): the same self-check and call mode, sent straight to
 * `responses.acceptFromLink` (the screen behind needs the connection anyway). One clientId per sheet, so a retry
 * cannot answer twice. `onAccepted` gets the request's id — the alert screen (SCR-D04) takes over from there.
 */
export function LinkAcceptSheet({
  open,
  onClose,
  slug,
  defaultCallMode,
  onAccepted,
}: {
  open: boolean;
  onClose: () => void;
  slug: string;
  defaultCallMode: CallMode;
  onAccepted: (requestId: Id<'requests'>) => void;
}) {
  const accept = useMutation(api.responses.acceptFromLink);
  const [clientId] = useState(newClientId);
  const stillOpen = useStillOpen(open, keep, clientId);
  return (
    <AcceptForm
      open={open}
      onClose={onClose}
      defaultCallMode={defaultCallMode}
      stillOpen={stillOpen}
      submit={async (callMode) => {
        const answer = await accept({ slug, clientId, selfCheck: true, callMode });
        if (stillOpen.current) onAccepted(answer.requestId);
      }}
    />
  );
}

function AcceptForm({
  open,
  onClose,
  defaultCallMode,
  stillOpen,
  submit,
}: {
  open: boolean;
  onClose: () => void;
  defaultCallMode: CallMode;
  stillOpen: { current: boolean };
  submit: (callMode: CallMode) => Promise<void>;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [selfCheck, setSelfCheck] = useState(false);
  const [callMode, setCallMode] = useState<CallMode>(defaultCallMode);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await submit(callMode);
    } catch (error) {
      if (stillOpen.current) setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('alert.canHelp')}
      footer={
        <View className="gap-s2">
          <WaitingForNetwork active={busy} />
          <Button
            label={t('alert.confirm')}
            onPress={() => void confirm()}
            disabled={!selfCheck}
            loading={busy}
            block
          />
        </View>
      }
    >
      <View className="gap-s4">
        <Checkbox label={t('alert.selfCheck')} checked={selfCheck} onChange={setSelfCheck} />
        <ChoiceGroup
          label={t('alert.callMode.label')}
          value={callMode}
          onChange={setCallMode}
          layout="column"
          options={[
            { value: 'mutual', label: t('alert.callMode.mutual') },
            { value: 'donor_calls', label: t('alert.callMode.donorCalls') },
          ]}
          {...(callMode === 'donor_calls' ? { helper: t('alert.confirmedCallMode') } : {})}
        />
        {failure ? <Banner kind="error" text={failure} /> : null}
      </View>
    </Sheet>
  );
}

export function DeclineSheet({ open, onClose, requestId }: SheetProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { send: sendAnswer, release } = useOutboxSend();
  // `responses.decline` takes no clientId; this id only names the answer in the outbox.
  const [answerId] = useState(newClientId);
  const stillOpen = useStillOpen(open, release, answerId);
  const [reason, setReason] = useState<DeclineReason | null>(null);
  const [donatedDate, setDonatedDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ text: string; field: boolean } | null>(null);

  const send = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await sendAnswer('responses.decline', answerId, {
        requestId,
        ...(reason ? { reason } : {}),
        ...(reason === 'donated' && donatedDate ? { donatedDate } : {}),
      });
      if (stillOpen.current) onClose();
    } catch (error) {
      if (!stillOpen.current) return;
      const message = errorMessage(error);
      setFailure({ text: errorText(message, t, language), field: message.code === 'ERR_VALIDATION' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('alert.cantHelp')}
      footer={
        <View className="gap-s2">
          <WaitingForNetwork active={busy} />
          <Button label={t('alert.send')} onPress={() => void send()} loading={busy} block />
        </View>
      }
    >
      <View className="gap-s4">
        <ChoiceGroup
          label={t('alert.declineReason')}
          value={reason}
          onChange={setReason}
          layout="column"
          options={REASONS.map((value) => ({ value, label: t(`alert.reason.${value}`) }))}
        />
        {reason === 'donated' ? (
          <DateField
            label={t('donor.setup.lastDate')}
            value={donatedDate}
            onChange={setDonatedDate}
            max={todayInDhaka()}
            {...(failure?.field ? { error: failure.text } : {})}
          />
        ) : null}
        {failure && !failure.field ? <Banner kind="error" text={failure.text} /> : null}
      </View>
    </Sheet>
  );
}
