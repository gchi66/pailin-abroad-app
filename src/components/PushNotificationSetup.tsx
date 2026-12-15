import Constants from 'expo-constants';
import { useState } from 'react';
import { Linking, Platform, Share } from 'react-native';

import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { Stack } from '@/src/components/ui/Stack';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { registerForPushNotifications } from '@/src/lib/push-registration';

// Rendered only in the admin section of Profile. No test pushes are sent here.
export function PushNotificationSetup() {
  const { uiLanguage } = useUiLanguage();
  const th = uiLanguage === 'th';
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const register = async () => {
    setBusy(true);
    setToken(null);
    setError(null);
    try {
      if (Platform.OS === 'web' || Constants.executionEnvironment === 'storeClient') {
        setError(th ? 'กรุณาเปิดบิลด์ของแอปบน Android หรือ iPhone ไม่ใช่ Expo Go หรือเว็บ' : 'Open an Android or iPhone app build, rather than Expo Go or the web.');
        return;
      }
      const nextToken = await registerForPushNotifications(true);
      if (!nextToken) {
        setError(th ? 'กรุณาอนุญาตการแจ้งเตือนในการตั้งค่าของโทรศัพท์ แล้วลองอีกครั้ง' : 'Allow notifications in your phone settings, then try again.');
        return;
      }
      setToken(nextToken);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Stack gap="sm">
        <AppText language={uiLanguage} variant="body">{th ? 'ทดสอบการแจ้งเตือนแบบพุช' : 'Push notification setup'}</AppText>
        <AppText language={uiLanguage} variant="muted">{th ? 'ลงทะเบียนอุปกรณ์นี้ แล้วใช้โทเค็นในเครื่องมือทดสอบการแจ้งเตือนของ Expo' : 'Register this device, then use its token in the Expo push notification test tool.'}</AppText>
        <Button language={uiLanguage} variant="outline" disabled={busy} title={busy ? (th ? 'กำลังลงทะเบียน…' : 'Registering…') : (th ? 'ลงทะเบียนอุปกรณ์นี้' : 'Register this device')} onPress={() => void register()} />
        {error ? <AppText language={uiLanguage} variant="caption" accessibilityRole="alert">{error}</AppText> : null}
        {error && Platform.OS !== 'web' ? <Button language={uiLanguage} variant="outline" title={th ? 'เปิดการตั้งค่าโทรศัพท์' : 'Open phone settings'} onPress={() => { void Linking.openSettings().catch(() => setError(th ? 'เปิดการตั้งค่าโทรศัพท์ด้วยตนเอง' : 'Open your phone settings manually.')); }} /> : null}
        {token ? <>
          <AppText variant="caption" selectable>{token}</AppText>
          <Button language={uiLanguage} variant="outline" title={th ? 'แชร์โทเค็นสำหรับทดสอบ' : 'Share token for testing'} onPress={() => { void Share.share({ message: token }).catch(() => setError(th ? 'แชร์ไม่สำเร็จ กรุณาเลือกและคัดลอกโทเค็น' : 'Could not share. Select and copy the token instead.')); }} />
        </> : null}
      </Stack>
    </Card>
  );
}
