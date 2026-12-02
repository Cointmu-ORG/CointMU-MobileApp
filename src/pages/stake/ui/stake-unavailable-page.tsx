import { router } from 'expo-router';
import Hourglass from 'lucide-react-native/icons/hourglass';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ROUTES } from '@/shared/config';
import { Button, Notice, Screen, Text, useThemeColors } from '@/shared/ui';

import { StakingGate } from './staking-gate';

const HERO_ICON_SIZE = 32;

/**
 * The end of the flow while staking does not exist on the network: nothing was signed or sent,
 * and the screen says so. There is no success state until a real staking transaction exists.
 */
export function StakeUnavailablePage() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <StakingGate>
      <Screen>
        <ScrollView contentContainerClassName="gap-6 pb-6" showsVerticalScrollIndicator={false}>
          <View className="items-center gap-3 pt-4">
            <View className="h-20 w-20 items-center justify-center rounded-full bg-warning-soft">
              <Hourglass size={HERO_ICON_SIZE} color={colors.warning.strong} />
            </View>
            <Text variant="heading" accessibilityRole="header" className="text-center">
              {t('stake.unavailable.title')}
            </Text>
            <Text tone="secondary" className="text-center">
              {t('stake.unavailable.body')}
            </Text>
          </View>
          <Notice tone="info">{t('stake.unavailable.nothingSent')}</Notice>
        </ScrollView>
        {/* Outside the scroll view, so the button is always on screen. */}
        <View className="border-t border-border pt-3">
          <Button
            label={t('stake.unavailable.home')}
            onPress={() => router.dismissTo(ROUTES.home)}
          />
        </View>
      </Screen>
    </StakingGate>
  );
}
