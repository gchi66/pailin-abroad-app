import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const ID_KEY = 'pailin-abroad.daily-reminder-id';
const ENABLED_KEY = 'pailin-abroad.daily-reminder-enabled';
const SEED_KEY = 'pailin-abroad.daily-reminder-random-seed';
const LEGACY_TITLES = ['A little English every day', 'ฝึกภาษาอังกฤษวันละนิด'];

// Keep this upgrade cleanup: old installs may still have up to 29 reminders
// queued by the retired local scheduler. Never cancel unrelated notifications.
export async function cancelLegacyDailyReminders() {
  if (Platform.OS === 'web') return;
  const stored = await AsyncStorage.getItem(ID_KEY);
  let identifiers: string[] = stored ? [stored] : [];
  if (stored) {
    try {
      const parsed: unknown = JSON.parse(stored);
      if (Array.isArray(parsed)) identifiers = parsed.filter((id): id is string => typeof id === 'string');
    } catch {
      // Earlier releases stored a single plain identifier.
    }
  }
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const oldReminders = scheduled.filter(({ identifier, content }) =>
    identifiers.includes(identifier) || content.data?.pailinDailyReminder === true ||
    (content.data?.destination === '/(tabs)' && typeof content.title === 'string' && LEGACY_TITLES.includes(content.title))
  );
  await Promise.all(oldReminders.map(({ identifier }) => Notifications.cancelScheduledNotificationAsync(identifier)));
  // If cancellation fails, retain identifiers and retry on the next foreground.
  await AsyncStorage.multiRemove([ID_KEY, ENABLED_KEY, SEED_KEY]);
}
