import { env } from '@/src/config/env';

export type PushDeviceIdentity = {
  installation_id: string;
  installation_secret: string;
  binding_version: number;
  platform: 'ios' | 'android';
};

async function post(path: string, body: object, accessToken?: string, timeout = 8000) {
  const base = env.apiBaseUrl.trim().replace(/\/+$/, '');
  if (!base) throw new Error('Notification registration API is not configured.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(`${base}/api/app/notifications/devices/${path}`, {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      // Do not surface provider response bodies or credential-bearing request data.
      throw new Error(`Notification device sync failed (${response.status}). It will retry when the app is active.`);
    }
    return result;
  } finally {
    clearTimeout(timer);
  }
}

export function registerPushDevice(identity: PushDeviceIdentity, accessToken: string, fields: {
  expo_push_token: string | null;
  permission_status: 'granted' | 'provisional' | 'denied';
  timezone: string;
  language: 'en' | 'th';
}) {
  return post('register', { ...identity, ...fields }, accessToken);
}

export function deactivatePushDeviceRegistration(identity: PushDeviceIdentity) {
  // Possession of the installation secret only permits deactivation. This still
  // works after logout clears the login token, including queued offline cleanup.
  return post('deactivate', identity, undefined, 2500);
}
