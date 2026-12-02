import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NATIVE_ASSET } from '@/entities/asset';
import { parseAmountInput } from '@/shared/lib';
import { ROUTES } from '@/shared/config';
import { Button, Card, DetailRow, Input, StickyFormScreen } from '@/shared/ui';

import { StakingGate } from './staking-gate';
import { useStakeSource } from './use-stake-source';

/** Step 2 of staking: how much CMU to delegate, from the default account (like Transfer). */
export function StakeAmountPage() {
  const { t, i18n } = useTranslation();
  const { label, balanceText } = useStakeSource();
  const [amount, setAmount] = useState('');
  const parsed = parseAmountInput(amount, NATIVE_ASSET.decimals, i18n.language);
  const isValid = parsed.ok && parsed.value > 0n;
  const notAvailable = t('stake.notAvailable');

  return (
    <StakingGate>
      <StickyFormScreen
        top={
          <Card className="gap-0 py-2">
            <DetailRow label={t('stake.fields.from')}>{label ?? notAvailable}</DetailRow>
            <DetailRow label={t('stake.fields.pool')}>{notAvailable}</DetailRow>
          </Card>
        }
        bottom={
          <Button
            label={t('common.continue')}
            isDisabled={!isValid}
            onPress={() => router.push({ pathname: ROUTES.stakeReview, params: { amount } })}
          />
        }
      >
        <Input
          label={t('stake.amount.label', { symbol: NATIVE_ASSET.symbol })}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0"
          message={t('stake.amount.available', { amount: balanceText ?? notAvailable })}
        />
        <Card className="gap-0 py-2">
          <DetailRow label={t('stake.fields.minimum')}>{notAvailable}</DetailRow>
          <DetailRow label={t('stake.fields.estimatedRewards')}>{notAvailable}</DetailRow>
        </Card>
      </StickyFormScreen>
    </StakingGate>
  );
}
