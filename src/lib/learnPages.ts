/** Whether the learn pages and the links to them show (SCR-P03/P04, Q-099); `undefined` until the settings arrive. */
import { learnReviewed } from '@/content/generated';

import { useAppConfig } from './appConfig';
import { learnAllowed } from './content';

export function useLearnPages(): boolean | undefined {
  const config = useAppConfig();
  return learnAllowed(config?.features.learnPages, learnReviewed, process.env.EXPO_PUBLIC_APP_ENV === 'production');
}
