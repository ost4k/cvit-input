import type { ActionPhase } from './types.js';

export interface ControlOptions {
  readonly engage?: number;
  readonly release?: number;
  readonly delayMs?: number;
  readonly intervalMs?: number;
}

/** Interpret a normalized positive magnitude. A newly observed held control waits for neutral. */
export function createDigitalControl({ engage = 0.55, release = 0.35, delayMs = 350, intervalMs = 100 }: ControlOptions = {}) {
  if (![engage, release, delayMs, intervalMs].every(Number.isFinite) ||
      release < 0 || release >= engage || engage > 1 || delayMs < 0 || intervalMs <= 0) {
    throw new RangeError('Invalid input control thresholds or repeat timing');
  }
  let state: 'neutral-required' | 'up' | 'down' = 'neutral-required';
  let nextRepeat = 0;
  return {
    update(value: number, time: number): ActionPhase | undefined {
      if (state === 'neutral-required') {
        if (value <= release) state = 'up';
      } else if (state === 'up') {
        if (value >= engage) {
          state = 'down';
          nextRepeat = time + delayMs;
          return 'press';
        }
      } else if (value <= release) {
        state = 'up';
        return 'release';
      } else if (time >= nextRepeat) {
        nextRepeat = time + intervalMs;
        return 'repeat';
      }
    },
  };
}
