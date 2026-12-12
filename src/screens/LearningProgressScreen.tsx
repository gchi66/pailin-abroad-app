import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, type DimensionValue } from 'react-native';

import { fetchDailyChallengeStatus } from '@/src/api/daily-challenge';
import { prefetchResolvedLesson } from '@/src/api/lessons';
import { fetchDailyStreak, type DailyStreakResponse } from '@/src/api/user';
import { FLOATING_TAB_BAR_PAGE_BOTTOM_PADDING } from '@/src/components/navigation/layout';
import { ResourcePageHeader } from '@/src/components/resources/ResourcePageHeader';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { ResponsivePageShell } from '@/src/components/ui/ResponsivePageShell';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { posthog } from '@/src/config/posthog';
import { usePathwayData } from '@/src/hooks/use-pathway-data';
import { setLessonLibrarySelection } from '@/src/lib/lesson-library-selection';
import { theme } from '@/src/theme/theme';
import type { LessonListItem } from '@/src/types/lesson';

const STAGES = ['Beginner', 'Intermediate', 'Advanced', 'Expert'] as const;
const DAYS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAYS_TH = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];

function weekDates(today: string) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(today) ? new Date(today + 'T12:00:00Z') : new Date();
  const monday = new Date(day);
  monday.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

function lessonNumber(lesson: LessonListItem) {
  if (lesson.level == null) return '–';
  if ([lesson.title, lesson.title_th].some((value) => String(value ?? '').toLowerCase().includes('checkpoint'))) return lesson.level + '.chp';
  return lesson.lesson_order == null ? '–' : lesson.level + '.' + lesson.lesson_order;
}

export function LearningProgressScreen() {
  const router = useRouter();
  const { uiLanguage } = useUiLanguage();
  const { hasAccount, hasMembership, user } = useAppSession();
  const th = uiLanguage === 'th';
  const { allLessons, completedLessons, completedProgress, isLoading, isCompletedProgressLoading,
    isLessonIndexLoading, pathwayRows, resumeRow, stats } = usePathwayData({ enabled: hasAccount, hasMembership, userId: user?.id ?? null });
  const [streak, setStreak] = useState<DailyStreakResponse | null>(null);
  const [challengeCompleted, setChallengeCompleted] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    posthog.capture('learning_progress_opened');
    void fetchDailyStreak().then((value) => { if (active) setStreak(value); }).catch(() => undefined);
    void fetchDailyChallengeStatus().then((value) => { if (active) setChallengeCompleted(value.status === 'completed'); }).catch(() => undefined);
    return () => { active = false; };
  }, []));

  const anchor = resumeRow?.lesson ?? pathwayRows[pathwayRows.length - 1]?.lesson ?? null;
  const stage = anchor?.stage ?? 'Beginner';
  const level = anchor?.level ?? 1;
  const completedIds = useMemo(() => new Set(completedLessons.map((lesson) => lesson.id)), [completedLessons]);
  const levelLessons = allLessons.filter((lesson) => lesson.stage === stage && lesson.level === level);
  const levelCompleted = levelLessons.filter((lesson) => completedIds.has(lesson.id)).length;
  const levelPercent = levelLessons.length ? Math.round(levelCompleted / levelLessons.length * 100) : 0;
  const today = streak?.opened_on ?? new Date().toISOString().slice(0, 10);
  const checkedDates = new Set(streak?.week_completed_dates ?? []);
  const todayDone = streak?.checked_in_today ?? false;
  const streakCount = streak ? todayDone ? streak.daily_streak : Math.max(0, (streak.streak_if_completed_today ?? 1) - 1) : stats.daily_streak;
  const recent = completedProgress.filter((entry) => entry.lessons).slice(0, 4);

  const openLesson = (lesson: LessonListItem) => {
    if ((lesson.stage === 'Beginner' || lesson.stage === 'Intermediate' || lesson.stage === 'Advanced' || lesson.stage === 'Expert') && typeof lesson.level === 'number') {
      setLessonLibrarySelection({ stage: lesson.stage, level: lesson.level });
    }
    prefetchResolvedLesson(lesson.id, 'en');
    router.push({ pathname: '/lesson-preview/[id]', params: { id: lesson.id, libraryRoute: hasMembership ? 'library' : 'free-library' } });
  };

  if (isLoading || isCompletedProgressLoading || isLessonIndexLoading) return <PageLoadingState language={uiLanguage} />;

  return <ScrollView style={s.screen} contentContainerStyle={s.scrollContent}>
    <ResponsivePageShell style={s.page}>
      <ResourcePageHeader language={uiLanguage} title={th ? 'ความคืบหน้าการเรียน' : 'Learning Progress'} backLabel={th ? 'เส้นทางการเรียนของฉัน' : 'MY PATHWAY'} onBackPress={() => router.back()} />

      <View style={s.progressCard}>
        <AppText language={uiLanguage} variant="title" style={s.cardTitle}>{th ? ({ Beginner: 'ระดับเริ่มต้น', Intermediate: 'ระดับกลาง', Advanced: 'ระดับสูง', Expert: 'ระดับเชี่ยวชาญ' } as Record<string, string>)[stage] ?? stage : stage}</AppText>
        <View style={s.levelRow}><AppText language={uiLanguage} variant="caption" style={s.smallBold}>{th ? 'เลเวล ' : 'Level '}{level}</AppText><AppText language={uiLanguage} variant="caption" style={s.small}>{th ? 'เหลืออีก ' + Math.max(0, levelLessons.length - levelCompleted) + ' บทเรียน' : Math.max(0, levelLessons.length - levelCompleted) + ' lessons left'}</AppText></View>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: levelPercent }} style={s.track}><View style={[s.fill, { width: (levelPercent + '%') as DimensionValue }]} /></View>
        <View style={s.metricRow}>
          <View style={s.metric}><AppText language={uiLanguage} variant="caption" style={s.muted}>{th ? 'บทเรียนที่จบ' : 'Lessons Complete'}</AppText><AppText language={uiLanguage} variant="title" style={s.metricValue}>{stats.lessons_completed}</AppText></View>
          <View style={s.metric}><AppText language={uiLanguage} variant="caption" style={s.muted}>{th ? 'เลเวลที่จบ' : 'Levels Complete'}</AppText><AppText language={uiLanguage} variant="title" style={s.metricValue}>{stats.levels_completed}</AppText></View>
        </View>
      </View>

      <View style={s.streakCard}>
        <View style={s.headingRow}><AppText language={uiLanguage} variant="title" style={s.cardTitle}>{streakCount === 0 ? (th ? 'เริ่มสตรีคของคุณ!' : 'Start your streak!') : th ? 'สตรีค ' + streakCount + ' วัน' : streakCount + '-Day Streak'}</AppText><Pressable accessibilityRole="link" onPress={() => router.push('/(tabs)/pathway/streak-calendar')}><AppText language={uiLanguage} variant="caption" style={s.link}>{th ? 'ดูปฏิทิน →' : 'View calendar →'}</AppText></Pressable></View>
        <AppText language={uiLanguage} variant="caption" style={s.muted}>{streakCount === 0 ? (th ? 'ทุกนิสัยที่ดีเริ่มต้นจากวันแรก' : 'Every great habit starts with day one.') : todayDone ? th ? 'นับการเรียนของวันนี้แล้ว!' : 'Today’s learning has been counted!' : th ? 'ทำชาเลนจ์รายวันหรือเริ่มบทเรียนเพื่อนับสตรีควันนี้!' : 'Complete the daily challenge or begin a lesson to count today!'}</AppText>
        <View style={s.daysRow}>{weekDates(today).map((date, index) => {
          const done = checkedDates.has(date); const current = date === today; const missed = date < today && !done;
          return <View key={date} style={s.dayColumn}><AppText language={uiLanguage} variant="caption" style={[s.dayLabel, current && s.dayLabelCurrent]}>{(th ? DAYS_TH : DAYS_EN)[index]}</AppText><View style={[s.dayCircle, done && s.dayDone, current && (!done || !challengeCompleted) && s.dayCurrent, missed && s.dayMissed, !done && !missed && !current && s.dayFuture]}>{done ? <MaterialIcons name="check" size={25} color={theme.colors.text} /> : missed ? <MaterialIcons name="close" size={20} color="#999" /> : null}</View></View>;
        })}</View>
      </View>

      <View style={s.breakdownCard}><AppText language={uiLanguage} variant="title" style={s.cardTitle}>{th ? 'ความคืบหน้าแต่ละระดับ' : 'Stage Breakdown'}</AppText><View style={s.breakdownRows}>{STAGES.map((stageName) => {
        const stageLessons = allLessons.filter((lesson) => lesson.stage === stageName); const count = stageLessons.filter((lesson) => completedIds.has(lesson.id)).length;
        return <View key={stageName} style={s.breakdownRow}><AppText language="en" variant="caption" style={s.breakdownName}>{stageName.toUpperCase()}</AppText><View style={s.breakdownTrack}><View style={[s.fill, { width: ((stageLessons.length ? count / stageLessons.length * 100 : 0) + '%') as DimensionValue }]} /></View><AppText language="en" variant="caption" style={s.breakdownCount}>{count}</AppText></View>;
      })}</View></View>

      <AppText language={uiLanguage} variant="title" style={s.recentHeading}>{th ? 'บทเรียนล่าสุด' : 'Recent Lessons'}</AppText>
      <View style={s.recentList}>{recent.length === 0 ? <AppText language={uiLanguage} variant="body" style={s.emptyRecent}>{th ? 'เริ่มบทเรียนแรกเพื่อดูความคืบหน้าที่นี่' : 'Your completed lessons will appear here.'}</AppText> : recent.map((entry) => { const lesson = entry.lessons!; return <Pressable key={entry.id ?? entry.lesson_id} accessibilityRole="button" onPress={() => openLesson(lesson)} style={s.recentCard}><View style={s.recentCheck}><MaterialIcons name="check" size={13} color={theme.colors.text} /></View><View style={s.recentCopy}><View style={s.recentMeta}><AppText language="en" variant="caption" style={s.recentNumber}>{lessonNumber(lesson)}</AppText><AppText language={uiLanguage} variant="caption" numberOfLines={1} style={s.recentFocus}>{th ? lesson.focus_th || lesson.focus : lesson.focus || lesson.focus_th}</AppText></View><AppText language={uiLanguage} variant="body" numberOfLines={2} style={s.recentTitle}>{th ? lesson.title_th || lesson.title : lesson.title || lesson.title_th}</AppText></View></Pressable>; })}</View>
    </ResponsivePageShell>
  </ScrollView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7FAFF' }, scrollContent: { paddingBottom: FLOATING_TAB_BAR_PAGE_BOTTOM_PADDING }, page: { paddingHorizontal: 20, paddingTop: 12, gap: 18 },
  progressCard: { borderWidth: 1.3, borderColor: '#999', borderRadius: 9, backgroundColor: '#FFF', padding: 15 }, cardTitle: { fontSize: 18, lineHeight: 26, fontWeight: '700' },
  levelRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, marginBottom: 8 }, smallBold: { fontSize: 10, lineHeight: 15, fontWeight: '700' }, small: { fontSize: 10, lineHeight: 15 },
  track: { height: 9, borderWidth: 1, borderColor: theme.colors.text, borderRadius: 5, backgroundColor: '#EAF4FF', overflow: 'hidden' }, fill: { height: '100%', backgroundColor: '#B9E671', borderRadius: 4 },
  metricRow: { flexDirection: 'row', gap: 12, marginTop: 14 }, metric: { flex: 1, minHeight: 78, borderRadius: 6, backgroundColor: '#F0F7FF', paddingHorizontal: 12, paddingTop: 10 }, metricValue: { fontSize: 30, lineHeight: 39, fontWeight: '700' }, muted: { fontSize: 11, lineHeight: 16, color: '#666' },
  streakCard: { borderWidth: 1.5, borderColor: '#99C64F', borderRadius: 10, backgroundColor: '#EBFFCA', paddingHorizontal: 15, paddingTop: 15, paddingBottom: 20 }, headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }, link: { color: '#2860E8', fontSize: 11, lineHeight: 17, fontWeight: '700', textDecorationLine: 'underline' },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }, dayColumn: { alignItems: 'center', gap: 8 }, dayLabel: { fontSize: 13, lineHeight: 18, color: '#666' }, dayLabelCurrent: { color: theme.colors.text, fontWeight: '800' }, dayCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }, dayDone: { backgroundColor: '#B9E671' }, dayCurrent: { borderWidth: 1.5, borderColor: '#99C64F', backgroundColor: '#FFF' }, dayMissed: { backgroundColor: '#FFF' }, dayFuture: { backgroundColor: '#FFF', borderWidth: 1, borderStyle: 'dashed', borderColor: '#C9C9C9' },
  breakdownCard: { borderWidth: 1.3, borderColor: '#999', borderRadius: 9, backgroundColor: '#FFF', padding: 15 }, breakdownRows: { gap: 13, marginTop: 16, marginBottom: 7 }, breakdownRow: { flexDirection: 'row', alignItems: 'center', gap: 9 }, breakdownName: { width: 80, fontSize: 9, lineHeight: 13, letterSpacing: 0.5, fontWeight: '700' }, breakdownTrack: { flex: 1, height: 9, borderWidth: 1, borderColor: '#68727C', borderRadius: 5, backgroundColor: '#EAF4FF', overflow: 'hidden' }, breakdownCount: { width: 17, textAlign: 'right', fontSize: 10, color: '#666' },
  recentHeading: { fontSize: 18, lineHeight: 25, fontWeight: '700', marginHorizontal: 10, marginTop: 3, marginBottom: -9 }, recentList: { gap: 11, paddingHorizontal: 10 }, emptyRecent: { color: '#666', fontSize: 12, paddingVertical: 10 }, recentCard: { minHeight: 65, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 10, backgroundColor: '#FFF', paddingHorizontal: 22, paddingVertical: 10, justifyContent: 'center', boxShadow: '3px 4px 0px #1E1E1E' }, recentCheck: { position: 'absolute', left: -10, top: 22, width: 19, height: 19, borderRadius: 10, borderWidth: 1, borderColor: theme.colors.text, backgroundColor: '#B9E671', alignItems: 'center', justifyContent: 'center' }, recentCopy: { gap: 3 }, recentMeta: { flexDirection: 'row', gap: 7, alignItems: 'center' }, recentNumber: { fontSize: 11, fontWeight: '700' }, recentFocus: { flex: 1, fontSize: 11, color: '#777' }, recentTitle: { fontSize: 12, lineHeight: 18 },
});
