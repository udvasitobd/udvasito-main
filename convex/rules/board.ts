/**
 * The volunteers' request board (SCR-V02 item 2, F-703, story V02, Q-046). Pure: which open requests a filter keeps,
 * and their order — searching before covered, "needed now" first, then the longest without a confirmed donor.
 */
import type { Component, RequestGroup, Urgency } from './request';

export type ClaimFilter = 'unclaimed' | 'mine' | 'all';

export type BoardFilters = {
  group: RequestGroup | null;
  component: Component | null;
  claim: ClaimFilter;
  /** Hospital or area, either language; empty = all. */
  text: string;
};

export type BoardRow = {
  status: 'live' | 'covered';
  urgency: Urgency;
  bloodGroup: RequestGroup;
  component: Component;
  /** When the current search began, while no donor is confirmed; null once one is. */
  waitingFrom: number | null;
  neededBy: number;
  claim: 'none' | 'mine' | 'other';
  /** Hospital and area names in both languages, for the text filter. */
  names: readonly string[];
};

/** Lower case, single spaces, no ends — so "  Chattogram  Medical" finds "Chattogram Medical College". */
export function foldText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function onBoard(row: BoardRow, filters: BoardFilters): boolean {
  if (filters.group !== null && row.bloodGroup !== filters.group) return false;
  if (filters.component !== null && row.component !== filters.component) return false;
  if (filters.claim === 'unclaimed' && row.claim !== 'none') return false;
  if (filters.claim === 'mine' && row.claim !== 'mine') return false;
  const text = foldText(filters.text);
  return text === '' || row.names.some((name) => foldText(name).includes(text));
}

/**
 * Board order (SCR-V02: "urgency now first, then minutes without a confirmed donor"): requests still searching before
 * covered ones, "now" before "today"/"later", those without any confirmed donor first and the longest waiting at the
 * top, then the earliest needed-by.
 */
export function compareBoard(a: BoardRow, b: BoardRow): number {
  const flag = (yes: boolean) => (yes ? 1 : 0);
  return (
    flag(a.status === 'covered') - flag(b.status === 'covered') ||
    flag(a.urgency !== 'now') - flag(b.urgency !== 'now') ||
    flag(a.waitingFrom === null) - flag(b.waitingFrom === null) ||
    (a.waitingFrom ?? 0) - (b.waitingFrom ?? 0) ||
    a.neededBy - b.neededBy
  );
}

/** Whole minutes a request has waited without a confirmed donor (the board's "Waiting 12 min"); never below 0. */
export function minutesWaiting(waitingFrom: number, now: number): number {
  return Math.max(0, Math.floor((now - waitingFrom) / 60_000));
}
