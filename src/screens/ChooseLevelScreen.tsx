import React, { useState } from 'react';
import { Image } from 'expo-image';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import placementTest0Bars from '@/assets/images/placement-test-0-bars.webp';
import placementTest1Bar from '@/assets/images/placement-test-1-bar.webp';
import placementTest2Bars from '@/assets/images/placement-test-2-bars.webp';
import placementTest3Bars from '@/assets/images/placement-test-3-bars.webp';
import placementTest4Bars from '@/assets/images/placement-test-4-bars.webp';
import { PlacementButton, PlacementTablet } from '@/src/components/placement-test/PlacementTablet';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { useAppSession } from '@/src/context/app-session-context';

const LEVEL_OPTIONS = [
  { label: { en: 'I’m new to English!', th: 'ฉันเพิ่งเริ่มเรียนภาษาอังกฤษ!' }, bars: placementTest0Bars, level: 1 },
  { label: { en: 'I know some words and simple sentences', th: 'ฉันรู้คำศัพท์และประโยคง่ายๆ อยู่บ้าง' }, bars: placementTest1Bar, level: 2 },
  { label: { en: 'I can have a basic conversation', th: 'ฉันพูดคุยเรื่องทั่วไปแบบง่ายๆ ได้' }, bars: placementTest2Bars, level: 5 },
  { label: { en: 'I can talk about my opinions and experiences', th: 'ฉันแสดงความคิดเห็นและเล่าประสบการณ์ได้' }, bars: placementTest3Bars, level: 6 },
  { label: { en: 'I can discuss abstract ideas and current events', th: 'ฉันพูดคุยเรื่องที่ซับซ้อนและเหตุการณ์ปัจจุบันได้' }, bars: placementTest4Bars, level: 9 },
] as const;

export function ChooseLevelScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ preview?: string }>();
  const { profile, hasAccount, continueAsGuest } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  const [selected, setSelected] = useState<number | null>(null);
  const preview = params.preview === '1' && profile?.is_admin === true;
  const th = uiLanguage === 'th';
  const close = async () => {
    if (preview) { router.back(); return; }
    if (!hasAccount) await continueAsGuest();
    router.replace('/(tabs)');
  };
  return <PlacementTablet title={th ? 'เลือกระดับของฉัน' : 'CHOOSE MY LEVEL'} onClose={() => void close()}>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <AppText language={uiLanguage} variant="title" accessibilityRole="header" style={styles.title}>{th ? 'ภาษาอังกฤษอยู่ระดับไหน?' : 'How’s your English?'}</AppText>
      <AppText language={uiLanguage} style={styles.subtitle}>{th ? 'คุณเปลี่ยนระดับได้ทุกเมื่อ' : 'You can change your level at any time.'}</AppText>
      <View style={styles.options} accessibilityRole="radiogroup">
        {LEVEL_OPTIONS.map((option, index) => <Pressable key={option.level} accessibilityRole="radio" accessibilityLabel={option.label[uiLanguage]} accessibilityState={{ checked: selected === index }} onPress={() => setSelected(index)} style={[styles.option, selected === index && styles.selected]}>
          <Image source={option.bars} contentFit="contain" style={styles.bars} /><AppText language={uiLanguage} style={styles.optionLabel}>{option.label[uiLanguage]}</AppText>
        </Pressable>)}
      </View>
      <View style={styles.actions}>
        <PlacementButton language={uiLanguage} label={th ? 'เลือกระดับนี้' : 'SELECT'} disabled={selected === null} onPress={() => {
          if (selected === null) return;
          router.push({ pathname: preview ? '/placement-result-preview' : '/choose-level-result', params: { level: String(LEVEL_OPTIONS[selected].level) } });
        }} />
        <Pressable accessibilityRole="link" onPress={() => router.replace({ pathname: '/placement-test', params: preview ? { preview: '1' } : {} })} style={styles.linkButton}><AppText language={uiLanguage} variant="caption" style={styles.link}>{th ? 'ไม่แน่ใจ? ทำแบบทดสอบวัดระดับ' : 'Not sure? Take the placement test'}</AppText></Pressable>
      </View>
    </ScrollView>
  </PlacementTablet>;
}
const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 12 },
  title: { fontSize: 22, lineHeight: 29, fontWeight: '700', color: '#202020', textAlign: 'center' },
  subtitle: { marginTop: 6, fontSize: 10, lineHeight: 17, textAlign: 'center', color: '#555555' },
  options: { marginTop: 20, gap: 9 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 10, borderWidth: 1, borderColor: '#CECECE', borderRadius: 11, backgroundColor: '#FFFFFF' },
  selected: { borderColor: '#202020', backgroundColor: '#E1F7FF' },
  bars: { width: 28, height: 25 },
  optionLabel: { flex: 1, fontSize: 12, lineHeight: 18, color: '#202020' },
  actions: { marginTop: 'auto', paddingTop: 20 },
  linkButton: { minHeight: 32, alignItems: 'center', justifyContent: 'center', marginTop: 5 },
  link: { textDecorationLine: 'underline', fontSize: 10, lineHeight: 16, textAlign: 'center', color: '#202020' },
});
