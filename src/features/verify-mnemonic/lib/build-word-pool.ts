import type { RandomInt } from '@/shared/lib';

/** One tappable word. `id` is the word's position in the phrase, so it is unique and stable. */
export type WordChip = { readonly id: number; readonly word: string };

type WordPoolInput = {
  words: readonly string[];
  /** Positions the quiz asks for; each gets its own chip, even when two share a word. */
  answers: readonly number[];
  /** How many other phrase words to mix in. Fewer when the phrase has no more distinct words. */
  decoyCount: number;
};

function shuffle<T>(items: T[], randomInt: RandomInt): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j] as T, items[i] as T];
  }
  return items;
}

/**
 * The chips for one quiz round: the answer words plus decoys from the same phrase, shuffled.
 * A decoy never repeats an answer word or another decoy, so no two chips look alike unless
 * the phrase itself repeats an answer word.
 */
export function buildWordPool(
  { words, answers, decoyCount }: WordPoolInput,
  randomInt: RandomInt,
): WordChip[] {
  const answerChips = answers.map((id) => ({ id, word: words[id] ?? '' }));
  const taken = new Set(answerChips.map((chip) => chip.word));
  const candidates = shuffle(
    words.map((word, id) => ({ id, word })).filter((chip) => !answers.includes(chip.id)),
    randomInt,
  );
  const decoys: WordChip[] = [];
  for (const chip of candidates) {
    if (decoys.length === decoyCount) break;
    if (taken.has(chip.word)) continue;
    taken.add(chip.word);
    decoys.push(chip);
  }
  return shuffle([...answerChips, ...decoys], randomInt);
}
