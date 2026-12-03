import type { Clock } from './types.js';

export function compareClock(a: Clock, b: Clock): number {
  if (a.l !== b.l) return a.l - b.l;
  return a.s < b.s ? -1 : a.s > b.s ? 1 : 0;
}

export function maxClock(a: Clock | undefined, b: Clock | undefined): Clock {
  if (!a) return b ?? { l: 0, s: '' };
  if (!b) return a;
  return compareClock(a, b) >= 0 ? a : b;
}

export function tickClock(current: number, incoming?: Clock): number {
  return Math.max(current, incoming?.l ?? 0) + 1;
}
