import type { RandomInt } from '@/shared/lib';

/**
 * Picks `count` distinct word positions in [0, wordCount), sorted ascending so the quiz asks in
 * phrase order. `excluded` positions are never picked (the round the user just failed). Partial
 * Fisher-Yates over the remaining positions; `randomInt` is injected for tests.
 */
export function pickQuizIndices(
  wordCount: number,
  count: number,
  randomInt: RandomInt,
  excluded: readonly number[] = [],
): number[] {
  const positions = Array.from({ length: wordCount }, (_, index) => index).filter(
    (index) => !excluded.includes(index),
  );
  if (count > positions.length) {
    throw new RangeError(`Cannot pick ${count} quiz words from ${positions.length}`);
  }
  for (let i = 0; i < count; i += 1) {
    const j = i + randomInt(positions.length - i);
    [positions[i], positions[j]] = [positions[j] as number, positions[i] as number];
  }
  return positions.slice(0, count).sort((a, b) => a - b);
}
