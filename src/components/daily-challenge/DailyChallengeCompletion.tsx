import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';

import lightning from '@/assets/images/daily-challenge/challenge-streak-lightning.png';
import { checkInDailyStreak, fetchDailyStreak, type DailyStreakResponse } from '@/src/api/user';
import { DailyChallengeCompletionLayout } from '@/src/components/daily-challenge/DailyChallengeCompletionLayout';
import { DailyChallengeFirstLessonCard } from '@/src/components/daily-challenge/DailyChallengeFirstLessonCard';
import { StreakWeekRow } from '@/src/components/StreakWeekRow';
import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { loadPaidResumeLesson } from '@/src/lib/pathway-resume';
import { placementColors } from '@/src/theme/placement';
import { theme } from '@/src/theme/theme';
import type { LessonListItem } from '@/src/types/lesson';

export function DailyChallengeCompletion({ score, language, preview, previewStreak, startingLevel, onContinueLearning, onPathway }: {
  score: number; language: 'en' | 'th'; preview: boolean;
  previewStreak?: DailyStreakResponse;
  startingLevel?: number;
  onContinueLearning: (target: { lesson: LessonListItem; started: boolean } | null) => void; onPathway: () => void;
}) {
  const [loadedStreakStats, setStreakStats] = useState<DailyStreakResponse | null>(null);
  const [loadedStreakCount, setStreakCount] = useState<number | null>(null);
  const [loadedStreakError, setStreakError] = useState(false);
  const [streakRetry, setStreakRetry] = useState(0);
  const [nextLesson, setNextLesson] = useState<Awaited<ReturnType<typeof loadPaidResumeLesson>> | undefined>(undefined);
  const streakStats = preview && previewStreak ? previewStreak : loadedStreakStats;
  const streakCount = preview && previewStreak ? previewStreak.daily_streak : loadedStreakCount;
  const streakError = preview && previewStreak ? false : loadedStreakError;
  const th = language === 'th';
  const { width, height, fontScale } = useWindowDimensions();
  const spacingKey = `${width}:${height}:${fontScale}:${language}`;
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

  useEffect(() => {
    if (preview && previewStreak) return;
    let active = true;
    (preview ? fetchDailyStreak() : checkInDailyStreak()).then((result) => {
      if (active) {
        setStreakStats(result);
        setStreakCount(preview ? result.streak_if_completed_today ?? (result.checked_in_today ? result.daily_streak : 1) : result.daily_streak);
        setStreakError(false);
      }
    }).catch(() => { if (active) setStreakError(true); });
    return () => { active = false; };
  }, [preview, previewStreak, streakRetry]);

  useEffect(() => {
    let active = true;
    loadPaidResumeLesson({ startingLevel })
      .then((target) => { if (active) setNextLesson(target); })
      .catch((error) => {
        console.warn('[daily-challenge] next pathway lesson failed', error);
        if (active) setNextLesson(null);
      });
    return () => { active = false; };
  }, [startingLevel]);

  const lesson = nextLesson?.lesson;
  const checkpoint = lesson && [lesson.title, lesson.title_th].some((value) => String(value ?? '').toLowerCase().includes('checkpoint'));
  const lessonNumber = lesson && typeof lesson.level === 'number' && typeof lesson.lesson_order === 'number'
    ? `${lesson.level}.${lesson.lesson_order}` : null;
  const primaryCopy = nextLesson === undefined
    ? th ? 'กำลังค้นหาบทเรียน…' : 'FINDING NEXT LESSON…'
    : nextLesson?.firstLesson ? th ? 'เริ่มบทเรียนแรกของฉัน →' : 'BEGIN MY FIRST LESSON →'
    : lesson && checkpoint ? th ? 'ไปที่บททบทวน' : 'GO TO CHECKPOINT'
    : lessonNumber ? th ? `ไปที่บทเรียน ${lessonNumber}` : `GO TO LESSON ${lessonNumber}`
    : th ? 'ดูบทเรียน' : 'EXPLORE LESSONS';

  return <DailyChallengeCompletionLayout bannerExtraHeight={bannerExtraHeight} score={score} language={language} onClose={onPathway}>
    <View style={s.streakCard} onLayout={({ nativeEvent }) => recordSpacing('cardBottom', nativeEvent.layout.y + nativeEvent.layout.height)}>
      <View style={s.heading}>
        <AppText language={language} style={s.title}>{streakError ? (th ? 'กำลังอัปเดตสตรีค' : 'Streak update pending') : streakCount === null ? (th ? 'กำลังโหลดสตรีค…' : 'Loading streak…') : th ? `สตรีค ${streakCount} วัน!` : `${streakCount}-day streak!`}</AppText>
        <Image source={lightning} resizeMode="contain" style={s.lightning} />
      </View>
      <AppText language={language} style={s.subtitle}>{streakError ? (th ? 'แตะเพื่อลองอีกครั้ง' : 'Tap to try again.') : th ? 'เจอกันพรุ่งนี้!' : 'See you tomorrow!'}</AppText>
      {streakError ? <Pressable accessibilityRole="button" onPress={() => { setStreakError(false); setStreakRetry(value => value + 1); }} style={s.retry}><AppText language={language} style={s.retryText}>{th ? 'ลองอีกครั้ง' : 'RETRY STREAK UPDATE'}</AppText></Pressable> : null}
      <StreakWeekRow language={language} streak={streakStats} challengeCompleted />
    </View>
    {nextLesson?.firstLesson ? <DailyChallengeFirstLessonCard lesson={nextLesson.lesson} language={language} /> : null}
    <View style={s.footer} onLayout={({ nativeEvent }) => recordSpacing('footerTop', nativeEvent.layout.y)}>
      <Button disabled={nextLesson === undefined} language={language} title={primaryCopy} onPress={() => onContinueLearning(nextLesson ?? null)} style={s.button} textStyle={s.buttonText} />
      <Pressable accessibilityRole="button" onPress={onPathway} style={s.pathway}>
        <AppText language={language} style={s.pathwayText}>{th ? 'ไปที่เส้นทางการเรียนของฉัน' : 'GO TO MY PATHWAY'}</AppText>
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
