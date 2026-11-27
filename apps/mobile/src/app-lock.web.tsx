import type { PropsWithChildren } from 'react';

/** Browsers have no device lock to check against; the phone build uses app-lock.tsx. */
export const appLockSupported = false;

export async function canUseAppLock(): Promise<boolean> {
  return false;
}

export async function confirmIdentity(_promptMessage: string): Promise<boolean> {
  return false;
}

export function AppLock({ children }: PropsWithChildren<{ enabled: boolean }>) {
  return <>{children}</>;
}
