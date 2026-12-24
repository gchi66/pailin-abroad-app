import { SpeakingBanner, SpeakingMicrophone, speakingStyles } from '@/src/components/speaking/SpeakingExerciseUI';
import { useAppSession } from '@/src/context/app-session-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Asset } from 'expo-asset';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import {
  AudioQuality,
  IOSOutputFormat,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  setIsAudioActiveAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
} from 'expo-audio';
import { Redirect, Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  createOrResumeSpeakingSession,
  evaluateSpeakingRecording,
  fetchAvailableSpeakingCoachLessons,
  fetchSpeakingCoachLesson,
  skipSpeakingCoachQuestion,
} from '@/src/api/speaking-coach';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { fetchAppLessonProgressDetail } from '@/src/api/app-lesson-progress';
import { upsertLessonCompletion } from '@/src/api/user';
import { speakingPracticeQuestions, speakingPracticeScore, speakingQuestionIndex } from '@/src/lib/speaking-practice';
import { hasCompletedRequiredPractice } from '@/src/lib/app-lesson-progress';
import { bumpLessonLibraryProgressRefreshToken } from '@/src/lib/lesson-library-selection';
import {
  getLessonContentLanguage,
  hydrateLessonContentLanguage,
  setLessonContentLanguage,
  type LessonContentLanguage,
} from '@/src/lib/lesson-content-language';
import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { PageLoadingState } from '@/src/components/ui/PageLoadingState';
import { LessonRichSectionIntro } from '@/src/components/lesson/LessonRichSectionIntro';
import { practiceColors, practiceNeoShadowStyle } from '@/src/components/practice/PracticeExerciseUI';
import { SpeakingCoachLoader } from '@/src/components/speaking/SpeakingCoachLoader';
import { posthog } from '@/src/config/posthog';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { theme } from '@/src/theme/theme';
import conversationPracticeImage from '@/assets/images/speaking-coach/conversation-practice.png';
import celebrateWhiteImage from '@/assets/images/speaking-coach/celebrate-white.png';
import lightBulbImage from '@/assets/images/speaking-coach/light-bulb.png';
import microphoneWhiteImage from '@/assets/images/speaking-coach/mic-white.png';
import pailinTryAgainImage from '@/assets/images/speaking-coach/speaking-practice-try-again.webp';
import pailinGoodJobImage from '@/assets/images/speaking-coach/speaking-practice-good-job.webp';
import pailinTimeToSpeakImage from '@/assets/images/speaking-coach/pailin-time-to-speak.webp';
import pronunciationPracticeImage from '@/assets/images/speaking-coach/pronunciation-practice.png';
import thaiToEnglishImage from '@/assets/images/speaking-coach/thai-to-english.png';
import {
  SpeakingCoachLesson,
  SpeakingCoachLessonSummary,
  SpeakingCoachSession,
  SpeakingEvaluation,
  SpeakingPracticeType,
} from '@/src/types/speaking-coach';

type ScreenPhase = 'prompt' | 'recording' | 'evaluation_error' | 'evaluating' | 'feedback' | 'correct';

type RecordedAnswer = {
  uri: string;
  file: { name: string; mimeType: string };
  submissionId: string;
};

type RecorderDiagnostic = {
  canRecord: boolean;
  isRecording: boolean;
  durationMillis: number;
  mediaServicesDidReset: boolean;
  hasUrl: boolean;
};

type CaptureTrace = {
  submissionId: string;
  recordingOrdinal: number;
  requestedAt: number;
  appStateAtStart: string;
  permissionMs?: number;
  audioSessionMs?: number;
  prepareMs?: number;
  statusBefore?: RecorderDiagnostic;
  statusAfterAudioSession?: RecorderDiagnostic;
  statusAfterPrepare?: RecorderDiagnostic;
  statusAfterRecord?: RecorderDiagnostic;
};

const IOS_AZURE_RECORDING_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  extension: '.wav',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 256000,
  ios: {
    ...RecordingPresets.HIGH_QUALITY.ios,
    extension: '.wav',
    sampleRate: 16000,
    outputFormat: IOSOutputFormat.LINEARPCM,
    audioQuality: AudioQuality.HIGH,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
};

const SPEAKING_RECORDING_OPTIONS =
  Platform.OS === 'ios' ? IOS_AZURE_RECORDING_OPTIONS : RecordingPresets.HIGH_QUALITY;
const SPEAKING_RECORDING_FILE =
  Platform.OS === 'ios'
    ? { name: 'speaking-recording.wav', mimeType: 'audio/wav' }
    : { name: 'speaking-recording.m4a', mimeType: 'audio/mp4' };

const WELCOME_PRACTICE_COPY = {
  en: {
    pronunciation: {
      title: 'PRONUNCIATION PRACTICE',
      description: 'Listen to the sentences and repeat. Focus on getting your pronunciation right!',
      image: pronunciationPracticeImage,
    },
    open: {
      title: 'CONVERSATION PRACTICE',
      description: 'Answer the questions using what you’ve learned! Use the lesson focus in your answers.',
      image: conversationPracticeImage,
    },
    translation: {
      title: 'THAI TO ENGLISH',
      description: 'Translate the sentences from Thai to English, then speak them out loud!',
      image: thaiToEnglishImage,
    },
  },
  th: {
    pronunciation: {
      title: 'ฝึกการออกเสียง',
      description: 'ฟังประโยคแล้วพูดตาม โดยเน้นการออกเสียงให้ถูกต้อง',
      image: pronunciationPracticeImage,
    },
    open: {
      title: 'ฝึกบทสนทนา',
      description: 'ตอบคำถามโดยใช้สิ่งที่คุณได้เรียนรู้ และนำเนื้อหาหลักของบทเรียนมาใช้ในคำตอบ',
      image: conversationPracticeImage,
    },
    translation: {
      title: 'แปลไทยเป็นอังกฤษ',
      description: 'แปลประโยคจากภาษาไทยเป็นภาษาอังกฤษ แล้วพูดออกเสียง',
      image: thaiToEnglishImage,
    },
  },
} as const;

const lessonLevel = (lessonExternalId: string) => lessonExternalId.split('.', 1)[0] || lessonExternalId;

const lessonOptionLabel = (lessonExternalId: string) => {
  const [, suffix = lessonExternalId] = lessonExternalId.split('.', 2);
  return suffix.toLowerCase() === 'chp' ? 'Checkpoint' : lessonExternalId;
};

const isReleasedAudioObjectError = (error: unknown) =>
  error instanceof Error && error.message.includes('NativeSharedObjectNotFoundException');

const switchToPlayback = async () => {
  // Simulator and iOS hardware can retain the previous input/output route when
  // changing categories on an active session. Deactivate before changing modes.
  await setIsAudioActiveAsync(false);
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  await setIsAudioActiveAsync(true);
};

function PracticeProgress({ position, total }: { position: number; total: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: position }} style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${100 * position / Math.max(1, total)}%` }]} />
    </View>
  );
}

function WelcomePracticeCard({
  step,
  practiceType,
  language,
}: {
  step: number;
  practiceType: SpeakingPracticeType;
  language: LessonContentLanguage;
}) {
  const copy = WELCOME_PRACTICE_COPY[language][practiceType];

  return (
    <View style={styles.welcomePracticeRow}>
      <View style={styles.welcomeStepBadge}>
        <AppText variant="body" style={styles.welcomeStepNumber}>{step}</AppText>
      </View>
      <View style={styles.welcomePracticeCard}>
        <View style={styles.welcomePracticeCopy}>
          <AppText language={language} variant="caption" style={styles.welcomePracticeTitle}>{copy.title}</AppText>
          <AppText language={language} variant="caption" style={styles.welcomePracticeDescription}>{copy.description}</AppText>
        </View>
        <Image source={copy.image} contentFit="contain" style={styles.welcomePracticeIcon} />
      </View>
    </View>
  );
}

export default function SpeakingCoachEntryScreen() {
  const { hasMembership, isLoading } = useAppSession();
  if (isLoading) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.fullState}>
          <SpeakingCoachLoader />
        </View>
      </View>
    );
  }
  if (!hasMembership) return <Redirect href="/(tabs)/account/membership" />;
  return <SpeakingCoachTestScreen />;
}

function SpeakingCoachTestScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { uiLanguage } = useUiLanguage();
  const params = useLocalSearchParams<{
    lesson?: string;
    entry?: string;
    lessonId?: string;
    libraryRoute?: string;
    requiredPracticeComplete?: string;
    sectionPosition?: string;
    sectionTotal?: string;
    language?: string;
  }>();
  const routeLessonLanguage: LessonContentLanguage | null =
    params.language === 'en' || params.language === 'th' ? params.language : null;
  const [lessonContentLanguage, setLocalLessonContentLanguage] = useState<LessonContentLanguage>(
    routeLessonLanguage ?? getLessonContentLanguage
  );
  const [hasHydratedLessonLanguage, setHasHydratedLessonLanguage] = useState(Boolean(routeLessonLanguage));
  const resourceMode = params.entry === 'resources';
  const lessonMode = params.entry === 'lesson';
  const guidedMode = resourceMode || lessonMode;
  const screenLanguage = lessonMode ? lessonContentLanguage : uiLanguage;
  const th = screenLanguage === 'th';
  const tr = (english: string, thai: string) => th ? thai : english;
  const sectionPosition = Math.max(1, Number.parseInt(params.sectionPosition ?? '', 10) || 1);
  const sectionTotal = Math.max(sectionPosition, Number.parseInt(params.sectionTotal ?? '', 10) || sectionPosition);
  const initialLessonId = typeof params.lesson === 'string' && params.lesson.trim() ? params.lesson : '1.1';
  const [lessonId, setLessonId] = useState(initialLessonId);
  const [selectedLevel, setSelectedLevel] = useState(lessonLevel(initialLessonId));
  const [lessonOptions, setLessonOptions] = useState<SpeakingCoachLessonSummary[]>([]);
  const [lessonOptionsLoading, setLessonOptionsLoading] = useState(true);
  const [lessonOptionsError, setLessonOptionsError] = useState<string | null>(null);
  const [lesson, setLesson] = useState<SpeakingCoachLesson | null>(null);
  const [session, setSession] = useState<SpeakingCoachSession | null>(null);
  const [showWelcome, setShowWelcome] = useState(!lessonMode);
  const [showLessonIntro, setShowLessonIntro] = useState(lessonMode);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [phase, setPhase] = useState<ScreenPhase>('prompt');
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<SpeakingEvaluation | null>(null);
  const [instructionalAttemptNumber, setInstructionalAttemptNumber] = useState<1 | 2>(1);
  const [previousAttemptId, setPreviousAttemptId] = useState<string | null>(null);
  const [failedRecording, setFailedRecording] = useState<RecordedAnswer | null>(null);
  const submitting = useRef(false);
  const [skipPending, setSkipPending] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const [showScore, setShowScore] = useState(false);
  const [locallyCorrectQuestionIds, setLocallyCorrectQuestionIds] = useState<number[]>([]);
  const [advancePending, setAdvancePending] = useState(false);
  const questionPresentedAtRef = useRef(0);
  const promptPlayedForQuestionRef = useRef(false);
  const recordingOrdinalRef = useRef(0);
  const captureTraceRef = useRef<CaptureTrace | null>(null);
  const captureStage = useRef<'idle' | 'starting' | 'recording' | 'stopping'>('idle');
  const micHeld = useRef(false);
  const [preparing, setPreparing] = useState(false);
  const screenFocusedRef = useRef(false);

  useEffect(() => {
    let active = true;
    if (routeLessonLanguage) {
      setLessonContentLanguage(routeLessonLanguage);
      setLocalLessonContentLanguage(routeLessonLanguage);
      setHasHydratedLessonLanguage(true);
      return () => { active = false; };
    }

    void hydrateLessonContentLanguage().then((language) => {
      if (!active) return;
      setLocalLessonContentLanguage(language);
      setHasHydratedLessonLanguage(true);
    });
    return () => { active = false; };
  }, [routeLessonLanguage]);

  const recorder = useAudioRecorder(SPEAKING_RECORDING_OPTIONS);

  const levelOptions = useMemo(
    () => Array.from(new Set(lessonOptions.map((option) => lessonLevel(option.lesson_external_id)))),
    [lessonOptions]
  );
  const lessonsForSelectedLevel = useMemo(
    () => lessonOptions.filter((option) => lessonLevel(option.lesson_external_id) === selectedLevel),
    [lessonOptions, selectedLevel]
  );
  const lessonSelectionDisabled = preparing || loading || phase === 'recording' || phase === 'evaluating';

  const questions = useMemo(() => lesson ? speakingPracticeQuestions(lesson) : [], [lesson]);
  const activeQuestion = questions[questionIndex] ?? null;
  const promptAudioUrl = activeQuestion?.question.prompt_audio_url ?? null;
  // This screen owns AVAudioSession transitions explicitly. Without this flag,
  // pausing either player schedules Expo's delayed session deactivation, which
  // can fire after the recorder has started and produce a zero-frame WAV.
  const promptPlayer = useAudioPlayer(promptAudioUrl, {
    updateInterval: 200,
    keepAudioSessionActive: true,
  });
  const promptPlayerStatus = useAudioPlayerStatus(promptPlayer);
  // Let Expo create the AVPlayer with the completed local file as its initial
  // source. A player created with no item and mutated via replace() can report
  // loaded while failing to start local-file playback on iOS.
  const recordingPlayer = useAudioPlayer(recordedUri, {
    updateInterval: 200,
    keepAudioSessionActive: true,
  });
  const recordingPlayerStatus = useAudioPlayerStatus(recordingPlayer);
  const recorderRef = useRef(recorder);

  useEffect(() => { recorderRef.current = recorder; }, [recorder]);

  const recorderDiagnostic = (): RecorderDiagnostic => {
    const status = recorder.getStatus();
    return {
      canRecord: status.canRecord,
      isRecording: status.isRecording,
      durationMillis: status.durationMillis,
      mediaServicesDidReset: status.mediaServicesDidReset,
      hasUrl: Boolean(status.url),
    };
  };

  const captureDiagnostic = (
    stage: 'started' | 'stopped' | 'start_error' | 'stop_error',
    trace: CaptureTrace,
    properties: Record<string, unknown> = {}
  ) => {
    posthog.capture('speaking_capture_diagnostic', {
      stage,
      client_submission_id: trace.submissionId,
      lesson_external_id: lessonId,
      session_id: session?.id ?? null,
      question_id: activeQuestion?.question.id ?? null,
      question_position: questionIndex + 1,
      practice_type: activeQuestion?.practiceSet.practice_type ?? null,
      instructional_attempt_number: instructionalAttemptNumber,
      recording_ordinal: trace.recordingOrdinal,
      is_record_again: trace.recordingOrdinal > 1,
      prompt_played_since_question_shown: promptPlayedForQuestionRef.current,
      time_since_question_shown_ms: Date.now() - questionPresentedAtRef.current,
      app_state_at_start: trace.appStateAtStart,
      app_state_at_event: AppState.currentState,
      platform: Platform.OS,
      platform_version: String(Platform.Version),
      device_model: Constants.platform?.ios?.model ?? null,
      app_version: Constants.expoConfig?.version ?? null,
      build_number:
        Constants.platform?.ios?.buildNumber ??
        Constants.expoConfig?.ios?.buildNumber ??
        null,
      permission_ms: trace.permissionMs ?? null,
      audio_session_ms: trace.audioSessionMs ?? null,
      prepare_ms: trace.prepareMs ?? null,
      ...properties,
    });
  };

  useEffect(() => {
    questionPresentedAtRef.current = Date.now();
    promptPlayedForQuestionRef.current = false;
    recordingOrdinalRef.current = 0;
    captureTraceRef.current = null;
  }, [activeQuestion?.question.id]);

  useFocusEffect(
    useCallback(() => {
      screenFocusedRef.current = true;
      const cancelCapture = () => {
        micHeld.current = false;
        // Pending starts observe micHeld after each native await. A pending
        // stop already owns the transition back to playback.
        if (captureStage.current !== 'recording') return;
        captureStage.current = 'stopping';
        void (async () => {
          try {
            await recorderRef.current.stop();
          } catch (error) {
            if (!isReleasedAudioObjectError(error)) {
              console.warn('[speaking-capture-cleanup] Could not stop recorder', error);
            }
          } finally {
            await switchToPlayback().catch(() => {});
            captureStage.current = 'idle';
            setPhase('prompt');
          }
        })();
      };
      const subscription = AppState.addEventListener('change', state => {
        if (state === 'background') cancelCapture();
      });
      return () => {
        subscription.remove();
        screenFocusedRef.current = false;
        cancelCapture();
      };
    }, [])
  );

  useEffect(() => {
    if (guidedMode) {
      setLessonOptionsLoading(false);
      return;
    }
    let cancelled = false;
    setLessonOptionsLoading(true);
    setLessonOptionsError(null);
    void fetchAvailableSpeakingCoachLessons()
      .then((options) => {
        if (cancelled) return;
        setLessonOptions(options);
        const selected = options.find((option) => option.lesson_external_id === initialLessonId);
        if (selected) {
          setSelectedLevel(lessonLevel(selected.lesson_external_id));
        } else if (options[0]) {
          setSelectedLevel(lessonLevel(options[0].lesson_external_id));
          setLessonId(options[0].lesson_external_id);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLessonOptionsError(error instanceof Error ? error.message : 'Could not load speaking lessons.');
        }
      })
      .finally(() => {
        if (!cancelled) setLessonOptionsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [guidedMode, initialLessonId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setLesson(null);
    setSession(null);
    setShowWelcome(!lessonMode);
    setShowLessonIntro(lessonMode);
    setQuestionIndex(0);
    setPhase('prompt');
    setRecordedUri(null);

    setEvaluation(null);
    setInstructionalAttemptNumber(1);
    setPreviousAttemptId(null);
    setFailedRecording(null);

    setShowScore(false);
    setLocallyCorrectQuestionIds([]);

    void Promise.all([
      fetchSpeakingCoachLesson(lessonId, {
        includeTestAnswers: !guidedMode,
      }),
      createOrResumeSpeakingSession(lessonId),
    ])
      .then(([nextLesson, nextSession]) => {
        if (!cancelled) {
          posthog.capture('speaking_session_opened', {
            lesson_external_id: lessonId,
            session_id: nextSession.id,
            lesson_mode: lessonMode,
            guided_mode: guidedMode,
          });
          const resumedIndex = speakingQuestionIndex(speakingPracticeQuestions(nextLesson), nextSession);
          setLesson(nextLesson);
          setShowScore(nextSession.current_question_id === null);
          setSession(nextSession);
          setQuestionIndex(resumedIndex ?? 0);
          setInstructionalAttemptNumber(nextSession.instructional_attempt_number);
          setPreviousAttemptId(nextSession.previous_attempt_id);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : 'Unable to load the speaking lesson.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [guidedMode, lessonId, lessonMode]);

  const resetQuestion = () => {
    promptPlayer.pause();
    recordingPlayer.pause();
    setPhase('prompt');
    setRecordedUri(null);

    setShowExample(false);
    setEvaluation(null);
    setInstructionalAttemptNumber(1);
    setPreviousAttemptId(null);
    setFailedRecording(null);

  };

  const advanceSpeakingPractice = (nextSession: SpeakingCoachSession) => {
    let nextIndex: number | null;
    try {
      nextIndex = speakingQuestionIndex(questions, nextSession);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to advance speaking practice.');
      return;
    }
    resetQuestion();
    if (nextIndex === null) {
      setShowScore(true);
      return;
    }
    setQuestionIndex(nextIndex);
    setInstructionalAttemptNumber(nextSession.instructional_attempt_number);
    setPreviousAttemptId(nextSession.previous_attempt_id);
  };

  const finishLessonFromSpeaking = async () => {
    if (advancePending) return;
    setAdvancePending(true);
    try {
      const suppliedLessonId = typeof params.lessonId === 'string' ? params.lessonId.trim() : '';
      const lessonRecordId = suppliedLessonId;
      if (!lessonRecordId) {
        throw new Error('The lesson record could not be found.');
      }

      let requiredPracticeComplete = params.requiredPracticeComplete === '1';
      if (!requiredPracticeComplete) {
        try {
          const progress = await fetchAppLessonProgressDetail(lessonRecordId);
          requiredPracticeComplete = hasCompletedRequiredPractice(progress);
        } catch (error) {
          console.warn(
            '[speaking-coach] Could not refresh required practice progress',
            error instanceof Error ? error.message : 'Unknown error'
          );
        }
      }

      if (!requiredPracticeComplete) {
        bumpLessonLibraryProgressRefreshToken();
        router.replace({
          pathname: '/lessons/[id]',
          params: {
            id: lessonRecordId,
            overview: '1',
            speakingCompleted: '1',
            ...(typeof params.libraryRoute === 'string' ? { libraryRoute: params.libraryRoute } : {}),
          },
        });
        return;
      }

      await upsertLessonCompletion({ lessonId: lessonRecordId, completed: true });
      posthog.capture('lesson_completed', {
        lesson_id: lessonRecordId,
        lesson_external_id: lessonId,
        is_guest: false,
        source: 'speaking_coach',
      });
      bumpLessonLibraryProgressRefreshToken();
      router.replace({
        pathname: '/lesson-complete-preview',
        params: {
          lesson: lessonId,
          lessonId: lessonRecordId,
          language: screenLanguage,
          ...(typeof params.libraryRoute === 'string' ? { libraryRoute: params.libraryRoute } : {}),
        },
      });
    } catch (error) {
      Alert.alert(
        'Could not finish lesson',
        error instanceof Error ? error.message : 'Please try again.'
      );
      setAdvancePending(false);
    }
  };

  const skipCurrentQuestion = async () => {
    if (!session || !activeQuestion || skipPending) return;
    setSkipPending(true);
    try {
      if (phase === 'recording') {
        await recorder.stop();
        await switchToPlayback();
      }
      const nextSession = await skipSpeakingCoachQuestion(session.id, activeQuestion.question.id);
      posthog.capture('speaking_question_skipped', {
        lesson_external_id: lessonId,
        session_id: session.id,
        question_id: activeQuestion.question.id,
        practice_type: activeQuestion.practiceSet.practice_type,
      });
      setSession(nextSession);
      advanceSpeakingPractice(nextSession);
    } catch (error) {
      Alert.alert(
        'Could not skip question',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setSkipPending(false);
    }
  };

  const retestInFreshSession = async () => {
    try {
      setLoading(true);
      const nextSession = await createOrResumeSpeakingSession(lessonId, { forceNew: true });
      posthog.capture('speaking_session_started', {
        lesson_external_id: lessonId,
        session_id: nextSession.id,
        source: 'retest',
      });
      resetQuestion();
      setShowScore(false);
      setLocallyCorrectQuestionIds([]);
      setSession(nextSession);
      setQuestionIndex(speakingQuestionIndex(questions, nextSession) ?? 0);
    } catch (error) {
      Alert.alert(
        'Could not restart test session',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const startFromWelcome = () => {
    if (!session) return;
    posthog.capture('speaking_session_started', {
      lesson_external_id: lessonId,
      session_id: session.id,
      source: 'welcome',
    });
    setShowWelcome(false);
  };

  const togglePromptAudio = async () => {
    recordingPlayer.pause();
    if (promptPlayerStatus.playing) {
      promptPlayer.pause();
      return;
    }
    await switchToPlayback();
    const isAtEnd =
      promptPlayerStatus.didJustFinish ||
      (promptPlayerStatus.duration > 0 &&
        promptPlayerStatus.currentTime >= promptPlayerStatus.duration - 0.05);
    if (isAtEnd) await promptPlayer.seekTo(0);
    promptPlayedForQuestionRef.current = true;
    promptPlayer.play();
  };

  const toggleRecordingAudio = async () => {
    promptPlayer.pause();
    if (recordingPlayerStatus.playing) {
      recordingPlayer.pause();
      return;
    }
    if (!recordedUri) return;
    await switchToPlayback();
    const isAtEnd =
      recordingPlayerStatus.didJustFinish ||
      (recordingPlayerStatus.duration > 0 &&
        recordingPlayerStatus.currentTime >= recordingPlayerStatus.duration - 0.05);
    if (isAtEnd) await recordingPlayer.seekTo(0);
    recordingPlayer.play();
  };

  const startRecording = async () => {
    if (captureStage.current !== 'idle' || skipPending) return;
    micHeld.current = true;
    captureStage.current = 'starting';
    setPreparing(true);
    const requestedAt = Date.now();
    const trace: CaptureTrace = {
      submissionId: Crypto.randomUUID(),
      recordingOrdinal: recordingOrdinalRef.current + 1,
      requestedAt,
      appStateAtStart: AppState.currentState,
    };
    recordingOrdinalRef.current = trace.recordingOrdinal;
    captureTraceRef.current = trace;
    try {
      trace.statusBefore = recorderDiagnostic();
      const permissionStarted = Date.now();
      const permission = await requestRecordingPermissionsAsync();
      trace.permissionMs = Date.now() - permissionStarted;
      if (!permission.granted) {
        captureDiagnostic('start_error', trace, { error_code: 'permission_denied' });
        Alert.alert(tr('Microphone permission needed', 'ต้องอนุญาตให้ใช้ไมโครโฟน'), tr('Allow microphone access to record your answer.', 'อนุญาตให้ใช้ไมโครโฟนเพื่อบันทึกคำตอบของคุณ'));
        return;
      }
      if (!micHeld.current || !screenFocusedRef.current) return;
      promptPlayer.pause();
      recordingPlayer.pause();
      setRecordedUri(null);

      setFailedRecording(null);
      const audioSessionStarted = Date.now();
      // Expo's iOS recorder activates the audio session during preparation.
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });
      trace.audioSessionMs = Date.now() - audioSessionStarted;
      trace.statusAfterAudioSession = recorderDiagnostic();
      if (!micHeld.current || !screenFocusedRef.current) {
        await switchToPlayback();
        return;
      }
      // Passing the options forces iOS to create a fresh AVAudioRecorder and
      // output URL. Reusing the stopped WAV recorder fails after its file has
      // been opened for playback.
      const prepareStarted = Date.now();
      await recorder.prepareToRecordAsync(SPEAKING_RECORDING_OPTIONS);
      trace.prepareMs = Date.now() - prepareStarted;
      trace.statusAfterPrepare = recorderDiagnostic();
      if (!micHeld.current || !screenFocusedRef.current) {
        await recorder.stop();
        await switchToPlayback();
        return;
      }
      recorder.record();
      trace.statusAfterRecord = recorderDiagnostic();
      captureDiagnostic('started', trace, {
        total_start_ms: Date.now() - requestedAt,
        status_before: trace.statusBefore,
        status_after_audio_session: trace.statusAfterAudioSession,
        status_after_prepare: trace.statusAfterPrepare,
        status_after_record: trace.statusAfterRecord,
      });
      captureStage.current = 'recording';
      setPhase('recording');
    } catch (error) {
      captureDiagnostic('start_error', trace, {
        total_start_ms: Date.now() - requestedAt,
        error_message: error instanceof Error ? error.message.slice(0, 300) : 'unknown',
      });
      await switchToPlayback().catch(() => {});
      Alert.alert(
        tr('Could not record', 'บันทึกเสียงไม่ได้'),
        tr('Hold the microphone button and try again.', 'กดปุ่มไมโครโฟนค้างไว้แล้วลองอีกครั้ง')
      );
    } finally {
      if (captureStage.current === 'starting') captureStage.current = 'idle';
      setPreparing(false);
    }
  };

  const stopRecording = async () => {
    micHeld.current = false;
    if (captureStage.current !== 'recording') return;
    captureStage.current = 'stopping';
    const trace = captureTraceRef.current ?? {
      submissionId: Crypto.randomUUID(),
      recordingOrdinal: recordingOrdinalRef.current,
      requestedAt: Date.now(),
      appStateAtStart: AppState.currentState,
    };
    const stopRequestedAt = Date.now();
    try {
      const statusBeforeStop = recorderDiagnostic();
      const duration = statusBeforeStop.durationMillis;
      await recorder.stop();
      const stopMs = Date.now() - stopRequestedAt;
      const statusAfterStop = recorderDiagnostic();
      const playbackSessionStarted = Date.now();
      await switchToPlayback();
      const playbackAudioSessionMs = Date.now() - playbackSessionStarted;
      const uri = recorder.uri ?? recorder.getStatus().url;
      captureDiagnostic('stopped', trace, {
        recorded_duration_state_ms: duration,
        stop_ms: stopMs,
        playback_audio_session_ms: playbackAudioSessionMs,
        uri_present: Boolean(uri),
        status_before_stop: statusBeforeStop,
        status_after_stop: statusAfterStop,
      });
      if (!uri) throw new Error('The recording did not produce an audio file.');

      if (screenFocusedRef.current) {
        await submitRecording({ uri, file: SPEAKING_RECORDING_FILE, submissionId: trace.submissionId });
      } else {
        setPhase('prompt');
      }
    } catch (error) {
      captureDiagnostic('stop_error', trace, {
        stop_elapsed_ms: Date.now() - stopRequestedAt,
        error_message: error instanceof Error ? error.message.slice(0, 300) : 'unknown',
      });
      Alert.alert('Could not finish recording', error instanceof Error ? error.message : 'Please try again.');
      await switchToPlayback().catch(() => {});
      setPhase('prompt');
    } finally {
      captureStage.current = 'idle';
    }
  };

  const loadSampleRecording = async () => {
    const sampleUrl = activeQuestion?.question.prompt_audio_url;
    if (!sampleUrl) return;
    try {
      promptPlayer.pause();
      const sample = Asset.fromURI(sampleUrl);
      await sample.downloadAsync();
      if (!sample.localUri) throw new Error('The sample audio could not be downloaded.');
      await switchToPlayback();
      if (screenFocusedRef.current) await submitRecording({
        uri: sample.localUri,
        file: { name: 'speaking-simulator-sample.mp3', mimeType: 'audio/mpeg' },
        submissionId: Crypto.randomUUID(),
      });
    } catch (error) {
      Alert.alert(
        'Could not load sample audio',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  };

  const submitRecording = async (answer: RecordedAnswer) => {
    if (submitting.current || !session || !activeQuestion) return;
    submitting.current = true;
    setRecordedUri(answer.uri);
    setPhase('evaluating');
    setFailedRecording(null);
    const evaluationStarted = Date.now();
    try {
      const response = await evaluateSpeakingRecording({
        uri: answer.uri,
        fileName: answer.file.name,
        mimeType: answer.file.mimeType,
        sessionId: session.id,
        questionId: activeQuestion.question.id,
        clientSubmissionId: answer.submissionId,
        instructionalAttemptNumber,
        previousAttemptId,
      });
      if (__DEV__ && response.attempt.debug) {
        const evaluatorTimings = response.attempt.debug.provider_response.timings_ms;
        const clientTotalMs = Date.now() - evaluationStarted;
        console.log('[Speaking Coach] Evaluation timing summary', {
          client_total_ms: clientTotalMs,
          provider_latency_ms: response.attempt.debug.latency_ms,
          backend_stages_ms: response.attempt.debug.request_timings_ms,
          evaluator_stages_ms: evaluatorTimings,
        });
        console.log(`[SPEAKING_COACH_CAPTURE]${JSON.stringify({
          captured_at: new Date().toISOString(),
          lesson_external_id: lessonId,
          practice_type: activeQuestion.practiceSet.practice_type,
          question_id: activeQuestion.question.id,
          question_position: activeQuestion.question.lesson_position,
          client_total_ms: clientTotalMs,
          attempt: response.attempt,
          session: response.session,
        })}`);
      }
      const nextEvaluation = response.attempt.evaluation;
      posthog.capture('speaking_recording_evaluated', {
        lesson_external_id: lessonId,
        session_id: session.id,
        question_id: activeQuestion.question.id,
        practice_type: activeQuestion.practiceSet.practice_type,
        status: nextEvaluation.status,
        instructional_attempt_number: instructionalAttemptNumber,
        client_latency_ms: Date.now() - evaluationStarted,
      });
      setSession(response.session);
      setEvaluation(nextEvaluation);
      if (nextEvaluation.status === 'pass') {
        setLocallyCorrectQuestionIds((questionIds) =>
          questionIds.includes(activeQuestion.question.id)
            ? questionIds
            : [...questionIds, activeQuestion.question.id]
        );
      }
      if (nextEvaluation.status === 'retry') {
        setInstructionalAttemptNumber(2);
        setPreviousAttemptId(response.attempt.id);
      }
      setPhase(nextEvaluation.status === 'pass' ? 'correct' : 'feedback');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to evaluate this recording.';
      setFailedRecording(answer);
      setPhase('evaluation_error');
      Alert.alert(tr('Evaluation unavailable', 'ตรวจคำตอบไม่ได้'), message);
    } finally {
      submitting.current = false;
    }
  };

  if (showLessonIntro && !hasHydratedLessonLanguage) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.fullState}>
          <SpeakingCoachLoader />
        </View>
      </View>
    );
  }

  if (showLessonIntro) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ headerShown: false }} />
        <LessonRichSectionIntro
          sectionType="speaking_practice"
          language={lessonContentLanguage}
          topInset={insets.top}
          bottomInset={insets.bottom}
          position={sectionPosition}
          total={sectionTotal}
          onContinue={() => setShowLessonIntro(false)}
          onClose={() => router.back()}
        />
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.fullState}>
          <SpeakingCoachLoader />
        </View>
      </View>
    );
  }

  if (loadError || !activeQuestion || !session) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + theme.spacing.lg }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <PageLoadingState
          language={screenLanguage}
          showImage={false}
          errorTitle={tr('Speaking coach unavailable', 'ไม่สามารถเปิดการฝึกพูดได้')}
          errorBody={loadError || tr('This lesson has no speaking questions.', 'บทเรียนนี้ยังไม่มีคำถามฝึกพูด')}
        />
        <View style={styles.errorActions}>
          <Button language={screenLanguage} title={lessonMode ? tr('Back to lesson', 'กลับไปบทเรียน') : resourceMode ? tr('Back to Speaking Practice', 'กลับไปฝึกพูด') : tr('Back to profile', 'กลับไปโปรไฟล์')} variant="outline" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  const renderLessonControls = () => (
    <>
      <View style={styles.topBar}>
        <View style={styles.screenTitleBlock}>
          <AppText variant="caption" style={styles.screenEyebrow}>SPEAKING COACH TEST</AppText>
          <AppText variant="body" style={styles.selectedLessonTitle}>Lesson {lessonOptionLabel(lessonId)}</AppText>
        </View>
        <View style={styles.topBarActions}>
          {!showWelcome ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start a new speaking coach test session"
              disabled={lessonSelectionDisabled}
              onPress={() => void retestInFreshSession()}
              style={({ pressed }) => [
                styles.newSessionButton,
                pressed && phase !== 'recording' && phase !== 'evaluating' ? styles.newSessionButtonPressed : null,
                phase === 'recording' || phase === 'evaluating' ? styles.newSessionButtonDisabled : null,
              ]}
            >
              <MaterialIcons name="refresh" size={17} color={theme.colors.accent} />
              <AppText variant="caption" style={styles.newSessionLabel}>New session</AppText>
            </Pressable>
          ) : null}
          <Pressable motionDisabled accessibilityRole="button" accessibilityLabel="Close speaking coach" onPress={() => router.back()} style={styles.closeButton}>
            <MaterialIcons name="close" size={28} color={theme.colors.text} />
          </Pressable>
        </View>
      </View>

      <View style={styles.lessonSelector}>
        {lessonOptionsLoading ? (
          <View style={styles.selectorLoadingRow}>
            <ActivityIndicator size="small" color={theme.colors.accent} />
            <AppText variant="caption">Loading available lessons…</AppText>
          </View>
        ) : lessonOptionsError ? (
          <AppText variant="caption" style={styles.selectorError}>{lessonOptionsError}</AppText>
        ) : (
          <>
            <View style={styles.selectorRow}>
              <AppText variant="caption" style={styles.selectorLabel}>LEVEL</AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.selectorChips}>
                {levelOptions.map((level) => (
                  <Pressable
                    key={level}
                    disabled={lessonSelectionDisabled}
                    onPress={() => setSelectedLevel(level)}
                    style={[
                      styles.lessonChip,
                      level === selectedLevel ? styles.lessonChipActive : null,
                      lessonSelectionDisabled ? styles.lessonChipDisabled : null,
                    ]}
                  >
                    <AppText variant="caption">Level {level}</AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
            <View style={styles.selectorRow}>
              <AppText variant="caption" style={styles.selectorLabel}>LESSON</AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.selectorChips}>
                {lessonsForSelectedLevel.map((option) => (
                  <Pressable
                    key={option.id}
                    disabled={lessonSelectionDisabled}
                    onPress={() => setLessonId(option.lesson_external_id)}
                    style={[
                      styles.lessonChip,
                      option.lesson_external_id === lessonId ? styles.lessonChipActive : null,
                      lessonSelectionDisabled ? styles.lessonChipDisabled : null,
                    ]}
                  >
                    <AppText variant="caption">{lessonOptionLabel(option.lesson_external_id)}</AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </>
        )}
      </View>
    </>
  );

  const renderGuidedHeader = () => {
    const progress = !showWelcome && (
      <PracticeProgress position={showScore ? questions.length : questionIndex + 1} total={questions.length} />
    );
    return (
      <View style={styles.guidedHeader}>
        <View style={styles.headerRow}>
          {lessonMode ? progress : (
            <View style={styles.inlineRow}>
              <MaterialIcons name="track-changes" size={20} />
              <AppText language={screenLanguage} style={styles.headerTitle}>{tr('Speaking Practice', 'ฝึกพูด')}</AppText>
            </View>
          )}
          <Pressable motionDisabled accessibilityRole="button" accessibilityLabel={tr('Close', 'ปิด')} onPress={() => router.back()} style={styles.closeButton}>
            <MaterialIcons name="close" size={24} color={theme.colors.text} />
          </Pressable>
        </View>
        {!lessonMode && progress}
      </View>
    );
  };

  if (showWelcome) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <Stack.Screen options={{ headerShown: false }} />
        {resourceMode ? renderGuidedHeader() : renderLessonControls()}
        <ScrollView
          style={styles.welcomeScroll}
          contentContainerStyle={[
            styles.welcomeScrollContent,
            { paddingBottom: Math.max(theme.spacing.lg, insets.bottom + theme.spacing.md) },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.welcomeHero}>
            <Image
              source={pailinTimeToSpeakImage}
              contentFit="contain"
              style={styles.welcomeHeroImage}
              accessibilityLabel={tr('Pailin inviting you to speak', 'ไพลินชวนคุณมาฝึกพูด')}
            />
            <AppText language={screenLanguage} variant="title" style={styles.welcomeTitle}>{tr('Time to speak', 'ได้เวลาฝึกพูด')}</AppText>
            <AppText language={screenLanguage} variant="body" style={styles.welcomeSubtitle}>
              {tr(
                `Put what you learned into practice\nby speaking out loud.`,
                `นำสิ่งที่เรียนมาใช้จริง\nด้วยการพูดออกเสียง`
              )}
            </AppText>
          </View>

          <View style={styles.welcomePracticeTimeline}>
            {lesson?.practice_sets.map((set, index) => (
              <WelcomePracticeCard key={set.id} step={index + 1} practiceType={set.practice_type} language={screenLanguage} />
            ))}
          </View>

          <View style={styles.welcomeActions}>
            <View style={styles.welcomeReminder}>
              <Image source={lightBulbImage} contentFit="contain" style={styles.welcomeReminderIcon} />
              <AppText language={screenLanguage} variant="caption" style={styles.welcomeReminderText}>
                {tr('Make sure you’re in a quiet place and speak clearly!', 'ควรอยู่ในที่เงียบและพูดให้ชัดเจน')}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr('Start speaking', 'เริ่มฝึกพูด')}
              onPress={startFromWelcome}
              style={({ pressed }) => [styles.welcomeStartButton, pressed ? styles.welcomeStartButtonPressed : null]}
            >
              <Image source={microphoneWhiteImage} contentFit="contain" style={styles.welcomeStartIcon} />
              <AppText language={screenLanguage} variant="caption" style={styles.welcomeStartLabel}>{tr('START SPEAKING!', 'เริ่มฝึกพูด!')}</AppText>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  const { practiceSet, question } = activeQuestion;
  const isCompletedQuestion = session.completed_question_ids.includes(question.id);
  const unclearAudioCount = session.consecutive_unclear_audio_count;
  const unclearAudioLimitReached = evaluation?.status === 'unclear_audio'
    && unclearAudioCount >= session.unclear_audio_retry_limit;
  const unclearAudioNeedsGuidance = evaluation?.status === 'unclear_audio'
    && unclearAudioCount >= 3;
  const unclearAudioFeedback = unclearAudioLimitReached
    ? tr('We’re unable to check another recording for this question. You can skip it or exit practice.', 'เราไม่สามารถตรวจเสียงบันทึกอื่นสำหรับคำถามนี้ได้ คุณสามารถข้ามหรือออกจากการฝึกได้')
    : unclearAudioNeedsGuidance
      ? tr('We’re still unable to hear your audio. Try moving somewhere quieter and make sure your microphone isn’t covered.', 'เรายังได้ยินเสียงไม่ชัด ลองไปที่เงียบกว่านี้และตรวจว่าไมโครโฟนไม่ได้ถูกบัง')
      : tr('I couldn’t confidently understand that. Please record it one more time.', 'ยังฟังไม่ชัดเจน กรุณาบันทึกเสียงอีกครั้ง');
  const renderExercise = () => {
    const open = practiceSet.practice_type === 'open';
    const translation = practiceSet.practice_type === 'translation';
    const result = phase === 'correct' || phase === 'feedback' ? evaluation : null;
    const unclear = result?.status === 'unclear_audio';
    const correct = result?.status === 'pass';
    const graded = Boolean(result && !unclear);
    const recording = phase === 'recording';
    const busy = recording || preparing || skipPending;
    const completed = isCompletedQuestion && phase === 'prompt';
    const canRecord = !completed && !graded && !unclearAudioLimitReached;
    const retry = result?.status === 'retry';
    const example = question.examples[0];
    const tip = th ? practiceSet.tip_th || practiceSet.tip_en : practiceSet.tip_en || practiceSet.tip_th;
    const issue = result?.displayed_issues[0];
    const title = unclear ? tr('Didn’t catch that!', 'ฟังไม่ชัดเลย!')
      : correct ? tr('Correct!', 'ถูกต้อง!')
      : graded ? tr('Not quite!', 'เกือบแล้ว!')
      : open ? tr('Answer the question!', 'ตอบคำถาม!')
      : translation ? tr('Let’s translate!', 'มาแปลกัน!')
      : tr('Listen, then repeat!', 'ฟังแล้วพูดตาม!');
    const detail = unclear ? (unclearAudioNeedsGuidance || unclearAudioLimitReached ? unclearAudioFeedback : tr('Could you say it one more time?', 'ช่วยพูดอีกครั้งได้ไหม'))
      : correct ? (open || translation ? tr('Great answer!', 'ตอบได้ดีมาก!') : tr('Great pronunciation!', 'ออกเสียงได้ดีมาก!'))
      : result ? (th ? issue?.description_th || result.feedback_th : issue?.description_en) || result.feedback_en
      : open ? tip || tr('Answer in English.', 'ตอบเป็นภาษาอังกฤษ')
      : translation ? tr('Tell me how you’d say this in English.', 'พูดประโยคนี้เป็นภาษาอังกฤษ')
      : tr('Try to match my pronunciation.', 'ลองออกเสียงตามไพลิน');

    const playback = (learner: boolean, label?: string) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label || tr('Listen to Pailin', 'ฟังเสียงไพลิน')}
        disabled={busy}
        onPress={learner ? toggleRecordingAudio : togglePromptAudio}
        style={label ? styles.audioPill : styles.audioCircle}
      >
        <MaterialIcons name={(learner ? recordingPlayerStatus : promptPlayerStatus).playing ? 'pause' : 'volume-up'} size={label ? 20 : 25} color={label ? practiceColors.text : practiceColors.checkButton} />
        {label && <AppText language={screenLanguage} style={styles.controlLabel}>{label}</AppText>}
      </Pressable>
    );

    const showSkip = !correct && !completed && result?.status !== 'continue_with_correction' && !recording;
    const primaryLabel = unclearAudioLimitReached ? tr('EXIT PRACTICE', 'ออกจากการฝึก')
      : retry ? tr('TRY AGAIN', 'ลองอีกครั้ง') : tr('CONTINUE', 'ไปต่อ');
    const primaryAction = () => {
      if (unclearAudioLimitReached) router.back();
      else if (retry) setPhase('prompt');
      else advanceSpeakingPractice(session);
    };

    return (
      <View style={styles.speakingExperience}>
        <ScrollView style={styles.pronunciationScroll} contentContainerStyle={styles.exerciseContent} showsVerticalScrollIndicator={false}>
          {!guidedMode && <PracticeProgress position={questionIndex + 1} total={questions.length} />}
          <SpeakingBanner language={screenLanguage} title={title} detail={detail}
            outcome={unclear ? 'unclear' : correct ? 'correct' : graded ? 'incorrect' : 'prompt'} />
          <View style={[styles.promptArea, open && styles.openPromptArea, graded && styles.gradedPromptArea]}>
            {open && question.prompt_audio_url && playback(false)}
            <AppText language={translation ? 'th' : 'en'} style={styles.promptTitle}>{translation ? question.prompt_th : question.prompt_en}</AppText>
            {!translation && question.prompt_th && <AppText language="th" style={styles.promptTranslation}>{question.prompt_th}</AppText>}
            <View style={styles.inlineRow}>
              {!open && question.prompt_audio_url && (!translation || graded) && playback(false, graded ? tr('Pailin', 'ไพลิน') : undefined)}
              {graded && recordedUri && playback(true, tr('You', 'คุณ'))}
            </View>
            {open && !graded && example?.en && (
              <>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: showExample }} onPress={() => setShowExample(!showExample)} style={styles.inlineRow}>
                  <MaterialIcons name="visibility" size={15} color={practiceColors.checkButton} />
                  <AppText language={screenLanguage} style={styles.textLink}>{showExample ? tr('Hide example answer', 'ซ่อนตัวอย่างคำตอบ') : tr('Example answer', 'ตัวอย่างคำตอบ')}</AppText>
                </Pressable>
                {showExample && <View style={styles.exampleCopy}>
                  <AppText style={styles.controlLabel}>{example.en}</AppText>
                  {example.th && <AppText language="th" style={styles.bannerDetail}>{example.th}</AppText>}
                </View>}
              </>
            )}
          </View>
        </ScrollView>
        <View style={[styles.speakingFooter, { paddingBottom: Math.max(10, insets.bottom + 6) }]}>
          {canRecord && <SpeakingMicrophone language={screenLanguage} recording={recording} disabled={skipPending}
            onPressIn={startRecording} onPressOut={stopRecording} />}
          {__DEV__ && !guidedMode && canRecord && !busy && question.prompt_audio_url && (
            <Button title="Use sample audio (Simulator)" variant="outline" onPress={loadSampleRecording} />
          )}
          {completed && <Button language={screenLanguage} title={tr('Retest in a fresh session', 'ทดสอบใหม่ในรอบใหม่')} onPress={retestInFreshSession} />}
          {(graded || unclearAudioLimitReached) && <Pressable accessibilityRole="button" disabled={skipPending} onPress={primaryAction} style={[styles.conversationResultButton, { backgroundColor: correct ? '#B9E671' : practiceColors.checkButton }]}>
            <AppText language={screenLanguage} style={[styles.conversationResultButtonLabel, { color: correct ? practiceColors.text : '#FFF' }]}>{primaryLabel}</AppText>
          </Pressable>}
          {(showSkip || recording) && <View style={styles.skipSlot}>
            {showSkip && <Pressable accessibilityRole="button" disabled={busy} onPress={skipCurrentQuestion} style={styles.conversationResultSkipButton}>
              <AppText language={screenLanguage} style={styles.conversationResultSkipLabel}>{skipPending ? tr('SKIPPING…', 'กำลังข้าม…') : tr('SKIP', 'ข้าม')}</AppText>
            </Pressable>}
          </View>}
        </View>
      </View>
    );
  };

  const renderScore = () => {
    const { correct, total, lowScore } = speakingPracticeScore(questions, session, locallyCorrectQuestionIds);
    return (
      <ScrollView
        style={styles.setCompletionScroll}
        contentContainerStyle={[
          styles.setCompletionContent,
          { paddingBottom: Math.max(24, insets.bottom + 18) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.completionHero}>
          <AppText language={screenLanguage} style={styles.promptTitle}>{lowScore ? tr('Nice try!', 'พยายามได้ดีมาก!') : tr('Wow, nice work!', 'เก่งมาก!')}</AppText>
          <Image source={lowScore ? pailinTryAgainImage : pailinGoodJobImage} contentFit="contain" style={styles.completionImage} />
          <View style={styles.completionScore}>
            <AppText language={screenLanguage} style={styles.promptTitle}>{correct} / {total} {tr('correct', 'ถูกต้อง')}</AppText>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={advancePending}
          onPress={lessonMode ? finishLessonFromSpeaking : () => router.back()}
          style={({ pressed }) => [
            styles.setCompletionButton,
            lessonMode && styles.lessonFinishButton,
            pressed && styles.welcomeStartButtonPressed,
          ]}
        >
          <AppText
            variant="caption"
            style={styles.setCompletionButtonLabel}>
            {lessonMode
                ? tr('FINISH LESSON', 'จบบทเรียน')
                : resourceMode
                  ? tr('BACK TO SPEAKING PRACTICE', 'กลับไปฝึกพูด')
                  : tr('FINISH LESSON!', 'จบบทเรียน!')}
          </AppText>
          {(!guidedMode || lessonMode) ? (
            <Image source={celebrateWhiteImage} contentFit="contain" style={styles.setCompletionButtonIcon} />
          ) : null}
        </Pressable>
      </ScrollView>
    );
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false }} />
      {guidedMode ? renderGuidedHeader() : renderLessonControls()}

      {showScore ? (
        renderScore()
      ) : phase === 'evaluating' ? (
        <View style={styles.fullState}><SpeakingCoachLoader /></View>
      ) : phase === 'evaluation_error' && failedRecording ? (
        <View style={styles.fullState}>
          <AppText language={screenLanguage} style={styles.bannerTitle}>{tr('Couldn’t check your recording', 'ตรวจเสียงบันทึกไม่ได้')}</AppText>
          <Button language={screenLanguage} title={tr('TRY AGAIN', 'ลองอีกครั้ง')} onPress={() => void submitRecording(failedRecording)} />
        </View>
      ) : (
        renderExercise()
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  guidedHeader: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 18, paddingBottom: 8 },
  headerRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  progressTrack: { flexGrow: 1, height: 10, maxHeight: 10, borderWidth: 1.5, borderColor: practiceColors.text, borderRadius: 8, backgroundColor: 'white', overflow: 'hidden' },
  progressFill: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: practiceColors.checkButton },
  ...speakingStyles,
  completionHero: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
  completionImage: { width: 142, height: 142 },
  completionScore: { ...practiceNeoShadowStyle, backgroundColor: 'white', borderRadius: 40, paddingHorizontal: 28, paddingVertical: 8, marginTop: -10, boxShadow: '5px 6px 0px #BCECFF, 5px 6px 0px 1.5px #1E1E1E' },

  screen: { flex: 1, backgroundColor: '#F5F8FC' },
  welcomeScroll: { flex: 1 },
  welcomeScrollContent: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  welcomeHero: { alignItems: 'center' },
  welcomeHeroImage: { width: 190, height: 150 },
  welcomeTitle: {
    marginTop: 2,
    fontSize: 24,
    lineHeight: 32,
    fontWeight: theme.typography.weights.bold,
    textAlign: 'center',
  },
  welcomeSubtitle: {
    marginTop: 2,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  welcomePracticeTimeline: {
    width: '100%',
    maxWidth: 350,
    alignSelf: 'center',
    marginTop: 40,
    gap: 18,
  },
  welcomePracticeRow: {
    minHeight: 118,
    flexDirection: 'row',
    position: 'relative',
  },
  welcomeStepBadge: {
    position: 'absolute',
    left: 0,
    top: 8,
    zIndex: 1,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: '#BDEAFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeStepNumber: { fontSize: 15, lineHeight: 20 },
  welcomePracticeCard: {
    flex: 1,
    minHeight: 118,
    marginLeft: 17,
    borderWidth: theme.borderWidths.primaryCard,
    borderColor: theme.colors.border,
    borderRadius: 10,
    backgroundColor: theme.colors.surface,
    paddingLeft: 30,
    paddingRight: 16,
    paddingVertical: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  welcomePracticeCopy: { flex: 1, alignSelf: 'stretch', justifyContent: 'center', gap: 7 },
  welcomePracticeTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: theme.typography.weights.bold,
  },
  welcomePracticeDescription: { fontSize: 12, lineHeight: 18 },
  welcomePracticeIcon: { width: 50, height: 50 },
  welcomeActions: {
    width: '100%',
    marginTop: 'auto',
    paddingTop: 62,
    gap: 24,
  },
  welcomeReminder: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#A9E64D',
    borderRadius: 6,
    backgroundColor: '#F0FFD9',
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  welcomeReminderIcon: { width: 15, height: 15 },
  welcomeReminderText: { color: '#70766A', fontSize: 10, lineHeight: 15, textAlign: 'center' },
  welcomeStartButton: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#14213B',
    borderRadius: 26,
    backgroundColor: '#2F6EEA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: theme.spacing.lg,
    boxShadow: '4px 4px 0px #14213B',
  },
  welcomeStartButtonPressed: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
    boxShadow: '2px 2px 0px #14213B',
  },
  welcomeStartIcon: { width: 17, height: 17 },
  welcomeStartLabel: {
    color: theme.colors.surface,
    ...theme.typography.buttonLabel,
  },
  setCompletionScroll: { flex: 1 },
  setCompletionContent: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 28,
    paddingTop: 2,
  },
  setCompletionButton: {
    width: '100%',
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#14213B',
    borderRadius: 26,
    backgroundColor: '#2F6EEA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: theme.spacing.lg,
    boxShadow: '4px 4px 0px #14213B',
  },
  lessonFinishButton: {
    borderWidth: 1.5,
    borderColor: theme.colors.border,
  },
  setCompletionButtonLabel: {
    color: theme.colors.surface,
    ...theme.typography.buttonLabel,
  },
  setCompletionButtonIcon: { width: 16, height: 16 },
  speakingExperience: { flex: 1 },
  pronunciationScroll: { flex: 1 },
  topBar: { minHeight: 64, paddingHorizontal: theme.spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  screenTitleBlock: { gap: 1 },
  screenEyebrow: { color: theme.colors.accent, fontWeight: theme.typography.weights.bold, letterSpacing: 0.5 },
  selectedLessonTitle: { fontWeight: theme.typography.weights.semibold },
  lessonSelector: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md },
  selectorRow: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  selectorLabel: { width: 52, color: '#66717D', fontWeight: theme.typography.weights.bold, fontSize: 10, letterSpacing: 0.6 },
  selectorChips: { alignItems: 'center', gap: theme.spacing.xs, paddingRight: theme.spacing.md },
  selectorLoadingRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm },
  selectorError: { minHeight: 38, color: theme.colors.error, textAlign: 'center' },
  lessonChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: theme.radii.xl, borderWidth: 1, borderColor: '#C9D2DC', backgroundColor: theme.colors.surface },
  lessonChipActive: { borderColor: theme.colors.accent, backgroundColor: theme.colors.accentMuted },
  lessonChipDisabled: { opacity: 0.5 },
  topBarActions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  newSessionButton: { minHeight: 36, paddingHorizontal: 10, borderRadius: theme.radii.xl, borderWidth: 1, borderColor: theme.colors.accent, backgroundColor: theme.colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  newSessionButtonPressed: { backgroundColor: theme.colors.accentMuted },
  newSessionButtonDisabled: { opacity: 0.4 },
  newSessionLabel: { color: theme.colors.accent, fontWeight: theme.typography.weights.semibold },
  closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fullState: { flex: 1, maxWidth: 520, width: '100%', alignSelf: 'center', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.lg, paddingHorizontal: theme.spacing.xl, paddingBottom: 80 },
  errorActions: { padding: theme.spacing.lg },
});
