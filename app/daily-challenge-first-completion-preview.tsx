import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { DailyChallengeFirstCompletionPreviewScreen } from '@/src/screens/DailyChallengeFirstCompletionPreviewScreen';

export default function DailyChallengeFirstCompletionPreviewRoute() {
  const { score: rawScore } = useLocalSearchParams<{ score?: string }>();
  const { isLoading, profile } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  const parsed = Number(rawScore ?? 5);
  const score = Number.isInteger(parsed) && parsed >= 0 && parsed <= 5 ? parsed : 5;
  if (isLoading) return <PageLoadingState language={uiLanguage} />;
  if (profile?.is_admin !== true) return <Redirect href="/(tabs)/account/profile" />;
  return <DailyChallengeFirstCompletionPreviewScreen score={score} />;
}
