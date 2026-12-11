/**
 * UDVASITO's own icons (specs §1.3.4) for the places people meet first: the tab bar, Home and the landing page. One
 * family: a 24 grid, round 2 px lines, and a blood drop somewhere in each. When `active`, the shape takes a soft tint and the drop turns
 * solid — so the state is never told by colour alone (the line also gets heavier). Everything else uses lucide.
 */
import type { ComponentType, ReactNode } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

import { colors } from '@/theme/tokens';

/** `aria-hidden` is accepted for a drop-in swap with lucide; the drawing is always hidden from screen readers. */
export type OwnIconProps = { size?: number; color: string; active?: boolean; 'aria-hidden'?: boolean };
export type OwnIcon = ComponentType<OwnIconProps>;

/** A drop whose tip is at (x, top) and whose round bottom is `r` wide on each side. */
const drop = (x: number, top: number, r: number) => {
  const shoulder = top + r * 1.55;
  return `M${x} ${top}C${x} ${top} ${x - r} ${shoulder - r * 0.4} ${x - r} ${shoulder + r * 0.35}a${r} ${r} 0 0 0 ${2 * r} 0C${x + r} ${shoulder - r * 0.4} ${x} ${top} ${x} ${top}Z`;
};

function Frame({ size = 24, children }: { size?: number | undefined; children: ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      {children}
    </Svg>
  );
}

const line = (color: string, active?: boolean) =>
  ({ stroke: color, strokeWidth: active ? 2.4 : 2, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const;
const tint = (color: string, active?: boolean) => (active ? { fill: color, fillOpacity: 0.16 } : { fill: 'none' });

/** Home: a house whose door is a drop. */
export function HomeIcon({ size, color, active }: OwnIconProps) {
  return (
    <Frame size={size}>
      <Path
        d="M5 9.6 12 3.8l7 5.8V19a1.6 1.6 0 0 1-1.6 1.6H6.6A1.6 1.6 0 0 1 5 19Z"
        {...tint(color, active)}
        {...line(color, active)}
      />
      <Path d="M2.8 11.4 12 3.8l9.2 7.6" {...line(color, active)} />
      <Path d={drop(12, 12.2, 2.3)} fill={active ? color : 'none'} {...line(color, active)} strokeWidth={1.8} />
    </Frame>
  );
}

/** My requests: a clipboard with a drop on it. */
export function RequestsIcon({ size, color, active }: OwnIconProps) {
  return (
    <Frame size={size}>
      <Path
        d="M9 4.6H7.4A2.4 2.4 0 0 0 5 7v11.6A2.4 2.4 0 0 0 7.4 21h9.2a2.4 2.4 0 0 0 2.4-2.4V7a2.4 2.4 0 0 0-2.4-2.4H15"
        {...tint(color, active)}
        {...line(color, active)}
      />
      <Rect x={9} y={2.8} width={6} height={3.6} rx={1.2} fill={active ? color : 'none'} {...line(color, active)} />
      <Path d={drop(12, 9.6, 2.8)} fill={active ? color : 'none'} {...line(color, active)} strokeWidth={1.8} />
    </Frame>
  );
}

/** Donate: a drop with a heart in it. */
export function DonateIcon({ size, color, active }: OwnIconProps) {
  return (
    <Frame size={size}>
      <Path d={drop(12, 2.4, 6.4)} fill={active ? color : 'none'} {...line(color, active)} />
      <Path
        d="M12 18.4c-2.6-1.8-3.4-3-3.4-4.1 0-1 .8-1.8 1.8-1.8.7 0 1.3.4 1.6 1 .3-.6.9-1 1.6-1 1 0 1.8.8 1.8 1.8 0 1.1-.8 2.3-3.4 4.1Z"
        fill={active ? colors.text.inverse : color}
      />
    </Frame>
  );
}

/** Volunteer: a hand holding up a heart. */
export function VolunteerIcon({ size, color, active }: OwnIconProps) {
  return (
    <Frame size={size}>
      <Path
        d="M12 11.2C9.3 9.4 8.4 8.1 8.4 6.9c0-1.1.9-2 2-2 .7 0 1.3.4 1.6 1 .3-.6.9-1 1.6-1 1.1 0 2 .9 2 2 0 1.2-.9 2.5-3.6 4.3Z"
        fill={active ? color : 'none'}
        {...line(color, active)}
        strokeWidth={1.8}
      />
      <Path
        d="M2.8 14H6l3.4-1.3a2.2 2.2 0 0 1 1.8.1l3 1.5a1.3 1.3 0 0 1-1.1 2.4l-2.3-.9M6 20.2h8.2l5.5-3.5a1.4 1.4 0 0 0-1.5-2.4l-3.6 1.8"
        {...line(color, active)}
      />
      <Path d="M6 13.6v6.8" {...line(color, active)} />
    </Frame>
  );
}

/** Admin: a shield with a tick. */
export function AdminIcon({ size, color, active }: OwnIconProps) {
  return (
    <Frame size={size}>
      <Path
        d="M12 2.8 19.2 5.6V11c0 4.8-3.1 8.5-7.2 10.2C7.9 19.5 4.8 15.8 4.8 11V5.6Z"
        {...tint(color, active)}
        {...line(color, active)}
      />
      <Path d="m8.7 11.8 2.3 2.3 4.4-4.5" {...line(color, active)} />
    </Frame>
  );
}

/** More: three tiles and a drop. */
export function MoreIcon({ size, color, active }: OwnIconProps) {
  return (
    <Frame size={size}>
      <Rect x={3.6} y={3.6} width={7} height={7} rx={2} {...tint(color, active)} {...line(color, active)} />
      <Rect x={13.4} y={3.6} width={7} height={7} rx={2} {...tint(color, active)} {...line(color, active)} />
      <Rect x={3.6} y={13.4} width={7} height={7} rx={2} {...tint(color, active)} {...line(color, active)} />
      <Path d={drop(16.9, 12.6, 2.9)} fill={active ? color : 'none'} {...line(color, active)} />
    </Frame>
  );
}

/** Need blood?: a drop with a plus — asking for blood. */
export function NeedBloodIcon({ size, color, active }: OwnIconProps) {
  return (
    <Frame size={size}>
      <Path d={drop(12, 2.4, 6.4)} fill={active ? color : 'none'} {...line(color, active)} />
      <Path
        d="M12 11.6v6M9 14.6h6"
        stroke={active ? colors.text.inverse : color}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </Frame>
  );
}

/** Alerts for a donor: a bell with a drop for its clapper. */
export function AlertIcon({ size, color, active }: OwnIconProps) {
  return (
    <Frame size={size}>
      <Path d="M6 16.4V11a6 6 0 0 1 12 0v5.4l1.6 1.8H4.4Z" {...tint(color, active)} {...line(color, active)} />
      <Path d="M12 2.8v2.2" {...line(color, active)} />
      <Path d={drop(12, 18.6, 1.9)} fill={color} />
    </Frame>
  );
}
