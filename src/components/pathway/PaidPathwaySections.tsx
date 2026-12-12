import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { fetchDailyChallengeStatus, type DailyChallengeStatus } from '@/src/api/daily-challenge';
import { fetchDailyStreak, fetchUserCompletedLessons, fetchUserStats, type DailyStreakResponse, type UserStats } from '@/src/api/user';
import { resourceCardImages } from '@/src/assets/resource-images';
import challengeLightning from '@/assets/images/daily-challenge/challenge-streak-lightning.png';
import { AndroidNeoShadowLayer } from '@/src/components/ui/AndroidNeoShadowLayer';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { theme } from '@/src/theme/theme';

type Language = 'en' | 'th';
type Props = {
  language: Language;
  lessonsCompleted: number;
  levelsCompleted: number;
  level: number | null;
  levelCompleted: number;
  levelTotal: number;
  levelLessonIds: string[];
  initialStreak: number;
};

const DAYS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAYS_TH = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];

function weekDays(today: string) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(today) ? new Date(`${today}T12:00:00Z`) : new Date();
  const index = (date.getUTCDay() + 6) % 7;
  const monday = new Date(date);
  monday.setUTCDate(date.getUTCDate() - index);
  return Array.from({ length: 7 }, (_, day) => {
    const value = new Date(monday);
    value.setUTCDate(monday.getUTCDate() + day);
    return value.toISOString().slice(0, 10);
  });
}

export function PaidPathwaySections({ language, lessonsCompleted, levelsCompleted, level,
  levelCompleted, levelTotal, levelLessonIds, initialStreak }: Props) {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const th = language === 'th';
  const [challengeWidth, setChallengeWidth] = useState(0);
  const [challenge, setChallenge] = useState<DailyChallengeStatus | null>(null);
  const [streak, setStreak] = useState<DailyStreakResponse | null>(null);
  const [freshStats, setFreshStats] = useState<UserStats | null>(null);
  const [freshLevelCompleted, setFreshLevelCompleted] = useState<number | null>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    void fetchDailyChallengeStatus().then((value) => { if (active) setChallenge(value); }).catch(() => undefined);
    void fetchDailyStreak().then((value) => { if (active) setStreak(value); }).catch(() => undefined);
    void fetchUserStats().then((value) => { if (active) setFreshStats(value); }).catch(() => undefined);
    void fetchUserCompletedLessons().then((value) => {
      if (active) setFreshLevelCompleted(new Set(value.filter((row) => levelLessonIds.includes(row.lesson_id)).map((row) => row.lesson_id)).size);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [levelLessonIds]));

  const completed = challenge?.status === 'completed';
  const closed = !completed && (challenge?.closed || challenge?.status === 'expired');
  const todayDone = streak?.checked_in_today ?? false;
  const streakCount = streak
    ? todayDone ? streak.daily_streak : Math.max(0, (streak.streak_if_completed_today ?? 1) - 1)
    : initialStreak;
  const today = streak?.opened_on ?? new Date().toISOString().slice(0, 10);
  const availableChallengeWidth = challengeWidth || windowWidth - 36;
  const narrowChallenge = availableChallengeWidth < 355;
  const veryNarrowChallenge = availableChallengeWidth < 310;
  const stackedChallenge = availableChallengeWidth < 275;
  const dates = weekDays(today);
  const checkedDates = new Set(streak?.week_completed_dates ?? (todayDone ? [today] : []));
  const currentLevelCompleted = freshLevelCompleted ?? levelCompleted;
  const progressPercent = levelTotal > 0 ? Math.min(100, Math.round(currentLevelCompleted / levelTotal * 100)) : 0;

  const resources = [
    { id: 'pronunciation' as const, title: th ? 'ฝึกพูด' : 'SPEAKING PRACTICE', href: '/(tabs)/resources/speaking-practice' as const },
    { id: 'exercise-bank' as const, title: th ? 'คลังแบบฝึกหัด' : 'EXERCISE BANK', href: '/(tabs)/exercises' as const },
    { id: 'topic-library' as const, title: th ? 'คลังหัวข้อ' : 'TOPIC LIBRARY', href: '/(tabs)/resources/topic-library' as const },
  ];

  return (
    <View style={s.sections}>
      <View style={s.shadowWrap}>
        <AndroidNeoShadowLayer borderRadius={10} color={theme.colors.shadow} offset={4} />
        <View onLayout={({ nativeEvent }) => setChallengeWidth(nativeEvent.layout.width)}
          style={[s.challengeCard, narrowChallenge && s.challengeCardNarrow,
            stackedChallenge && s.challengeCardStacked, completed && s.challengeComplete]}>
          <View style={s.challengeCopy}>
            <View style={s.challengeTitleRow}>
              <AppText language={language} variant="title" style={[s.challengeTitle,
                narrowChallenge && s.challengeTitleNarrow, veryNarrowChallenge && s.challengeTitleVeryNarrow]}>
                {th ? 'ชาเลนจ์รายวัน' : 'Daily Challenge'}
              </AppText>
              <Image source={challengeLightning} resizeMode="contain" style={[s.challengeLightning,
                narrowChallenge && s.challengeLightningNarrow, veryNarrowChallenge && s.challengeLightningVeryNarrow]} accessible={false} />
            </View>
            <AppText language={language} variant="caption" style={s.muted}>
              {completed ? (th ? 'เยี่ยมมาก! กลับมาพรุ่งนี้นะ' : 'Great work! Come back tomorrow.')
                : closed ? (th ? 'ชาเลนจ์วันนี้ปิดแล้ว' : 'Today’s challenge is closed.')
                  : (th ? '5 คำถามสั้น ๆ · ประมาณ 2 นาที' : '5 quick questions · About 2 minutes')}
            </AppText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={completed ? (th ? 'ทำสำเร็จแล้ว' : 'Daily Challenge complete') : (th ? 'เริ่มชาเลนจ์รายวัน' : 'Start Daily Challenge')}
            disabled={completed || closed} onPress={() => router.push('/daily-challenge-open')}
            style={[s.challengeButton, narrowChallenge && s.challengeButtonNarrow,
              veryNarrowChallenge && s.challengeButtonVeryNarrow, stackedChallenge && s.challengeButtonStacked]}>
            <AppText language={language} variant="caption" style={[s.buttonText,
              narrowChallenge && s.buttonTextNarrow, veryNarrowChallenge && s.buttonTextVeryNarrow]}>
              {completed ? (th ? 'สำเร็จแล้ว!' : 'COMPLETE!') : closed ? (th ? 'ปิดแล้ว' : 'CLOSED')
                : challenge?.status === 'in_progress' ? (th ? 'ทำต่อ' : 'CONTINUE') : (th ? 'เริ่ม' : 'START')}
            </AppText>
          </Pressable>
        </View>
      </View>

      <View style={s.streakCard}>
        <View style={s.streakTitleRow}>
          <AppText language={language} variant="title" style={s.streakTitle}>
            {streakCount === 0 ? (th ? 'เริ่มสตรีคของคุณ!' : 'Start your streak!') : th ? `สตรีค ${streakCount} วัน` : `${streakCount}-Day Streak`}
          </AppText>
          {todayDone ? <MaterialIcons name="check" size={24} color={theme.colors.text} /> : null}
        </View>
        <AppText language={language} variant="caption" style={s.muted}>
          {streakCount === 0 ? (th ? 'ทุกนิสัยที่ดีเริ่มต้นจากวันแรก' : 'Every great habit starts with day one.') : todayDone ? (th ? 'นับการเรียนของวันนี้แล้ว!' : 'Today’s learning has been counted!')
            : (th ? 'ทำชาเลนจ์รายวันหรือเริ่มบทเรียนเพื่อนับสตรีควันนี้!' : 'Complete the daily challenge or begin a lesson to count today!')}
        </AppText>
        <View style={s.daysRow}>
          {dates.map((date, index) => {
            const done = checkedDates.has(date);
            const current = date === today;
            const missed = date < today && !done;
            return <View key={date} style={s.dayColumn}>
              <AppText language={language} variant="caption" style={[s.dayLabel, current && s.dayLabelToday,
                current && { fontFamily: language === 'th' ? theme.typography.fontFaces.th.bold : theme.typography.fontFaces.en.extraBold }]}>
                {(th ? DAYS_TH : DAYS_EN)[index]}
              </AppText>
              <View style={[s.dayCircle, done && s.dayDone, current && (!done || !completed) && s.dayToday,
                missed && s.dayMissed, !missed && !done && !current && s.dayFuture]}>
                {done ? <MaterialIcons name="check" size={25} color={theme.colors.text} /> : null}
                {missed ? <MaterialIcons name="close" size={20} color="#999999" /> : null}
              </View>
            </View>;
          })}
        </View>
      </View>

      <View style={s.shadowWrap}>
        <AndroidNeoShadowLayer borderRadius={10} color={theme.colors.shadow} offset={4} />
        <View style={s.statsCard}>
          <View style={s.statsHeader}>
            <AppText language={language} variant="title" style={s.statsTitle}>{th ? 'สถิติของฉัน' : 'My Stats'}</AppText>
            <Pressable accessibilityRole="link" onPress={() => router.push('/(tabs)/pathway/progress')}>
              <AppText language={language} variant="caption" style={s.progressLink}>
                {th ? 'ดูความคืบหน้า →' : 'View learning progress →'}
              </AppText>
            </Pressable>
          </View>
          <View style={s.statsTiles}>
            <View style={s.statTile}>
              <AppText language={language} variant="caption" style={s.statLabel}>{th ? 'บทเรียนที่จบ' : 'Lessons Complete'}</AppText>
              <AppText language={language} variant="title" style={s.statValue}>{freshStats?.lessons_completed ?? lessonsCompleted}</AppText>
            </View>
            <View style={s.statTile}>
              <AppText language={language} variant="caption" style={s.statLabel}>{th ? 'เลเวลที่จบ' : 'Levels Complete'}</AppText>
              <AppText language={language} variant="title" style={s.statValue}>{freshStats?.levels_completed ?? levelsCompleted}</AppText>
            </View>
          </View>
          <View style={s.levelRow}>
            <AppText language={language} variant="caption" style={s.levelText}>{th ? `เลเวล ${level ?? '–'}` : `Level ${level ?? '–'}`}</AppText>
            <AppText language={language} variant="caption" style={s.levelText}>
              {th ? `เหลืออีก ${Math.max(0, levelTotal - currentLevelCompleted)} บทเรียน` : `${Math.max(0, levelTotal - currentLevelCompleted)} lessons left`}
            </AppText>
          </View>
          <View accessibilityRole="progressbar" accessibilityLabel={th ? 'ความคืบหน้าของเลเวล' : 'Level progress'}
            accessibilityValue={{ min: 0, max: 100, now: progressPercent }} style={s.track}>
            <View style={[s.fill, { width: `${progressPercent}%` }]} />
          </View>
        </View>
      </View>

      <View style={s.resourceSection}>
        <AppText language={language} variant="title" style={s.resourceTitle}>{th ? 'สื่อการเรียน' : 'Resources'}</AppText>
        <AppText language={language} variant="caption" style={s.muted}>{th ? 'ลองใช้ดูหรือยัง?' : 'Have you checked them out?'}</AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.resourceRow}>
          {resources.map((resource) => <View key={resource.id} style={s.resourceWrap}>
            <AndroidNeoShadowLayer borderRadius={10} color={theme.colors.shadow} offset={4} />
            <Pressable accessibilityRole="button" onPress={() => router.push(resource.href)} style={s.resourceCard}>
              <AppText language={language} variant="caption" style={s.resourceLabel}>{resource.title}</AppText>
              <Image source={resourceCardImages[resource.id]} resizeMode="contain" style={s.resourceImage} accessible={false} />
            </Pressable>
          </View>)}
        </ScrollView>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  sections: { gap: 22, paddingTop: 4 },
  shadowWrap: { position: 'relative', marginRight: 4, marginBottom: 4 },
  challengeCard: { minHeight: 73, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 10, backgroundColor: '#FFFCE5', paddingHorizontal: 16, paddingVertical: 13 },
  challengeCardNarrow: { gap: 6, paddingHorizontal: 12 },
  challengeCardStacked: { flexDirection: 'column', alignItems: 'stretch' },
  challengeComplete: { backgroundColor: '#FFFFFF' },
  challengeCopy: { flex: 1, minWidth: 0, gap: 2 },
  challengeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  challengeTitle: { flexShrink: 1, fontSize: 21, lineHeight: 28, fontFamily: theme.typography.fontFaces.en.bold },
  challengeTitleNarrow: { fontSize: 18, lineHeight: 25 },
  challengeTitleVeryNarrow: { fontSize: 15, lineHeight: 22 },
  challengeLightning: { width: 23, height: 25 },
  challengeLightningNarrow: { width: 20, height: 22 },
  challengeLightningVeryNarrow: { width: 18, height: 20 },
  muted: { fontSize: 12, lineHeight: 18, color: '#666666' },
  challengeButton: { minWidth: 110, minHeight: 38, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 99, backgroundColor: 'transparent', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, paddingHorizontal: 7 },
  challengeButtonNarrow: { minWidth: 100, gap: 3, paddingHorizontal: 5 },
  challengeButtonVeryNarrow: { minWidth: 90, paddingHorizontal: 4 },
  challengeButtonStacked: { alignSelf: 'flex-end' },
  buttonText: { fontSize: 13, lineHeight: 18, fontFamily: theme.typography.fontFaces.en.bold },
  buttonTextNarrow: { fontSize: 12, lineHeight: 17 },
  buttonTextVeryNarrow: { fontSize: 11, lineHeight: 16 },
  streakCard: { minHeight: 158, borderWidth: 1.5, borderColor: '#99C64F', borderRadius: 10, backgroundColor: '#EBFFCA', paddingHorizontal: 16, paddingTop: 17, paddingBottom: 20 },
  streakTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  streakTitle: { fontSize: 21, lineHeight: 28, fontFamily: theme.typography.fontFaces.en.bold },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  dayColumn: { alignItems: 'center', gap: 8 },
  dayLabel: { fontSize: 13, lineHeight: 18, color: '#666666' },
  dayLabelToday: { color: theme.colors.text },
  dayCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayDone: { backgroundColor: '#B9E671' },
  dayToday: { borderWidth: 1.5, borderColor: '#99C64F', backgroundColor: '#FFFFFF' },
  dayMissed: { backgroundColor: '#FFFFFF' },
  dayFuture: { backgroundColor: '#FFFFFF', borderWidth: 1, borderStyle: 'dashed', borderColor: '#C9C9C9' },
  statsCard: { borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 10, backgroundColor: '#FFFFFF', padding: 15, minHeight: 218 },
  statsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  statsTitle: { fontSize: 21, lineHeight: 28, fontFamily: theme.typography.fontFaces.en.bold },
  progressLink: { color: '#2860E8', fontSize: 11, lineHeight: 17, fontFamily: theme.typography.fontFaces.en.bold },
  statsTiles: { flexDirection: 'row', gap: 12, marginTop: 12 },
  statTile: { flex: 1, minHeight: 77, backgroundColor: '#F0F7FF', borderRadius: 6, paddingHorizontal: 12, paddingTop: 9 },
  statLabel: { color: '#666666', fontSize: 11, lineHeight: 17 },
  statValue: { fontSize: 31, lineHeight: 38, fontFamily: theme.typography.fontFaces.en.bold },
  levelRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, marginBottom: 6 },
  levelText: { fontSize: 11, lineHeight: 17, fontFamily: theme.typography.fontFaces.en.semibold },
  track: { height: 9, borderWidth: 1, borderColor: theme.colors.text, borderRadius: 5, backgroundColor: '#EAF4FF', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: '#B9E671', borderRadius: 4 },
  resourceSection: { gap: 3, marginTop: 4 },
  resourceTitle: { fontSize: 21, lineHeight: 29, fontFamily: theme.typography.fontFaces.en.bold },
  resourceRow: { gap: 14, paddingTop: 14, paddingBottom: 5, paddingRight: 6 },
  resourceWrap: { width: 149, height: 134, position: 'relative', marginRight: 4, marginBottom: 4 },
  resourceCard: { width: '100%', height: '100%', borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 10, backgroundColor: '#F5E4FF', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 7, paddingTop: 13, paddingBottom: 12 },
  resourceLabel: { fontSize: 10, lineHeight: 15, letterSpacing: 1, fontFamily: theme.typography.fontFaces.en.semibold, textAlign: 'center' },
  resourceImage: { width: 88, height: 79 },
});
