import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { fetchDailyStreakCalendar, type DailyStreakCalendarResponse } from '@/src/api/user';
import { FLOATING_TAB_BAR_PAGE_BOTTOM_PADDING } from '@/src/components/navigation/layout';
import { ResourcePageHeader } from '@/src/components/resources/ResourcePageHeader';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { ResponsivePageShell } from '@/src/components/ui/ResponsivePageShell';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { posthog } from '@/src/config/posthog';
import { theme } from '@/src/theme/theme';

const DAYS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAYS_TH = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
const pad = (number: number) => String(number).padStart(2, '0');

export function StreakCalendarScreen() {
  const router = useRouter();
  const { uiLanguage } = useUiLanguage();
  const th = uiLanguage === 'th';
  const [calendar, setCalendar] = useState<DailyStreakCalendarResponse | null>(null);
  const [error, setError] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    posthog.capture('streak_calendar_opened');
    void fetchDailyStreakCalendar().then((value) => { if (active) { setCalendar(value); setError(false); } })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []));

  const today = calendar?.today ?? new Date().toISOString().slice(0, 10);
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7)) - 1;
  const month = new Date(Date.UTC(currentYear, currentMonth + monthOffset, 1));
  const year = month.getUTCFullYear();
  const monthNumber = month.getUTCMonth();
  const monthLabel = month.toLocaleDateString(th ? 'th-TH-u-ca-gregory' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const leading = (month.getUTCDay() + 6) % 7;
  const dayCount = new Date(Date.UTC(year, monthNumber + 1, 0)).getUTCDate();
  const checkedDates = useMemo(() => new Set(calendar?.checked_dates ?? []), [calendar]);
  const cells = Array.from({ length: leading + dayCount }, (_, index) => index < leading ? null : index - leading + 1);

  return <ScrollView style={s.screen} contentContainerStyle={s.scrollContent}>
    <ResponsivePageShell style={s.page}>
      <ResourcePageHeader language={uiLanguage} title={th ? 'ปฏิทินสตรีคของฉัน' : 'My Streak Calendar'}
        backLabel={th ? 'ความคืบหน้าการเรียน' : 'LEARNING PROGRESS'} onBackPress={() => router.back()} />

      <View style={s.summaryCard}>
        <View style={s.summaryTile}><AppText language={uiLanguage} variant="caption" style={s.summaryLabel}>{th ? 'สตรีคปัจจุบัน' : 'Current Streak'}</AppText><AppText language={uiLanguage} variant="title" style={s.summaryNumber}>{calendar?.current_streak ?? '–'}{th ? ' วัน' : ' days'}</AppText></View>
        <View style={s.summaryTile}><AppText language={uiLanguage} variant="caption" style={s.summaryLabel}>{th ? 'สตรีคสูงสุด' : 'Best Streak'}</AppText><AppText language={uiLanguage} variant="title" style={s.summaryNumber}>{calendar?.best_streak ?? '–'}{th ? ' วัน' : ' days'}</AppText></View>
      </View>

      <View style={s.calendarCard}>
        <View style={s.monthHeader}>
          <Pressable accessibilityRole="button" accessibilityLabel={th ? 'เดือนก่อน' : 'Previous month'} onPress={() => { posthog.capture('streak_calendar_month_changed', { direction: 'previous' }); setMonthOffset((value) => value - 1); }} style={s.monthArrow}><MaterialIcons name="chevron-left" size={24} color={theme.colors.text} /></Pressable>
          <AppText language={uiLanguage} variant="title" style={s.monthTitle}>{monthLabel}</AppText>
          <Pressable accessibilityRole="button" accessibilityLabel={th ? 'เดือนถัดไป' : 'Next month'} accessibilityState={{ disabled: monthOffset >= 0 }} disabled={monthOffset >= 0} onPress={() => { posthog.capture('streak_calendar_month_changed', { direction: 'next' }); setMonthOffset((value) => Math.min(0, value + 1)); }} style={s.monthArrow}><MaterialIcons name="chevron-right" size={24} color={monthOffset >= 0 ? '#C7C7C7' : theme.colors.text} /></Pressable>
        </View>
        <View style={s.weekdayRow}>{(th ? DAYS_TH : DAYS_EN).map((day, index) => <AppText key={index} language={uiLanguage} variant="caption" style={s.weekday}>{day}</AppText>)}</View>
        <View style={s.grid}>{cells.map((day, index) => {
          if (day === null) return <View key={'blank-' + index} style={s.cell} />;
          const date = year + '-' + pad(monthNumber + 1) + '-' + pad(day);
          const checked = checkedDates.has(date);
          const future = date > today;
          return <View key={date} style={s.cell}>
            <View style={[s.dateCircle, checked ? s.checked : future ? s.future : s.missed]}>
              <AppText language="en" variant="caption" style={[s.dateText, future && s.futureText]}>{day}</AppText>
            </View>
          </View>;
        })}</View>
      </View>

      {error ? <AppText language={uiLanguage} variant="caption" style={s.error}>{th ? 'โหลดประวัติสตรีคไม่ได้' : 'Could not load your streak history.'}</AppText> : null}
      <View style={s.explanation}>
        <AppText language={uiLanguage} variant="title" style={s.explanationTitle}>{th ? 'วันเรียนที่นับสตรีคคืออะไร?' : 'What counts as a learning day?'}</AppText>
        <AppText language={uiLanguage} variant="body" style={s.explanationText}>{th ? 'เพียงแค่เปิดแอปไม่นับสตรีค คุณต้องทำชาเลนจ์รายวันให้เสร็จ หรือเริ่มบทเรียนโดยเข้าหน้าบทเรียน' : 'Opening the app alone does not count. Complete the Daily Challenge or enter a lesson to count that day.'}</AppText>
      </View>
    </ResponsivePageShell>
  </ScrollView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7FAFF' },
  scrollContent: { paddingBottom: FLOATING_TAB_BAR_PAGE_BOTTOM_PADDING },
  page: { paddingHorizontal: 20, paddingTop: 12, gap: 16 },
  summaryCard: { flexDirection: 'row', gap: 12, borderWidth: 1.5, borderColor: '#99C64F', borderRadius: 10, backgroundColor: '#EBFFCA', padding: 14 },
  summaryTile: { flex: 1, minHeight: 74, borderRadius: 6, backgroundColor: '#FFF', paddingHorizontal: 12, paddingTop: 10 },
  summaryLabel: { color: '#777', fontSize: 10, lineHeight: 15 },
  summaryNumber: { fontSize: 26, lineHeight: 35, fontWeight: '700' },
  calendarCard: { borderWidth: 1.3, borderColor: '#999', borderRadius: 10, backgroundColor: '#FFF', paddingHorizontal: 14, paddingTop: 12, paddingBottom: 20 },
  monthHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  monthArrow: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
  monthTitle: { fontSize: 19, lineHeight: 26, fontWeight: '700' },
  weekdayRow: { flexDirection: 'row', marginTop: 15, marginBottom: 10 },
  weekday: { width: '14.2857%', textAlign: 'center', fontSize: 12, color: '#666', fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 },
  cell: { width: '14.2857%', alignItems: 'center' },
  dateCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: '#B9E671' },
  missed: { backgroundColor: '#EEEEEE' },
  future: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#D5D5D5', backgroundColor: '#FFF' },
  dateText: { fontSize: 12, fontWeight: '700' },
  futureText: { color: '#D5D5D5' },
  error: { color: theme.colors.error, paddingHorizontal: 12 },
  explanation: { paddingHorizontal: 12, paddingTop: 5, gap: 13 },
  explanationTitle: { fontSize: 13, lineHeight: 19, fontWeight: '700' },
  explanationText: { fontSize: 12, lineHeight: 18, color: '#666' },
});
