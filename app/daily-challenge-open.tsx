import { Redirect } from 'expo-router';
import React, { useEffect } from 'react';

import { clearPendingDailyChallengeReturn } from '@/src/lib/pending-daily-challenge-return';
import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { DailyChallengeOpeningPreviewScreen } from '@/src/screens/DailyChallengeOpeningPreviewScreen';

export default function DailyChallengeOpenRoute() {
  const { isLoading, hasAccount, hasCompletedOnboarding } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  useEffect(() => {
    if (!isLoading && hasAccount && hasCompletedOnboarding) void clearPendingDailyChallengeReturn().catch(() => undefined);
  }, [isLoading, hasAccount, hasCompletedOnboarding]);
  if (isLoading) return <PageLoadingState language={uiLanguage} />;
  if (!hasAccount) return <Redirect href="/account/auth" />;
  return <DailyChallengeOpeningPreviewScreen preview={false} />;
}
