import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'pailin-abroad.pending-daily-challenge-return';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export async function savePendingDailyChallengeReturn() {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ createdAt: Date.now() }));
}

// Read without consuming: auth and onboarding can both resolve navigation.
export async function hasPendingDailyChallengeReturn(): Promise<boolean> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (!stored) return false;
  try {
    const value = JSON.parse(stored);
    if (typeof value?.createdAt === 'number' && Number.isFinite(value.createdAt)
        && value.createdAt <= Date.now() && Date.now() - value.createdAt < MAX_AGE_MS) return true;
  } catch { /* Discard a malformed saved destination. */ }
  await clearPendingDailyChallengeReturn();
  return false;
}

export async function clearPendingDailyChallengeReturn() {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
