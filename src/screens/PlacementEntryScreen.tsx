import React from 'react';
import { Image } from 'expo-image';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import headphonesPailin from '@/assets/images/new-user/placement-test-headphones-pailin.webp';
import { PlacementButton, PlacementTablet } from '@/src/components/placement-test/PlacementTablet';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { posthog } from '@/src/config/posthog';

export function PlacementEntryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ source?: string; preview?: string }>();
  const { continueAsGuest, hasAccount, isGuestMode, profile } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  const th = uiLanguage === 'th';
  const preview = params.preview === '1' && profile?.is_admin === true;
  const close = async () => {
    if (preview) { router.back(); return; }
    if (!hasAccount) await continueAsGuest();
    router.replace('/(tabs)');
  };
  const navigate = (path: '/placement-test' | '/choose-level') => {
    if (!preview) posthog.capture(path === '/placement-test' ? 'placement_test_started' : 'placement_level_choice_started', { source: params.source ?? 'unknown', is_guest: isGuestMode || params.source === 'guest' });
    router.push({ pathname: path, params: preview ? { preview: '1' } : {} });
  };
  return <PlacementTablet title={th ? 'หาระดับที่เหมาะกับฉัน' : 'FIND MY LEVEL'} onClose={() => void close()}>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <AppText language={uiLanguage} variant="title" accessibilityRole="header" style={styles.title}>{th ? 'สวัสดี ลอสแอนเจลิส!' : 'Hello, Los Angeles!'}</AppText>
      <AppText language={uiLanguage} style={styles.description}>{th ? 'ระหว่างที่ฉันนั่งรถออกจากสนามบิน\nมาดูกันว่าคุณควรเริ่มเรียนจากระดับไหนดี' : 'While I’m in the Uber from the airport,\nlet’s find the perfect starting point for you.'}</AppText>
      <Image source={headphonesPailin} contentFit="contain" contentPosition="bottom" style={styles.pailin} />
      <View style={styles.instructions}>{[th ? 'ฟังบทสนทนา' : 'Listen to the conversation', th ? 'ตอบคำถามไม่กี่ข้อ' : 'Answer a few questions'].map((instruction, index) => <View key={instruction} style={styles.instruction}>
        <View style={styles.number}><AppText language="en" style={styles.numberText}>{index + 1}</AppText></View><AppText language={uiLanguage} variant="caption" style={styles.instructionText}>{instruction}</AppText>
      </View>)}</View>
      <View style={styles.actions}>
        <PlacementButton language={uiLanguage} label={th ? 'ทำแบบทดสอบวัดระดับ' : 'TAKE PLACEMENT TEST'} onPress={() => navigate('/placement-test')} />
        <Pressable accessibilityRole="link" onPress={() => navigate('/choose-level')} style={styles.linkButton}><AppText language={uiLanguage} variant="caption" style={styles.link}>{th ? 'ขอเลือกระดับเอง' : 'I’ll choose my own level'}</AppText></Pressable>
      </View>
    </ScrollView>
  </PlacementTablet>;
}
const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 28, paddingBottom: 14, alignItems: 'center' },
  title: { fontSize: 25, lineHeight: 32, fontWeight: '700', textAlign: 'center', color: '#202020' },
  description: { fontSize: 12, lineHeight: 20, textAlign: 'center', marginTop: 12, color: '#202020' },
  // Overlap the asset's transparent bottom padding so Pailin meets the first pill.
  pailin: { width: 150, height: 174, marginTop: 20, marginBottom: -6 },
  instructions: { gap: 8, alignSelf: 'center', width: '82%' },
  instruction: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#E1F7FF', borderRadius: 24, paddingHorizontal: 14, paddingVertical: 8 },
  number: { width: 19, height: 19, borderRadius: 10, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
  numberText: { color: '#FFFFFF', fontSize: 10, lineHeight: 16, fontWeight: '700' },
  instructionText: { flex: 1, color: '#202020', fontSize: 11, lineHeight: 17, fontWeight: '600' },
  actions: { width: '100%', marginTop: 'auto', paddingTop: 20 },
  linkButton: { minHeight: 32, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  link: { fontSize: 12, lineHeight: 18, color: '#202020', textDecorationLine: 'underline', textAlign: 'center' },
});
