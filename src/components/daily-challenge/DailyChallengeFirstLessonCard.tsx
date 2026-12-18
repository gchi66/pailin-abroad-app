import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/src/components/ui/AppText';
import { placementColors } from '@/src/theme/placement';
import type { LessonListItem } from '@/src/types/lesson';

export function firstLessonCopy(lesson: LessonListItem, language: 'en' | 'th') {
  const th = language === 'th';
  return {
    title: `${th ? 'บทเรียน' : 'Lesson'} ${lesson.level}.${lesson.lesson_order}`,
    body: (th ? lesson.backstory_th : lesson.backstory)?.trim()
      || (th ? lesson.subtitle_th : lesson.subtitle)?.trim()
      || (th ? lesson.title_th : lesson.title)?.trim()
      || (th ? 'เริ่มเรียนในระดับที่เหมาะกับคุณ' : 'Start learning at your level.'),
  };
}

export function DailyChallengeFirstLessonCard({ lesson, language }: { lesson: LessonListItem; language: 'en' | 'th' }) {
  const copy = firstLessonCopy(lesson, language);
  return <View style={s.card}>
    <AppText language={language} style={s.eyebrow}>{language === 'th' ? 'ต่อไป' : 'UP NEXT'}</AppText>
    <AppText language={language} style={s.title}>{copy.title}</AppText>
    <AppText language={language} style={s.body}>{copy.body}</AppText>
  </View>;
}

const s = StyleSheet.create({
  card: { width: '100%', minHeight: 148, marginTop: 22, backgroundColor: '#E8FAFF', borderWidth: 1, borderColor: '#626262', borderRadius: 10, padding: 18 },
  eyebrow: { color: placementColors.blue, fontSize: 11, lineHeight: 16, fontWeight: '700', letterSpacing: 0.6 },
  title: { marginTop: 8, fontSize: 22, lineHeight: 29, fontWeight: '700' },
  body: { marginTop: 10, fontSize: 13, lineHeight: 20 },
});
