import { Redirect } from 'expo-router';
import React from 'react';

import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { DailyChallengeScreen } from '@/src/screens/DailyChallengeScreen';

export default function DailyChallengeRoute() {
  const { isLoading, hasMembership } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  if (isLoading) return <PageLoadingState language={uiLanguage} />;
  if (!hasMembership) return <Redirect href="/(tabs)" />;
  return <DailyChallengeScreen />;
}
