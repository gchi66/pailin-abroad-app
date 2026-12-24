import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState } from 'react';

import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { OnboardingScreen } from '@/src/screens/OnboardingScreen';
import { PreOnboardingScreen } from '@/src/screens/PreOnboardingScreen';

export default function OnboardingRoute() {
  const { user, profile, isLoading } = useAppSession();
  // A same-account auth refresh can run while a step is saving.
  if (!user || (isLoading && profile?.id !== user.id)) return <PageLoadingState />;
  return <AccountOnboarding key={user.id} />;
}

function AccountOnboarding() {
  const { user, profile } = useAppSession();
  const params = useLocalSearchParams<{ devtools?: string; preflight?: string; landing?: string }>();
  const [hasFinishedTakeoff, setHasFinishedTakeoff] = useState<boolean | null>(null);
  const handleBackToTakeoff = useCallback(() => setHasFinishedTakeoff(false), []);
  const handleTakeoffComplete = useCallback(() => setHasFinishedTakeoff(true), []);
  const skipPreviewTakeoff = profile?.is_admin === true && params.devtools === '1' && params.preflight === 'skip';
  const showOnboarding = hasFinishedTakeoff ?? (skipPreviewTakeoff || params.landing === '1');
  if (!showOnboarding) {
    return <PreOnboardingScreen onComplete={handleTakeoffComplete} emailVerified={user?.app_metadata?.provider === 'email'} />;
  }
  return <OnboardingScreen onBackToTakeoff={handleBackToTakeoff} />;
}
