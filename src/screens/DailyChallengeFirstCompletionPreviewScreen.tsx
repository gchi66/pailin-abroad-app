import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Image, StyleSheet, View } from 'react-native';

import lightning from '@/assets/images/daily-challenge/challenge-streak-lightning.png';
import { prefetchResolvedLesson } from '@/src/api/lessons';
import { fetchUserLearningLevelState } from '@/src/api/user';
import { useAppSession } from '@/src/context/app-session-context';
import { loadPaidResumeLesson } from '@/src/lib/pathway-resume';
import { DailyChallengeFirstLessonCard } from '@/src/components/daily-challenge/DailyChallengeFirstLessonCard';
import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { placementColors } from '@/src/theme/placement';
import { theme } from '@/src/theme/theme';
import { DailyChallengeCompletionLayout } from '@/src/components/daily-challenge/DailyChallengeCompletionLayout';

export function DailyChallengeFirstCompletionPreviewScreen({ score, startingLevel }: { score: number; startingLevel?: number }) {
  const router = useRouter();
  const { uiLanguage } = useUiLanguage();
  const th = uiLanguage === 'th';
  const [busy, setBusy] = useState(false);
  const { user } = useAppSession();
  const [target, setTarget] = useState<Awaited<ReturnType<typeof loadPaidResumeLesson>> | undefined>(undefined);
  useEffect(() => {
    let active = true;
    const level = startingLevel !== undefined ? Promise.resolve(startingLevel)
      : user ? fetchUserLearningLevelState(user.id).then(state => state.currentLevel)
      : Promise.reject(new Error('No account level available'));
    level.then(startingLevel => loadPaidResumeLesson({ startingLevel, firstTimePreview: true }))
      .then(result => { if (active) setTarget(result); })
      .catch(error => { console.warn('[daily-challenge] first lesson preview failed', error); if (active) setTarget(null); });
    return () => { active = false; };
  }, [startingLevel, user]);
  const openFirstLesson = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const lesson = target?.lesson;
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
    {target ? <DailyChallengeFirstLessonCard lesson={target.lesson} language={uiLanguage} /> : <AppText language={uiLanguage}>{target === undefined ? (th ? 'กำลังค้นหาบทเรียน…' : 'FINDING NEXT LESSON…') : (th ? 'ไม่พบบทเรียน กรุณาลองอีกครั้ง' : 'Could not find your lesson. Please try again.')}</AppText>}
    <Button disabled={busy || !target} language={uiLanguage} title={busy ? (th ? 'กำลังเปิดบทเรียน…' : 'OPENING LESSON…') : th ? 'เริ่มบทเรียนแรกของฉัน →' : 'BEGIN MY FIRST LESSON →'} onPress={() => void openFirstLesson()} style={s.button} textStyle={s.buttonText} />
  </DailyChallengeCompletionLayout>;
}

const s = StyleSheet.create({
  streak: { width: '100%', minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#EEFFC9', borderWidth: 1, borderColor: '#99C64F', borderRadius: 10 },
  lightning: { width: 34, height: 36 },
  streakCopy: { flex: 1, gap: 3 },
  streakTitle: { fontSize: 16, lineHeight: 21, fontWeight: '700' },
  streakBody: { fontSize: 12, lineHeight: 18 },
  divider: { width: '100%', height: 1, backgroundColor: '#E4E4E4', marginTop: 20, marginBottom: 0 },
  button: { width: '100%', minHeight: 44, paddingVertical: 8, marginTop: 20, backgroundColor: placementColors.blue, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 28, boxShadow: '2px 3px 0px #1E1E1E' },
  buttonText: { color: '#FFFFFF', fontSize: 12, lineHeight: 18, letterSpacing: 0.5, fontWeight: '700', includeFontPadding: false, textAlignVertical: 'center', padding: 0 },
});
