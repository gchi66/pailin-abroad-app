import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Image, StyleSheet, View } from 'react-native';

import lightning from '@/assets/images/daily-challenge/challenge-streak-lightning.png';
import { getLessonsIndex, prefetchResolvedLesson } from '@/src/api/lessons';
import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { placementColors } from '@/src/theme/placement';
import { theme } from '@/src/theme/theme';
import { DailyChallengeCompletionLayout } from '@/src/components/daily-challenge/DailyChallengeCompletionLayout';

export function DailyChallengeFirstCompletionPreviewScreen({ score }: { score: number }) {
  const router = useRouter();
  const { uiLanguage } = useUiLanguage();
  const th = uiLanguage === 'th';
  const [busy, setBusy] = useState(false);
  const perfect = score === 5;
  const openFirstLesson = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const lessons = await getLessonsIndex();
      const lesson = lessons.find((item) => item.level === 1 && item.lesson_order === 1);
      if (!lesson) throw new Error(th ? 'ไม่พบบทเรียนแรก กรุณาลองอีกครั้ง' : 'Could not find the first lesson. Please try again.');
      prefetchResolvedLesson(lesson.id, uiLanguage);
      router.push({ pathname: '/lesson-preview/[id]', params: { id: lesson.id, libraryRoute: 'library', started: '0' } });
    } catch (error) {
      Alert.alert(th ? 'เปิดบทเรียนไม่ได้' : 'Could not open the lesson', error instanceof Error ? error.message : '');
    } finally { setBusy(false); }
  };

  return <DailyChallengeCompletionLayout score={score} language={uiLanguage} onClose={() => router.replace('/(tabs)')}>
    <View style={s.streak}>
      <Image source={lightning} resizeMode="contain" style={s.lightning} />
      <View style={s.streakCopy}>
        <AppText language={uiLanguage} style={s.streakTitle}>{th ? 'สตรีคของคุณเริ่มแล้ว!' : 'Your streak has begun!'}</AppText>
        <AppText language={uiLanguage} style={s.streakBody}>{th ? 'กลับมาพรุ่งนี้ เพื่อทำสตรีคให้ครบ 2 วัน!' : 'Come back tomorrow to make it 2 days!'}</AppText>
      </View>
    </View>
    <View style={s.divider} />
    <View style={s.lessonCard}>
      <AppText language={uiLanguage} style={s.eyebrow}>{th ? 'ต่อไป' : 'UP NEXT'}</AppText>
      <AppText language={uiLanguage} style={s.lessonTitle}>{th ? 'บทเรียน 1.1' : 'Lesson 1.1'}</AppText>
      <AppText language={uiLanguage} style={s.lessonBody}>{th ? 'ไพลินเพิ่งย้ายจากกรุงเทพฯ มาแอลเอ! มาร่วมงานปฐมนิเทศกับเธอ และทำความรู้จักเพื่อนนักเรียนแลกเปลี่ยนคนอื่น ๆ' : perfect ? 'Pailin has just moved from Bangkok to LA! Join her at student orientation as she meets other exchange students.' : 'Pailin has just moved from Bangkok to LA! Join her at CLUAC as she meets other new students at student orientation.'}</AppText>
    </View>
    <Button disabled={busy} language={uiLanguage} title={busy ? (th ? 'กำลังเปิดบทเรียน…' : 'OPENING LESSON…') : th ? 'เริ่มบทเรียนแรกของฉัน →' : 'BEGIN MY FIRST LESSON →'} onPress={() => void openFirstLesson()} style={s.button} textStyle={s.buttonText} />
  </DailyChallengeCompletionLayout>;
}

const s = StyleSheet.create({
  streak: { width: '100%', minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#EEFFC9', borderWidth: 1, borderColor: '#99C64F', borderRadius: 10 },
  lightning: { width: 34, height: 36 },
  streakCopy: { flex: 1, gap: 3 },
  streakTitle: { fontSize: 16, lineHeight: 21, fontWeight: '700' },
  streakBody: { fontSize: 12, lineHeight: 18 },
  divider: { width: '100%', height: 1, backgroundColor: '#E4E4E4', marginTop: 20, marginBottom: 22 },
  lessonCard: { width: '100%', minHeight: 148, backgroundColor: '#E8FAFF', borderWidth: 1, borderColor: '#626262', borderRadius: 10, padding: 18 },
  eyebrow: { color: placementColors.blue, fontSize: 11, lineHeight: 16, fontWeight: '700', letterSpacing: 0.6 },
  lessonTitle: { marginTop: 8, fontSize: 22, lineHeight: 29, fontWeight: '700' },
  lessonBody: { marginTop: 10, fontSize: 13, lineHeight: 20 },
  button: { width: '100%', minHeight: 44, paddingVertical: 8, marginTop: 20, backgroundColor: placementColors.blue, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 28, boxShadow: '2px 3px 0px #1E1E1E' },
  buttonText: { color: '#FFFFFF', fontSize: 12, lineHeight: 18, letterSpacing: 0.5, fontWeight: '700', includeFontPadding: false, textAlignVertical: 'center', padding: 0 },
});
