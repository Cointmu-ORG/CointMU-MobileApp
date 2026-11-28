import { View } from 'react-native';

import { PressableSurface, SURFACE_PALETTE, Text } from '@/shared/ui';

import type { WordChip } from '../lib/build-word-pool';

type WordPoolProps = {
  pool: readonly WordChip[];
  /** Chip ids already sitting in a slot; their place stays empty so the grid doesn't jump. */
  usedIds: ReadonlySet<number>;
  isDisabled: boolean;
  onPick: (chip: WordChip) => void;
};

const CHIP_SHAPE = 'min-h-12 items-center justify-center rounded-control border px-2 py-3';

/** Three-column grid of tappable words. Tapping replaces typing, so a word can't be misspelled. */
export function WordPool({ pool, usedIds, isDisabled, onPick }: WordPoolProps) {
  return (
    <View className="flex-row flex-wrap">
      {pool.map((chip) => (
        <View key={chip.id} className="w-1/3 p-1">
          {usedIds.has(chip.id) ? (
            <View className={`${CHIP_SHAPE} border-dashed border-border`} />
          ) : (
            <PressableSurface
              palette={SURFACE_PALETTE.key}
              className={`${CHIP_SHAPE} border-border-strong`}
              accessibilityRole="button"
              accessibilityLabel={chip.word}
              isBusy={isDisabled}
              onPress={() => onPick(chip)}
            >
              <Text variant="body" className="font-medium">
                {chip.word}
              </Text>
            </PressableSurface>
          )}
        </View>
      ))}
    </View>
  );
}
