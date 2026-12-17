import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { deactivatePushDeviceRegistration, registerPushDevice, type PushDeviceIdentity } from '@/src/lib/push-device-api';

type PushSession = { access_token: string; user: { id: string } };
type Binding = {
  installationId: string;
  installationSecret: string;
  version: number;
  userId: string | null;
  pendingRevocation: number | null;
};
const STORAGE_KEY = 'pailin-abroad.push-device-binding';
// undefined means auth hydration has not finished. It must not revoke a saved
// registration merely because the app is still finding its session on launch.
let currentSession: PushSession | null | undefined;
let currentLanguage: 'en' | 'th' = 'en';
let storageQueue: Promise<unknown> = Promise.resolve();

const supported = () => (Platform.OS === 'ios' || Platform.OS === 'android') && Constants.executionEnvironment !== 'storeClient';

function serialized<T>(operation: () => Promise<T>): Promise<T> {
  const result = storageQueue.then(operation, operation);
  storageQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function readBinding(): Promise<Binding | null> {
  const saved = await SecureStore.getItemAsync(STORAGE_KEY);
  if (!saved) return null;
  const value = JSON.parse(saved) as Binding;
  if (!value.installationId || !/^[a-f0-9]{64}$/.test(value.installationSecret) ||
      !Number.isSafeInteger(value.version) || value.version < 0) {
    throw new Error('Saved notification installation is invalid.');
  }
  return value;
}

async function saveBinding(binding: Binding) {
  await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(binding));
}

function identity(binding: Binding, version = binding.version): PushDeviceIdentity {
  return {
    installation_id: binding.installationId, installation_secret: binding.installationSecret,
    binding_version: version, platform: Platform.OS as 'ios' | 'android',
  };
}

async function prepareBinding() {
  return serialized(async () => {
    if (!supported() || currentSession === undefined) return null;
    let binding = await readBinding();
    // No identity is needed for a guest with no prior account association.
    if (!binding && !currentSession) return null;
    if (!binding) {
      binding = { installationId: Crypto.randomUUID(),
        installationSecret: (Crypto.randomUUID() + Crypto.randomUUID()).replace(/-/g, ''),
        version: 0, userId: null, pendingRevocation: null };
    }
    const session = currentSession;
    const userId = session?.user.id ?? null;
    if (binding.userId !== userId) {
      if (binding.userId !== null) {
        binding.version += 1;
        binding.pendingRevocation = binding.version;
      }
      if (userId !== null) binding.version += 1;
      binding.userId = userId;
      await saveBinding(binding);
    }
    return { binding, session };
  });
}

async function flushRevocation(binding: Binding) {
  if (binding.pendingRevocation === null) return;
  const revokedVersion = binding.pendingRevocation;
  await deactivatePushDeviceRegistration(identity(binding, revokedVersion));
  await serialized(async () => {
    const latest = await readBinding();
    if (latest?.installationId === binding.installationId && latest.pendingRevocation === revokedVersion) {
      await saveBinding({ ...latest, pendingRevocation: null });
    }
  });
}

export function setPushNotificationSession(session: PushSession | null) {
  currentSession = session;
}

export function setPushNotificationLanguage(language: 'en' | 'th') {
  currentLanguage = language;
}

export async function flushPendingPushDeactivation() {
  const prepared = await prepareBinding();
  if (prepared) await flushRevocation(prepared.binding);
}

export async function deactivatePushDevice() {
  // Invalidate immediately, before awaiting either storage or the network.
  currentSession = null;
  await flushPendingPushDeactivation();
}

export async function syncPushDevice(token: string | null, permission: 'granted' | 'provisional' | 'denied') {
  // A login change can occur while token retrieval or an upload is pending. The
  // existing registration promise is shared, so finish by syncing the latest
  // account rather than leaving the new account waiting for another foreground.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const prepared = await prepareBinding();
    if (!prepared) return;
    const { binding, session } = prepared;
    await flushRevocation(binding);
    if (!session) {
      if (currentSession) continue;
      return;
    }
    if (binding.userId !== currentSession?.user.id) continue;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timezone) throw new Error('Device timezone is unavailable.');
    try {
      // Never obtain a different account's token midway through this request.
      await registerPushDevice(identity(binding), session.access_token, {
        expo_push_token: token, permission_status: permission,
        language: currentLanguage, timezone,
      });
    } catch (error) {
      if (session.access_token !== currentSession?.access_token) continue;
      throw error;
    }
    if (session.user.id === currentSession?.user.id) return;
  }
  throw new Error('Notification account changed during sync. Registration will retry.');
}
