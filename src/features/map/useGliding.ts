/**
 * Donors on the way glide to their next position instead of jumping (positions arrive every S-39 seconds). With
 * "reduce motion" on, or a move longer than a trip update can be, they are simply drawn at the new place.
 */
import { distanceKm } from '@convex/rules/places';
import { useEffect, useRef, useState } from 'react';

import { between, type Mark } from './marks';
import type { Point } from './trip';

const GLIDE_MS = 1_600;
const MAX_GLIDE_KM = 5;

/** Where each mark is drawn: `from` at the start of a move, `to` at its end. */
export function glideStep(
  from: Readonly<Record<string, Point>>,
  to: Readonly<Record<string, Point>>,
  part: number,
): Record<string, Point> {
  return Object.fromEntries(
    Object.entries(to).map(([key, target]) => {
      const start = from[key];
      const jump = !start || distanceKm(start, target) > MAX_GLIDE_KM;
      return [key, jump ? target : between(start, target, part)];
    }),
  );
}

export function useGliding(marks: readonly Mark[], still: boolean): Mark[] {
  const [drawn, setDrawn] = useState<Record<string, Point>>({});
  const last = useRef<Record<string, Point>>({});
  const trips = JSON.stringify(
    Object.fromEntries(marks.filter((m) => m.kind === 'trip').map(({ key, lat, lng }) => [key, { lat, lng }])),
  );

  useEffect(() => {
    const to = JSON.parse(trips) as Record<string, Point>;
    const from = last.current;
    const began = Date.now();
    let frame = 0;
    const draw = () => {
      const part = still ? 1 : Math.min(1, (Date.now() - began) / GLIDE_MS);
      const now = glideStep(from, to, part);
      last.current = now;
      setDrawn(now);
      if (part < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [trips, still]);

  return marks.map((mark) => (mark.kind === 'trip' && drawn[mark.key] ? { ...mark, ...drawn[mark.key] } : mark));
}
