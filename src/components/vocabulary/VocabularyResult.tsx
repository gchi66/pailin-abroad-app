import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/src/components/ui/AppText';
import { BackAction } from '@/src/components/ui/BackAction';
import { Button } from '@/src/components/ui/Button';
import { LanguageToggle } from '@/src/components/ui/LanguageToggle';
import { MotionPressable } from '@/src/components/ui/MotionPressable';
import { ResponsivePageShell } from '@/src/components/ui/ResponsivePageShell';
import { audioBlue, useCopy } from '@/src/components/vocabulary/controls';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { theme } from '@/src/theme/theme';

const pailinThumbsUp = require('@/assets/images/speaking-coach/speaking-practice-good-job.webp');

export function VocabularyResult({ score, total, onNextSet, onRedoSet, onExit }: {
  score: number; total: number; onNextSet: () => void; onRedoSet: () => void; onExit: () => void;
}) {
  const t = useCopy();
  const { uiLanguage } = useUiLanguage();
  const insets = useSafeAreaInsets();
  const headline = total > 0 && score === total ? t('Amazing!', 'เยี่ยมมาก!')
    : total > 0 && score / total >= 0.6 ? t('Good job!', 'ทำได้ดี!') : t('Nice effort!', 'พยายามได้ดีมาก!');
  const scoreLabel = t(`${score} / ${total} correct`, `ตอบถูก ${score} / ${total} ข้อ`);

  // The vocabulary tab scene already applies the top safe-area inset.
  return <View style={styles.screen}>
    <ResponsivePageShell style={[styles.shell, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View style={styles.header}>
        <BackAction language={uiLanguage} label={t('Word list', 'รายการคำศัพท์')} onPress={onExit} />
        <View style={styles.headerActions}>
          <LanguageToggle />
          <MotionPressable accessibilityRole="button" accessibilityLabel={t('Back to word list', 'กลับไปยังรายการคำศัพท์')}
            onPress={onExit} hitSlop={8} style={styles.close}>
            <MaterialIcons name="close" size={26} color={theme.colors.text} />
          </MotionPressable>
        </View>
      </View>
      <View accessibilityRole="progressbar" accessibilityLabel={t('Set complete', 'ทำครบชุดแล้ว')}
        accessibilityValue={{ min: 0, max: total, now: total }} style={styles.track}>
        <View style={styles.progress} />
      </View>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <AppText language={uiLanguage} style={styles.headline}>{headline}</AppText>
          <Image source={pailinThumbsUp} style={styles.pailin} contentFit="contain" contentPosition="bottom"
            transition={0} accessible={false} />
          <View style={styles.scoreWrap} accessible accessibilityLabel={scoreLabel}>
            <View pointerEvents="none" style={styles.scoreShadow} />
            <View style={styles.scoreBadge}>
              <AppText language={uiLanguage} accessible={false} style={styles.score}>{scoreLabel}</AppText>
            </View>
          </View>
        </View>
      </ScrollView>
      <View style={styles.actions}>
        <Button title={t('Next set', 'ชุดถัดไป')} language={uiLanguage} onPress={onNextSet}
          style={[styles.button, styles.primaryButton]} textStyle={styles.buttonText} />
        <Button title={t('Redo set', 'ทำชุดนี้อีกครั้ง')} language={uiLanguage} onPress={onRedoSet} variant="outline"
          style={styles.button} textStyle={styles.buttonText} />
      </View>
    </ResponsivePageShell>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  shell: { flex: 1, paddingHorizontal: 18, paddingTop: 4 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  close: { width: 32, height: 40, justifyContent: 'center', alignItems: 'center' },
  track: { height: 10, marginTop: 6, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, overflow: 'hidden' },
  progress: { flex: 1, width: '100%', backgroundColor: audioBlue },
  body: { flex: 1 },
  bodyContent: { flexGrow: 1, justifyContent: 'center', paddingVertical: 24 },
  hero: { alignItems: 'center', paddingTop: 24, paddingBottom: 8 },
  headline: { fontSize: 30, lineHeight: 40, fontWeight: '700', textAlign: 'center', marginBottom: 36 },
  pailin: { width: 166, height: 182 },
  scoreWrap: { position: 'relative', width: '82%', maxWidth: 340, marginTop: -2, marginBottom: 8 },
  scoreShadow: { ...StyleSheet.absoluteFill, backgroundColor: '#B6EEFF', borderWidth: 1.5,
    borderColor: theme.colors.border, borderRadius: 999, transform: [{ translateX: 6 }, { translateY: 7 }] },
  scoreBadge: { minHeight: 60, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1.5,
    borderColor: theme.colors.border, borderRadius: 999, backgroundColor: theme.colors.surface, justifyContent: 'center' },
  score: { textAlign: 'center', fontSize: 30, lineHeight: 42, fontWeight: '700' },
  actions: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: 12, paddingTop: 16 },
  button: { width: '100%', borderWidth: 1.5, boxShadow: 'none' },
  primaryButton: { backgroundColor: audioBlue },
  buttonText: { textTransform: 'uppercase' },
});
