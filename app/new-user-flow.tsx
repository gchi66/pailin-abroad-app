import { Redirect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';

import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { AuthScreen } from '@/src/screens/AuthScreen';
import { EmailConfirmationScreen } from '@/src/screens/EmailConfirmationScreen';
import { OnboardingScreen } from '@/src/screens/OnboardingScreen';
import { OpeningScreen } from '@/src/screens/OpeningScreen';
import { PreOnboardingScreen } from '@/src/screens/PreOnboardingScreen';

type Stage = 'opening' | 'auth' | 'email' | 'takeoff' | 'onboarding';

export default function NewUserFlowRoute() {
  const { isLoading, profile } = useAppSession();
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('opening');
  const [socialSignup, setSocialSignup] = useState(false);
  const startPlacement = useCallback(() => router.replace('/placement-entry?preview=1'), [router]);
  const finishTakeoff = useCallback(() => setStage('onboarding'), []);
  const backToTakeoff = useCallback(() => setStage('takeoff'), []);
  const continueAuth = (method: 'email' | 'social' | 'guest') => {
    if (method === 'guest') { startPlacement(); return; }
    setSocialSignup(method === 'social');
    setStage(method === 'email' ? 'email' : 'takeoff');
  };

  if (isLoading) return <PageLoadingState />;
  if (profile?.is_admin !== true) return <Redirect href="/(tabs)/account/profile" />;

  if (stage === 'opening') return <OpeningScreen preview onPreviewContinue={() => setStage('auth')} />;
  if (stage === 'auth') return <AuthScreen preview onPreviewContinue={continueAuth} />;
  if (stage === 'email') return <EmailConfirmationScreen preview onPreviewContinue={() => setStage('takeoff')} />;
  if (stage === 'takeoff') return <PreOnboardingScreen emailVerified={!socialSignup} onComplete={finishTakeoff} onClose={() => router.back()} />;
  return <OnboardingScreen preview previewSocialSignup={socialSignup} onBackToTakeoff={backToTakeoff} onPreviewComplete={startPlacement} />;
}
