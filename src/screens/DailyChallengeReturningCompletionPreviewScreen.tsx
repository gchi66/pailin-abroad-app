import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';

import { prefetchResolvedLesson } from '@/src/api/lessons';
import { DailyChallengeCompletion } from '@/src/components/daily-challenge/DailyChallengeCompletion';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { previewCompletedStreak } from '@/src/lib/daily-challenge-preview';

export function DailyChallengeReturningCompletionPreviewScreen({ score, streakCount = 7 }: { score: number; streakCount?: number }) {
  const router = useRouter();
  const { uiLanguage } = useUiLanguage();
  const { hasMembership } = useAppSession();
  const streak = useMemo(() => previewCompletedStreak(streakCount), [streakCount]);

  return <DailyChallengeCompletion score={score} language={uiLanguage} preview previewStreak={streak}
    onPathway={() => router.replace('/(tabs)')}
    onContinueLearning={(target) => {
      if (!target) { router.push('/(tabs)/lessons'); return; }
      prefetchResolvedLesson(target.lesson.id, uiLanguage);
      router.push({ pathname: '/lesson-preview/[id]', params: { id: target.lesson.id, libraryRoute: hasMembership ? 'library' : 'free-library', started: target.started ? '1' : '0' } });
    }} />;
}
