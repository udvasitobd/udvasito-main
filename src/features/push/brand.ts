/**
 * SCR-D07 battery steps: which brand's steps an Android phone gets (specs SCR-D07, DEP-08, Q-055). Pure — the screen
 * passes the phone's own `Brand` and `Manufacturer` (React Native's `Platform.constants`). Sub-brands follow the
 * maker's software: Redmi and POCO run Xiaomi's, iQOO runs Vivo's, OnePlus runs Oppo's, itel runs Transsion's.
 */
export const GUIDE_BRANDS = ['xiaomi', 'samsung', 'oppo_realme', 'vivo', 'tecno_infinix', 'other'] as const;
export type GuideBrand = (typeof GUIDE_BRANDS)[number];

/** roadmap §5.5: `alertGuide.brand.<brand>.step1…step4`. */
export const GUIDE_STEPS_MAX = 4;

const MAKERS: [RegExp, GuideBrand][] = [
  [/xiaomi|redmi|poco/, 'xiaomi'],
  [/samsung/, 'samsung'],
  [/oppo|realme|oneplus/, 'oppo_realme'],
  [/vivo|iqoo/, 'vivo'],
  [/tecno|infinix|itel|transsion/, 'tecno_infinix'],
];

export function guideBrand(...names: (string | null | undefined)[]): GuideBrand {
  for (const name of names) {
    const value = (name ?? '').toLowerCase();
    if (!value) continue;
    const found = MAKERS.find(([pattern]) => pattern.test(value));
    if (found) return found[1];
  }
  return 'other';
}

/** The brand's step keys that exist, in order (a brand has 2–4). */
export function guideStepKeys(brand: GuideBrand, exists: (key: string) => boolean): string[] {
  const keys: string[] = [];
  for (let n = 1; n <= GUIDE_STEPS_MAX; n += 1) {
    const key = `alertGuide.brand.${brand}.step${n}`;
    if (!exists(key)) break;
    keys.push(key);
  }
  return keys;
}
