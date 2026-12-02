import { router } from 'expo-router';
import Layers from 'lucide-react-native/icons/layers';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ROUTES } from '@/shared/config';
import { Button, Card, DetailRow, ICON_SIZE, Text, useThemeColors } from '@/shared/ui';

/**
 * Staking on Home: what is staked, the unclaimed rewards and the way into the delegate flow.
 * Phones can only delegate. UI only: there is no staking source yet, so the amounts are N/A.
 */
export function StakeCard({ enterIndex }: { enterIndex: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const notAvailable = t('stake.notAvailable');
  return (
    <Card enterIndex={enterIndex} className="gap-4">
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-full bg-primary-50">
          <Layers size={ICON_SIZE.md} color={colors.accent.DEFAULT} />
        </View>
        <View className="flex-1 gap-1">
          <Text variant="label">{t('home.stake.title')}</Text>
          <Text variant="caption" tone="secondary">
            {t('home.stake.body')}
          </Text>
        </View>
      </View>
      <View>
        <DetailRow label={t('home.stake.staked')}>{notAvailable}</DetailRow>
        <DetailRow label={t('home.stake.rewards')}>{notAvailable}</DetailRow>
      </View>
      <Button
        label={t('home.stake.action')}
        icon={<Layers size={ICON_SIZE.md} color={colors.content.inverse} />}
        onPress={() => router.push(ROUTES.stake)}
      />
    </Card>
  );
}
