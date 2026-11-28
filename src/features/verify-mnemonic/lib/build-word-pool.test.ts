import { secureRandomInt } from '@/shared/lib';

import { buildWordPool } from './build-word-pool';

const WORDS = 'apple bread cider dough eagle fable grape honey igloo jelly kiwi lemon'.split(' ');

describe('buildWordPool', () => {
  it('holds every answer word plus the decoys, each chip once', () => {
    const pool = buildWordPool(
      { words: WORDS, answers: [1, 4, 9], decoyCount: 3 },
      secureRandomInt,
    );

    expect(pool).toHaveLength(6);
    expect(new Set(pool.map((chip) => chip.id)).size).toBe(6);
    expect(pool.every((chip) => chip.word === WORDS[chip.id])).toBe(true);
    const words = pool.map((chip) => chip.word);
    expect(words).toEqual(expect.arrayContaining(['bread', 'eagle', 'jelly']));
  });

  it('keeps decoys distinct from the answers and from each other', () => {
    // Phrases may repeat words; a decoy must never look like a right answer.
    const repeated = 'apple apple apple bread bread cider cider dough'.split(' ');
    for (let run = 0; run < 100; run += 1) {
      const pool = buildWordPool(
        { words: repeated, answers: [0, 3, 5], decoyCount: 3 },
        secureRandomInt,
      );
      const decoys = pool.filter((chip) => ![0, 3, 5].includes(chip.id)).map((chip) => chip.word);
      expect(decoys).toEqual(['dough']);
    }
  });

  it('keeps a repeated answer word as two chips', () => {
    const repeated = 'apple bread apple cider dough eagle'.split(' ');
    const pool = buildWordPool({ words: repeated, answers: [0, 2, 3], decoyCount: 1 }, () => 0);

    expect(pool.filter((chip) => chip.word === 'apple')).toHaveLength(2);
  });

  it('shuffles the chips', () => {
    const orders = new Set<string>();
    for (let run = 0; run < 50; run += 1) {
      const pool = buildWordPool(
        { words: WORDS, answers: [0, 1, 2], decoyCount: 3 },
        secureRandomInt,
      );
      orders.add(pool.map((chip) => chip.id).join());
    }
    expect(orders.size).toBeGreaterThan(1);
  });
});
