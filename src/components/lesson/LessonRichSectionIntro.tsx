import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import React, { useState } from 'react';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Asset } from 'expo-asset';
import { Image } from 'expo-image';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  FadeInDown,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { ResponsivePageShell } from '@/src/components/ui/ResponsivePageShell';
import { theme } from '@/src/theme/theme';
import { UiLanguage } from '@/src/types/home';

export type LessonSectionIntroType =
  | 'prepare'
  | 'listen'
  | 'comprehension'
  | 'transcript'
  | 'apply'
  | 'understand'
  | 'extra_tip'
  | 'common_mistake'
  | 'culture_note'
  | 'phrases_verbs'
  | 'vocabulary'
  | 'practice'
  | 'speaking_practice';

type LessonRichSectionIntroProps = {
  sectionType: LessonSectionIntroType;
  language: UiLanguage;
  topInset: number;
  bottomInset: number;
  position: number;
  total: number;
  badgeLabel?: string;
  audioTray?: React.ReactNode;
  onContinue: () => void;
  onClose: () => void;
};

const scenes = {
  conversation: {
    artwork: require('@/assets/images/lesson-intros/section-intro-1-conversation.webp'),
    color: '#C5EFFC',
  },
  learn: {
    artwork: require('@/assets/images/lesson-intros/section-intro-2-learn.webp'),
    color: '#FDF8EB',
  },
  practice: {
    artwork: require('@/assets/images/lesson-intros/section-intro-3-practice.webp'),
    color: '#C5EFFC',
  },
} as const;

const introCopy = {
  prepare: {
    en: {
      title: 'Prepare',
      body: 'Learn the key words you’ll hear in the conversation. Tap each word to hear its pronunciation.',
    },
    th: {
      title: 'เตรียมตัว',
      body: 'เรียนรู้คำศัพท์สำคัญในบทสนทนา แตะที่คำเพื่อฟังเสียงอ่าน',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-prepare.webp'),
    scene: 'conversation',
  },
  listen: {
    en: {
      title: 'Listen',
      body: 'Listen to the full conversation and hear the language in context!',
    },
    th: {
      title: 'ฟัง',
      body: 'ฟังบทสนทนาทั้งหมดและเรียนรู้การใช้ภาษาในสถานการณ์จริง',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-listen.webp'),
    scene: 'conversation',
  },
  comprehension: {
    en: {
      title: 'Check',
      body: 'Check what you understood from the conversation!',
    },
    th: {
      title: 'เช็กความเข้าใจ',
      body: 'ตรวจสอบว่าคุณเข้าใจบทสนทนามากน้อยแค่ไหน',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-check.webp'),
    scene: 'conversation',
  },
  transcript: {
    en: {
      title: 'Transcript',
      body: 'Read along and explore the conversation line by line!',
    },
    th: {
      title: 'บทสนทนา',
      body: 'อ่านตามและสำรวจบทสนทนาทีละบรรทัด',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-transcript.webp'),
    scene: 'conversation',
  },
  apply: {
    en: {
      title: 'Apply',
      body: 'Put the conversation language to work in a situation of your own!',
    },
    th: {
      title: 'ลองใช้',
      body: 'ลองนำภาษาจากบทสนทนาไปใช้ในสถานการณ์ของคุณเอง',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-apply.webp'),
    scene: 'conversation',
  },
  understand: {
    en: {
      title: 'Understand',
      body: 'Dive deeper into the lesson focus with examples from the conversation!',
    },
    th: {
      title: 'เรียนรู้',
      body: 'เจาะลึกเนื้อหาหลักของบทเรียน พร้อมตัวอย่างจากบทสนทนา',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-understand.webp'),
    scene: 'learn',
  },
  extra_tip: {
    en: {
      title: 'Extra Tips',
      body: 'Pick up a few useful details that go beyond the lesson focus!',
    },
    th: {
      title: 'เคล็ดลับ',
      body: 'เรียนรู้รายละเอียดที่มีประโยชน์เพิ่มเติมจากหัวข้อหลักของบทเรียน',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-extra-tips.webp'),
    scene: 'learn',
  },
  common_mistake: {
    en: {
      title: 'Common Mistakes',
      body: 'Common mistakes that Thai people often make when learning this concept!',
    },
    th: {
      title: 'จุดที่มักผิด',
      body: 'ดูข้อผิดพลาดที่คนไทยมักเจอเมื่อเรียนหัวข้อนี้',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-common-mistakes.webp'),
    scene: 'learn',
  },
  culture_note: {
    en: {
      title: 'Culture Note',
      body: 'Learn interesting parts of American culture that are mentioned in the conversation!',
    },
    th: {
      title: 'เกร็ดวัฒนธรรม',
      body: 'เรียนรู้วัฒนธรรมอเมริกันที่กล่าวถึงในบทสนทนา',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-culture-note.webp'),
    scene: 'learn',
  },
  phrases_verbs: {
    en: {
      title: 'Phrases & Verbs',
      body: 'Explore useful phrases and phrasal verbs from the conversation!',
    },
    th: {
      title: 'วลีและกริยา',
      body: 'เรียนรู้วลีและ phrasal verbs ที่ใช้ในบทสนทนา',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-phrases-verbs.webp'),
    scene: 'learn',
  },
  practice: {
    en: {
      title: 'Grammar',
      body: 'Put what you learned about the lesson focus into practice!',
    },
    th: {
      title: 'ไวยากรณ์',
      body: 'นำสิ่งที่คุณได้เรียนรู้มาฝึกใช้จริง',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-apply.webp'),
    scene: 'practice',
  },
  vocabulary: {
    en: { title: 'Vocabulary', body: 'Practice important vocabulary words you heard in the conversation!' },
    th: { title: 'คำศัพท์', body: 'ฝึกใช้คำศัพท์สำคัญที่ได้ยินในบทสนทนา' },
    artwork: require('@/assets/images/lesson-intros/section-intro-vocabulary.webp'),
    scene: 'practice',
  },
  speaking_practice: {
    en: {
      title: 'Speaking',
      body: 'Practice your pronunciation and speaking skills with AI feedback!',
    },
    th: {
      title: 'ฝึกพูด',
      body: 'ฝึกออกเสียงและฝึกพูด พร้อมรับคำแนะนำจาก AI',
    },
    artwork: require('@/assets/images/lesson-intros/section-intro-speaking.webp'),
    scene: 'practice',
  },
} as const;

export function LessonRichSectionIntro({
  sectionType,
  language,
  topInset,
  bottomInset,
  position,
  total,
  badgeLabel,
  audioTray,
  onContinue,
  onClose,
}: LessonRichSectionIntroProps) {
  const { width, height } = useWindowDimensions();
  const config = introCopy[sectionType];
  const copy = config[language];
  const scene = scenes[config.scene];
  const background = Asset.fromModule(scene.artwork);
  const sceneIsTallerThanArtwork = background.width && background.height
    && (height - topInset) * background.width > width * background.height;
  const [contentHeight, setContentHeight] = useState(0);
  const characterHeight = Math.min(width * 0.64, (contentHeight || width * 1.5) * 0.42, 280);
  const [isLeaving, setIsLeaving] = useState(false);
  const opacity = useSharedValue(1);
  const screenAnimation = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  const handleContinue = () => {
    if (isLeaving) return;
    setIsLeaving(true);
    opacity.set(withTiming(0, { duration: 180, reduceMotion: ReduceMotion.System }, (finished) => {
      if (finished) runOnJS(onContinue)();
    }));
  };

  return (
    <Animated.View style={[styles.screen, screenAnimation]}>
      <View style={[styles.scene, { marginTop: topInset, backgroundColor: scene.color }]}>
        <Image
          accessible={false}
          source={scene.artwork}
          contentFit={sceneIsTallerThanArtwork ? 'fill' : 'contain'}
          contentPosition="top center"
          style={StyleSheet.absoluteFill}
        />
        <ResponsivePageShell style={styles.topBar}>
          <View style={[styles.raisedSurface, styles.progressBadge]}>
            <AppText language="en" style={styles.progressBadgeText}>
              {badgeLabel ?? `${position} / ${total}`}
            </AppText>
          </View>
          <Pressable
            motionDisabled
            accessibilityRole="button"
            accessibilityLabel={language === 'th' ? 'กลับไปหน้าภาพรวมบทเรียน' : 'Back to lesson overview'}
            disabled={isLeaving}
            hitSlop={12}
            onPress={onClose}
            style={styles.closeButton}>
            <MaterialIcons name="close" size={25} color={theme.colors.text} />
          </Pressable>
        </ResponsivePageShell>

        <ScrollView
          style={styles.contentArea}
          onLayout={({ nativeEvent }) => setContentHeight(nativeEvent.layout.height)}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)} style={styles.group}>
            <Image accessible={false} source={config.artwork} contentFit="contain" contentPosition="bottom center"
              style={{ width: '100%', height: characterHeight }} />
            <View style={[styles.raisedSurface, styles.card]}>
              <AppText language={language} style={styles.title}>{copy.title}</AppText>
              <AppText language={language} style={styles.body}>{copy.body}</AppText>
            </View>
          </Animated.View>
        </ScrollView>

        <View style={styles.footer}>
          <ResponsivePageShell
            style={[
              styles.continueButtonWrap,
              { paddingBottom: audioTray ? theme.spacing.lg : Math.max(bottomInset, 10) + 16 },
            ]}>
            <Button
              language={language}
              title={language === 'th' ? 'ไปกันเลย!' : 'LET’S GO!'}
              disabled={isLeaving}
              onPress={handleContinue}
              style={styles.continueButton}
              textStyle={styles.continueButtonText}
            />
          </ResponsivePageShell>
          {audioTray}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    zIndex: 100,
    backgroundColor: theme.colors.surface,
  },
  scene: { flex: 1 },
  topBar: {
    paddingTop: 8,
    paddingLeft: 28,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  raisedSurface: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
  },
  progressBadge: {
    minWidth: 72,
    paddingHorizontal: 12,
    paddingVertical: 4,
    alignItems: 'center',
    borderRadius: 20,
    boxShadow: '3px 3px 0px #FFCA40, 3px 3px 0px 1.5px #1E1E1E',
  },
  progressBadgeText: { fontSize: 14, lineHeight: 20, fontWeight: '700' },
  contentArea: { flex: 1 },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
  group: { width: '85%', maxWidth: 400, alignItems: 'center' },
  card: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 28,
    borderRadius: 18,
    boxShadow: '5px 6px 0px #FFCA40, 5px 6px 0px 1.5px #1E1E1E',
  },
  title: { fontSize: 40, lineHeight: 48, fontWeight: '700', textAlign: 'center' },
  body: { marginTop: 14, fontSize: 14, lineHeight: 21, fontWeight: '500', textAlign: 'center' },
  footer: {
    paddingTop: 3,
  },
  continueButtonWrap: {
    paddingHorizontal: 10,
  },
  continueButton: {
    minHeight: 44,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    borderRadius: 24,
    backgroundColor: '#2563EB',
    paddingHorizontal: 10,
    paddingVertical: 5,
    boxShadow: 'none',
  },
  continueButtonText: {
    color: theme.colors.surface,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: theme.typography.weights.semibold,
  },
});
