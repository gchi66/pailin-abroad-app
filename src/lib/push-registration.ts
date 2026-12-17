import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { syncPushDevice } from '@/src/lib/push-device-sync';

export const PUSH_NOTIFICATION_CHANNEL_ID = 'daily-reminders';
const PUSH_REGISTRATION_STORAGE_KEY = 'pailin-abroad.push-registration';

let pendingRegistration: Promise<string | null> | null = null;
let pendingRequestsPermission = false;

async function register(requestPermission: boolean): Promise<string | null> {
  if (Platform.OS === 'web' || Constants.executionEnvironment === 'storeClient') {
    return null;
  }

  // Android must have a channel before requesting notification permission.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(PUSH_NOTIFICATION_CHANNEL_ID, {
      name: 'Daily learning reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#3CA0FE',
    });
  }

  let permission = await Notifications.getPermissionsAsync();
  const allowed = () => permission.granted ||
    permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (!allowed() && requestPermission && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    });
  }
  if (!allowed()) {
    await syncPushDevice(null, 'denied');
    return null;
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (typeof projectId !== 'string' || !projectId.trim()) {
    throw new Error('The Expo project ID is missing. Install a configured development or production build.');
  }

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  // Preserve the local token for diagnostics, then bind it to the signed-in user.
  await AsyncStorage.setItem(PUSH_REGISTRATION_STORAGE_KEY, JSON.stringify({
    token, projectId, platform: Platform.OS, registeredAt: new Date().toISOString(),
  }));
  await syncPushDevice(token, permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL ? 'provisional' : 'granted');
  return token;
}

export async function registerForPushNotifications(requestPermission = false): Promise<string | null> {
  if (pendingRegistration) {
    if (requestPermission && !pendingRequestsPermission) {
      const token = await pendingRegistration;
      return token ?? registerForPushNotifications(true);
    }
    return pendingRegistration;
  }

  pendingRequestsPermission = requestPermission;
  pendingRegistration = register(requestPermission).finally(() => {
    pendingRegistration = null;
    pendingRequestsPermission = false;
  });
  return pendingRegistration;
}
