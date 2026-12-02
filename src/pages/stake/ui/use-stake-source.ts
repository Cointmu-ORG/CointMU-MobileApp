import { balanceOf, useAccountBalancesStore } from '@/entities/account';
import { NATIVE_ASSET } from '@/entities/asset';
import { useAccountLabel, useDefaultAccount } from '@/entities/wallet';
import { useAmountDisplay } from '@/shared/model';

/**
 * The account a stake is made from: the default account for transfers, as on Home (D-92).
 * Values the app does not have yet come back as null, so the screen shows N/A.
 */
export function useStakeSource() {
  const account = useDefaultAccount();
  const labelOf = useAccountLabel();
  const { formatBalance } = useAmountDisplay();
  const { wei } = useAccountBalancesStore((state) =>
    balanceOf(state.balances, account?.address ?? ''),
  );
  return {
    account,
    label: account ? labelOf(account) : null,
    balanceText:
      wei === null ? null : `${formatBalance(wei, NATIVE_ASSET.decimals)} ${NATIVE_ASSET.symbol}`,
  };
}
