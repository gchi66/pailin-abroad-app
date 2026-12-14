import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { DailyChallengeReturningCompletionPreviewScreen } from '@/src/screens/DailyChallengeReturningCompletionPreviewScreen';

export default function DailyChallengeReturningCompletionPreviewRoute() {
  const { score: rawScore } = useLocalSearchParams<{ score?: string }>();
  const { isLoading, profile } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  const parsed = Number(rawScore ?? 5);
  const score = Number.isInteger(parsed) && parsed >= 0 && parsed <= 5 ? parsed : 5;
  if (isLoading) return <PageLoadingState language={uiLanguage} />;
  if (profile?.is_admin !== true) return <Redirect href="/(tabs)/account/profile" />;
  return <DailyChallengeReturningCompletionPreviewScreen score={score} />;
}
