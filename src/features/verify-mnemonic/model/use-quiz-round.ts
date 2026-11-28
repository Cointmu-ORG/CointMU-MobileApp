import { useState } from 'react';

import type { RandomInt } from '@/shared/lib';

import { buildWordPool, type WordChip } from '../lib/build-word-pool';
import { pickQuizIndices } from '../lib/pick-quiz-indices';

const QUIZ_WORD_COUNT = 3; // D-14
/** Wrong words mixed into the pool, so the right ones can't be found by elimination. */
const DECOY_COUNT = 3;

type Round = { readonly indices: readonly number[]; readonly pool: readonly WordChip[] };

function newRound(words: readonly string[], randomInt: RandomInt, excluded: readonly number[]) {
  const indices = pickQuizIndices(words.length, QUIZ_WORD_COUNT, randomInt, excluded);
  const pool = buildWordPool({ words, answers: indices, decoyCount: DECOY_COUNT }, randomInt);
  return { indices, pool } satisfies Round;
}

const emptySlots = (): (WordChip | null)[] => Array.from({ length: QUIZ_WORD_COUNT }, () => null);

/**
 * One quiz round: the asked positions, the word pool and the word placed in each slot. A wrong
 * round is replaced by one that asks none of the same positions (D-14, D-98).
 */
export function useQuizRound(words: readonly string[], randomInt: RandomInt) {
  const [round, setRound] = useState(() => newRound(words, randomInt, []));
  const [placed, setPlaced] = useState(emptySlots);

  /** Puts the chip in the first empty slot; ignored when every slot is full. */
  const place = (chip: WordChip) =>
    setPlaced((current) => {
      const slot = current.indexOf(null);
      if (slot === -1) return current;
      return current.map((existing, index) => (index === slot ? chip : existing));
    });

  const clear = (slot: number) =>
    setPlaced((current) => current.map((existing, index) => (index === slot ? null : existing)));

  const retry = () => {
    setRound(newRound(words, randomInt, round.indices));
    setPlaced(emptySlots());
  };

  return {
    indices: round.indices,
    pool: round.pool,
    placed,
    isComplete: placed.every((chip) => chip !== null),
    isCorrect: round.indices.every((index, slot) => placed[slot]?.word === words[index]),
    place,
    clear,
    retry,
  };
}
