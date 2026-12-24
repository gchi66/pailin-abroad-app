import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import { fetchUserCompletedLessons, fetchUserStats, type UserStats } from '@/src/api/user';
import { resourceCardImages } from '@/src/assets/resource-images';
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
};

export function PaidPathwaySections({ language, lessonsCompleted, levelsCompleted, level,
  levelCompleted, levelTotal, levelLessonIds }: Props) {
  const router = useRouter();
  const th = language === 'th';
  const [freshStats, setFreshStats] = useState<UserStats | null>(null);
  const [freshLevelCompleted, setFreshLevelCompleted] = useState<number | null>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    void fetchUserStats().then((value) => { if (active) setFreshStats(value); }).catch(() => undefined);
    void fetchUserCompletedLessons().then((value) => {
      if (active) setFreshLevelCompleted(new Set(value.filter((row) => levelLessonIds.includes(row.lesson_id)).map((row) => row.lesson_id)).size);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [levelLessonIds]));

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
  muted: { fontSize: 12, lineHeight: 18, color: '#666666' },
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
