import { router } from 'expo-router';
import Users from 'lucide-react-native/icons/users';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ROUTES } from '@/shared/config';
import {
  Button,
  Card,
  ICON_SIZE,
  Notice,
  StickyFormScreen,
  Text,
  useThemeColors,
} from '@/shared/ui';

import { StakingGate } from './staking-gate';

/**
 * Step 1 of staking: pick a pool to delegate to. Phones can only delegate; running a validator
 * is a desktop feature. There is no pool source yet, so the list shows its empty state and
 * Continue stays disabled: there is nothing to pick.
 */
export function StakePoolsPage() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <StakingGate>
      <StickyFormScreen
        top={<Notice tone="info">{t('stake.pools.delegateOnly')}</Notice>}
        bottom={
          // TODO(staking): enable once a pool from the registry is selected.
          <Button
            label={t('common.continue')}
            isDisabled
            onPress={() => router.push(ROUTES.stakeAmount)}
          />
        }
      >
        <Card className="items-center gap-3 py-8">
          <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-50">
            <Users size={ICON_SIZE.lg} color={colors.accent.DEFAULT} />
          </View>
          <Text variant="label" className="text-center">
            {t('stake.pools.emptyTitle')}
          </Text>
          <Text variant="caption" tone="secondary" className="text-center">
            {t('stake.pools.emptyBody')}
          </Text>
        </Card>
      </StickyFormScreen>
    </StakingGate>
  );
}
