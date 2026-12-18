import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { DailyChallengeFirstCompletionPreviewScreen } from '@/src/screens/DailyChallengeFirstCompletionPreviewScreen';

export default function DailyChallengeFirstCompletionPreviewRoute() {
  const { score: rawScore, level: rawLevel } = useLocalSearchParams<{ score?: string; level?: string }>();
  const { isLoading, profile } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  const parsed = Number(rawScore ?? 5);
  const score = Number.isInteger(parsed) && parsed >= 0 && parsed <= 5 ? parsed : 5;
  const level = Number(rawLevel);
  const startingLevel = Number.isInteger(level) && level >= 1 && level <= 16 ? level : undefined;
  if (isLoading) return <PageLoadingState language={uiLanguage} />;
  if (profile?.is_admin !== true) return <Redirect href="/(tabs)/account/profile" />;
  return <DailyChallengeFirstCompletionPreviewScreen score={score} startingLevel={startingLevel} />;
}
