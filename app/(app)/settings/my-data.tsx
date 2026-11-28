/** SCR-M07 · Privacy & my data — `/settings/my-data` (F-603, story D07, Q-049). */
import { api } from '@convex/_generated/api';
import { useAction, useMutation, useQuery } from 'convex/react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components';
import { MyDataPanel } from '@/features/navigation/lazyScreens';

export default function MyDataScreen() {
  const { t } = useTranslation();
  const holders = useQuery(api.profiles.whoHasMyNumber);
  const exportMyData = useAction(api.profiles.exportMyData);
  const requestDeletion = useMutation(api.profiles.requestDeletion);
  return (
    <Screen title={t('settings.myData')}>
      <MyDataPanel
        holders={holders}
        handlers={{
          download: () => exportMyData({}),
          // The account is now being deleted: gate G6 opens SCR-O06 (with "Cancel deletion").
          requestDeletion: async (confirmWord) => {
            await requestDeletion({ confirmWord });
          },
        }}
      />
    </Screen>
  );
}
