import { Redirect } from 'expo-router';
import React from 'react';

import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { DailyChallengeOpeningPreviewScreen } from '@/src/screens/DailyChallengeOpeningPreviewScreen';

export default function DailyChallengeOpenRoute() {
  const { isLoading, hasMembership } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  if (isLoading) return <PageLoadingState language={uiLanguage} />;
  if (!hasMembership) return <Redirect href="/(tabs)" />;
  return <DailyChallengeOpeningPreviewScreen preview={false} />;
}
