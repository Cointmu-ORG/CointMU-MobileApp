import { usePreventScreenCapture } from 'expo-screen-capture';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useMnemonicWords, useWalletStore } from '@/entities/wallet';
import { secureRandomInt, type RandomInt } from '@/shared/lib';
import { Button, MOTION, Text, useShake, useThemeColors } from '@/shared/ui';

import { useQuizRound } from '../model/use-quiz-round';
import { QuizSlot } from './quiz-slot';
import { WordPool } from './word-pool';

type QuizFormProps = {
  words: readonly string[];
  randomInt: RandomInt;
  walletId: string;
  onPassed?: () => void;
};

function QuizForm({ words, randomInt, walletId, onPassed }: QuizFormProps) {
  // The pool shows phrase words, so it gets the same screenshot block as the backup screen.
  usePreventScreenCapture();
  const { t } = useTranslation();
  const round = useQuizRound(words, randomInt);
  const { style, shake } = useShake();
  const [isWrong, setIsWrong] = useState(false);
  const [isPassed, setIsPassed] = useState(false);

  const submit = () => {
    if (!round.isCorrect) {
      setIsWrong(true);
      shake();
      round.retry();
      return;
    }
    setIsWrong(false);
    setIsPassed(true);
    // Let the "correct" feedback show before the flow moves on (in onboarding, to set-pin).
    setTimeout(() => {
      useWalletStore.getState().completeBackup(walletId);
      onPassed?.();
    }, MOTION.slowMs);
  };

  const usedIds = new Set(round.placed.flatMap((chip) => (chip ? [chip.id] : [])));
  return (
    <View className="gap-4">
      <Animated.View style={style} className="gap-2">
        {round.indices.map((index, slot) => (
          <QuizSlot
            key={index}
            wordNumber={index + 1}
            word={round.placed[slot]?.word ?? null}
            isPassed={isPassed}
            onClear={() => round.clear(slot)}
          />
        ))}
      </Animated.View>
      {isWrong || isPassed ? (
        <Text
          variant="caption"
          tone={isPassed ? 'success' : 'danger'}
          accessibilityLiveRegion="polite"
        >
          {t(isPassed ? 'onboarding.verify.correct' : 'onboarding.verify.incorrect')}
        </Text>
      ) : null}
      <WordPool pool={round.pool} usedIds={usedIds} isDisabled={isPassed} onPick={round.place} />
      <Button
        label={t('onboarding.verify.submit')}
        onPress={submit}
        isDisabled={!round.isComplete}
        isLoading={isPassed}
      />
    </View>
  );
}

type MnemonicQuizProps = {
  /** The wallet whose backup is being verified. */
  walletId: string;
  /** Called once the wallet's backup is marked done. Onboarding needs none. */
  onPassed?: () => void;
  randomInt?: RandomInt;
};

/**
 * Pick 3 asked words from a pool of phrase words; only a full pass clears the wallet's pending
 * backup (D-14). A wrong answer asks 3 other positions (D-98).
 */
export function MnemonicQuiz({
  walletId,
  onPassed,
  randomInt = secureRandomInt,
}: MnemonicQuizProps) {
  const colors = useThemeColors();
  const { t } = useTranslation();
  const state = useMnemonicWords(walletId);
  if (state.status === 'loading') return <ActivityIndicator color={colors.accent.DEFAULT} />;
  if (state.status === 'error') {
    return <Text tone="danger">{t('onboarding.backup.loadError')}</Text>;
  }
  return (
    <QuizForm words={state.words} randomInt={randomInt} walletId={walletId} onPassed={onPassed} />
  );
}
