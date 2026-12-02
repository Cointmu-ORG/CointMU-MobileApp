import { Redirect } from 'expo-router';
import type { ReactNode } from 'react';

import { env, ROUTES } from '@/shared/config';

/** With the staking flag off (D-99) a /stake route, even a deep link, goes to Home instead. */
export function StakingGate({ children }: { children: ReactNode }) {
  if (!env.isStakingEnabled) return <Redirect href={ROUTES.home} />;
  return children;
}
