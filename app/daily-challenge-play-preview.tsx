import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { DailyChallengeScreen } from '@/src/screens/DailyChallengeScreen';

export default function DailyChallengePlayPreviewRoute() {
  const { exercise, streak } = useLocalSearchParams<{ exercise?: string; streak?: string }>();
  const { isLoading, profile } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  const parsedStreak = Number(streak ?? 7);
  const initialStreak = Number.isInteger(parsedStreak) && parsedStreak >= 1 && parsedStreak <= 365 ? parsedStreak : 7;
  if (isLoading) return <PageLoadingState language={uiLanguage} />;
  if (profile?.is_admin !== true) return <Redirect href="/(tabs)/account/profile" />;
  return <DailyChallengeScreen key={`${exercise ?? 'default'}:${initialStreak}`} preview previewInitialStreak={initialStreak} previewAudioOnly={exercise === 'audio-1.7'} />;
}
