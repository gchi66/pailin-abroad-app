import { Redirect, Stack } from 'expo-router';
import { VocabularyProvider } from '@/src/components/vocabulary/Catalog';
import { useAppSession } from '@/src/context/app-session-context';

export default function Layout() {
  const { isLoading, profile } = useAppSession();
  if (isLoading) return null;
  if (profile?.is_admin !== true) return <Redirect href="/(tabs)/resources" />;
  return <VocabularyProvider><Stack screenOptions={{ headerShown: false }} /></VocabularyProvider>;
}
