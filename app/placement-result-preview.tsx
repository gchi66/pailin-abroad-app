import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

import { PlacementDailyChallengeResult } from '@/src/components/placement/PlacementDailyChallengeResult';
import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';

const PREVIEW_LEVELS = new Set([1, 2, 5, 6, 9]);

export default function PlacementResultPreviewRoute() {
  const { level: rawLevel } = useLocalSearchParams<{ level?: string }>();
  const { isLoading, profile } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  const parsed = Number(rawLevel ?? 1);
  const level = PREVIEW_LEVELS.has(parsed) ? parsed : 1;
  if (isLoading) return <PageLoadingState language={uiLanguage} />;
  if (profile?.is_admin !== true) return <Redirect href="/(tabs)/account/profile" />;
  return <PlacementDailyChallengeResult level={level} preview />;
}
