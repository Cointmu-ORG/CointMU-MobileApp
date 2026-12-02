import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { NATIVE_ASSET } from '@/entities/asset';
import { ROUTES } from '@/shared/config';
import { Button, Card, DetailRow, FormScreen, Notice, Text } from '@/shared/ui';

import { StakingGate } from './staking-gate';
import { useStakeAmountText } from './use-stake-amount-text';
import { useStakeSource } from './use-stake-source';

/**
 * Step 3 of staking: everything the user would confirm. There is no staking contract yet, so
 * confirming signs nothing and asks for no PIN: it says staking is not available yet.
 */
export function StakeReviewPage() {
  const { t } = useTranslation();
  const { amount = '' } = useLocalSearchParams<{ amount?: string }>();
  const amountText = useStakeAmountText(amount);
  const { account, label } = useStakeSource();
  const notAvailable = t('stake.notAvailable');

  // TODO(staking): once the staking contract exists, show the PinPrompt here (D-15, D-59), then
  // sign and send the delegation and hand over to a status screen that follows the real tx.
  const confirm = () => router.push(ROUTES.stakeUnavailable);

  return (
    <StakingGate>
      <FormScreen>
        <View className="gap-4">
          <Card className="gap-0 py-2">
            <DetailRow label={t('stake.fields.from')}>
              <Text className="text-right">{label ?? notAvailable}</Text>
              {account ? (
                <Text variant="mono" tone="secondary" className="text-right" selectable>
                  {account.address}
                </Text>
              ) : null}
            </DetailRow>
            <DetailRow label={t('stake.fields.pool')}>{notAvailable}</DetailRow>
            <DetailRow label={t('stake.fields.amount')}>
              <Text variant="label" className="text-right">
                {amountText ?? notAvailable}
              </Text>
            </DetailRow>
            <DetailRow label={t('stake.fields.commission')}>{notAvailable}</DetailRow>
            <DetailRow label={t('stake.fields.estimatedRewards')}>{notAvailable}</DetailRow>
            <DetailRow label={t('stake.fields.activation')}>{notAvailable}</DetailRow>
            <DetailRow label={t('stake.fields.fee')}>{notAvailable}</DetailRow>
          </Card>
          <Notice tone="info">
            {t('stake.review.exitNote', { symbol: NATIVE_ASSET.symbol, wait: notAvailable })}
          </Notice>
          <Button label={t('stake.review.confirm')} onPress={confirm} />
        </View>
      </FormScreen>
    </StakingGate>
  );
}
