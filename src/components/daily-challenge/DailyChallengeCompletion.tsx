import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import keepGoingPailin from '@/assets/images/daily-challenge/challenge-keep-going-pailin.webp';
import lowBurst from '@/assets/images/daily-challenge/challenge-low-score.png';
import midPailin from '@/assets/images/daily-challenge/challenge-mid-pailin.webp';
import midBurst from '@/assets/images/daily-challenge/challenge-mid-score.png';
import perfectBurst from '@/assets/images/daily-challenge/challenge-perfect-score.png';
import lightning from '@/assets/images/daily-challenge/challenge-streak-lightning.png';
import shine from '@/assets/images/daily-challenge/streak-shine.png';
import perfectPailin from '@/assets/images/speaking-coach/pailin-lesson-finished.webp';
import { checkInDailyStreak, fetchDailyStreak } from '@/src/api/user';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { loadPaidResumeLesson } from '@/src/lib/pathway-resume';
import { theme } from '@/src/theme/theme';
import type { LessonListItem } from '@/src/types/lesson';

type Tone = 'low' | 'mid' | 'perfect';
const DAYS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAYS_TH = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];

export function DailyChallengeCompletion({ score, language, preview, onContinueLearning, onPathway }: {
  score: number; language: 'en' | 'th'; preview: boolean;
  onContinueLearning: (target: { lesson: LessonListItem; started: boolean } | null) => void; onPathway: () => void;
}) {
  const { width } = useWindowDimensions();
  const [streakCount, setStreakCount] = useState<number | null>(null);
  const [streakError, setStreakError] = useState(false);
  const [streakRetry, setStreakRetry] = useState(0);
  const [nextLesson, setNextLesson] = useState<Awaited<ReturnType<typeof loadPaidResumeLesson>> | undefined>(undefined);
  const th = language === 'th';
  const tone: Tone = score === 5 ? 'perfect' : score >= 3 ? 'mid' : 'low';
  const art = tone === 'perfect' ? perfectPailin : tone === 'mid' ? midPailin : keepGoingPailin;
  const burst = tone === 'perfect' ? perfectBurst : tone === 'mid' ? midBurst : lowBurst;
  const fill = tone === 'perfect' ? '#B9E671' : tone === 'mid' ? '#FFCF44' : '#EAC9F5';
  const headline = tone === 'perfect' ? 'Amazing!' : tone === 'mid' ? 'Nice work!' : 'Keep going!';
  const headlineTh = tone === 'perfect' ? 'เยี่ยมมาก!' : tone === 'mid' ? 'ทำได้ดี!' : 'สู้ต่อไป!';
  const todayIndex = (new Date().getDay() + 6) % 7;
  const completedDays = Math.min(todayIndex + 1, streakCount ?? 0);
  const heroWidth = Math.min(width - 44, 480);

  useEffect(() => {
    let active = true;
    (preview ? fetchDailyStreak() : checkInDailyStreak()).then((result) => {
      if (active) {
        setStreakCount(preview ? result.streak_if_completed_today ?? (result.checked_in_today ? result.daily_streak : 1) : result.daily_streak);
        setStreakError(false);
      }
    }).catch(() => { if (active) setStreakError(true); });
    return () => { active = false; };
  }, [preview, streakRetry]);

  useEffect(() => {
    let active = true;
    loadPaidResumeLesson()
      .then((target) => { if (active) setNextLesson(target); })
      .catch((error) => {
        console.warn('[daily-challenge] next pathway lesson failed', error);
        if (active) setNextLesson(null);
      });
    return () => { active = false; };
  }, []);

  const lesson = nextLesson?.lesson;
  const checkpoint = lesson && [lesson.title, lesson.title_th].some((value) => String(value ?? '').toLowerCase().includes('checkpoint'));
  const lessonNumber = lesson && typeof lesson.level === 'number' && typeof lesson.lesson_order === 'number'
    ? `${lesson.level}.${lesson.lesson_order}` : null;
  const primaryCopy = nextLesson === undefined
    ? th ? 'กำลังค้นหาบทเรียน…' : 'FINDING NEXT LESSON…'
    : lesson && checkpoint ? th ? 'ไปที่บททบทวน' : 'GO TO CHECKPOINT'
    : lessonNumber ? th ? `ไปที่บทเรียน ${lessonNumber}` : `GO TO LESSON ${lessonNumber}`
    : th ? 'ดูบทเรียน' : 'EXPLORE LESSONS';

  return <View style={styles.root}>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.hero, { width: heroWidth }]}>
        <Image source={burst} contentFit="fill" style={styles.burst} />
        <Image source={art} contentFit="contain" style={[styles.pailin, tone === 'low' && styles.pailinLow]} />
        <View style={styles.headlineCard}><AppText language={language} variant="title" style={styles.headline}>{th ? headlineTh : headline}</AppText></View>
        <View style={styles.scoreWrap} accessibilityLabel={`${score} out of 5`}>
          {[-2, 0, 2].flatMap((x) => [-2, 0, 2].filter((y) => x !== 0 || y !== 0).map((y) =>
            <Text key={`${x}:${y}`} style={[styles.scoreText, styles.scoreOutline, { transform: [{ translateX: x }, { translateY: y }] }]}>{score}/5</Text>,
          ))}
          <Text style={[styles.scoreText, { color: fill }]}>{score}/5</Text>
        </View>
      </View>

      <View style={styles.streakCard}>
        <View style={styles.streakHeading}><AppText language={language} variant="title" style={styles.streakTitle}>{streakError ? th ? 'กำลังอัปเดตสตรีค' : 'Streak update pending' : `${streakCount === null ? '—' : streakCount}${th ? ' วันสตรีค!' : '-day streak!'}`}</AppText><Image source={lightning} contentFit="contain" style={styles.lightning} /></View>
        <AppText language={language} variant="body" style={styles.streakSubtitle}>{streakError ? th ? 'แตะเพื่อลองอีกครั้ง' : 'Tap to try again.' : th ? 'เจอกันพรุ่งนี้!' : 'See you tomorrow!'}</AppText>
        {streakError ? <Pressable accessibilityRole="button" onPress={() => { setStreakError(false); setStreakRetry((value) => value + 1); }} style={styles.retryButton}><AppText language={language} variant="caption" style={styles.retryLabel}>{th ? 'ลองอีกครั้ง' : 'RETRY STREAK UPDATE'}</AppText></Pressable> : null}
        <View style={styles.daysRow}>{DAYS_EN.map((day, index) => {
          const done = index <= todayIndex && index > todayIndex - completedDays;
          const current = index === todayIndex;
          return <View key={index} style={styles.dayColumn}>
            <AppText language={language} variant="caption" style={styles.dayLabel}>{th ? DAYS_TH[index] : day}</AppText>
            <View style={styles.dayCircleWrap}>
              {current ? <Image source={shine} contentFit="contain" style={styles.shine} /> : null}
              <View style={[styles.dayCircle, done && styles.dayDone, done && tone === 'perfect' && !current && styles.dayPerfect, current && styles.dayCurrent]}>
                {done ? <MaterialIcons name="check" size={25} color={theme.colors.text} /> : null}
              </View>
            </View>
          </View>;
        })}</View>
      </View>
      <View style={styles.footer}>
        <Pressable accessibilityRole="button" disabled={nextLesson === undefined} onPress={() => onContinueLearning(nextLesson ?? null)} style={styles.primaryButton}><AppText language={language} variant="caption" style={styles.primaryLabel}>{primaryCopy}</AppText></Pressable>
        <Pressable accessibilityRole="button" onPress={onPathway} style={styles.pathwayButton}><AppText language={language} variant="caption" style={styles.pathwayLabel}>{th ? 'ไปที่เส้นทางการเรียนของฉัน' : 'GO TO MY PATHWAY'}</AppText></Pressable>
      </View>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, marginHorizontal: -22 },
  scroll: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 22, paddingBottom: 14 },
  hero: { height: 350, alignSelf: 'center', position: 'relative', marginTop: 10 },
  burst: { position: 'absolute', width: '125%', height: 355, left: '-12.5%', top: 95 },
  pailin: { position: 'absolute', width: 220, height: 210, alignSelf: 'center', top: 0 },
  pailinLow: { width: 180, height: 180, top: 24 },
  headlineCard: { position: 'absolute', alignSelf: 'center', top: 160, minWidth: 150, maxWidth: '90%', borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 10, backgroundColor: '#FFF', paddingHorizontal: 16, paddingVertical: 5, transform: [{ rotate: '-6deg' }], boxShadow: '4px 5px 0px #1E1E1E' },
  headline: { fontSize: 25, lineHeight: 36, fontWeight: '700', textAlign: 'center' },
  scoreWrap: { position: 'absolute', top: 240, left: 0, right: 0, height: 108, alignItems: 'center', justifyContent: 'center' },
  scoreText: { position: 'absolute', left: 0, right: 0, top: 0, height: 108, fontFamily: theme.typography.fontFaces.en.extraBold, fontSize: 88, lineHeight: 104, includeFontPadding: false, textAlign: 'center' },
  scoreOutline: { color: theme.colors.text },
  streakCard: { minHeight: 188, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 10, backgroundColor: '#FFF', paddingHorizontal: 16, paddingTop: 13, paddingBottom: 19, boxShadow: '5px 6px 0px #1E1E1E' },
  streakHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  streakTitle: { fontSize: 25, lineHeight: 34, fontWeight: '700' },
  lightning: { width: 32, height: 33 },
  streakSubtitle: { textAlign: 'center', fontSize: 13, lineHeight: 20, marginTop: 2 },
  retryButton: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 4 },
  retryLabel: { color: '#357DAB', fontSize: 11, textDecorationLine: 'underline' },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  dayColumn: { flex: 1, alignItems: 'center' },
  dayLabel: { color: '#777', fontSize: 12, lineHeight: 18 },
  dayCircleWrap: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  dayCircle: { width: 39, height: 39, borderRadius: 20, borderWidth: 1, borderColor: '#D2D2D2', borderStyle: 'dashed', backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  dayDone: { backgroundColor: '#B9E671', borderWidth: 1.5, borderColor: theme.colors.text, borderStyle: 'solid' },
  dayPerfect: { borderColor: '#B9E671' },
  dayCurrent: { borderColor: theme.colors.text },
  shine: { position: 'absolute', width: 72, height: 72, zIndex: 1 },
  footer: { marginTop: 'auto', paddingTop: 46, gap: 8 },
  primaryButton: { minHeight: 48, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 25, backgroundColor: '#3CBFF2', alignItems: 'center', justifyContent: 'center' },
  primaryLabel: { color: theme.colors.text, fontSize: 13, lineHeight: 19, fontWeight: '700' },
  pathwayButton: { alignSelf: 'center', paddingHorizontal: 15, paddingVertical: 10 },
  pathwayLabel: { color: '#676767', fontSize: 11, lineHeight: 16, fontWeight: '600', textDecorationLine: 'underline' },
});
