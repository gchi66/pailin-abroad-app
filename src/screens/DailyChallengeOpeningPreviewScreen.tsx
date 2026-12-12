import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import challengeHeader from '@/assets/images/daily-challenge/challenge-header.webp';
import streakLightning from '@/assets/images/daily-challenge/challenge-streak-lightning.png';
import { fetchDailyChallengeStatus, type DailyChallengeStatus } from '@/src/api/daily-challenge';
import { fetchDailyStreak, fetchUserLearningLevelState, type DailyStreakResponse } from '@/src/api/user';
import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { LanguageToggle } from '@/src/components/ui/LanguageToggle';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { ResponsivePageShell } from '@/src/components/ui/ResponsivePageShell';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { theme } from '@/src/theme/theme';

const BLUE = '#3CBFF2';
const DAY_LABELS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_LABELS_TH = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];

export function DailyChallengeOpeningPreviewScreen({ preview = true }: { preview?: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { uiLanguage } = useUiLanguage();
  const { user } = useAppSession();
  const isThai = uiLanguage === 'th';
  const [stats, setStats] = useState<DailyStreakResponse | null>(null);
  const [challenge, setChallenge] = useState<DailyChallengeStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(!preview);
  const [currentLevel, setCurrentLevel] = useState<number | null>(null);
  const today = stats?.opened_on ?? new Date().toISOString().slice(0, 10);
  const todayDate = new Date(`${today}T12:00:00Z`);
  const todayIndex = (todayDate.getUTCDay() + 6) % 7;
  const checkedDates = new Set(stats?.week_completed_dates ?? (stats?.checked_in_today ? [today] : []));
  const streakCount = stats?.checked_in_today ? stats.daily_streak : Math.max(0, (stats?.streak_if_completed_today ?? 1) - 1);
  const stage = currentLevel === null ? null : currentLevel <= 4 ? 'Beginner' : currentLevel <= 8 ? 'Intermediate' : currentLevel <= 12 ? 'Advanced' : 'Expert';
  const stageTh = stage === 'Beginner' ? 'ระดับเริ่มต้น' : stage === 'Intermediate' ? 'ระดับกลาง' : stage === 'Advanced' ? 'ระดับสูง' : stage === 'Expert' ? 'ระดับเชี่ยวชาญ' : null;
  const heroWidth = Math.min(width - 48, 420);

  useFocusEffect(useCallback(() => {
    let active = true;
    void fetchDailyStreak().then((value) => { if (active) setStats(value); }).catch(() => undefined);
    if (!preview) {
      setStatusLoading(true);
      void fetchDailyChallengeStatus().then((value) => { if (active) setChallenge(value); })
        .catch(() => undefined).finally(() => { if (active) setStatusLoading(false); });
    }
    return () => { active = false; };
  }, [preview]));

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    fetchUserLearningLevelState(user.id).then(({ currentLevel: level }) => { if (active) setCurrentLevel(level); }).catch(() => undefined);
    return () => { active = false; };
  }, [user?.id]);

  return (
    <View style={styles.screen}>
      <ScrollView bounces={false} contentContainerStyle={[styles.content, { paddingTop: insets.top + 4, paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <ResponsivePageShell style={styles.pageShell}>
          <View style={styles.header}>
            <LanguageToggle />
            <Pressable motionDisabled accessibilityRole="button" accessibilityLabel={isThai ? 'ปิด Daily Challenge' : 'Close Daily Challenge'} hitSlop={10} onPress={() => router.replace(preview ? '/(tabs)/account/profile' : '/(tabs)')} style={styles.closeButton}>
              <MaterialIcons name="close" size={30} color={theme.colors.text} />
            </Pressable>
          </View>

          <View style={[styles.hero, { height: heroWidth * 0.9 }]}>
            <AppText language={uiLanguage} variant="title" style={styles.title}>Daily Challenge</AppText>
            <Svg width={Math.min(heroWidth - 42, 320)} height={19} viewBox="0 0 360 19" style={styles.titleUnderline} accessibilityElementsHidden>
              <Path d="M1 15 C48 3 114 3 179 5 C248 7 318 12 359 17 C294 13 226 11 161 11 C92 10 37 13 1 17 Z" fill={BLUE} />
            </Svg>
            <AppText language={uiLanguage} variant="body" style={styles.description}>
              {isThai ? 'ฝึกภาษาอังกฤษสั้น ๆ 5 ข้อ เพื่อพัฒนาทักษะของคุณ!' : 'A quick 5-question practice to keep your English sharp!'}
            </AppText>
            <Image source={challengeHeader} resizeMode="contain" style={styles.heroImage} />
          </View>

          <View style={styles.streakCard}>
            <View style={styles.streakTitleRow}>
              <AppText language={uiLanguage} variant="title" style={styles.streakTitle}>
                {streakCount === 0 ? (isThai ? 'เริ่มสตรีคของคุณ!' : 'Start your streak!') : isThai ? `สตรีค ${streakCount} วัน!` : `${streakCount}-day streak!`}
              </AppText>
              <Image source={streakLightning} style={styles.lightning} resizeMode="contain" />
            </View>
            <AppText language={uiLanguage} variant="body" style={styles.streakDescription}>
              {streakCount === 0
                ? (isThai ? 'ทุกนิสัยที่ดีเริ่มต้นจากวันแรก' : 'Every great habit starts with day one.')
                : stats?.checked_in_today
                ? (isThai ? 'นับการเรียนของวันนี้แล้ว! มาลองทำชาเลนจ์กัน' : 'Today’s learning has been counted! Try the challenge too.')
                : (isThai ? 'ทำชาเลนจ์วันนี้ให้เสร็จ เพื่อรักษาสตรีคของคุณ!' : 'Complete today’s challenge to keep it going!')}
            </AppText>
            <View style={styles.daysRow}>
              {DAY_LABELS_EN.map((day, index) => {
                const date = new Date(todayDate);
                date.setUTCDate(todayDate.getUTCDate() + index - todayIndex);
                const dateKey = date.toISOString().slice(0, 10);
                const done = checkedDates.has(dateKey);
                const missed = dateKey < today && !done;
                const current = index === todayIndex;
                return (
                  <View key={index} style={styles.dayColumn}>
                    <AppText language={uiLanguage} variant="caption" style={[styles.dayLabel, current && styles.dayLabelToday,
                      current && { fontFamily: isThai ? theme.typography.fontFaces.th.bold : theme.typography.fontFaces.en.extraBold }]}>{isThai ? DAY_LABELS_TH[index] : day}</AppText>
                    <View style={[styles.dayCircle, done && styles.doneCircle,
                      current && (!done || challenge?.status !== 'completed') && styles.todayCircle,
                      missed && styles.missedCircle, !missed && !done && !current && styles.futureCircle]}>
                      {done ? <MaterialIcons name="check" size={25} color={theme.colors.text} /> : null}
                      {missed ? <MaterialIcons name="close" size={20} color="#999999" /> : null}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          <View style={styles.footer}>
            <View style={styles.metaRow}>
              <MaterialIcons name="signal-cellular-alt" size={18} color="#999" />
              <AppText language={uiLanguage} variant="caption" style={styles.metaText}>{isThai ? stageTh ?? 'ระดับ' : stage ?? 'Level'}</AppText>
              <AppText language={uiLanguage} variant="caption" style={[styles.metaText, styles.duration]}>{isThai ? '‹ 2 นาที' : '‹ 2 minutes'}</AppText>
            </View>
            <Button disabled={statusLoading} title={statusLoading ? (isThai ? 'กำลังโหลด…' : 'LOADING…') : challenge?.status === 'in_progress' && !challenge.closed ? (isThai ? 'ทำต่อ' : 'CONTINUE') : (isThai ? 'เริ่ม' : 'BEGIN')} language={uiLanguage} onPress={() => router.push(preview ? '/daily-challenge-play-preview' : '/daily-challenge')} style={styles.beginButton} textStyle={styles.beginText} />
          </View>
        </ResponsivePageShell>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { flexGrow: 1 },
  pageShell: { flex: 1, paddingHorizontal: 24 },
  header: { height: 52, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  hero: { width: '100%', maxWidth: 420, alignSelf: 'center', position: 'relative', marginTop: 8 },
  title: { fontSize: 35, lineHeight: 45, fontWeight: '700', zIndex: 2 },
  titleUnderline: { position: 'absolute', top: 35, left: 8 },
  description: { position: 'absolute', top: 73, left: 0, width: '53%', fontSize: 17, lineHeight: 26, fontWeight: '600', zIndex: 2 },
  heroImage: { position: 'absolute', width: '100%', height: '83%', left: 0, bottom: 16 },
  streakCard: { backgroundColor: '#EBFFCA', borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 10, boxShadow: '5px 6px 0px #1E1E1E', paddingHorizontal: 18, paddingTop: 20, paddingBottom: 22, marginTop: 24 },
  streakTitleRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  streakTitle: { fontSize: 27, lineHeight: 35, fontWeight: '700' },
  lightning: { width: 36, height: 36 },
  streakDescription: { textAlign: 'center', fontSize: 14, lineHeight: 22, marginTop: 2 },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  dayColumn: { alignItems: 'center', gap: 8 },
  dayLabel: { fontSize: 13, lineHeight: 18, color: '#666666' },
  dayLabelToday: { color: theme.colors.text },
  dayCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  doneCircle: { backgroundColor: '#B9E671' },
  todayCircle: { borderWidth: 1.5, borderColor: '#99C64F', backgroundColor: '#FFFFFF' },
  missedCircle: { backgroundColor: '#FFFFFF' },
  futureCircle: { backgroundColor: '#FFFFFF', borderWidth: 1, borderStyle: 'dashed', borderColor: '#C9C9C9' },
  footer: { marginTop: 'auto', paddingTop: 30, gap: 22 },
  metaRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5 },
  metaText: { color: '#666', fontSize: 14, lineHeight: 20 },
  duration: { marginLeft: 20 },
  beginButton: { backgroundColor: BLUE, borderColor: theme.colors.text, borderWidth: 1.5, borderRadius: 100, minHeight: 50, boxShadow: 'none' },
  beginText: { color: theme.colors.text, fontSize: 14, fontWeight: '700' },
});
