import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';

import lightning from '@/assets/images/daily-challenge/challenge-streak-lightning.png';
import { prefetchResolvedLesson } from '@/src/api/lessons';
import { DailyChallengeCompletionLayout } from '@/src/components/daily-challenge/DailyChallengeCompletionLayout';
import { StreakWeekRow } from '@/src/components/StreakWeekRow';
import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { loadPaidResumeLesson } from '@/src/lib/pathway-resume';
import { previewCompletedStreak } from '@/src/lib/daily-challenge-preview';
import { placementColors } from '@/src/theme/placement';
import { theme } from '@/src/theme/theme';

export function DailyChallengeReturningCompletionPreviewScreen({ score, streakCount = 7 }: { score: number; streakCount?: number }) {
  const router = useRouter();
  const { uiLanguage } = useUiLanguage();
  const { hasMembership } = useAppSession();
  const th = uiLanguage === 'th';
  const { width, height, fontScale } = useWindowDimensions();
  const spacingKey = `${width}:${height}:${fontScale}:${uiLanguage}`;
  const [spacing, setSpacing] = useState<{ key: string; cardBottom: number | null; footerTop: number | null }>({ key: spacingKey, cardBottom: null, footerTop: null });
  // Measure spare space once at the banner's natural size. Re-measuring the
  // expanded layout would feed the adjustment back into itself.
  const recordSpacing = (field: 'cardBottom' | 'footerTop', value: number) => {
    setSpacing((previous) => {
      const current = previous.key === spacingKey ? previous : { key: spacingKey, cardBottom: null, footerTop: null };
      return current[field] === null ? { ...current, [field]: value } : current;
    });
  };
  const spareSpace = spacing.key === spacingKey && spacing.cardBottom !== null && spacing.footerTop !== null
    ? Math.max(0, spacing.footerTop - spacing.cardBottom) : 0;
  // Consume only existing flexible space, keeping the footer at the same screen position.
  const bannerExtraHeight = Math.min(48, Math.floor(spareSpace));
  const streak = useMemo(() => previewCompletedStreak(streakCount), [streakCount]);
  const [nextLesson, setNextLesson] = useState<Awaited<ReturnType<typeof loadPaidResumeLesson>> | undefined>(undefined);

  useFocusEffect(useCallback(() => {
    let active = true;
    void loadPaidResumeLesson().then((value) => { if (active) setNextLesson(value); })
      .catch(() => { if (active) setNextLesson(null); });
    return () => { active = false; };
  }, []));

  const count = streak.daily_streak;
  const lesson = nextLesson?.lesson;
  const checkpoint = lesson && [lesson.title, lesson.title_th].some((value) => String(value ?? '').toLowerCase().includes('checkpoint'));
  const lessonNumber = lesson && typeof lesson.level === 'number' && typeof lesson.lesson_order === 'number' ? `${lesson.level}.${lesson.lesson_order}` : null;
  const buttonLabel = nextLesson === undefined ? (th ? 'กำลังค้นหาบทเรียน…' : 'FINDING NEXT LESSON…')
    : checkpoint ? (th ? 'ไปที่บททบทวน' : 'GO TO CHECKPOINT')
      : lessonNumber ? (th ? `ไปที่บทเรียน ${lessonNumber}` : `GO TO LESSON ${lessonNumber}`) : (th ? 'ดูบทเรียน' : 'EXPLORE LESSONS');

  const openNextLesson = () => {
    if (!nextLesson) { router.push('/(tabs)/lessons'); return; }
    prefetchResolvedLesson(nextLesson.lesson.id, uiLanguage);
    router.push({ pathname: '/lesson-preview/[id]', params: { id: nextLesson.lesson.id, libraryRoute: hasMembership ? 'library' : 'free-library', started: nextLesson.started ? '1' : '0' } });
  };

  return <DailyChallengeCompletionLayout bannerExtraHeight={bannerExtraHeight} score={score} language={uiLanguage} onClose={() => router.replace('/(tabs)')}>
    <View style={s.streakCard} onLayout={({ nativeEvent }) => recordSpacing('cardBottom', nativeEvent.layout.y + nativeEvent.layout.height)}>
      <View style={s.heading}>
        <AppText language={uiLanguage} style={s.title}>{th ? `สตรีค ${count} วัน!` : `${count}-day streak!`}</AppText>
        <Image source={lightning} resizeMode="contain" style={s.lightning} />
      </View>
      <AppText language={uiLanguage} style={s.subtitle}>{th ? 'เจอกันพรุ่งนี้!' : 'See you tomorrow!'}</AppText>
      <StreakWeekRow language={uiLanguage} streak={streak} challengeCompleted />
    </View>
    <View style={s.footer} onLayout={({ nativeEvent }) => recordSpacing('footerTop', nativeEvent.layout.y)}>
      <Button disabled={nextLesson === undefined} language={uiLanguage} title={buttonLabel} onPress={openNextLesson} style={s.button} textStyle={s.buttonText} />
      <Pressable accessibilityRole="button" onPress={() => router.replace('/(tabs)')} style={s.pathway}>
        <AppText language={uiLanguage} style={s.pathwayText}>{th ? 'ไปที่เส้นทางการเรียนของฉัน' : 'GO TO MY PATHWAY'}</AppText>
      </Pressable>
    </View>
  </DailyChallengeCompletionLayout>;
}

const s = StyleSheet.create({
  streakCard: { width: '100%', minHeight: 180, padding: 16, backgroundColor: '#EBFFCA', borderWidth: 1.5, borderColor: '#99C64F', borderRadius: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  lightning: { width: 28, height: 30 },
  subtitle: { marginTop: 4, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  loading: { marginTop: 22 },
  retry: { alignSelf: 'center', padding: 12 },
  retryText: { color: '#2860E8', textDecorationLine: 'underline' },
  footer: { width: '100%', marginTop: 'auto', paddingTop: 48 },
  button: { width: '100%', minHeight: 44, paddingVertical: 8, backgroundColor: placementColors.blue, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 28, boxShadow: '2px 3px 0px #1E1E1E' },
  buttonText: { color: '#FFFFFF', fontSize: 12, lineHeight: 18, fontWeight: '700', letterSpacing: 0.5, includeFontPadding: false, textAlignVertical: 'center', padding: 0 },
  pathway: { alignSelf: 'center', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
  pathwayText: { color: '#676767', fontSize: 11, lineHeight: 17, fontWeight: '600', textDecorationLine: 'underline', textAlign: 'center' },
});
