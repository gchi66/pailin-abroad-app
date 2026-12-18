import { Redirect } from 'expo-router';
import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { EmailConfirmationScreen } from '@/src/screens/EmailConfirmationScreen';

export default function EmailConfirmationPreviewRoute() {
  const { isLoading, profile } = useAppSession();
  if (isLoading) return <PageLoadingState />;
  if (profile?.is_admin !== true) return <Redirect href="/(tabs)/account/profile" />;
  return <EmailConfirmationScreen preview />;
}
