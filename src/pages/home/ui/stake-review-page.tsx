import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { NATIVE_ASSET } from '@/entities/asset';
import { PinPrompt } from '@/entities/auth';
import { ROUTES } from '@/shared/config';
import { Button, Card, DetailRow, FormScreen, Notice, Text } from '@/shared/ui';

import { useStakeAmountText } from './use-stake-amount-text';
import { useStakeSource } from './use-stake-source';

type Step = 'review' | 'auth';

/**
 * Step 3 of staking: everything the user is about to confirm, then the full-screen PIN prompt
 * used before every transfer (D-15, D-59). UI only: nothing is signed yet.
 */
export function StakeReviewPage() {
  const { t } = useTranslation();
  const { amount = '' } = useLocalSearchParams<{ amount?: string }>();
  const amountText = useStakeAmountText(amount);
  const { account, label } = useStakeSource();
  const [step, setStep] = useState<Step>('review');
  const notAvailable = t('stake.notAvailable');

  if (step === 'auth') {
    return (
      <FormScreen>
        <PinPrompt
          title={t('stake.review.authTitle')}
          subtitle={t('stake.review.authSubtitle')}
          biometrics={{ prompt: t('stake.review.authTitle') }}
          // TODO(staking): sign and send the delegation here once the staking contract exists.
          onVerified={() => router.replace({ pathname: ROUTES.stakeResult, params: { amount } })}
        />
      </FormScreen>
    );
  }

  return (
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
        <Button label={t('stake.review.confirm')} onPress={() => setStep('auth')} />
      </View>
    </FormScreen>
  );
}
