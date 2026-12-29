import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DailyChallengeCompletionLayout } from '@/src/components/daily-challenge/DailyChallengeCompletionLayout';
import { AppText } from '@/src/components/ui/AppText';
import { blue, useCopy } from '@/src/components/vocabulary/controls';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { theme } from '@/src/theme/theme';

export function VocabularyResult({ score, total, onRestart, onExit }: {
  score: number; total: number; onRestart: () => void; onExit: () => void;
}) {
  const t = useCopy();
  const { uiLanguage } = useUiLanguage();
  const perfect = score === total;
  const progress = !perfect && score / total >= 0.6;
  const body = perfect
    ? t('You got every answer right. Great work!', 'คุณตอบถูกทุกข้อ เยี่ยมมาก!')
    : progress
      ? t("You're getting to know these words. Keep practicing!", 'คุณเริ่มจำคำศัพท์เหล่านี้ได้แล้ว ฝึกต่อไปนะ!')
      : t('Every try helps. Review the words and try again!', 'ฝึกแต่ละครั้งช่วยให้จำได้ดีขึ้น ทบทวนคำศัพท์แล้วลองอีกครั้งนะ!');

  return <DailyChallengeCompletionLayout score={score} total={total} language={uiLanguage} onClose={onExit}
    closeLabel={t('Back to words', 'กลับไปหน้าคำศัพท์')}
    bannerLabel={t('Vocabulary practice result illustration', 'ภาพประกอบผลการฝึกคำศัพท์')}>
    <AppText language={uiLanguage} style={styles.body}>{body}</AppText>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" onPress={onRestart}
        style={({ pressed }) => [styles.button, styles.primaryButton, pressed && styles.pressed]}>
        <AppText language={uiLanguage} variant="caption" style={[styles.buttonText, styles.primaryText]}>{t('Practice again', 'ฝึกอีกครั้ง')}</AppText>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onExit}
        style={({ pressed }) => [styles.button, styles.exitButton, pressed && styles.pressed]}>
        <AppText language={uiLanguage} variant="caption" style={styles.buttonText}>{t('Back to words', 'กลับไปหน้าคำศัพท์')}</AppText>
      </Pressable>
    </View>
  </DailyChallengeCompletionLayout>;
}

const styles = StyleSheet.create({
  body: { maxWidth: 330, textAlign: 'center', fontSize: 14, lineHeight: 21, marginBottom: 20 },
  actions: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: theme.spacing.md, marginTop: 'auto', paddingTop: 32, paddingHorizontal: 4 },
  button: { minHeight: 46, width: '100%', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5,
    borderColor: theme.colors.border, borderRadius: 24, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm,
    boxShadow: `3px 4px 0px ${theme.colors.shadow}` },
  exitButton: { backgroundColor: theme.colors.surface },
  primaryButton: { backgroundColor: blue },
  primaryText: { color: '#FFFFFF' },
  buttonText: { color: theme.colors.text, textAlign: 'center', fontSize: 14, lineHeight: 18, fontWeight: '600', textTransform: 'uppercase' },
  pressed: { opacity: 0.9 },
});
