/**
 * SCR-V02 "Edit areas" · `/volunteer/areas` (Q-044). Only an approved volunteer has areas to edit; anyone else is sent
 * to `/volunteer`, which says where their application stands.
 */
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import { Redirect } from 'expo-router';

import { LoadingScreen } from '@/features/account/Gate';
import { AreasScreen } from '@/features/navigation/lazyScreens';
import { namesOf } from '@/features/volunteer/AreaPicker';

export default function VolunteerAreas() {
  const mine = useQuery(api.volunteers.getMine);
  if (mine === undefined) return <LoadingScreen />;
  if (mine?.status !== 'approved') return <Redirect href="/volunteer" />;
  return (
    <AreasScreen
      initial={{
        divisionId: null,
        districtId: null,
        upazilaIds: mine.areas.filter((a) => a.level === 'upazila').map((a) => a._id),
        districtIds: mine.areas.filter((a) => a.level === 'district').map((a) => a._id),
      }}
      initialNames={namesOf(mine.areas)}
    />
  );
}
