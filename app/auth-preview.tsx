import { Redirect } from 'expo-router';
import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { useAppSession } from '@/src/context/app-session-context';
import { AuthScreen } from '@/src/screens/AuthScreen';

export default function AuthPreviewRoute() {
  const { isLoading, profile } = useAppSession();
  if (isLoading) return <PageLoadingState />;
  if (profile?.is_admin !== true) return <Redirect href="/(tabs)/account/profile" />;
  return <AuthScreen preview />;
}
