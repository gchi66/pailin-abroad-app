import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { DailyStreakResponse } from '@/src/api/user';
import { AppText } from '@/src/components/ui/AppText';
import { localDateKey, streakWeek } from '@/src/lib/streak-week';
import { theme } from '@/src/theme/theme';

const DAYS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAYS_TH = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];

export function StreakWeekRow({ language, streak, challengeCompleted = false }: {
  language: 'en' | 'th'; streak: DailyStreakResponse | null; challengeCompleted?: boolean;
}) {
  const days = streakWeek(streak?.opened_on ?? localDateKey(), streak?.week_completed_dates, streak?.checked_in_today);
  return <View style={s.row}>
    {days.map((day, index) => <View key={day.date} style={s.column}>
      <AppText language={language} variant="caption" style={[s.label, day.current && { color: theme.colors.text, fontFamily: language === 'th' ? theme.typography.fontFaces.th.bold : theme.typography.fontFaces.en.extraBold }]}>{(language === 'th' ? DAYS_TH : DAYS_EN)[index]}</AppText>
      <View style={[s.circle, day.done && s.done, day.current && (!day.done || !challengeCompleted) && s.today, day.missed && s.missed, day.future && s.future]}>
        {day.done ? <MaterialIcons name="check" size={25} color={theme.colors.text} /> : day.missed ? <MaterialIcons name="close" size={20} color="#999999" /> : null}
      </View>
    </View>)}
  </View>;
}

const s = StyleSheet.create({
  row: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  column: { alignItems: 'center', gap: 8 },
  label: { fontSize: 13, lineHeight: 18, color: '#666666' },
  circle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: '#B9E671' },
  today: { borderWidth: 1.5, borderColor: '#99C64F', backgroundColor: '#FFFFFF' },
  missed: { backgroundColor: '#FFFFFF' },
  future: { backgroundColor: '#FFFFFF', borderWidth: 1, borderStyle: 'dashed', borderColor: '#C9C9C9' },
});
