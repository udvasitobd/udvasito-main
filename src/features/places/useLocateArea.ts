/**
 * "Use my location" (SCR-D02, SCR-M02): one foreground location fix, matched to the nearest thana/upazila on this device.
 * The coordinates never leave the phone — the app downloads the public place list and does the matching itself —
 * and are never stored or logged (`donor.setup.locationNote`). Any failure (denied, no fix, outside Bangladesh)
 * returns null and the person picks the area by hand.
 */
import { api } from '@convex/_generated/api';
import { distanceKm, insideBangladesh } from '@convex/rules/places';
import { useConvex } from 'convex/react';
import { useCallback } from 'react';

import { nearestPlace } from '@/features/donor/setupForm';

import { currentPoint } from './currentPoint';

/** `point` stays on the device (the request form sorts nearby hospitals with it); it is never sent or stored. */
export type LocatedArea = {
  divisionId: string;
  districtId: string;
  upazilaId: string;
  point: { lat: number; lng: number };
};

export function useLocateArea() {
  const convex = useConvex();
  return useCallback(async (): Promise<LocatedArea | null> => {
    try {
      const point = await currentPoint();
      if (typeof point === 'string' || !insideBangladesh(point.lat, point.lng)) return null;

      const [upazilas, districts] = await Promise.all([
        convex.query(api.places.list, { level: 'upazila' }),
        convex.query(api.places.list, { level: 'district' }),
      ]);
      const upazila = nearestPlace(point, upazilas, distanceKm);
      const district = districts.find((d) => d._id === upazila?.parentId);
      if (!upazila || !district?.parentId) return null;
      return { divisionId: district.parentId, districtId: district._id, upazilaId: upazila._id, point };
    } catch {
      return null;
    }
  }, [convex]);
}
