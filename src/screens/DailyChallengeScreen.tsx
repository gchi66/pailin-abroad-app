import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line } from 'react-native-svg';

import pailinQuestion from '@/assets/images/daily-challenge/challenge-question-pailin.webp';
import lightning from '@/assets/images/daily-challenge/challenge-streak-lightning.png';
import { prefetchResolvedLesson } from '@/src/api/lessons';
import { answerDailyChallengeGrammarItem, answerDailyChallengeItem, evaluateDailyChallengeSpeakingItem, fetchDailyChallengeAudioUrl, replaceDailyChallengeSpeakingItem, startDailyChallenge, fetchDailyChallengePreviewSpeakingQuestion, evaluateDailyChallengePreviewSpeakingItem, type DailyChallengeSpeakingRetry, type DailyChallengeItem, type DailyChallengeSession } from '@/src/api/daily-challenge';
import { DailyChallengeGrammarQuestion, type GrammarAnswer } from '@/src/components/daily-challenge/DailyChallengeGrammarQuestion';
import { DAILY_SPEAKING_FILE, DailyChallengeSpeakingQuestion } from '@/src/components/daily-challenge/DailyChallengeSpeakingQuestion';
import { SpeakingCoachLoader } from '@/src/components/speaking/SpeakingCoachLoader';
import type { SpeakingEvaluation } from '@/src/types/speaking-coach';
import { DailyChallengeCompletion } from '@/src/components/daily-challenge/DailyChallengeCompletion';
import { PracticeAnswerFooter } from '@/src/components/practice/PracticeExerciseUI';
import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { ResponsivePageShell } from '@/src/components/ui/ResponsivePageShell';
import { useAnswerFeedbackSound } from '@/src/hooks/use-answer-feedback-sound';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { posthog } from '@/src/config/posthog';
import { DAILY_CHALLENGE_AUDIO_PREVIEW, fetchDailyChallengePreviewAudioUrl } from '@/src/lib/daily-challenge-audio-preview';
import { PREVIEW_WORDS, previewItem, previewSession, previewAnswerSession, previewGrammarAnswer, previewVocabulary, previewSpeaking, previewCompletedStreak, previewJudgment } from '@/src/lib/daily-challenge-preview';
import { waitForAudioLoaded } from '@/src/lib/audio-playback';
import { activatePlaybackAudioSession } from '@/src/lib/audio-session';
import { setLessonLibrarySelection } from '@/src/lib/lesson-library-selection';
import { theme } from '@/src/theme/theme';

const BLUE = '#3CBFF2';
const GREEN = '#B9E671';
const RED = '#FF9C9C';
export function DailyChallengeScreen({ preview = false, previewAudioOnly = false, previewInitialStreak = 7 }: { preview?: boolean; previewAudioOnly?: boolean; previewInitialStreak?: number }) {
  const router = useRouter();
  const [previewToolsOpen, setPreviewToolsOpen] = useState(false);
  const [previewCaptureBusy, setPreviewCaptureBusy] = useState(false);
  const [previewNavigating, setPreviewNavigating] = useState(false);
  const previewNavigation = useRef(false);
  const [previewStreakCount, setPreviewStreakCount] = useState(previewInitialStreak);
  const simulatedStreak = useMemo(() => preview ? previewCompletedStreak(previewStreakCount) : undefined, [preview, previewStreakCount]);
  const [previewSpeakingOutcome, setPreviewSpeakingOutcome] = useState<'real' | 'pass' | 'retry' | 'incorrect' | 'unclear' | 'error'>('real');
  const [previewRun, setPreviewRun] = useState(0);
  const [previewSpeakingSource, setPreviewSpeakingSource] = useState<{ key: string; id: string } | null>(null);
  const insets = useSafeAreaInsets();
  const { uiLanguage } = useUiLanguage();
  const th = uiLanguage === 'th';
  const playAnswerFeedbackSound = useAnswerFeedbackSound();
  const [session, setSession] = useState<DailyChallengeSession | null>(() => preview ? previewSession(previewAudioOnly) : null);
  const [nextSession, setNextSession] = useState<DailyChallengeSession | null>(null);
  const [shownItem, setShownItem] = useState<DailyChallengeItem | null>(() => preview ? (previewAudioOnly ? DAILY_CHALLENGE_AUDIO_PREVIEW : previewItem(1)) : null);
  const [selected, setSelected] = useState<string | null>(null);
  const [grammarAnswer, setGrammarAnswer] = useState<GrammarAnswer>('');
  const [speakingError, setSpeakingError] = useState<string | null>(null);
  const [evaluatingSpeaking, setEvaluatingSpeaking] = useState(false);
  const [speakingRetryKey, setSpeakingRetryKey] = useState(0);
  const [speakingState, setSpeakingState] = useState<{ attempt: number; unclearCount: number; previous: Partial<SpeakingEvaluation> | null }>({ attempt: 1, unclearCount: 0, previous: null });
  const [previewScore, setPreviewScore] = useState<number | null>(null);
  const [needsRewrite, setNeedsRewrite] = useState(false);
  const [reviewExpanded, setReviewExpanded] = useState(false);
  const [answer, setAnswer] = useState<DailyChallengeSession['last_answer']>(null);
  const [busy, setBusy] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startRetryKey, setStartRetryKey] = useState(0);
  const player = useRef<AudioPlayer | null>(null);
  const audioSubscription = useRef<{ remove: () => void } | null>(null);
  const audioRequestId = useRef(0);
  const audioItemId = useRef<string | null>(null);
  const audioFinished = useRef(false);
  const capturedCompletionId = useRef<string | null>(null);

  useEffect(() => {
    if (typeof answer?.is_correct === 'boolean' && !answer.requires_rewrite && answer.evaluation?.status !== 'unclear_audio') void playAnswerFeedbackSound(answer.is_correct);
  }, [answer, playAnswerFeedbackSound]);

  useEffect(() => {
    if (!preview) posthog.capture('daily_challenge_opened');
  }, [preview]);

  const captureCompletion = (result: DailyChallengeSession) => {
    if (preview || result.status !== 'completed' || capturedCompletionId.current === result.session_id) return;
    capturedCompletionId.current = result.session_id;
    posthog.capture('daily_challenge_completed', {
      session_id: result.session_id,
      level: result.level,
      score: result.results?.filter((item) => item.is_correct).length ?? 0,
      total_questions: result.total_count,
    });
  };

  useEffect(() => {
    if (preview) {
      return () => {
        audioRequestId.current += 1;
        audioSubscription.current?.remove(); audioSubscription.current = null;
        player.current?.remove(); player.current = null;
      };
    }
    let active = true;
    startDailyChallenge().then((value) => {
      if (active) {
        setSession(value); setShownItem(value.current_item);
        if (value.current_item?.type === 'speaking') {
          const item = value.current_item;
          setSpeakingState({ attempt: item.instructional_attempt_number ?? 1, unclearCount: item.unclear_audio_count ?? 0, previous: item.previous_evaluation ?? null });
          const feedback = item.last_evaluation ?? item.previous_evaluation;
          if (feedback) setAnswer({ item_id: item.id, is_correct: false, evaluation: feedback,
            feedback_en: feedback.feedback_en, feedback_th: feedback.feedback_th,
            requires_retry: true, retry_allowed: (item.unclear_audio_count ?? 0) < 5 });
        }
        posthog.capture('daily_challenge_session_opened', {
          session_id: value.session_id,
          status: value.status,
          completed_questions: value.completed_count,
          level: value.level,
        });
      }
    }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not start the challenge.'); });
    return () => {
      active = false;
      audioRequestId.current += 1;
      audioSubscription.current?.remove(); audioSubscription.current = null;
      player.current?.remove(); player.current = null;
    };
  }, [preview, startRetryKey]);

  const leave = () => router.replace(preview ? '/(tabs)/account/profile' : '/(tabs)');
  const handleClose = () => {
    if (preview) { leave(); return; }
    if (!session || session.status !== 'in_progress') { leave(); return; }
    const minutes = Math.max(0, Math.ceil((new Date(session.deadline_at).getTime() - Date.now()) / 60000));
    const timeLeft = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
    Alert.alert(
      th ? 'ทำ Daily Challenge ต่อไหม?' : 'Finish your Daily Challenge?',
      th ? `เหลือเวลา ${timeLeft} ก่อน 22:00 น. คุณกลับมาทำต่อได้` : `You have ${timeLeft} until 10 PM. Your progress will be saved.`,
      [
        { text: th ? 'ทำต่อ' : 'Continue Daily Challenge', style: 'cancel' },
        { text: th ? 'ทำทีหลัง' : 'Finish Later', onPress: leave },
      ],
    );
  };

  const pronunciationPreviewId = preview && shownItem?.type === 'speaking' && shownItem.practice_type === 'pronunciation' ? shownItem.id : null;
  useEffect(() => {
    if (!pronunciationPreviewId?.startsWith('preview-') || previewSpeakingOutcome === 'real') return;
    let active = true;
    const vocab = previewVocabulary(1);
    if (vocab.type !== 'vocab') return;
    void fetchDailyChallengePreviewAudioUrl(vocab).then(url => {
      if (active) setShownItem(item => item?.type === 'speaking' && item.id === pronunciationPreviewId ? { ...item, prompt_audio_url: url } : item);
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load the pronunciation prompt.'); });
    return () => { active = false; };
  }, [pronunciationPreviewId, previewRun, previewSpeakingOutcome]);

  const realPreviewSpeakingType = preview && previewSpeakingOutcome === 'real' && shownItem?.type === 'speaking' ? shownItem.practice_type : null;
  const realPreviewSpeakingKey = realPreviewSpeakingType ? `${realPreviewSpeakingType}:${previewRun}` : null;
  const previewSpeakingReady = !realPreviewSpeakingKey || (previewSpeakingSource?.key === realPreviewSpeakingKey && previewSpeakingSource.id === shownItem?.id);
  useEffect(() => {
    if (!realPreviewSpeakingType || !realPreviewSpeakingKey || (previewSpeakingSource?.key === realPreviewSpeakingKey && previewSpeakingSource.id === shownItem?.id)) return;
    let active = true;
    void fetchDailyChallengePreviewSpeakingQuestion(realPreviewSpeakingType).then(item => {
      if (active) { setPreviewSpeakingSource({ key: realPreviewSpeakingKey, id: item.id }); setShownItem(item); setSession(previous => previous ? { ...previous, current_item: item } : previous); setError(null); }
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load speaking practice.'); });
    return () => { active = false; };
  }, [realPreviewSpeakingType, realPreviewSpeakingKey, previewSpeakingSource, shownItem?.id]);

  const handleAudio = async () => {
    if (!shownItem || (shownItem.type !== 'vocab' && shownItem.type !== 'grammar')) return;
    const itemId = shownItem.id;
    const requestId = ++audioRequestId.current;
    if (audioPlaying) {
      player.current?.pause();
      setAudioPlaying(false);
      return;
    }
    setAudioPlaying(true);
    try {
      if (player.current && audioItemId.current === itemId && player.current.isLoaded) {
        await activatePlaybackAudioSession();
        if (audioRequestId.current !== requestId) return;
        if (audioFinished.current) {
          await player.current.seekTo(0);
          audioFinished.current = false;
        }
        if (audioRequestId.current !== requestId) return;
        player.current.play();
        return;
      }
      audioSubscription.current?.remove(); audioSubscription.current = null;
      player.current?.remove(); player.current = null;
      audioItemId.current = itemId;
      audioFinished.current = false;
      const source = await (preview ? fetchDailyChallengePreviewAudioUrl(shownItem) : fetchDailyChallengeAudioUrl(shownItem));
      if (audioRequestId.current !== requestId) return;
      await activatePlaybackAudioSession();
      if (audioRequestId.current !== requestId) return;
      const nextPlayer = createAudioPlayer(source, { updateInterval: 250, downloadFirst: true, keepAudioSessionActive: true });
      player.current = nextPlayer;
      audioSubscription.current = nextPlayer.addListener('playbackStatusUpdate', (status) => {
        if (player.current !== nextPlayer) return;
        if (status.didJustFinish) {
          audioFinished.current = true;
          setAudioPlaying(false);
        }
      });
      if (!await waitForAudioLoaded(nextPlayer, () => audioRequestId.current === requestId)) return;
      await nextPlayer.seekTo(0);
      if (audioRequestId.current !== requestId) return;
      nextPlayer.play();
    } catch (cause) {
      if (audioRequestId.current === requestId) {
        setAudioPlaying(false);
        Alert.alert(th ? 'เล่นเสียงไม่ได้' : 'Audio unavailable', cause instanceof Error ? cause.message : '');
      }
    }
  };

  const handleCheckVocabulary = async () => {
    if (!shownItem || shownItem.type !== 'vocab' || !selected || answer || busy) return;
    player.current?.pause(); setAudioPlaying(false);
    const choice = selected;
    if (preview && session) {
      const correctOption = PREVIEW_WORDS[shownItem.position - 1].correct;
      const result = previewAnswerSession(session, shownItem, {
        item_id: shownItem.id, selected_option: choice, is_correct: choice === correctOption, correct_option: correctOption,
      });
      setNextSession(result);
      setAnswer(result.last_answer);
      return;
    }
    setBusy(true);
    try {
      const result = await answerDailyChallengeItem(shownItem.id, choice);
      captureCompletion(result);
      setNextSession(result);
      setAnswer(result.last_answer);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your answer.');
    } finally { setBusy(false); }
  };

  const handleGrammarSubmit = async () => {
    if (!shownItem || shownItem.type !== 'grammar' || answer || busy) return;
    player.current?.pause(); setAudioPlaying(false);
    setBusy(true);
    try {
      if (preview && session) {
        const grading = previewGrammarAnswer(shownItem, grammarAnswer);
        if (grading.requires_rewrite) { setNeedsRewrite(true); return; }
        const result = previewAnswerSession(session, shownItem, grading);
        setNextSession(result); setAnswer(result.last_answer);
      } else {
        const result = await answerDailyChallengeGrammarItem(shownItem.id, grammarAnswer);
        if (result.last_answer?.requires_rewrite) { setNeedsRewrite(true); return; }
        captureCompletion(result);
        setNextSession(result); setAnswer(result.last_answer);
      }
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not check your answer.');
    } finally { setBusy(false); }
  };

  const handleContinue = () => {
    if (!nextSession) return;
    audioRequestId.current += 1;
    audioSubscription.current?.remove(); audioSubscription.current = null;
    player.current?.remove(); player.current = null;
    audioItemId.current = null;
    audioFinished.current = false;
    setAudioPlaying(false);
    setSession(nextSession);
    setShownItem(nextSession.current_item);
    setNextSession(null);
    setSelected(null);
    setGrammarAnswer('');
    setSpeakingError(null);
    setSpeakingRetryKey(0);
    setSpeakingState({ attempt: 1, unclearCount: 0, previous: null });
    setNeedsRewrite(false);
    setReviewExpanded(false);
    setAnswer(null);
  };

  const resetPreview = async (item: DailyChallengeItem | null = previewItem(1)) => {
    if (!preview || busy || previewCaptureBusy || previewNavigation.current) return;
    previewNavigation.current = true;
    setPreviewNavigating(true);
    try {
      audioRequestId.current += 1;
      player.current?.pause();
      audioSubscription.current?.remove(); audioSubscription.current = null;
      player.current?.remove(); player.current = null;
      audioItemId.current = null; audioFinished.current = false;
      await playAnswerFeedbackSound.stop();
      const value = previewSession();
      setSession(item ? { ...value, current_item: item } : { ...value, status: 'completed', current_item: null, completed_count: 5,
        results: Array.from({ length: 5 }, (_, index) => ({ position: index + 1, is_correct: true })) });
      setShownItem(item); setNextSession(null); setAnswer(null); setSelected(null); setGrammarAnswer('');
      setSpeakingError(null); setSpeakingRetryKey(0); setSpeakingState({ attempt: 1, unclearCount: 0, previous: null }); setNeedsRewrite(false); setReviewExpanded(false);
      setPreviewScore(item ? null : 5); setAudioPlaying(false); setError(null); setPreviewRun(value => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not reset the preview. Please try again.');
    } finally { previewNavigation.current = false; setPreviewNavigating(false); }
  };

  const showSpeakingRetry = (result: DailyChallengeSpeakingRetry) => {
    setSpeakingState({ attempt: result.instructional_attempt_number ?? speakingState.attempt,
      unclearCount: result.unclear_audio_count ?? speakingState.unclearCount,
      previous: 'previous_evaluation' in result ? result.previous_evaluation ?? null : result.evaluation });
    setNextSession(null);
    setAnswer({ item_id: shownItem!.id, is_correct: false, evaluation: result.evaluation,
      feedback_en: result.evaluation.feedback_en, feedback_th: result.evaluation.feedback_th,
      requires_retry: true, retry_allowed: result.retry_allowed !== false });
  };

  const handleSpeakingSubmit = async (speakingUri: string | null) => {
    if (!shownItem || shownItem.type !== 'speaking' || !speakingUri || busy || answer || !previewSpeakingReady) return;
    setBusy(true); setEvaluatingSpeaking(true); setSpeakingError(null);
    try {
      if (preview && session) {
        let evaluation: Partial<SpeakingEvaluation>;
        let passed: boolean;
        if (previewSpeakingOutcome === 'real') {
          const result = await evaluateDailyChallengePreviewSpeakingItem(shownItem.id, speakingUri, DAILY_SPEAKING_FILE, speakingState.attempt, speakingState.unclearCount, speakingState.previous);
          if ('retry_recording' in result) { showSpeakingRetry(result); return; }
          evaluation = result.evaluation; passed = result.is_correct;
        } else {
          if (previewSpeakingOutcome === 'error') throw new Error(th ? 'จำลองข้อผิดพลาด ลองส่งคำตอบใหม่' : 'Simulated evaluation error. Please submit again.');
          if (previewSpeakingOutcome === 'unclear' || (previewSpeakingOutcome === 'retry' && speakingState.attempt === 1)) {
            const unclear = previewSpeakingOutcome === 'unclear';
            const count = unclear ? speakingState.unclearCount + 1 : 0;
            showSpeakingRetry({ retry_recording: true, instructional_attempt_number: unclear ? speakingState.attempt : 2,
              unclear_audio_count: count, retry_allowed: count < 5,
              evaluation: { status: unclear ? 'unclear_audio' : 'retry', feedback_en: unclear ? 'Simulated unclear audio. Please record again.' : 'Simulated result: try again.', feedback_th: unclear ? 'ผลจำลอง: กรุณาบันทึกเสียงใหม่' : 'ผลจำลอง: ลองอีกครั้ง' } });
            return;
          }
          passed = previewSpeakingOutcome === 'pass';
          evaluation = { status: passed ? 'pass' : 'continue_with_correction', transcript: null,
            feedback_en: passed ? 'Simulated result: correct!' : 'Simulated result: not quite.', feedback_th: passed ? 'ผลจำลอง: ถูกต้อง!' : 'ผลจำลอง: ยังไม่ถูกนะ!' };
        }
        const result = previewAnswerSession(session, shownItem, { item_id: shownItem.id, is_correct: passed,
          feedback_en: evaluation.feedback_en, feedback_th: evaluation.feedback_th, evaluation });
        setNextSession(result); setAnswer(result.last_answer);
      } else {
        const result = await evaluateDailyChallengeSpeakingItem(shownItem.id, speakingUri, DAILY_SPEAKING_FILE);
        if ('retry_recording' in result) { showSpeakingRetry(result); return; }
        captureCompletion(result);
        setNextSession(result); setAnswer(result.last_answer);
      }
    } catch (cause) {
      setSpeakingError(cause instanceof Error ? cause.message : 'Could not check your recording.');
    } finally { setBusy(false); setEvaluatingSpeaking(false); }
  };

  const handleReplaceSpeaking = async () => {
    if (!shownItem || shownItem.type !== 'speaking' || busy) return;
    if (preview && session) {
      const replacement = previewVocabulary(shownItem.position);
      setShownItem(replacement);
      setSession({ ...session, current_item: replacement });
      return;
    }
    setBusy(true);
    try {
      const result = await replaceDailyChallengeSpeakingItem(shownItem.id);
      setSession(result); setShownItem(result.current_item);
    } catch (cause) {
      setSpeakingError(cause instanceof Error ? cause.message : 'Could not replace the speaking question.');
    } finally { setBusy(false); }
  };

  const resultSession = nextSession ?? session;
  const completed = resultSession?.status === 'completed' && !shownItem;
  const results = resultSession?.results ?? [];
  const score = preview && previewScore !== null ? previewScore : results.filter((result) => result.is_correct).length;
  const position = shownItem?.position ?? Math.min((session?.completed_count ?? 0) + 1, 5);
  const progressPosition = answer ? nextSession?.current_item?.position ?? 6 : position;
  const correctText = shownItem?.type === 'vocab' ? shownItem.options_th.find((option) => option.label === answer?.correct_option)?.text : null;

  return (
    <View style={styles.screen}>
      <ResponsivePageShell style={[styles.shell, completed ? styles.completedShell : { paddingTop: insets.top + 8 }]}>
        {!completed ? <View style={styles.header}>
          <View style={styles.headerTitle}>
            <AppText language="en" variant="title" style={styles.title}>Daily Challenge</AppText>
            <Image source={lightning} style={styles.lightning} resizeMode="contain" />
          </View>
          <Pressable motionDisabled accessibilityRole="button" accessibilityLabel={th ? 'ปิด' : 'Close'} hitSlop={10} onPress={handleClose} style={styles.close}>
            <MaterialIcons name="close" size={29} color={theme.colors.text} />
          </Pressable>
        </View> : null}
        {preview ? <View style={styles.previewTools}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: previewToolsOpen }} onPress={() => setPreviewToolsOpen(value => !value)} style={styles.previewToolsHeading}>
            <AppText language={uiLanguage} variant="caption" style={styles.previewToolsTitle}>{th ? 'ตัวอย่าง · เครื่องมือทดสอบ' : 'PREVIEW · TEST CONTROLS'}</AppText>
            <MaterialIcons name={previewToolsOpen ? 'expand-less' : 'expand-more'} size={20} color={theme.colors.text} />
          </Pressable>
          {previewToolsOpen ? <ScrollView style={styles.previewToolsBody} nestedScrollEnabled>
            <AppText language={uiLanguage} variant="caption" style={styles.previewHint}>{th ? 'เสียงและไมโครโฟนใช้งานจริง · ผลประเมินการพูดและสตรีคเป็นผลจำลอง · ไม่บันทึกความคืบหน้า' : 'Real speaking evaluation by default; other outcomes are test overrides. Lesson and challenge progress are not saved.'}</AppText>
            <View style={styles.previewToolRow}>
              {[
                { label: th ? 'เริ่มใหม่' : 'Restart', item: previewItem(1) },
                { label: th ? 'คำศัพท์' : 'Vocabulary', item: previewVocabulary(1) },
                { label: th ? 'ไวยากรณ์ MC' : 'MC grammar', item: previewItem(2) },
                { label: th ? 'ถูก/ผิด' : 'Correct/incorrect', item: previewJudgment() },
                { label: th ? 'แก้ประโยคผิด' : 'Incorrect + rewrite', item: previewJudgment(false) },
                { label: th ? 'ฟังเสียง' : 'Listening', item: DAILY_CHALLENGE_AUDIO_PREVIEW },
                { label: th ? 'สนทนา' : 'Conversation', item: previewSpeaking('open') },
                { label: th ? 'พูดตาม' : 'Pronunciation', item: previewSpeaking('pronunciation') },
                { label: th ? 'แปลภาษา' : 'Translation', item: previewSpeaking('translation') },
                { label: th ? 'ผลคะแนน' : 'Results', item: null },
              ].map(({ label, item }) => <Pressable key={label} accessibilityRole="button" disabled={busy || previewCaptureBusy || previewNavigating} onPress={() => void resetPreview(item)} style={styles.previewToolButton}><AppText language={uiLanguage} variant="caption" style={styles.previewToolText}>{label}</AppText></Pressable>)}
            </View>
            <AppText language={uiLanguage} variant="caption" style={styles.previewHint}>{th ? 'ผลประเมินการพูดครั้งถัดไป' : 'Next speaking evaluation'}</AppText>
            <View style={styles.previewToolRow}>
              {(['real', 'pass', 'retry', 'incorrect', 'unclear', 'error'] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: previewSpeakingOutcome === value }} disabled={busy || previewCaptureBusy || previewNavigating} onPress={() => { setPreviewSpeakingOutcome(value); setSpeakingState({ attempt: 1, unclearCount: 0, previous: null }); setAnswer(null); setNextSession(null); setSpeakingError(null); setError(null); }} style={[styles.previewToolButton, previewSpeakingOutcome === value && styles.previewToolSelected]}><AppText language="en" variant="caption" style={styles.previewToolText}>{value}</AppText></Pressable>)}
            </View>
            <AppText language={uiLanguage} variant="caption" style={styles.previewHint}>{th ? 'สตรีคจำลองเมื่อจบ' : 'Completed streak scenario'}</AppText>
            <View style={styles.previewToolRow}>
              {[1, 7, 30].map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: previewStreakCount === value }} onPress={() => setPreviewStreakCount(value)} style={[styles.previewToolButton, previewStreakCount === value && styles.previewToolSelected]}><AppText language={uiLanguage} variant="caption" style={styles.previewToolText}>{value}{th ? ' วัน' : ' days'}</AppText></Pressable>)}
            </View>
            {completed ? <View style={styles.previewToolRow}>
              <Pressable accessibilityRole="button" onPress={() => router.push(`/daily-challenge-first-completion-preview?score=${score}`)} style={styles.previewToolButton}><AppText language={uiLanguage} variant="caption" style={styles.previewToolText}>{th ? 'ผลครั้งแรก' : 'First-time result design'}</AppText></Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push(`/daily-challenge-returning-completion-preview?score=${score}&streak=${previewStreakCount}`)} style={styles.previewToolButton}><AppText language={uiLanguage} variant="caption" style={styles.previewToolText}>{th ? 'ผลครั้งถัดไป' : 'Returning result design'}</AppText></Pressable>
            </View> : null}
          </ScrollView> : null}
        </View> : null}
        {preview && shownItem?.type === 'speaking' ? <AppText language={uiLanguage} variant="caption" style={styles.previewHint}>{previewSpeakingOutcome === 'real' ? th ? 'ตัวอย่าง: ประเมินเสียงจริง โดยไม่บันทึกความคืบหน้า ใช้โควตาการฝึกพูดตามปกติ' : 'Preview: real speaking evaluation. Progress is not saved; normal speaking usage applies.' : th ? `ตัวอย่าง: ผลประเมินจำลอง (${previewSpeakingOutcome})` : `Preview: simulated evaluation (${previewSpeakingOutcome}). Your recording is not assessed.`}</AppText> : null}

        {session && !completed ? (
          <View style={styles.progress}>
            {Array.from({ length: 5 }, (_, index) => {
              const previous = results.find((item) => item.position === index + 1);
              const current = session.status === 'in_progress' && index + 1 === progressPosition;
              return (
                <React.Fragment key={index}>
                  {index > 0 ? <Svg width={31} height={3} accessibilityElementsHidden><Line x1="0" y1="1.5" x2="31" y2="1.5" stroke={index < progressPosition ? theme.colors.text : '#CFCFCF'} strokeWidth={1.5} strokeDasharray={index < progressPosition ? undefined : '4 4'} /></Svg> : null}
                  <View style={[styles.progressCircle, previous && (previous.is_correct ? styles.progressCorrect : styles.progressWrong), current && styles.progressCurrent]}>
                    {previous ? <MaterialIcons name={previous.is_correct ? 'check' : 'close'} size={18} color={theme.colors.text} /> : (
                      <AppText language="en" variant="caption" style={[styles.progressNumber, current && styles.progressNumberCurrent]}>{index + 1}</AppText>
                    )}
                  </View>
                </React.Fragment>
              );
            })}
          </View>
        ) : null}

        {error ? <AppText language={uiLanguage} variant="body" style={styles.error}>{error}</AppText> : null}
        {error && !session && !preview ? (
          <Button title={th ? 'ลองอีกครั้ง' : 'TRY AGAIN'} language={uiLanguage}
            onPress={() => { setError(null); setStartRetryKey((value) => value + 1); }}
            style={styles.startRetryButton} />
        ) : null}
        {!session && !error ? <AppText language={uiLanguage} variant="body" style={styles.loading}>{th ? 'กำลังโหลดชาเลนจ์…' : 'Loading your challenge…'}</AppText> : null}

        {completed ? (
          <>
            {preview ? <View style={styles.previewScoreControls}>
              <AppText language="en" variant="caption" style={styles.previewScoreLabel}>PREVIEW SCORE</AppText>
              {[0, 1, 2, 3, 4, 5].map((value) => <Pressable key={value} accessibilityRole="button" onPress={() => setPreviewScore(value)} style={[styles.previewScoreChoice, score === value && styles.previewScoreChoiceActive]}><AppText language="en" variant="caption">{value}</AppText></Pressable>)}
            </View> : null}
            <DailyChallengeCompletion score={score} language={uiLanguage} preview={preview} previewStreak={simulatedStreak} onContinueLearning={(target) => {
              if (!target) { router.replace('/(tabs)/lessons'); return; }
              const { lesson, started } = target;
              if ((lesson.stage === 'Beginner' || lesson.stage === 'Intermediate' || lesson.stage === 'Advanced' || lesson.stage === 'Expert') && typeof lesson.level === 'number') {
                setLessonLibrarySelection({ stage: lesson.stage, level: lesson.level });
              }
              prefetchResolvedLesson(lesson.id, 'en');
              router.replace({ pathname: '/lesson-preview/[id]', params: { id: lesson.id, libraryRoute: 'library', started: started ? '1' : '0' } });
            }} onPathway={() => router.replace('/(tabs)')} />
          </>
        ) : shownItem && session?.status === 'in_progress' ? shownItem.type === 'speaking' ? (
          <>
            {!previewSpeakingReady ? error ? <Button language={uiLanguage} title={th ? 'ลองอีกครั้ง' : 'RETRY'} onPress={() => void resetPreview(previewSpeaking(shownItem.practice_type))} /> : <View style={{ flex: 1 }}><SpeakingCoachLoader /></View> : <DailyChallengeSpeakingQuestion key={`${shownItem.id}:${speakingRetryKey}:${previewRun}`} item={shownItem} language={uiLanguage} onSubmit={handleSpeakingSubmit} simulated={preview && previewSpeakingOutcome !== 'real'} evaluating={evaluatingSpeaking} attemptNumber={speakingState.attempt} onRetry={() => { setAnswer(null); setSpeakingError(null); }} onCaptureBusyChange={preview ? setPreviewCaptureBusy : undefined} onBeforeRecord={async () => {
              audioRequestId.current += 1;
              player.current?.pause();
              setAudioPlaying(false);
              await playAnswerFeedbackSound.stop();
            }} onCannotSpeak={handleReplaceSpeaking} error={speakingError} disabled={busy || Boolean(answer && !answer.requires_retry)} answer={answer} onContinue={handleContinue} bottomInset={insets.bottom} />}
          </>
        ) : shownItem.type === 'grammar' ? (
          <>
            <DailyChallengeGrammarQuestion
              key={`${shownItem.id}:${previewRun}`} item={shownItem} answer={grammarAnswer} onChange={setGrammarAnswer}
              audioPlaying={audioPlaying} onAudio={() => void handleAudio()}
              disabled={Boolean(answer) || busy} language={uiLanguage} needsRewrite={needsRewrite} correct={answer?.is_correct}
            />
            <PracticeAnswerFooter
              checkButtonColor={BLUE}
              disabled={!answer && (typeof grammarAnswer === 'string' ? !grammarAnswer.trim() : needsRewrite && !grammarAnswer.rewrite.trim())}
              error={error}
              feedback={uiLanguage === 'th' ? answer?.feedback_th : answer?.feedback_en}
              language={uiLanguage}
              labels={{ check: uiLanguage === 'th' ? 'ตรวจคำตอบ' : 'CHECK ANSWER', checking: uiLanguage === 'th' ? 'กำลังตรวจ…' : 'CHECKING…',
                continue: uiLanguage === 'th' ? 'ต่อไป' : 'CONTINUE', clear: uiLanguage === 'th' ? 'ต่อไป' : 'CONTINUE',
                correct: uiLanguage === 'th' ? 'ถูกต้อง!' : 'Correct!', incorrect: uiLanguage === 'th' ? 'ยังไม่ถูก' : 'Incorrect', skip: '' }}
              loading={busy}
              onPrimary={answer ? handleContinue : () => void handleGrammarSubmit()}
              review={answer && !answer.is_correct && answer.review_answer ? {
                answer: answer.review_answer, expanded: reviewExpanded,
                hideLabel: uiLanguage === 'th' ? 'ซ่อนคำตอบ' : 'Hide Answer',
                showLabel: uiLanguage === 'th' ? 'ดูคำตอบ' : 'Show Answer',
                onToggle: () => setReviewExpanded((value) => !value),
              } : undefined}
              status={answer ? answer.is_correct ? 'correct' : 'incorrect' : 'idle'}
              style={answer ? [styles.grammarFooter, { paddingBottom: insets.bottom + 20 }] : [styles.checkFooter, { paddingBottom: insets.bottom + 20 }]}
            />
          </>
        ) : (
          <>
            <ScrollView style={styles.questionScroll} contentContainerStyle={styles.questionContent} showsVerticalScrollIndicator={false}>
              <View style={styles.questionTop}>
                <View style={styles.promptHeading}>
                  <MaterialIcons name="adjust" size={19} color={theme.colors.text} />
                  <AppText language="en" variant="caption" style={styles.promptLabel}>WHAT DOES IT MEAN?</AppText>
                </View>
                <Image source={pailinQuestion} style={styles.pailin} resizeMode="contain" />
              </View>
              <View style={styles.wordCard}>
                <Pressable accessibilityRole="button" accessibilityLabel={audioPlaying ? (th ? 'หยุดเสียงคำศัพท์ชั่วคราว' : 'Pause word audio') : (th ? 'ฟังเสียงคำศัพท์' : 'Play word audio')} onPress={() => void handleAudio()} style={styles.audioButton}>
                  <MaterialIcons name={audioPlaying ? 'pause' : 'play-arrow'} size={23} color="#FFF" />
                </Pressable>
                <AppText language="en" variant="title" style={styles.word}>{shownItem.word_en}</AppText>
              </View>
              <View style={styles.options}>
                {shownItem.options_th.map((option) => {
                  const isSelected = selected === option.label;
                  const isCorrect = answer?.correct_option === option.label;
                  return (
                    <Pressable key={option.label} accessibilityRole="button" accessibilityLabel={option.text} disabled={Boolean(answer) || busy} onPress={() => setSelected(option.label)}
                      style={[styles.option, isSelected && !answer && styles.optionSelected, answer && isCorrect && styles.optionCorrect, answer && isSelected && !answer.is_correct && styles.optionWrong]}>
                      <AppText language="th" variant="body" style={styles.optionText}>{option.text}</AppText>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
            {!answer ? (
              <PracticeAnswerFooter
                checkButtonColor={BLUE}
                disabled={!selected}
                language={uiLanguage}
                labels={{ check: th ? 'ตรวจคำตอบ' : 'CHECK ANSWER', checking: th ? 'กำลังตรวจ…' : 'CHECKING…',
                  continue: th ? 'ต่อไป' : 'CONTINUE', clear: th ? 'ล้าง' : 'CLEAR',
                  correct: th ? 'ถูกต้อง!' : 'Correct!', incorrect: th ? 'ยังไม่ถูก' : 'Incorrect', skip: '' }}
                loading={busy}
                onPrimary={() => void handleCheckVocabulary()}
                status="idle"
                style={[styles.checkFooter, { paddingBottom: insets.bottom + 20 }]}
              />
            ) : null}
            {answer ? (
              <PracticeAnswerFooter
                checkButtonColor={BLUE}
                language={uiLanguage}
                labels={{ check: th ? 'ตรวจคำตอบ' : 'CHECK ANSWER', checking: th ? 'กำลังตรวจ…' : 'CHECKING…',
                  continue: th ? 'ต่อไป' : 'CONTINUE', clear: th ? 'ต่อไป' : 'CONTINUE',
                  correct: th ? 'ถูกต้อง!' : 'Correct!', incorrect: th ? 'ยังไม่ถูก' : 'Incorrect', skip: '' }}
                onPrimary={handleContinue}
                review={!answer.is_correct && correctText ? {
                  answer: correctText, expanded: reviewExpanded,
                  hideLabel: th ? 'ซ่อนคำตอบ' : 'Hide Answer', showLabel: th ? 'ดูคำตอบ' : 'Show Answer',
                  onToggle: () => setReviewExpanded((value) => !value),
                } : undefined}
                status={answer.is_correct ? 'correct' : 'incorrect'}
                style={[styles.grammarFooter, { paddingBottom: insets.bottom + 20 }]}
              />
            ) : null}
          </>
        ) : session?.status === 'expired' ? (
          <View style={styles.completion}><AppText language={uiLanguage} variant="title">{th ? 'ชาเลนจ์วันนี้หมดเวลาแล้ว' : 'Today’s challenge has ended'}</AppText><Button title={th ? 'กลับ' : 'BACK'} onPress={leave} language={uiLanguage} /></View>
        ) : null}
      </ResponsivePageShell>
    </View>
  );
}

const styles = StyleSheet.create({
  previewTools: { borderWidth: 1, borderColor: '#D5D5D5', borderRadius: 8, backgroundColor: '#F5F5F5' },
  previewToolsHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 8 },
  previewToolsTitle: { fontSize: 11, fontWeight: '700' },
  previewToolsBody: { maxHeight: 180, paddingHorizontal: 8 },
  previewHint: { fontSize: 11, lineHeight: 16, color: '#555', marginBottom: 4 },
  previewToolRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  previewToolButton: { paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: '#BBB', borderRadius: 8, backgroundColor: '#FFF' },
  previewToolSelected: { borderColor: BLUE, backgroundColor: '#D9F4FF' },
  previewToolText: { fontSize: 11, lineHeight: 16 },
  screen: { flex: 1, backgroundColor: theme.colors.background },
  shell: { flex: 1, paddingHorizontal: 22 },
  completedShell: { paddingHorizontal: 0 },
  header: { height: 56, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontSize: 25, lineHeight: 35, fontWeight: '700' },
  lightning: { width: 27, height: 29 },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  startRetryButton: { alignSelf: 'flex-start', marginTop: 18 },
  progress: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 24 },
  progressCircle: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: '#D5D5D5', backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  progressCorrect: { backgroundColor: GREEN, borderColor: theme.colors.text },
  progressWrong: { backgroundColor: RED, borderColor: theme.colors.text },
  progressCurrent: { borderWidth: 2, borderColor: BLUE },
  progressNumber: { color: '#999', fontSize: 13, lineHeight: 18 },
  progressNumberCurrent: { color: BLUE, fontWeight: '700' },
  questionScroll: { flex: 1, marginHorizontal: -8 },
  questionContent: { flexGrow: 1, paddingHorizontal: 8, paddingTop: 67, paddingBottom: 30 },
  questionTop: { height: 58, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  promptHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 10 },
  promptLabel: { fontSize: 16, lineHeight: 23, fontWeight: '700', letterSpacing: 0.6 },
  pailin: { width: 86, height: 86, marginRight: 17, marginBottom: -1 },
  wordCard: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#D9F4FF', borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 11, paddingHorizontal: 18, boxShadow: '3px 4px 0px #1E1E1E' },
  audioButton: { width: 28, height: 28, borderRadius: 14, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  word: { fontSize: 23, lineHeight: 32, fontWeight: '700', flexShrink: 1 },
  options: { gap: 11, marginTop: 20 },
  option: { minHeight: 58, justifyContent: 'center', borderWidth: 1.5, borderColor: '#C4C4C4', borderRadius: 15, backgroundColor: '#FFF', paddingHorizontal: 18 },
  optionSelected: { backgroundColor: '#FFFAE0', borderColor: '#F3C63F' },
  optionCorrect: { backgroundColor: '#EBFFCA', borderColor: GREEN },
  optionWrong: { backgroundColor: '#FFE0E0', borderColor: RED },
  optionText: { fontSize: 18, lineHeight: 27, fontWeight: '600' },
  grammarFooter: { width: 'auto', marginHorizontal: -22, paddingHorizontal: 22, paddingBottom: 20 },
  checkFooter: { width: '100%', marginHorizontal: 0, paddingHorizontal: 0, paddingBottom: 20 },
  error: { color: theme.colors.error, marginTop: 24 },
  loading: { textAlign: 'center', marginTop: 80 },
  completion: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14 },
  previewScoreControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 4 },
  previewScoreLabel: { color: '#777', fontSize: 10, marginRight: 4 },
  previewScoreChoice: { minWidth: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: '#CCC', backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  previewScoreChoiceActive: { borderColor: BLUE, borderWidth: 2 },
});
