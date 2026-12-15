import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useState } from 'react';
import { Alert, Image, Modal, ScrollView, StyleSheet, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';

import pailinThumbsUp from '@/assets/images/characters/pailin_thumbs_up_head.webp';
import lightning from '@/assets/images/daily-challenge/challenge-streak-lightning.png';
import placementLevel1 from '@/assets/images/placement-test/placement-test-level-1.webp';
import placementLevel2 from '@/assets/images/placement-test/placement-test-level-2.webp';
import placementLevel5 from '@/assets/images/placement-test/placement-test-level-5.webp';
import placementLevel6 from '@/assets/images/placement-test/placement-test-level-6.webp';
import placementLevel9 from '@/assets/images/placement-test/placement-test-level-9.webp';
import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { clearPendingDailyChallengeReturn, savePendingDailyChallengeReturn } from '@/src/lib/pending-daily-challenge-return';
import { placementColors } from '@/src/theme/placement';
import { theme } from '@/src/theme/theme';

const PLACEMENT_RESULT_BANNERS: Partial<Record<number, ImageSourcePropType>> = {
  1: placementLevel1,
  2: placementLevel2,
  5: placementLevel5,
  6: placementLevel6,
  9: placementLevel9,
};

export function PlacementDailyChallengeResult({ level, onBeforeStart, preview = false }: { level: number; onBeforeStart?: () => Promise<void>; preview?: boolean }) {
  const router = useRouter();
  const { uiLanguage } = useUiLanguage();
  const { hasAccount, continueAsGuest } = useAppSession();
  const th = uiLanguage === 'th';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const bannerImage = PLACEMENT_RESULT_BANNERS[level];
  const bannerAsset = bannerImage ? Image.resolveAssetSource(bannerImage) : null;
  const bannerAspectRatio = bannerAsset?.width && bannerAsset?.height ? bannerAsset.width / bannerAsset.height : 1 / 0.72;
  // Lower the whole panel to align with the Daily Challenge result pages.
  // Extend the artwork too, keeping it behind the rounded panel corners.
  const bannerFrameRatio = width / (width / bannerAspectRatio + 32);
  const [showSignup, setShowSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const stage = level <= 4 ? (th ? 'ระดับเริ่มต้น' : 'BEGINNER')
    : level <= 8 ? (th ? 'ระดับกลาง' : 'INTERMEDIATE')
      : level <= 12 ? (th ? 'ระดับสูง' : 'ADVANCED') : (th ? 'ระดับเชี่ยวชาญ' : 'EXPERT');

  const startChallenge = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (preview) { router.push('/daily-challenge-play-preview'); return; }
      await onBeforeStart?.();
      if (hasAccount) router.replace('/daily-challenge');
      else setShowSignup(true);
    } catch (error) {
      Alert.alert(th ? 'บันทึกระดับไม่ได้' : 'Could not save your level', error instanceof Error ? error.message : th ? 'กรุณาลองอีกครั้ง' : 'Please try again.');
    } finally { setBusy(false); }
  };

  const closeToPathway = async () => {
    if (busy) return;
    if (preview) { router.replace('/(tabs)/account/profile'); return; }
    setBusy(true);
    try {
      await onBeforeStart?.();
      await clearPendingDailyChallengeReturn();
      if (!hasAccount) await continueAsGuest();
      router.replace('/(tabs)');
    } catch {
      Alert.alert(th ? 'ลองอีกครั้ง' : 'Please try again');
    } finally { setBusy(false); }
  };

  const continueGuest = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await clearPendingDailyChallengeReturn();
      await continueAsGuest();
      setShowSignup(false);
      router.replace('/(tabs)');
    } catch {
      Alert.alert(th ? 'ลองอีกครั้ง' : 'Please try again');
    } finally { setBusy(false); }
  };
  const signup = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await savePendingDailyChallengeReturn();
      setShowSignup(false);
      router.replace('/account/auth');
    } catch {
      Alert.alert(th ? 'ลองอีกครั้ง' : 'Please try again');
    } finally { setBusy(false); }
  };

  return <View style={[s.screen, { paddingTop: insets.top }]}>
    <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={s.scrollContent}>
      {/* The image fills the banner, including the area behind the panel's rounded corners. */}
      <View testID="placement-result-banner" accessible accessibilityRole="image"
        accessibilityLabel={th ? `ภาพประกอบระดับ ${level}` : `Level ${level} illustration`} style={[s.banner, { aspectRatio: bannerFrameRatio }]}>
        {bannerImage ? <Image source={bannerImage} resizeMode="cover" style={s.bannerImage} accessible={false} /> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={preview ? (th ? 'ปิดตัวอย่าง' : 'Close preview') : th ? 'ปิดและไปยังเส้นทางของฉัน' : 'Close and go to My Pathway'}
        hitSlop={8} disabled={busy} onPress={() => void closeToPathway()} style={s.bannerClose}>
        <MaterialIcons name="close" size={25} color={theme.colors.text} />
      </Pressable>
      <View style={s.panel}>
        <View style={[s.content, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
          <View style={s.startingPoint}>
            <MaterialIcons name="star" size={14} color="#FFCF44" />
            <AppText language={uiLanguage} style={s.eyebrow}>{th ? 'จุดเริ่มต้นของคุณ' : 'YOUR STARTING POINT'}</AppText>
          </View>
          <AppText language={uiLanguage} style={s.level}>{th ? `ระดับ ${level}` : `Level ${level}`}</AppText>
          <AppText language={uiLanguage} style={s.stage}>{stage}</AppText>
          <AppText language={uiLanguage} style={s.primer}>{th ? 'เส้นทางการเรียนภาษาอังกฤษของคุณเริ่มที่นี่!' : 'Your English journey starts here!'}</AppText>
          <View style={s.divider} />
          <View style={s.task}>
            <AppText language={uiLanguage} style={s.taskEyebrow}>{th ? 'ภารกิจแรกของคุณ' : 'YOUR FIRST TASK'}</AppText>
            <View style={s.taskTitleRow}>
              <AppText language={uiLanguage} style={s.taskTitle}>Daily Challenge</AppText>
              <Image source={lightning} resizeMode="contain" style={s.lightning} />
            </View>
            <AppText language={uiLanguage} style={s.taskBody}>{th ? 'ฝึกสั้น ๆ เพียง 5 ข้อ เพื่อพัฒนาภาษาอังกฤษและสร้างสตรีคของคุณ!' : 'A quick 5-question practice to keep your English sharp and build your streak!'}</AppText>
            <View style={s.timeRow}>
              <MaterialIcons name="schedule" size={13} color="#6C6C6C" />
              <AppText language={uiLanguage} style={s.time}>{th ? 'ใช้เวลาไม่ถึง 2 นาที' : 'Less than 2 minutes'}</AppText>
            </View>
          </View>
          <Button language={uiLanguage} disabled={busy} title={busy ? (th ? 'กำลังบันทึก…' : 'SAVING…') : th ? 'เริ่ม Daily Challenge →' : 'START DAILY CHALLENGE →'} onPress={() => void startChallenge()} style={s.button} textStyle={s.buttonText} />
          <AppText language={uiLanguage} style={s.note}>{th ? 'บทเรียนแรกของคุณพร้อมแล้วเมื่อคุณทำเสร็จ' : 'Your first lesson is ready when you finish.'}</AppText>
        </View>
      </View>
    </ScrollView>
    <Modal visible={showSignup} transparent animationType="fade" onRequestClose={() => void continueGuest()}>
      <View style={s.backdrop}>
        <ScrollView contentContainerStyle={s.modalScroll} bounces={false}>
          <View style={s.modalCard} accessibilityViewIsModal>
            <Pressable accessibilityRole="button" accessibilityLabel={th ? 'ปิดและใช้โหมดผู้เยี่ยมชมต่อ' : 'Close and continue as guest'} hitSlop={12} disabled={busy} onPress={() => void continueGuest()} style={s.close}>
              <MaterialIcons name="close" size={26} color={theme.colors.text} />
            </Pressable>
            <Image source={pailinThumbsUp} style={s.modalImage} resizeMode="contain" />
            <AppText language={uiLanguage} style={s.modalTitle}>{th ? 'พร้อมเริ่มชาเลนจ์ไหม?' : 'Ready for your first challenge?'}</AppText>
            <AppText language={uiLanguage} style={s.modalBody}>{th ? 'สมัครบัญชีเพื่อเริ่ม Daily Challenge บันทึกความคืบหน้า และค้นพบฟีเจอร์อื่น ๆ ผลวัดระดับของคุณจะถูกบันทึกไว้' : 'Sign up to start your Daily Challenge, save your progress, and explore more features. We’ll keep your placement result.'}</AppText>
            <Button language={uiLanguage} title={th ? 'สมัครบัญชี' : 'SIGN UP'} disabled={busy} onPress={() => void signup()} style={s.signupButton} />
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void continueGuest()} style={s.guestButton}>
              <AppText language={uiLanguage} style={s.guestText}>{th ? 'ใช้โหมดผู้เยี่ยมชมต่อ' : 'Continue as guest'}</AppText>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { flexGrow: 1, backgroundColor: '#B79BE5' },
  banner: { width: '100%', flexShrink: 0, overflow: 'hidden', backgroundColor: '#B79BE5' },
  bannerImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  bannerClose: { position: 'absolute', top: 12, right: 16, zIndex: 2, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  // Keep this panel above the banner with a full corner-radius overlap.
  // A white wrapper or a clipped banner at this seam would hide the image behind the curves.
  panel: { flexGrow: 1, borderWidth: 1, borderColor: '#1E1E1E', marginTop: -24, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#FFFFFF', paddingTop: 24 },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', alignItems: 'center', paddingHorizontal: 20 },
  startingPoint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: '#E3FFB3', borderRadius: 20, paddingHorizontal: 18, paddingVertical: 7 },
  eyebrow: { color: theme.colors.text, fontSize: 10, lineHeight: 14, letterSpacing: 0.8, fontWeight: '600', textAlign: 'center' },
  level: { marginTop: 12, fontSize: 40, lineHeight: 48, color: theme.colors.text, fontWeight: '800', textAlign: 'center' },
  stage: { marginTop: 2, fontSize: 13, lineHeight: 19, letterSpacing: 1, color: placementColors.blue, fontWeight: '600', textAlign: 'center' },
  primer: { marginTop: 10, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  divider: { width: '100%', height: 1, backgroundColor: '#E4E4E4', marginTop: 16, marginBottom: 24 },
  task: { width: '100%', backgroundColor: '#E8FAFF', borderWidth: 1, borderColor: '#626262', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 18 },
  taskEyebrow: { color: '#286BEA', fontSize: 11, lineHeight: 16, fontWeight: '700', letterSpacing: 0.6 },
  taskTitleRow: { marginTop: 8, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 3 },
  taskTitle: { fontSize: 22, lineHeight: 30, fontWeight: '700' },
  lightning: { width: 24, height: 26 },
  taskBody: { marginTop: 10, fontSize: 14, lineHeight: 22 },
  timeRow: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 5 },
  time: { fontSize: 10, lineHeight: 15, color: '#666666' },
  button: { width: '100%', minHeight: 44, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', marginTop: 28, backgroundColor: placementColors.blue, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 28, boxShadow: '2px 3px 0px #1E1E1E' },
  buttonText: { color: '#FFFFFF', fontSize: 12, lineHeight: 18, letterSpacing: 0.5, fontWeight: '700', padding: 0, includeFontPadding: false, textAlignVertical: 'center' },
  note: { marginTop: 14, fontSize: 10, lineHeight: 16, color: '#777777', textAlign: 'center' },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(20,27,38,0.4)' },
  modalScroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: 24 },
  modalCard: { width: '100%', maxWidth: 430, alignSelf: 'center', alignItems: 'center', padding: 24, paddingTop: 44, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 24 },
  close: { position: 'absolute', top: 12, right: 12, padding: 4 },
  modalImage: { width: 90, height: 90 },
  modalTitle: { marginTop: 16, fontSize: 24, lineHeight: 32, fontWeight: '700', textAlign: 'center' },
  modalBody: { marginTop: 12, fontSize: 14, lineHeight: 22, textAlign: 'center' },
  signupButton: { width: '100%', marginTop: 24, backgroundColor: placementColors.blue, borderRadius: 28 },
  guestButton: { padding: 16 },
  guestText: { fontSize: 13, lineHeight: 20, textDecorationLine: 'underline', color: '#666666' },
});
