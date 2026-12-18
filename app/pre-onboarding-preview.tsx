import { Redirect, useRouter } from 'expo-router';
import React, { useCallback } from 'react';

import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { PreOnboardingScreen } from '@/src/screens/PreOnboardingScreen';

export default function PreOnboardingPreviewRoute() {
  const { isLoading, profile } = useAppSession();
  const router = useRouter();
  const handleComplete = useCallback(() => router.replace('/onboarding?devtools=1&preflight=skip'), [router]);
  if (isLoading) return <PageLoadingState />;
  if (profile?.is_admin !== true) return <Redirect href="/(tabs)/account/profile" />;
  return <PreOnboardingScreen onComplete={handleComplete} onClose={() => router.back()} />;
}
