/** Who made the map (OpenStreetMap's licence asks for it): the link under the rows; the map shows the short form. */
import { useTranslation } from 'react-i18next';

import { TextLink } from '@/components/TextLink';

const COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

export function MapCredit() {
  const { t } = useTranslation();
  return <TextLink href={COPYRIGHT_URL}>{t('map.credit')}</TextLink>;
}
