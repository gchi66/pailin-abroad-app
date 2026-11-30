import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Alert, Image, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import pailinThumbsUp from '@/assets/images/pailin-blue-circle-thumbs-up.webp';
import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { ResponsivePageShell } from '@/src/components/ui/ResponsivePageShell';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { theme } from '@/src/theme/theme';

export function DailyChallengeOpeningPreviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { uiLanguage } = useUiLanguage();
  const isThai = uiLanguage === 'th';

  return (
    <View style={styles.screen}>
      <ScrollView
        bounces={false}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 28 },
        ]}
        showsVerticalScrollIndicator={false}>
        <ResponsivePageShell style={styles.pageShell}>
          <View style={styles.header}>
            <AppText language="en" variant="caption" style={styles.headerLabel}>
              DAILY CHALLENGE
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isThai ? 'ปิด Daily Challenge' : 'Close Daily Challenge'}
              hitSlop={12}
              onPress={() => router.replace('/(tabs)/account/profile')}
              style={styles.closeButton}>
              <MaterialIcons name="close" size={25} color={theme.colors.text} />
            </Pressable>
          </View>

          <View style={styles.heroWrap}>
            <Card insetBorder padding="lg" style={styles.heroCard}>
              <Image source={pailinThumbsUp} style={styles.pailinImage} resizeMode="contain" />
              <AppText language={uiLanguage} variant="title" style={styles.title}>
                {isThai ? 'พร้อมสำหรับ Daily Challenge วันนี้ไหม?' : "Ready for today's Daily Challenge?"}
              </AppText>
              <AppText language={uiLanguage} variant="body" style={styles.description}>
                {isThai
                  ? 'ตอบคำถามสั้น ๆ 5 ข้อที่เหมาะกับระดับของคุณ เพื่อฝึกภาษาอังกฤษและรักษาสตรีค'
                  : 'Answer five quick questions chosen for your level. Practice your English and keep your streak going.'}
              </AppText>

              <View style={styles.steps} accessibilityLabel={isThai ? 'คำถาม 5 ข้อ' : 'Five questions'}>
                {[1, 2, 3, 4, 5].map((number) => (
                  <View key={number} style={styles.stepCircle}>
                    <AppText language="en" variant="caption" style={styles.stepNumber}>
                      {number}
                    </AppText>
                  </View>
                ))}
              </View>

              <View style={styles.deadlineRow}>
                <MaterialIcons name="schedule" size={21} color={theme.colors.text} />
                <AppText language={uiLanguage} variant="caption" style={styles.deadlineText}>
                  {isThai
                    ? 'ทำให้เสร็จก่อน 22:00 น. เพื่อรักษาสตรีควันนี้'
                    : 'Finish by 10 PM to keep today’s streak.'}
                </AppText>
              </View>

              <Button
                title={isThai ? 'เริ่ม Daily Challenge' : 'Start Daily Challenge'}
                language={uiLanguage}
                onPress={() => Alert.alert(
                  isThai ? 'ตัวอย่าง Daily Challenge' : 'Daily Challenge preview',
                  isThai ? 'หน้าคำถามจะเพิ่มเข้ามาในขั้นตอนถัดไป' : 'The question screen will be added next.'
                )}
                style={styles.startButton}
              />
            </Card>

            <AppText language={uiLanguage} variant="muted" style={styles.afterCopy}>
              {isThai
                ? 'ทำเสร็จแล้ว ไปเรียนบทต่อไปกันนะ'
                : 'When you finish, keep learning with your next lesson.'}
            </AppText>
          </View>
        </ResponsivePageShell>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { flexGrow: 1 },
  pageShell: { flex: 1, paddingHorizontal: theme.spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLabel: { fontSize: 14, fontWeight: '700', letterSpacing: 1.1 },
  closeButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    borderRadius: 21,
    backgroundColor: theme.colors.surface,
  },
  heroWrap: { flex: 1, justifyContent: 'center', paddingVertical: theme.spacing.lg },
  heroCard: {
    alignItems: 'center',
    gap: theme.spacing.md,
    borderWidth: 2,
    borderRadius: theme.radii.lg,
    paddingVertical: theme.spacing.xl,
  },
  pailinImage: { width: 170, height: 170 },
  title: { fontSize: 27, lineHeight: 36, textAlign: 'center', fontWeight: '700' },
  description: { fontSize: 15, lineHeight: 24, textAlign: 'center', maxWidth: 350 },
  steps: { flexDirection: 'row', gap: 10, marginVertical: theme.spacing.sm },
  stepCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.accentMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumber: { fontSize: 16, fontWeight: '700' },
  deadlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.warningSurface,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 12,
    alignSelf: 'stretch',
  },
  deadlineText: { flex: 1, fontSize: 13, lineHeight: 19 },
  startButton: { alignSelf: 'stretch', marginTop: theme.spacing.sm },
  afterCopy: { marginTop: theme.spacing.lg, textAlign: 'center' },
});
