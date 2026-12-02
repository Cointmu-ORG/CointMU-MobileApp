import { router, useLocalSearchParams } from 'expo-router';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, ScrollView, View } from 'react-native';

import { ROUTES } from '@/shared/config';
import { Button, Card, DetailRow, Screen, Text, useThemeColors } from '@/shared/ui';

import { useStakeAmountText } from './use-stake-amount-text';

const HERO_ICON_SIZE = 32;

function finish() {
  router.dismissTo(ROUTES.home);
}

/** Android back goes home, never back into the PIN step. */
function useHardwareBack() {
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      finish();
      return true;
    });
    return () => subscription.remove();
  }, []);
}

/**
 * Step 4 of staking: the stake was handed over and is activating. UI only: there is no staking
 * transaction yet, so the status, the activation time and the transaction ID are N/A.
 */
export function StakeResultPage() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { amount = '' } = useLocalSearchParams<{ amount?: string }>();
  const amountText = useStakeAmountText(amount);
  const notAvailable = t('stake.notAvailable');
  useHardwareBack();

  return (
    <Screen>
      <ScrollView contentContainerClassName="gap-6 pb-6" showsVerticalScrollIndicator={false}>
        <View className="items-center gap-3 pt-4">
          <View className="h-20 w-20 items-center justify-center rounded-full bg-success-soft">
            <CircleCheck size={HERO_ICON_SIZE} color={colors.success.strong} />
          </View>
          <Text variant="heading" accessibilityRole="header" className="text-center">
            {t('stake.result.title')}
          </Text>
          <Text tone="secondary" className="text-center">
            {t('stake.result.body')}
          </Text>
          <Text variant="amount" className="text-center" numberOfLines={1} adjustsFontSizeToFit>
            {amountText ?? notAvailable}
          </Text>
        </View>
        <Card className="gap-0 py-2">
          <DetailRow label={t('stake.fields.pool')}>{notAvailable}</DetailRow>
          <DetailRow label={t('stake.fields.status')}>{t('stake.result.activating')}</DetailRow>
          <DetailRow label={t('stake.fields.activation')}>{notAvailable}</DetailRow>
          <DetailRow label={t('stake.fields.transaction')}>{notAvailable}</DetailRow>
        </Card>
      </ScrollView>
      {/* Outside the scroll view, so Done is always on screen; Screen keeps the bottom safe area. */}
      <View className="border-t border-border pt-3">
        <Button label={t('common.done')} onPress={finish} />
      </View>
    </Screen>
  );
}
