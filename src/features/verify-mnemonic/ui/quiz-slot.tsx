import { useTranslation } from 'react-i18next';

import { PressableSurface, SURFACE_PALETTE, Text } from '@/shared/ui';

type QuizSlotProps = {
  wordNumber: number;
  word: string | null;
  isPassed: boolean;
  /** Sends the word back to the pool. */
  onClear: () => void;
};

/** One asked position. Tapping a filled slot empties it; an empty slot waits for a chip. */
export function QuizSlot({ wordNumber, word, isPassed, onClear }: QuizSlotProps) {
  const { t } = useTranslation();
  const border = isPassed
    ? 'border-success'
    : word
      ? 'border-border-active'
      : 'border-border-strong';
  return (
    <PressableSurface
      palette={SURFACE_PALETTE.key}
      className={`min-h-14 flex-row items-center gap-3 rounded-control border px-4 py-3 ${border}`}
      accessibilityRole="button"
      accessibilityLabel={t('onboarding.verify.wordLabel', { number: wordNumber })}
      accessibilityValue={{ text: word ?? t('onboarding.verify.emptySlot') }}
      accessibilityHint={word ? t('onboarding.verify.clearHint') : undefined}
      isBusy={isPassed}
      onPress={() => {
        if (word) onClear();
      }}
    >
      <Text variant="label" tone="secondary" className="w-10">
        {`#${wordNumber}`}
      </Text>
      <Text variant="body" className="font-medium">
        {word ?? ''}
      </Text>
    </PressableSurface>
  );
}
