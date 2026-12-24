import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';

import { fetchDailyChallengeStatus, type DailyChallengeStatus } from '@/src/api/daily-challenge';
import { fetchDailyStreak, type DailyStreakResponse } from '@/src/api/user';
import challengeLightning from '@/assets/images/daily-challenge/challenge-streak-lightning.png';
import { AndroidNeoShadowLayer } from '@/src/components/ui/AndroidNeoShadowLayer';
import { StreakWeekRow } from '@/src/components/StreakWeekRow';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { theme } from '@/src/theme/theme';

type Language = 'en' | 'th';
type Props = { language: Language; initialStreak: number };

export function PathwayDailyActivity({ language, initialStreak }: Props) {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const th = language === 'th';
  const [challengeWidth, setChallengeWidth] = useState(0);
  const [challenge, setChallenge] = useState<DailyChallengeStatus | null>(null);
  const [streak, setStreak] = useState<DailyStreakResponse | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    void fetchDailyChallengeStatus().then((value) => { if (active) setChallenge(value); }).catch(() => undefined);
    void fetchDailyStreak().then((value) => { if (active) setStreak(value); }).catch(() => undefined);
    return () => { active = false; };
  }, []));

  const completed = challenge?.status === 'completed';
  const closed = !completed && (challenge?.closed || challenge?.status === 'expired');
  const todayDone = streak?.checked_in_today ?? false;
  const streakCount = streak
    ? todayDone ? streak.daily_streak : Math.max(0, (streak.streak_if_completed_today ?? 1) - 1)
    : initialStreak;
  const availableChallengeWidth = challengeWidth || windowWidth - 36;
  const narrowChallenge = availableChallengeWidth < 355;
  const veryNarrowChallenge = availableChallengeWidth < 310;
  const stackedChallenge = availableChallengeWidth < 275;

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
              {completed ? (th ? 'สำเร็จแล้ว' : 'COMPLETE') : closed ? (th ? 'ปิดแล้ว' : 'CLOSED')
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
        <StreakWeekRow language={language} streak={streak} challengeCompleted={completed} />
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
});
