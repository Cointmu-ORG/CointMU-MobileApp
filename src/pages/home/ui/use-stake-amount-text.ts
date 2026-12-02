import { useTranslation } from 'react-i18next';

import { NATIVE_ASSET } from '@/entities/asset';
import { formatAmount, parseAmountInput } from '@/shared/lib';

/** The amount typed on the amount step, exact and with its symbol; null if it does not parse. */
export function useStakeAmountText(input: string): string | null {
  const { i18n } = useTranslation();
  const parsed = parseAmountInput(input, NATIVE_ASSET.decimals, i18n.language);
  if (!parsed.ok) return null;
  const value = formatAmount(parsed.value, NATIVE_ASSET.decimals, {
    locale: i18n.language,
    maxFractionDigits: NATIVE_ASSET.decimals,
  });
  return `${value} ${NATIVE_ASSET.symbol}`;
}
