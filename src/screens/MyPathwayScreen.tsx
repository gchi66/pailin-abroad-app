import React, { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { useRouter } from 'expo-router';

import lockWhiteImage from '@/assets/images/lock-white.png';
import pathwayExerciseBankImage from '@/assets/images/my-pathway-exercise-bank.png';
import pathwayNextLessonImage from '@/assets/images/my-pathway-next-lesson.png';
import pathwayProgressImage from '@/assets/images/my-pathway-progress.png';
import pailinBlueCircle from '@/assets/images/characters/pailin_blue_circle.webp';
import pailinThumbsUpHead from '@/assets/images/characters/pailin_thumbs_up_head.webp';
import { getLessonIconSource } from '@/src/assets/lesson-icons';
import { resourceCardImages } from '@/src/assets/resource-images';
import { prefetchResolvedLesson } from '@/src/api/lessons';
import { prefetchPricing } from '@/src/api/pricing';
import { AppText } from '@/src/components/ui/AppText';
import { AndroidNeoShadowLayer } from '@/src/components/ui/AndroidNeoShadowLayer';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { LanguageToggle } from '@/src/components/ui/LanguageToggle';
import { Stack } from '@/src/components/ui/Stack';
import { ResponsivePageShell } from '@/src/components/ui/ResponsivePageShell';
import { FLOATING_TAB_BAR_PAGE_BOTTOM_PADDING } from '@/src/components/navigation/layout';
import { UnlockArtwork } from '@/src/components/lesson/UnlockArtwork';
import { ResourceUnlockCard } from '@/src/components/resources/ResourceUnlockCard';
import { PaidPathwaySections } from '@/src/components/pathway/PaidPathwaySections';
import { useAppSession } from '@/src/context/app-session-context';
import { useDebutPromoCampaign } from '@/src/context/debut-promo-campaign-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { getMembershipPromotionCopy, MEMBERSHIP_PROMOTION } from '@/src/config/membership-promotion';
import { PathwayLessonRow, usePathwayData } from '@/src/hooks/use-pathway-data';
import { resolveAvatarSource } from '@/src/lib/avatar';
import { setLessonLibrarySelection } from '@/src/lib/lesson-library-selection';
import { getFreePathwaySummary } from '@/src/lib/free-pathway';
import { theme } from '@/src/theme/theme';
import { LessonListItem } from '@/src/types/lesson';

type UiLanguage = 'en' | 'th';

type LessonCopyProps = { title: string; focus: string; language: UiLanguage };

function MeasuredLessonCopy({ title, focus, language, width }: LessonCopyProps & { width: number }) {
  const [fontSize, setFontSize] = useState(24);
  const [fits, setFits] = useState(false);
  const focusFontSize = Math.min(13, Math.max(1, fontSize - 2), fontSize * 0.85);
  const titleStyle = {
    width,
    fontSize,
    lineHeight: Math.ceil(fontSize * 29 / 24),
    fontFamily: theme.typography.fontFaces[language].bold,
  };

  return (
    <View style={{ width, gap: 7 }}>
      {/* Measure without truncation: native auto-fit can treat clipped text as fitting. */}
      {!fits ? (
        <AppText
          key={fontSize}
          language={language}
          variant="title"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[titleStyle, styles.titleMeasurement]}
          onTextLayout={({ nativeEvent }) => {
            if (nativeEvent.lines.length > 2 && fontSize > 1) {
              setFontSize(fontSize - 1);
            } else {
              setFits(true);
            }
          }}>
          {title}
        </AppText>
      ) : null}
      <AppText language={language} variant="title" style={[titleStyle, !fits ? styles.titlePending : null]}>
        {title}
      </AppText>
      {focus ? (
        <AppText
          language={language}
          variant="muted"
          numberOfLines={2}
          ellipsizeMode="tail"
          style={[
            styles.resumeFocus,
            {
              fontSize: focusFontSize,
              lineHeight: Math.ceil(focusFontSize * 18 / 13),
              fontFamily: theme.typography.fontFaces[language].semibold,
            },
          ]}>
          {focus}
        </AppText>
      ) : null}
    </View>
  );
}

function LessonCopy({ title, focus, language }: LessonCopyProps) {
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();

  return (
    <View style={styles.titleZone} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {width > 0 ? (
        <MeasuredLessonCopy key={`${title}-${language}-${width}-${fontScale}`} title={title} focus={focus} language={language} width={width} />
      ) : null}
    </View>
  );
}

const getCopy = (uiLanguage: UiLanguage) => uiLanguage === 'th' ? {
  welcomeBack: 'ยินดีต้อนรับกลับมา',
  firstWelcome: 'ยินดีต้อนรับ',
  welcome: 'ยินดีต้อนรับ!',
  welcomeTo: 'ยินดีต้อนรับสู่',
  guestWelcome: 'เส้นทางการเรียนของคุณ',
  guestHeroTitle: 'ภาษาอังกฤษที่ใช้ได้จริง\nเริ่มเรียนได้เลย!',
  guestHeroBody: 'สำรวจบทเรียนฟรี 16 บท เพื่อทำความรู้จัก Pailin Abroad',
  guestHeroCta: 'ดูบทเรียนฟรี',
  guestProgressTitle: 'บันทึกความคืบหน้าของคุณ',
  guestProgressBody: 'สร้างบัญชีฟรีเพื่อติดตามบทเรียน ดูสตรีค และอื่น ๆ อีกมากมาย!',
  guestProgressCta: 'สมัครฟรี →',
  progressTitle: 'สถิติของคุณ',
  viewDetails: 'ดูความคืบหน้าในการเรียน →',
  lessonsDone: 'บทเรียนที่จบ',
  levelsDone: 'เลเวลที่จบ',
  dailyStreak: 'สตรีคประจำวัน',
  levelShort: 'เลเวล',
  continueLearning: 'เรียนต่อ',
  openLesson: 'เริ่มบทเรียน',
  continueLesson: 'เรียนต่อ',
  lesson: 'บทเรียน',
  becomeMember: 'อัปเกรดเพื่อเรียนต่อ →',
  browseFreeLibrary: 'เปิดคลังบทเรียนฟรี →',
  untitledLesson: 'ไม่มีชื่อบทเรียน',
  noResumeLesson: 'ยังไม่มีบทเรียนถัดไปในตอนนี้',
  upgradeTitle: 'ปลดล็อกคอร์สทั้งหมด',
  upgradeCta: 'ดูแพ็กเกจ →',
  upgradeBody: (total: number) => `คุณมีบทเรียนฟรี ${total} บทให้ลองเรียน อัปเกรดเพื่อปลดล็อกทุกบทเรียนและพัฒนาต่อไป!`,
  allFreeComplete: 'คุณเรียนครบทุกบทเรียนฟรีแล้ว!',
  allFreeCompleteBody: 'เรียนต่อด้วยคอร์สเต็ม และพัฒนาทักษะของคุณต่อไป',
  progressSummary: (done: number, total: number, free: boolean) => `เรียนจบ ${done} จาก ${total} ${free ? 'บทเรียนฟรี' : 'บทเรียน'}`,
  practice: 'ฝึกฝน',
  exerciseBank: 'คลังแบบฝึกหัด',
  practiceBody: 'ฝึกฝนสิ่งที่คุณได้เรียนรู้!',
} : {
  welcomeBack: 'Welcome back',
  firstWelcome: 'Welcome',
  welcome: 'Welcome!',
  welcomeTo: 'Welcome to',
  guestWelcome: 'Your learning pathway',
  guestHeroTitle: 'Real English.\nStart learning!',
  guestHeroBody: 'Explore 16 free lessons to see what Pailin Abroad is all about.',
  guestHeroCta: 'Browse free lessons',
  guestProgressTitle: 'Save your progress',
  guestProgressBody: 'Create a free account to track your lessons, view your streak, and much more!',
  guestProgressCta: 'Sign up free →',
  progressTitle: 'Your stats',
  viewDetails: 'View learning progress →',
  lessonsDone: 'Lessons\ncomplete',
  levelsDone: 'Levels\ncomplete',
  dailyStreak: 'Day\nstreak',
  levelShort: 'Level',
  continueLearning: 'Continue learning',
  openLesson: 'Start lesson',
  continueLesson: 'Continue lesson',
  lesson: 'Lesson',
  becomeMember: 'Upgrade to continue →',
  browseFreeLibrary: 'Browse the free lesson library →',
  untitledLesson: 'Untitled lesson',
  noResumeLesson: 'There is no next lesson right now.',
  upgradeTitle: 'Unlock the full course',
  upgradeCta: 'View plans →',
  upgradeBody: (total: number) => `You’ve got ${total} free lessons to explore. Upgrade to unlock every lesson and keep making progress!`,
  allFreeComplete: 'You’ve finished all your free lessons!',
  allFreeCompleteBody: 'Keep learning with the full course and build on your progress.',
  progressSummary: (done: number, total: number, free: boolean) => `${done} of ${total} ${free ? 'free lessons completed' : 'lessons complete'}`,
  practice: 'Practice',
  exerciseBank: 'Exercise Bank',
  practiceBody: 'Practice what you’ve learned!',
};

function LessonArtwork({ lessonNumber }: { lessonNumber: string }) {
  const source = getLessonIconSource(lessonNumber);

  return source
    ? <Image source={source} style={styles.lessonArtwork} resizeMode="contain" accessible={false} />
    : null;
}

const pickText = (preferred: string | null, fallback: string | null, emptyFallback: string) => {
  const preferredText = preferred?.trim();
  if (preferredText) {
    return preferredText;
  }

  const fallbackText = fallback?.trim();
  if (fallbackText) {
    return fallbackText;
  }

  return emptyFallback;
};

const getLessonTitle = (lesson: LessonListItem, uiLanguage: UiLanguage, emptyFallback: string) =>
  uiLanguage === 'th'
    ? pickText(lesson.title_th, lesson.title, emptyFallback)
    : pickText(lesson.title, lesson.title_th, emptyFallback);

const getLessonFocus = (lesson: LessonListItem, uiLanguage: UiLanguage) =>
  uiLanguage === 'th' ? pickText(lesson.focus_th, lesson.focus, '') : pickText(lesson.focus, lesson.focus_th, '');

const isCheckpointLesson = (lesson: LessonListItem) =>
  [lesson.title, lesson.title_th].some((value) => String(value ?? '').toLowerCase().includes('checkpoint'));

const getLessonNumber = (lesson: LessonListItem) => {
  if (typeof lesson.level === 'number' && isCheckpointLesson(lesson)) {
    return `${lesson.level}.chp`;
  }

  if (typeof lesson.level === 'number' && typeof lesson.lesson_order === 'number') {
    return `${lesson.level}.${lesson.lesson_order}`;
  }

  return '–';
};

const isEmailLike = (value: string | null | undefined) => {
  if (!value) {
    return false;
  }

  return /\S+@\S+\.\S+/.test(value.trim());
};

const getFirstName = (displayName: string) => {
  const trimmed = displayName.trim();
  if (!trimmed) {
    return '';
  }

  const [firstToken] = trimmed.split(/\s+/);
  return firstToken || trimmed;
};

const getStageLabel = (stage: string | null, uiLanguage: UiLanguage) => {
  if (!stage?.trim()) {
    return uiLanguage === 'th' ? 'เส้นทางหลัก' : 'Main pathway';
  }

  const normalizedStage = stage.trim();

  if (uiLanguage === 'th') {
    const stageMap: Record<string, string> = {
      Beginner: 'ระดับเริ่มต้น',
      Intermediate: 'ระดับกลาง',
      Advanced: 'ระดับสูง',
      Expert: 'ระดับเชี่ยวชาญ',
    };

    return stageMap[normalizedStage] || normalizedStage;
  }

  return normalizedStage;
};

const renderStatLabel = (label: string, uiLanguage: UiLanguage) => {
  const labelLines = label.split('\n');

  return labelLines.map((line, index) => (
    <AppText key={`${label}-${index}`} language={uiLanguage} variant="caption" style={styles.statLabel}>
      {line}
    </AppText>
  ));
};

// Keep the existing key so accounts that saw the unnamed welcome retain their history.
const getPathwayWelcomeSeenKey = (userId: string) => `pailin-abroad.no-name-welcome-seen.${userId}`;

const getProgressContext = (
  pathwayRows: PathwayLessonRow[],
  allLessons: LessonListItem[],
  completedLessons: LessonListItem[],
  resumeRow: PathwayLessonRow | null,
) => {
  const anchorLesson = resumeRow?.lesson ?? pathwayRows[pathwayRows.length - 1]?.lesson ?? null;
  const anchorStage = anchorLesson?.stage ?? null;
  const anchorLevel = anchorLesson?.level ?? null;
  const levelLessons = allLessons.filter((lesson) => lesson.stage === anchorStage && lesson.level === anchorLevel);
  const completedIds = new Set(
    completedLessons
      .filter((lesson) => lesson.stage === anchorStage && lesson.level === anchorLevel)
      .map((lesson) => lesson.id),
  );
  const levelCompletedCount = levelLessons.filter((lesson) => completedIds.has(lesson.id)).length;
  const levelTotalCount = levelLessons.length;
  const levelPercent = levelTotalCount > 0 ? Math.round((levelCompletedCount / levelTotalCount) * 100) : 0;

  return {
    stage: anchorStage,
    level: anchorLevel,
    levelCompletedCount,
    levelTotalCount,
    levelPercent,
  };
};

type MyPathwayScreenProps = {
  deferLoadingState?: boolean;
  onReady?: () => void;
};

export function MyPathwayScreen({ deferLoadingState = false, onReady }: MyPathwayScreenProps = {}) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { uiLanguage } = useUiLanguage();
  const { notifyMeaningfulInteraction } = useDebutPromoCampaign();
  const { hasAccount, hasMembership, isGuestMode, profile, user } = useAppSession();
  const isTabletScreen = width >= 768;
  const isLargeTabletScreen = width >= 1024;
  const copy = getCopy(uiLanguage);
  const promotionCopy = getMembershipPromotionCopy(uiLanguage);
  const {
    allLessons,
    completedLessons,
    errorMessage,
    isCompletedProgressLoading,
    isLessonEngagementsLoading,
    isLessonIndexLoading,
    isLoading,
    isStatsLoading,
    pathwayRows,
    resumeRow: defaultResumeRow,
    freeLessonIds,
    stats,
    startedLessonIds,
  } = usePathwayData({
    enabled: hasAccount,
    hasMembership,
    userId: user?.id ?? null,
  });
  const showGuestUi = isGuestMode && !user?.id;

  const displayName =
    (showGuestUi ? copy.guestWelcome : '') ||
    (!isEmailLike(profile?.name) ? profile?.name?.trim() || '' : '') ||
    (!isEmailLike(profile?.username) ? profile?.username?.trim() || '' : '') ||
    (typeof user?.user_metadata?.name === 'string' && !isEmailLike(user.user_metadata.name) ? user.user_metadata.name.trim() : '') ||
    (typeof user?.user_metadata?.username === 'string' && !isEmailLike(user.user_metadata.username) ? user.user_metadata.username.trim() : '') ||
    '';
  const firstName = showGuestUi ? copy.guestWelcome : getFirstName(displayName);
  const hasDisplayName = Boolean(firstName);
  const [welcomeVisit, setWelcomeVisit] = useState<{ userId: string; hasSeen: boolean } | null>(null);
  const isWelcomeLoading = Boolean(user?.id) && !showGuestUi && welcomeVisit?.userId !== user?.id;
  const hasSeenPathwayWelcome = welcomeVisit?.userId === user?.id && welcomeVisit?.hasSeen === true;
  const shouldShowFirstNoNameWelcome = !showGuestUi && !hasDisplayName && !hasSeenPathwayWelcome;
  const metadataAvatar = typeof user?.user_metadata?.avatar_image === 'string' ? user.user_metadata.avatar_image : null;
  const avatarSource = resolveAvatarSource(profile?.avatar_image || metadataAvatar);
  const isPailinAccount = user?.email?.trim().toLowerCase() === 'pailinabroad@gmail.com';

  const freePathway = useMemo(
    () => getFreePathwaySummary(pathwayRows, freeLessonIds, defaultResumeRow),
    [pathwayRows, freeLessonIds, defaultResumeRow],
  );
  const resumeRow = hasMembership ? defaultResumeRow : freePathway.nextLesson;
  const freeCourseComplete = !showGuestUi && !hasMembership && freePathway.isComplete;
  const progressContext = useMemo(
    () => getProgressContext(pathwayRows, allLessons, completedLessons, resumeRow),
    [allLessons, completedLessons, pathwayRows, resumeRow],
  );
  const levelLessonIds = useMemo(
    () => allLessons.filter((lesson) => lesson.stage === progressContext.stage && lesson.level === progressContext.level).map((lesson) => lesson.id),
    [allLessons, progressContext.stage, progressContext.level],
  );
  const progressDone = hasMembership ? progressContext.levelCompletedCount : freePathway.completedCount;
  const progressTotal = hasMembership ? progressContext.levelTotalCount : freePathway.totalCount;
  const progressPercent = progressTotal > 0 ? Math.round(progressDone / progressTotal * 100) : 0;

  useEffect(() => {
    const bootstrapStartedAt =
      (globalThis as typeof globalThis & { __pailinAppBootstrapStartedAt?: number }).__pailinAppBootstrapStartedAt ?? null;

    console.info('[app-bootstrap]', 'my pathway screen rendered', {
      elapsedMs: bootstrapStartedAt ? Date.now() - bootstrapStartedAt : null,
      hasAccount,
      hasMembership,
    });
  }, [hasAccount, hasMembership]);

  useEffect(() => {
    let isMounted = true;

    const userId = user?.id;
    const loadWelcomeState = async () => {
      if (!userId || showGuestUi) return;

      try {
        const storedValue = await AsyncStorage.getItem(getPathwayWelcomeSeenKey(userId));
        if (isMounted) {
          setWelcomeVisit({ userId, hasSeen: storedValue === 'true' });
        }
      } catch {
        if (isMounted) {
          setWelcomeVisit({ userId, hasSeen: false });
        }
      }
    };

    void loadWelcomeState();

    return () => {
      isMounted = false;
    };
  }, [showGuestUi, user?.id]);

  const isPathwayLoading = isLoading || isCompletedProgressLoading || isLessonEngagementsLoading || isLessonIndexLoading || isStatsLoading || isWelcomeLoading;

  useEffect(() => {
    if (showGuestUi || hasSeenPathwayWelcome || isPathwayLoading || !user?.id) {
      return;
    }

    void AsyncStorage.setItem(getPathwayWelcomeSeenKey(user.id), 'true').catch(() => { });
  }, [hasSeenPathwayWelcome, isPathwayLoading, showGuestUi, user?.id]);

  useEffect(() => {
    if (!isPathwayLoading) {
      onReady?.();
    }
  }, [isPathwayLoading, onReady]);

  if (isPathwayLoading) {
    if (deferLoadingState) {
      return <View style={styles.loadingBackground} />;
    }

    return <PageLoadingState language={uiLanguage} />;
  }

  const handleOpenLesson = (lesson: LessonListItem | null) => {
    notifyMeaningfulInteraction();
    const lessonId = lesson?.id ?? null;
    if (!lessonId) {
      return;
    }

    const stage = lesson?.stage;
    const level = typeof lesson?.level === 'number' ? lesson.level : null;
    if (
      (stage === 'Beginner' || stage === 'Intermediate' || stage === 'Advanced' || stage === 'Expert') &&
      level !== null
    ) {
      setLessonLibrarySelection({ stage, level });
    }

    prefetchResolvedLesson(lessonId, 'en');
    router.push({
      pathname: '/lesson-preview/[id]',
      params: {
        id: lessonId,
        libraryRoute: hasMembership ? 'library' : 'free-library',
        started: startedLessonIds.has(lessonId) ? '1' : '0',
      },
    });
  };

  const handleUpgrade = () => {
    prefetchPricing();
    router.push('/(tabs)/account/membership');
  };
  const sectionLabel = (label: string, icon: ImageSourcePropType) => (
    <View style={styles.sectionLabel}>
      <Image source={icon} style={styles.sectionIcon} resizeMode="contain" accessible={false} />
      <AppText language={uiLanguage} variant="caption" style={styles.sectionEyebrow}>{label}</AppText>
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        onScrollBeginDrag={notifyMeaningfulInteraction}
        style={styles.screen}
        contentContainerStyle={[
          styles.contentContainer,
          isTabletScreen ? styles.contentContainerTablet : null,
        ]}>
        <ResponsivePageShell>
          <View style={styles.pageFrame}>
          <View>
            <Stack
              gap="md"
              style={[
                styles.pageShell,
                isTabletScreen ? styles.pageShellTablet : null,
                isLargeTabletScreen ? styles.pageShellLargeTablet : null,
              ]}>
              <View style={styles.headerBlock}>
                <View style={styles.headerRow}>
                  <Pressable accessibilityRole="button" style={styles.avatarButton} onPress={() => router.push('/(tabs)/account/profile')}>
                    {showGuestUi ? (
                      <Image source={pailinBlueCircle} style={styles.avatar} resizeMode="cover" />
                    ) : isPailinAccount ? (
                      <Image source={pailinBlueCircle} style={styles.avatar} resizeMode="cover" />
                    ) : avatarSource ? (
                      <Image source={avatarSource} style={styles.avatar} resizeMode="cover" />
                    ) : (
                      <View style={[styles.avatar, styles.avatarFallback]}>
                        <AppText language={uiLanguage} variant="caption" style={styles.avatarFallbackText}>
                          {firstName.slice(0, 1).toUpperCase()}
                        </AppText>
                      </View>
                    )}
                  </Pressable>

                  <View style={styles.headerCopy}>
                    <View style={styles.headerTopRow}>
                      <View style={styles.headerTextGroup}>
                        {showGuestUi ? (
                          <>
                            <AppText
                              language={uiLanguage}
                              variant="title"
                              style={[styles.headerTitle, uiLanguage === 'th' ? styles.headerTitleThai : null, styles.headerGuestTitle]}>
                              {copy.welcomeTo}
                            </AppText>
                            <AppText language="en" variant="title" style={styles.headerName}>
                              Pailin Abroad
                            </AppText>
                          </>
                        ) : hasDisplayName ? (
                          <>
                            <AppText
                              language={uiLanguage}
                              variant="title"
                              style={styles.headerReturningGreeting}>
                              {`${hasSeenPathwayWelcome ? copy.welcomeBack : copy.firstWelcome},`}
                            </AppText>
                            <AppText language={uiLanguage} variant="title" style={styles.headerReturningGreeting}>
                              {`${firstName}!`}
                            </AppText>
                          </>
                        ) : shouldShowFirstNoNameWelcome ? (
                          <>
                            <AppText
                              language={uiLanguage}
                              variant="title"
                              style={[styles.headerTitle, styles.headerNoNameTitle, uiLanguage === 'th' ? styles.headerTitleThai : null]}>
                              {copy.welcomeTo}
                            </AppText>
                            <AppText language="en" variant="title" style={styles.headerName}>
                              Pailin Abroad
                            </AppText>
                          </>
                        ) : (
                          <AppText language={uiLanguage} variant="title" style={styles.headerNoNameReturning}>
                            {copy.welcomeBack}
                          </AppText>
                        )}
                      </View>

                      <View style={styles.planMeta}>
                        <LanguageToggle />
                      </View>
                    </View>
                  </View>
                </View>
              </View>

              <Stack gap="sm">
                {sectionLabel(copy.continueLearning, pathwayNextLessonImage)}
                <View style={styles.cardWrap}>
                  <AndroidNeoShadowLayer borderRadius={10} color={theme.colors.shadow} offset={4} />
                  <Card insetBorder style={[styles.resumeCard, showGuestUi ? styles.guestHeroCard : null, !showGuestUi && !freeCourseComplete && !resumeRow ? styles.emptyResumeCard : null]}>
                    {showGuestUi ? (
                      <Stack gap="md">
                        <View style={styles.lessonMain}>
                          <View style={styles.resumeTextGroup}>
                            <LessonCopy
                              language={uiLanguage}
                              title={copy.guestHeroTitle}
                              focus={copy.guestHeroBody}
                            />
                          </View>
                          <Image source={pailinThumbsUpHead} style={[styles.lessonArtwork, styles.guestHeroArtwork]} resizeMode="contain" accessible={false} />
                        </View>
                        <View style={styles.resumeLessonButtonWrap}>
                          <View pointerEvents="none" style={styles.resumeLessonButtonShadow} />
                          <Button
                            insetBorder
                            language={uiLanguage}
                            title={copy.guestHeroCta}
                            onPress={() => router.push('/(tabs)/lessons/free-library')}
                            style={[styles.resumeButton, styles.resumeLessonButton]}
                            textStyle={styles.ctaText}
                          />
                        </View>
                      </Stack>
                    ) : freeCourseComplete ? (
                      <Stack gap="md">
                        <View style={styles.lessonMain}>
                          <View style={styles.resumeTextGroup}>
                            <AppText language={uiLanguage} variant="title" style={[styles.resumeTitle, uiLanguage === 'th' ? { fontFamily: theme.typography.fontFaces.th.bold } : null]}>{copy.allFreeComplete}</AppText>
                            <AppText language={uiLanguage} variant="muted" style={styles.resumeFocus}>{copy.allFreeCompleteBody}</AppText>
                          </View>
                          <UnlockArtwork style={styles.lessonArtwork} />
                        </View>
                        <Button language={uiLanguage} title={copy.becomeMember} onPress={handleUpgrade} style={styles.resumeButton} textStyle={styles.ctaText} />
                      </Stack>
                    ) : resumeRow ? (
                      <Stack gap="md">
                        <View style={styles.lessonMain}>
                          <View style={styles.resumeTextGroup}>
                            <AppText language={uiLanguage} variant="caption" style={styles.lessonNumber}>{copy.lesson} {getLessonNumber(resumeRow.lesson)}</AppText>
                            <LessonCopy
                              language={uiLanguage}
                              title={getLessonTitle(resumeRow.lesson, uiLanguage, copy.untitledLesson)}
                              focus={getLessonFocus(resumeRow.lesson, uiLanguage)}
                            />
                          </View>
                          <LessonArtwork key={resumeRow.lesson.id} lessonNumber={getLessonNumber(resumeRow.lesson)} />
                        </View>
                        <View style={styles.resumeLessonButtonWrap}>
                          <View pointerEvents="none" style={styles.resumeLessonButtonShadow} />
                          <Button insetBorder language={uiLanguage} title={resumeRow.state === 'locked'
                            ? copy.becomeMember
                            : startedLessonIds.has(resumeRow.lesson.id)
                              ? copy.continueLesson
                              : copy.openLesson}
                            leadingIcon={resumeRow.state === 'locked' ? <Image source={lockWhiteImage} style={styles.buttonLockIcon} resizeMode="contain" accessible={false} /> : undefined}
                            onPress={() => resumeRow.state === 'locked' ? handleUpgrade() : handleOpenLesson(resumeRow.lesson)}
                            style={[styles.resumeButton, styles.resumeLessonButton]} textStyle={styles.ctaText} />
                        </View>
                      </Stack>
                    ) : (
                      <AppText
                        language={uiLanguage}
                        variant="muted"
                        style={[
                          styles.noResumeLesson,
                          { fontFamily: theme.typography.fontFaces[uiLanguage].medium },
                        ]}>
                        {errorMessage || copy.noResumeLesson}
                      </AppText>
                    )}
                  </Card>
                </View>
              </Stack>

              {hasAccount && !hasMembership ? (
                <Card style={styles.dailyChallengeCard}>
                  <AppText language={uiLanguage} variant="title" style={styles.dailyChallengeTitle}>Daily Challenge ⚡</AppText>
                  <AppText language={uiLanguage} variant="body" style={styles.dailyChallengeBody}>
                    {uiLanguage === 'th' ? 'ฝึกภาษาอังกฤษ 5 ข้อทุกวัน เพื่อพัฒนาทักษะและสร้างสตรีคของคุณ' : 'Five English questions to sharpen your skills and build your streak.'}
                  </AppText>
                  <Button language={uiLanguage} title={uiLanguage === 'th' ? 'เปิด DAILY CHALLENGE →' : 'OPEN DAILY CHALLENGE →'} onPress={() => router.push('/daily-challenge-open')} style={styles.dailyChallengeButton} />
                </Card>
              ) : null}

              {hasMembership ? (
                <PaidPathwaySections
                  language={uiLanguage}
                  lessonsCompleted={stats?.lessons_completed ?? completedLessons.length}
                  levelsCompleted={stats?.levels_completed ?? 0}
                  level={progressContext.level}
                  levelCompleted={progressContext.levelCompletedCount}
                  levelTotal={progressContext.levelTotalCount}
                  levelLessonIds={levelLessonIds}
                  initialStreak={stats?.daily_streak ?? 0}
                />
              ) : showGuestUi ? (
                <View style={styles.guestProgressWrap}>
                  <ResourceUnlockCard
                    language={uiLanguage}
                    title={copy.guestProgressTitle}
                    body={copy.guestProgressBody}
                    buttonLabel={copy.guestProgressCta}
                    appearance="guestProgress"
                    accentColor="#FF57A3"
                    onPress={() => router.push('/account/auth')}
                  />
                </View>
              ) : (
                <Stack gap="sm">
                  {sectionLabel(copy.progressTitle, pathwayProgressImage)}
                  <Card style={styles.progressCard}>
                    <Stack gap="sm">
                      <View style={styles.progressHeader}>
                        <AppText language={uiLanguage} variant="caption" style={styles.stageText}>
                          {`${getStageLabel(progressContext.stage, uiLanguage)} · ${copy.levelShort} ${progressContext.level ?? '–'}`}
                        </AppText>
                        <AppText language={uiLanguage} variant="caption" style={styles.progressSummary}>
                          {copy.progressSummary(progressDone, progressTotal, !hasMembership)}
                        </AppText>
                      </View>
                      <View accessibilityRole="progressbar" accessibilityLabel={copy.progressTitle}
                        accessibilityValue={{ min: 0, max: 100, now: progressPercent, text: copy.progressSummary(progressDone, progressTotal, !hasMembership) }}
                        style={styles.progressTrack}>
                        <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
                      </View>
                      {hasMembership ? (
                        <>
                          <View style={styles.statsGrid}>
                            {[
                              { value: stats?.lessons_completed ?? completedLessons.length, label: copy.lessonsDone },
                              { value: stats?.levels_completed ?? 0, label: copy.levelsDone },
                              { value: stats?.daily_streak ?? 0, label: copy.dailyStreak },
                            ].map(({ value, label }) => (
                              <View key={label} style={styles.statBox}>
                                <AppText language={uiLanguage} variant="title" style={styles.statValue}>{value}</AppText>
                                <View style={styles.statLabelGroup}>{renderStatLabel(label, uiLanguage)}</View>
                              </View>
                            ))}
                          </View>
                          <Pressable accessibilityRole="link" onPress={() => router.push('/(tabs)/pathway/progress')} style={styles.detailsLinkTouch}>
                            <AppText language={uiLanguage} variant="caption" style={styles.detailsLink}>{copy.viewDetails}</AppText>
                          </Pressable>
                        </>
                      ) : null}
                    </Stack>
                  </Card>
                </Stack>
              )}

              {!hasMembership ? <Stack gap="sm">
                {sectionLabel(copy.practice, pathwayExerciseBankImage)}
                <Pressable accessibilityRole="button" accessibilityLabel={`${copy.exerciseBank}: ${copy.practice}`}
                  onPress={() => router.push('/(tabs)/exercises')} style={styles.practiceCard}>
                  <Image source={resourceCardImages['exercise-bank']} style={styles.practiceArtwork} resizeMode="contain" accessible={false} />
                  <View style={styles.practiceCopy}>
                    <AppText language={uiLanguage} variant="title" style={[styles.practiceTitle, uiLanguage === 'th' ? { fontFamily: theme.typography.fontFaces.th.bold } : null]}>{copy.exerciseBank}</AppText>
                    <AppText language={uiLanguage} variant="muted" style={styles.practiceBody}>{copy.practiceBody}</AppText>
                  </View>
                  <View style={styles.practiceButton}>
                    <AppText language={uiLanguage} variant="caption" style={styles.smallCtaText}>{copy.practice}</AppText>
                  </View>
                </Pressable>
              </Stack> : null}

              {!hasMembership && !showGuestUi ? (
                <Card style={styles.upgradeCard}>
                  {!freeCourseComplete ? (
                    <View style={styles.upgradeMain}>
                      <UnlockArtwork
                        accentColor="#FF57A3"
                        keyholeColor="#FFFFFF"
                        showBackdrop={false}
                        style={styles.upgradeArtwork}
                      />
                      <View style={styles.upgradeCopy}>
                        <AppText language={uiLanguage} variant="title" style={[styles.bannerTitle, uiLanguage === 'th' ? { fontFamily: theme.typography.fontFaces.th.bold } : null]}>
                          {MEMBERSHIP_PROMOTION.enabled ? promotionCopy.eyebrow : copy.upgradeTitle}
                        </AppText>
                        <AppText language={uiLanguage} variant="muted" style={styles.upgradeBody}>
                          {MEMBERSHIP_PROMOTION.enabled ? promotionCopy.compactBody : copy.upgradeBody(freePathway.totalCount)}
                        </AppText>
                        <Button
                          language={uiLanguage}
                          title={copy.upgradeCta}
                          onPress={handleUpgrade}
                          style={styles.upgradeButton}
                          textStyle={[styles.smallCtaText, styles.upgradeButtonText]}
                        />
                      </View>
                    </View>
                  ) : null}
                  <Pressable accessibilityRole="link" onPress={() => router.push('/(tabs)/lessons/free-library')}
                    style={[styles.libraryTouch, !freeCourseComplete ? styles.libraryDivider : null]}>
                    <AppText language={uiLanguage} variant="caption" style={styles.libraryLink}>{copy.browseFreeLibrary}</AppText>
                  </Pressable>
                </Card>
              ) : null}
            </Stack>
          </View>

          </View>
        </ResponsivePageShell>
      </ScrollView>

    </View>
  );
}

const styles = StyleSheet.create({
  dailyChallengeCard: { backgroundColor: '#E2F7FF', padding: 20, gap: 12 },
  dailyChallengeTitle: { fontSize: 24, lineHeight: 32, fontWeight: '700' },
  dailyChallengeBody: { fontSize: 14, lineHeight: 22 },
  dailyChallengeButton: { backgroundColor: '#2860E8', borderRadius: 28 },
  loadingBackground: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  contentContainer: {
    flexGrow: 1,
    padding: theme.spacing.md,
    paddingBottom: FLOATING_TAB_BAR_PAGE_BOTTOM_PADDING,
  },
  contentContainerTablet: {
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  pageShell: {
    width: '100%',
  },
  pageShellTablet: {
    maxWidth: 820,
  },
  pageShellLargeTablet: {
    maxWidth: 920,
  },
  pageFrame: {
    position: 'relative',
  },
  headerBlock: {
    marginHorizontal: -theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    borderBottomWidth: theme.borderWidths.standard,
    borderColor: '#DDDDDD',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarButton: {
    borderRadius: 29,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: theme.colors.accent,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    color: theme.colors.surface,
    fontWeight: theme.typography.weights.bold,
  },
  headerCopy: {
    flex: 1,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  headerTextGroup: {
    flex: 1,
    gap: 0,
  },
  headerTitle: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: theme.typography.weights.bold,
  },
  headerTitleThai: {
    fontSize: 19,
    lineHeight: 24,
  },
  headerGuestTitle: {
    fontSize: 22,
    lineHeight: 26,
  },
  headerName: {
    marginTop: -2,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: theme.typography.weights.bold,
    color: theme.colors.text,
  },
  headerReturningGreeting: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: theme.typography.weights.bold,
    color: theme.colors.text,
  },
  headerNoNameTitle: {
    marginTop: 2,
  },
  headerNoNameReturning: {
    marginTop: 6,
    fontSize: 25,
    lineHeight: 29,
    fontWeight: theme.typography.weights.bold,
    color: theme.colors.text,
  },
  planMeta: {
    alignItems: 'flex-start',
    gap: 4,
    marginRight: 2,
    transform: [{ translateY: -6 }],
  },
  cardWrap: { position: 'relative' },
  sectionLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8
  },
  sectionIcon: {
    width: 14,
    height: 14,
  },
  sectionEyebrow: {
    fontSize: 10,
    lineHeight: 16,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    color: '#666666'
  },
  resumeCard: {
    backgroundColor: '#BCECFF',
    borderWidth: theme.borderWidths.primaryCard,
    borderRadius: 10,
    padding: 18,
    paddingTop: 12,
  },
  guestHeroCard: {
    paddingTop: 20,
    paddingBottom: 22,
  },
  emptyResumeCard: {
    minHeight: 68,
    justifyContent: 'center',
    paddingTop: 18,
    paddingBottom: 18,
  },
  noResumeLesson: {
    color: theme.colors.mutedText,
    fontWeight: theme.typography.weights.medium,
  },
  lessonMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resumeTextGroup: {
    flex: 1,
    minWidth: 0,
    gap: 7
  },
  titleZone: {
    width: '100%',
    minWidth: 0,
  },
  titleMeasurement: {
    position: 'absolute',
    top: 0,
    left: 0,
    opacity: 0,
  },
  titlePending: {
    height: 58,
    opacity: 0,
  },
  lessonNumber: {
    fontFamily: theme.typography.fontFaces.en.semibold,
    fontSize: 10,
    lineHeight: 16,
    textTransform: 'uppercase',
    letterSpacing: 0.8
  },
  resumeTitle: {
    fontSize: 24,
    lineHeight: 29,
    fontFamily: theme.typography.fontFaces.en.bold
  },
  resumeFocus: {
    fontSize: 14,
    lineHeight: 19,
    color: '#666666'
  },
  lessonArtwork: {
    width: '42%',
    flexShrink: 0,
    maxWidth: 210,
    height: 124
  },
  guestHeroArtwork: {
    width: '30%',
    maxWidth: 150,
    height: 92,
    transform: [{ scaleX: -1 }],
  },
  guestProgressWrap: {
    marginVertical: 8,
  },
  resumeButton: {
    backgroundColor: '#2860E8',
    minHeight: 40,
    paddingVertical: 6,
    boxShadow: `2px 3px 0px ${theme.colors.shadow}`,
  },
  resumeLessonButtonWrap: {
    position: 'relative',
  },
  resumeLessonButtonShadow: {
    position: 'absolute',
    top: 3,
    right: -2,
    bottom: -3,
    left: 2,
    borderRadius: theme.radii.xl,
    backgroundColor: theme.colors.shadow,
  },
  resumeLessonButton: {
    borderWidth: theme.borderWidths.primaryCard,
    boxShadow: 'none',
    elevation: 0,
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
  },
  ctaText: {
    textTransform: 'uppercase',
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 0.3
  },
  buttonLockIcon: {
    width: 16,
    height: 16,
  },
  progressCard: {
    borderWidth: theme.borderWidths.primaryCard,
    borderRadius: 7,
    borderColor: '#E0E0E0',
    padding: 16
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    flexWrap: 'wrap'
  },
  stageText: {
    fontSize: 12,
    lineHeight: 18,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontFamily: theme.typography.fontFaces.en.semibold
  },
  progressSummary: {
    fontSize: 11,
    lineHeight: 17
  },
  progressTrack: {
    height: 8,
    borderRadius: 5,
    borderWidth: theme.borderWidths.progressTrack,
    borderColor: theme.colors.border,
    overflow: 'hidden',
    backgroundColor: '#EAF4FF'
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#BCE574'
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 4
  },
  statBox: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 3,
    minHeight: 54,
    borderWidth: theme.borderWidths.standard,
    borderColor: '#DEDEDE',
    borderRadius: 5,
    padding: 7
  },
  statValue: {
    fontSize: 24,
    lineHeight: 30,
    fontFamily: theme.typography.fontFaces.en.semibold
  },
  statLabelGroup: { flexShrink: 1 },
  statLabel: {
    fontSize: 11,
    lineHeight: 17,
    color: '#666666',
    textAlign: 'right'
  },
  detailsLinkTouch: {
    alignSelf: 'flex-end',
    minHeight: 32,
    justifyContent: 'center'
  },
  detailsLink: {
    fontSize: 10,
    lineHeight: 16,
    color: '#666666',
    textTransform: 'uppercase',
    textDecorationLine: 'underline'
  },
  upgradeCard: {
    backgroundColor: '#F4FF57',
    borderWidth: theme.borderWidths.emphasized,
    borderColor: theme.colors.border,
    borderRadius: 14,
    padding: 14,
    paddingBottom: 8
  },
  upgradeMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flexWrap: 'wrap'
  },
  upgradeArtwork: {
    width: '30%',
    maxWidth: 140,
    height: 105
  },
  upgradeCopy: {
    flex: 1,
    minWidth: 165,
    gap: 6
  },
  bannerTitle: {
    fontSize: 14,
    lineHeight: 20,
    textTransform: 'uppercase',
    fontFamily: theme.typography.fontFaces.en.bold
  },
  upgradeBody: {
    fontSize: 12,
    lineHeight: 18,
    color: theme.colors.text
  },
  upgradeButton: {
    alignSelf: 'flex-start',
    minHeight: 36,
    borderWidth: theme.borderWidths.primaryCard,
    borderColor: theme.colors.border,
    backgroundColor: '#FF57A3',
    paddingHorizontal: 28,
    paddingVertical: 5
  },
  upgradeButtonText: {
    color: '#FFFFFF',
  },
  smallCtaText: {
    color: theme.colors.text,
    textTransform: 'uppercase',
    fontSize: 10,
    lineHeight: 16,
    letterSpacing: 0.3
  },
  libraryTouch: {
    minHeight: 28,
    justifyContent: 'center'
  },
  libraryDivider: {
    borderTopWidth: theme.borderWidths.standard,
    borderColor: theme.colors.border,
    borderStyle: 'dashed',
    marginTop: 12,
    paddingTop: 8
  },
  libraryLink: {
    fontSize: 10,
    lineHeight: 16,
    color: '#2860E8',
    textTransform: 'uppercase',
    fontWeight: theme.typography.weights.bold,
  },
  practiceCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    borderWidth: theme.borderWidths.primaryCard,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    borderRadius: 5,
    padding: 12
  },
  practiceArtwork: {
    width: 70,
    height: 65
  },
  practiceCopy: {
    flex: 1,
    minWidth: 120,
    gap: 2
  },
  practiceTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontFamily: theme.typography.fontFaces.en.bold
  },
  practiceBody: {
    fontSize: 11,
    lineHeight: 16
  },
  practiceButton: {
    minHeight: 32,
    borderWidth: theme.borderWidths.standard,
    borderColor: theme.colors.border,
    borderRadius: 99,
    backgroundColor: '#BFEDFC',
    paddingHorizontal: 20,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center'
  },
});
