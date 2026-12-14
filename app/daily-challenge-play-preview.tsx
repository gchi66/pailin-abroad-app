import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { DailyChallengeScreen } from '@/src/screens/DailyChallengeScreen';

export default function DailyChallengePlayPreviewRoute() {
  const { exercise } = useLocalSearchParams<{ exercise?: string }>();
  const { isLoading, profile } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  if (isLoading) return <PageLoadingState language={uiLanguage} />;
  if (profile?.is_admin !== true) return <Redirect href="/(tabs)/account/profile" />;
  return <DailyChallengeScreen key={exercise ?? 'default'} preview previewAudioOnly={exercise === 'audio-1.7'} />;
}
