import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useAudioPlayer } from 'expo-audio';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import lessonCompleteSound from '@/assets/audio/lesson-complete-sound-effect.mp3';
import type { LessonListItem } from '@/src/types/lesson';
import { AppText } from '@/src/components/ui/AppText';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { getLessonsIndex, prefetchResolvedLesson } from '@/src/api/lessons';
import { upsertLessonCompletion } from '@/src/api/user';
import { markGuestLessonCompleted } from '@/src/lib/guest-lesson-completion';
import { freeLibraryIds } from '@/src/lib/library-pathway';
import { bumpLessonLibraryProgressRefreshToken } from '@/src/lib/lesson-library-selection';
import { activatePlaybackAudioSession } from '@/src/lib/audio-session';

const LESSON_STAGE_ORDER = ['Beginner', 'Intermediate', 'Advanced', 'Expert'] as const;

const getCopy = (thai: boolean, lessonNumber: string, topic: string | null) => {
  const checkpointMatch = lessonNumber.match(/^(\d+)\.chp$/i);
  const completionName = checkpointMatch
    ? thai
      ? `เช็คพอยต์เลเวล ${checkpointMatch[1]}`
      : `the Level ${checkpointMatch[1]} Checkpoint`
    : thai
      ? `บทเรียน ${lessonNumber}`
      : `Lesson ${lessonNumber}`;

  return thai
    ? {
        title: 'เรียนจบบทเรียนแล้ว!',
        badge: `${completionName} เรียนจบแล้ว`,
        subtitle: topic ? `เก่งมาก! คุณได้เรียนรู้เรื่อง${topic}แล้ว` : 'เก่งมาก! พัฒนาภาษาอังกฤษของคุณต่อไปนะ',
        discussion: 'ร่วมพูดคุย',
        discussionBody: 'ตอบคำถามประจำบทเรียนหรือถามคำถามของคุณ',
        viewDiscussion: 'ดูการพูดคุย →',
        nextLesson: 'ไปบทเรียนถัดไป',
        close: 'ปิดตัวอย่าง',
        previewTitle: 'ตัวอย่างหน้าเรียนจบ',
        previewBody: 'ปุ่มนี้จะแสดงการทำงานเมื่อเชื่อมกับบทเรียนจริง',
      }
    : {
        title: 'You finished your lesson!',
        badge: `${checkpointMatch ? `LEVEL ${checkpointMatch[1]} CHECKPOINT` : `LESSON ${lessonNumber}`} COMPLETE`,
        subtitle: topic ? `You did great learning about ${topic.replace(/[.!?]+$/, '')}.` : 'Great work building your English skills!',
        discussion: 'JOIN THE DISCUSSION',
        discussionBody: 'Answer this lesson’s discussion question or ask a question you have!',
        viewDiscussion: 'VIEW DISCUSSION →',
        nextLesson: 'GO TO NEXT LESSON',
        close: 'Close preview',
        previewTitle: 'Lesson complete preview',
        previewBody: 'This action will be available when the page is connected to a real lesson.',
      };
};

export function LessonCompletePreviewScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    lesson?: string;
    lessonId?: string;
    libraryRoute?: string;
    language?: string;
  }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { hasAccount, hasMembership, isGuestMode } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  const lessonNumber = typeof params.lesson === 'string' && params.lesson.trim() ? params.lesson : '5.2';
  const lessonId = typeof params.lessonId === 'string' && params.lessonId.trim() ? params.lessonId : null;
  const libraryRoute = typeof params.libraryRoute === 'string' ? params.libraryRoute : null;
  const lessonLanguage = params.language === 'en' || params.language === 'th' ? params.language : uiLanguage;
  const [completedLesson, setCompletedLesson] = useState<LessonListItem | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const completionSavePromiseRef = useRef<Promise<void> | null>(null);
  const completionSoundPlayer = useAudioPlayer(lessonCompleteSound, {
    downloadFirst: true,
    keepAudioSessionActive: true,
  });
  const topic = lessonLanguage === 'th'
    ? completedLesson?.focus_short_th || completedLesson?.focus_th || completedLesson?.focus_short || completedLesson?.focus
    : completedLesson?.focus_short || completedLesson?.focus;
  const copy = getCopy(lessonLanguage === 'th', lessonNumber, topic || (!lessonId ? (lessonLanguage === 'th' ? 'คำสรรพนามกรรม' : 'object pronouns') : null));

  useFocusEffect(useCallback(() => {
    let active = true;
    void getLessonsIndex().then((lessons) => {
      const lesson = lessonId ? lessons.find((item) => item.id === lessonId)
        : lessons.find((item) => item.lesson_external_id === lessonNumber || `${item.level}.${item.lesson_order}` === lessonNumber);
      if (active) setCompletedLesson(lesson ?? null);
    }).catch((error) => console.warn('[lesson-complete] Could not load lesson topic', error));
    return () => { active = false; };
  }, [lessonId, lessonNumber]));

  const ensureLessonCompleted = useCallback(() => {
    if (!lessonId) return Promise.resolve();
    if (completionSavePromiseRef.current) return completionSavePromiseRef.current;

    completionSavePromiseRef.current = (async () => {
      if (isGuestMode && !hasAccount) {
        await markGuestLessonCompleted(lessonId);
      } else {
        await upsertLessonCompletion({ lessonId, completed: true });
      }
      bumpLessonLibraryProgressRefreshToken();
    })().catch((error) => {
      completionSavePromiseRef.current = null;
      throw error;
    });

    return completionSavePromiseRef.current;
  }, [hasAccount, isGuestMode, lessonId]);

  useFocusEffect(
    useCallback(() => {
      void ensureLessonCompleted().catch((error) => {
        console.warn(
          '[lesson-complete] Could not ensure lesson completion',
          error instanceof Error ? error.message : 'Unknown error'
        );
      });
    }, [ensureLessonCompleted])
  );

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const playCompletionSound = async () => {
        try {
          await activatePlaybackAudioSession();
          const loadStartedAt = Date.now();
          while (isActive && !completionSoundPlayer.isLoaded && Date.now() - loadStartedAt < 1500) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          if (!isActive || !completionSoundPlayer.isLoaded) {
            return;
          }
          completionSoundPlayer.volume = 1;
          await completionSoundPlayer.seekTo(0);
          if (isActive) {
            completionSoundPlayer.play();
          }
        } catch (error) {
          console.warn('[lesson-complete] Could not play completion sound', error);
        }
      };

      void playCompletionSound();

      return () => {
        isActive = false;
        // useAudioPlayer owns the native player's teardown. Calling pause here
        // can race that teardown during a route replacement on iOS.
      };
    }, [completionSoundPlayer])
  );

  const showPreviewNotice = () => Alert.alert(copy.previewTitle, copy.previewBody);
  const closeCompletion = async () => {
    try {
      await ensureLessonCompleted();
    } catch {
      // The lesson flow normally saves before opening this screen. Let the
      // overview refresh its persisted state even if this retry fails.
    }
    if (!lessonId) {
      router.back();
      return;
    }
    router.dismissTo({
      pathname: '/lessons/[id]',
      params: {
        id: lessonId,
        overview: '1',
        ...(libraryRoute ? { libraryRoute } : {}),
      },
    });
  };
  const openDiscussion = () => {
    if (!lessonId) {
      showPreviewNotice();
      return;
    }
    router.push({
      pathname: '/lesson-discussion/[id]',
      params: { id: lessonId, language: lessonLanguage },
    });
  };
  const openNextLesson = async () => {
    if (!lessonId) {
      showPreviewNotice();
      return;
    }

    setIsNavigating(true);
    try {
      await ensureLessonCompleted();

      const lessons = [...await getLessonsIndex()].sort((left, right) => {
        const leftStage = LESSON_STAGE_ORDER.indexOf((left.stage ?? '') as (typeof LESSON_STAGE_ORDER)[number]);
        const rightStage = LESSON_STAGE_ORDER.indexOf((right.stage ?? '') as (typeof LESSON_STAGE_ORDER)[number]);
        const stageDelta = (leftStage < 0 ? Number.MAX_SAFE_INTEGER : leftStage) -
          (rightStage < 0 ? Number.MAX_SAFE_INTEGER : rightStage);
        if (stageDelta !== 0) return stageDelta;
        const levelDelta = (left.level ?? Number.MAX_SAFE_INTEGER) - (right.level ?? Number.MAX_SAFE_INTEGER);
        if (levelDelta !== 0) return levelDelta;
        return (left.lesson_order ?? Number.MAX_SAFE_INTEGER) - (right.lesson_order ?? Number.MAX_SAFE_INTEGER);
      });
      const freeLessonIds = hasMembership ? null : freeLibraryIds(lessons);
      const availableLessons = freeLessonIds
        ? lessons.filter((lesson) => freeLessonIds.has(lesson.id))
        : lessons;
      const currentIndex = availableLessons.findIndex((lesson) => lesson.id === lessonId);
      const nextLesson = currentIndex >= 0 ? availableLessons[currentIndex + 1] : null;
      if (!nextLesson?.id) {
        Alert.alert(copy.title, lessonLanguage === 'th' ? 'ไม่มีบทเรียนถัดไป' : 'There is no next lesson yet.');
        return;
      }
      prefetchResolvedLesson(nextLesson.id, lessonLanguage);
      router.push({
        pathname: '/lesson-preview/[id]',
        params: { id: nextLesson.id, ...(libraryRoute ? { libraryRoute } : {}) },
      });
    } catch {
      Alert.alert(copy.title, lessonLanguage === 'th' ? 'ไม่สามารถเปิดบทเรียนถัดไปได้' : 'Could not open the next lesson.');
    } finally {
      setIsNavigating(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <ScrollView bounces={false} contentContainerStyle={styles.canvas} showsVerticalScrollIndicator={false}>
        <View accessibilityRole="image" accessibilityLabel={lessonLanguage === 'th' ? 'ภาพฉลองการเรียนจบ' : 'Lesson completion illustration'} style={[styles.banner, { height: Math.min(width * 0.88, 420) }]} />
        <Pressable motionDisabled accessibilityRole="button" accessibilityLabel={copy.close} hitSlop={8} onPress={() => void closeCompletion()} style={styles.closeButton}>
          <MaterialIcons name="close" size={25} color="#232629" />
        </Pressable>
        <View style={styles.panel}>
          <View style={[styles.content, { paddingBottom: Math.max(insets.bottom + 20, 36) }]}>
            <View style={styles.badge}>
              <MaterialIcons name="star" size={16} color="#FFCF44" />
              <AppText language={lessonLanguage} style={styles.badgeText}>{copy.badge}</AppText>
            </View>
            <AppText language={lessonLanguage} style={styles.title}>{copy.title}</AppText>
            <AppText language={lessonLanguage} style={styles.subtitle}>{copy.subtitle}</AppText>

            <Pressable accessibilityRole="button" accessibilityLabel={copy.viewDiscussion} onPress={openDiscussion} style={styles.discussionSection}>
              <View style={styles.discussionHeading}>
                <AppText language={lessonLanguage} style={styles.discussionTitle}>{copy.discussion}</AppText>
                <MaterialIcons name="question-answer" size={18} color="#232629" />
              </View>
              <AppText language={lessonLanguage} style={styles.discussionBody}>{copy.discussionBody}</AppText>
              <AppText language={lessonLanguage} style={styles.discussionLink}>{copy.viewDiscussion}</AppText>
            </Pressable>

            <View style={styles.footer}>
              <Pressable accessibilityRole="button" disabled={isNavigating} onPress={() => void openNextLesson()} style={[styles.nextButton, isNavigating ? styles.disabled : null]}>
                <AppText language={lessonLanguage} style={styles.nextButtonText}>{copy.nextLesson}</AppText>
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  canvas: { flexGrow: 1, backgroundColor: '#B79BE5' },
  banner: { width: '100%', flexShrink: 0, backgroundColor: '#B79BE5' },
  closeButton: { position: 'absolute', top: 12, right: 16, zIndex: 2, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  // Overlap the banner by the full corner radius so artwork remains visible behind both curves.
  panel: { flexGrow: 1, marginTop: -24, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#FFFFFF', paddingTop: 36 },
  content: { flexGrow: 1, width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 22 },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#E3FFB3', borderRadius: 24, paddingHorizontal: 18, paddingVertical: 8 },
  badgeText: { fontSize: 12, lineHeight: 17, letterSpacing: 1, fontWeight: '700', color: '#24272A', flexShrink: 1 },
  title: { marginTop: 20, fontSize: 27, lineHeight: 35, fontWeight: '700', color: '#24272A' },
  subtitle: { marginTop: 8, fontSize: 14, lineHeight: 22, color: '#24272A' },
  discussionSection: { width: '100%', marginTop: 32, padding: 16, backgroundColor: '#E8FAFF', borderWidth: 1, borderColor: '#24272A', borderRadius: 10 },
  discussionHeading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  discussionTitle: { fontSize: 16, lineHeight: 23, fontWeight: '700', letterSpacing: 1, color: '#24272A' },
  discussionBody: { fontSize: 16, lineHeight: 25, color: '#24272A', marginTop: 16 },
  discussionLink: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: '#2860E8', textAlign: 'right', marginTop: 16 },
  footer: { width: '100%', marginTop: 'auto', paddingTop: 56 },
  nextButton: { width: '100%', minHeight: 46, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 28, backgroundColor: '#2860E8', borderWidth: 1.5, borderColor: '#20252A', alignItems: 'center', justifyContent: 'center' },
  nextButtonText: { color: '#FFFFFF', fontSize: 12, lineHeight: 18, fontWeight: '700', textAlign: 'center', includeFontPadding: false, textAlignVertical: 'center' },
  disabled: { opacity: 0.55 },
});
