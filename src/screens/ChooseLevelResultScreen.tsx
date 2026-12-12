import React from 'react';
import { useLocalSearchParams } from 'expo-router';

import { savePlacementResult } from '@/src/api/placement-test';
import { PlacementDailyChallengeResult } from '@/src/components/placement/PlacementDailyChallengeResult';
import { useAppSession } from '@/src/context/app-session-context';

const VALID_LEVELS = new Set([1, 2, 5, 6, 9]);

export function ChooseLevelResultScreen() {
  const { user } = useAppSession();
  const params = useLocalSearchParams<{ level?: string | string[] }>();
  const rawLevel = Array.isArray(params.level) ? params.level[0] : params.level;
  const parsedLevel = Number(rawLevel);
  const level = VALID_LEVELS.has(parsedLevel) ? parsedLevel : 1;

  return <PlacementDailyChallengeResult level={level} onBeforeStart={() => savePlacementResult(level, user?.id ?? null)} />;
}
