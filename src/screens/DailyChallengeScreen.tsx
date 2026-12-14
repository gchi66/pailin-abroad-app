import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line } from 'react-native-svg';

import pailinQuestion from '@/assets/images/daily-challenge/challenge-question-pailin.webp';
import lightning from '@/assets/images/daily-challenge/challenge-streak-lightning.png';
import { prefetchResolvedLesson } from '@/src/api/lessons';
import { answerDailyChallengeGrammarItem, answerDailyChallengeItem, evaluateDailyChallengeSpeakingItem, fetchDailyChallengeAudioUrl, replaceDailyChallengeSpeakingItem, startDailyChallenge, type DailyChallengeItem, type DailyChallengeSession } from '@/src/api/daily-challenge';
import { DailyChallengeGrammarQuestion, type GrammarAnswer } from '@/src/components/daily-challenge/DailyChallengeGrammarQuestion';
import { DAILY_SPEAKING_FILE, DailyChallengeSpeakingQuestion } from '@/src/components/daily-challenge/DailyChallengeSpeakingQuestion';
import { DailyChallengeCompletion } from '@/src/components/daily-challenge/DailyChallengeCompletion';
import { PracticeAnswerFooter } from '@/src/components/practice/PracticeExerciseUI';
import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { ResponsivePageShell } from '@/src/components/ui/ResponsivePageShell';
import { useAnswerFeedbackSound } from '@/src/hooks/use-answer-feedback-sound';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { posthog } from '@/src/config/posthog';
import { DAILY_CHALLENGE_AUDIO_PREVIEW, DAILY_CHALLENGE_AUDIO_PREVIEW_ANSWER, fetchDailyChallengePreviewAudioUrl } from '@/src/lib/daily-challenge-audio-preview';
import { waitForAudioLoaded } from '@/src/lib/audio-playback';
import { activatePlaybackAudioSession } from '@/src/lib/audio-session';
import { setLessonLibrarySelection } from '@/src/lib/lesson-library-selection';
import { theme } from '@/src/theme/theme';

const BLUE = '#3CBFF2';
const GREEN = '#B9E671';
const RED = '#FF9C9C';
const PREVIEW_WORDS = [
  { word: 'nervous', options: ['ตื่นเต้น', 'ประหม่า', 'เหนื่อย'], correct: 'B', lesson: '1.6', audio: '1.6_prepare_4' },
  { word: 'excited', options: ['ตื่นเต้น', 'ประหม่า', 'เงียบ'], correct: 'A', lesson: '1.6', audio: '1.6_prepare_3' },
  { word: 'tired', options: ['เร็ว', 'เหนื่อย', 'หนัก'], correct: 'B', lesson: '1.16', audio: '1.16_prepare_2' },
  { word: 'travel', options: ['ทำอาหาร', 'เดินทาง', 'รอ'], correct: 'B', lesson: '4.3', audio: '4.3_prepare_4' },
  { word: 'remember', options: ['ลืม', 'ถาม', 'จำได้'], correct: 'C', lesson: '10.9', audio: '10.9_prepare_1' },
];

function previewItem(position: number): DailyChallengeItem {
  if (position === 5) return {
    id: 'preview-5', position, type: 'speaking', practice_type: 'open',
    prompt_en: 'What do you like to do on weekends?', prompt_th: 'คุณชอบทำอะไรในวันหยุดสุดสัปดาห์',
    tip_en: 'Answer in a complete sentence.', tip_th: null,
    examples: [{ en: 'I like to read books on weekends.', th: 'ฉันชอบอ่านหนังสือในวันหยุดสุดสัปดาห์' }],
    prompt_audio_url: null,
  };
  if (position === 2) return {
    id: 'preview-2', position, type: 'grammar', exercise_type: 'multiple_choice',
    display_type: 'CHOOSE THE ANSWER', prompt: 'Choose the correct words to complete the sentence.',
    content: { text: '_____ keys.', options: [
      { label: 'A', text: 'This is' }, { label: 'B', text: 'These are' }, { label: 'C', text: 'These is' },
    ] },
  };
  if (position === 3) return {
    id: 'preview-3', position, type: 'grammar', exercise_type: 'sentence_transform',
    display_type: 'CORRECT OR INCORRECT', prompt: 'Is this sentence correct or incorrect?',
    content: { text: 'She is at home.' },
    example: { text: 'He is ready.', example_is_correct: true },
  };
  if (position === 4) return {
    id: 'preview-4', position, type: 'grammar', exercise_type: 'sentence_transform',
    display_type: 'CORRECT OR INCORRECT', prompt: 'Is this sentence correct or incorrect?',
    content: { text: 'They is late.' },
    example: { text: 'She are happy.', example_answer: 'She is happy.', example_is_correct: false },
  };
  const word = PREVIEW_WORDS[position - 1];
  return {
    id: `preview-${position}`, position, type: 'vocab', word_en: word.word,
    context_sentence_en: null, context_sentence_th: null,
    options_th: word.options.map((text, index) => ({ label: 'ABC'[index], text })),
    audio_lesson_external_id: word.lesson, audio_key: word.audio,
  };
}

function previewSession(audioOnly = false): DailyChallengeSession {
  return {
    session_id: 'admin-preview', challenge_date: '', timezone: '', deadline_at: '',
    level: 1, status: 'in_progress', completed_count: 0, total_count: 5,
    current_item: audioOnly ? DAILY_CHALLENGE_AUDIO_PREVIEW : previewItem(1), last_answer: null, results: [],
  };
}

export function DailyChallengeScreen({ preview = false, previewAudioOnly = false }: { preview?: boolean; previewAudioOnly?: boolean }) {
  const router = useRouter();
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
  const [speakingRetryKey, setSpeakingRetryKey] = useState(0);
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
    if (typeof answer?.is_correct === 'boolean' && !answer.requires_rewrite) void playAnswerFeedbackSound(answer.is_correct);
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

  const handleAudio = async () => {
    if (!shownItem || (shownItem.type !== 'vocab' && shownItem.type !== 'grammar')) return;
    if (preview && shownItem.id !== DAILY_CHALLENGE_AUDIO_PREVIEW.id) {
      Alert.alert(th ? 'โหมดตัวอย่าง' : 'Preview mode', th ? 'เสียงจริงจะเล่นเมื่อเชื่อมต่อ Daily Challenge' : 'Audio plays in a live Daily Challenge.');
      return;
    }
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
      const source = await (preview ? fetchDailyChallengePreviewAudioUrl() : fetchDailyChallengeAudioUrl(shownItem));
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
      const isCorrect = choice === correctOption;
      const nextPosition = shownItem.position + 1;
      const result: DailyChallengeSession = {
        ...session,
        completed_count: shownItem.position,
        status: nextPosition > 5 ? 'completed' : 'in_progress',
        current_item: nextPosition > 5 ? null : previewItem(nextPosition),
        last_answer: { item_id: shownItem.id, selected_option: choice, is_correct: isCorrect, correct_option: correctOption },
        results: [...(session.results ?? []), { position: shownItem.position, is_correct: isCorrect }],
      };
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
        if (shownItem.position === 4 && typeof grammarAnswer === 'object' && !grammarAnswer.marked_as_correct && !needsRewrite) {
          setNeedsRewrite(true);
          return;
        }
        const isAudioOnlyPreview = shownItem.id === DAILY_CHALLENGE_AUDIO_PREVIEW.id;
        const isCorrect = isAudioOnlyPreview ? typeof grammarAnswer === 'string' && grammarAnswer.trim() === DAILY_CHALLENGE_AUDIO_PREVIEW_ANSWER : shownItem.position === 2
          ? grammarAnswer === 'B'
          : shownItem.position === 3
            ? typeof grammarAnswer === 'object' && grammarAnswer.marked_as_correct
            : typeof grammarAnswer === 'object' && !grammarAnswer.marked_as_correct
              && grammarAnswer.rewrite.trim().toLowerCase().replace(/[.!?]$/, '') === 'they are late';
        const reviewAnswer = isAudioOnlyPreview ? DAILY_CHALLENGE_AUDIO_PREVIEW_ANSWER : shownItem.position === 2 ? 'These are' : shownItem.position === 3 ? 'The sentence is correct.' : 'They are late.';
        const nextPosition = shownItem.position + 1;
        const result: DailyChallengeSession = {
          ...session, completed_count: shownItem.position,
          status: nextPosition > 5 ? 'completed' : 'in_progress',
          current_item: nextPosition > 5 ? null : previewItem(nextPosition),
          last_answer: { item_id: shownItem.id, is_correct: isCorrect, review_answer: reviewAnswer },
          results: [...(session.results ?? []), { position: shownItem.position, is_correct: isCorrect }],
        };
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
    setNeedsRewrite(false);
    setReviewExpanded(false);
    setAnswer(null);
  };

  const showFeedbackPreview = () => {
    if (!preview) return;
    setNextSession(null);
    setShownItem(null);
    setPreviewScore(5);
    setSession((previous) => previous ? { ...previous, status: 'completed', completed_count: 5,
      current_item: null, results: Array.from({ length: 5 }, (_, index) => ({ position: index + 1, is_correct: true })) } : previous);
  };

  const handleSpeakingSubmit = async (speakingUri: string | null) => {
    if (!shownItem || shownItem.type !== 'speaking' || !speakingUri || busy || answer) return;
    setBusy(true); setSpeakingError(null);
    try {
      if (preview && session) {
        const nextPosition = shownItem.position + 1;
        const result: DailyChallengeSession = {
          ...session, completed_count: shownItem.position,
          status: nextPosition > 5 ? 'completed' : 'in_progress',
          current_item: nextPosition > 5 ? null : previewItem(nextPosition),
          last_answer: { item_id: shownItem.id, is_correct: true, feedback_en: 'Good job! Your answer was clear.', feedback_th: 'ทำได้ดีมาก', evaluation: { status: 'pass' } },
          results: [...(session.results ?? []), { position: shownItem.position, is_correct: true }],
        };
        setNextSession(result); setAnswer(result.last_answer);
      } else {
        const result = await evaluateDailyChallengeSpeakingItem(shownItem.id, speakingUri, DAILY_SPEAKING_FILE);
        if ('retry_recording' in result) {
          setSpeakingError(th ? result.evaluation.feedback_th ?? 'กรุณาบันทึกเสียงใหม่' : result.evaluation.feedback_en ?? 'Please record again.');
          setSpeakingRetryKey((value) => value + 1);
          return;
        }
        captureCompletion(result);
        setNextSession(result); setAnswer(result.last_answer);
      }
    } catch (cause) {
      setSpeakingError(cause instanceof Error ? cause.message : 'Could not check your recording.');
    } finally { setBusy(false); }
  };

  const handleReplaceSpeaking = async () => {
    if (!shownItem || shownItem.type !== 'speaking' || busy) return;
    if (preview && session) {
      const word = PREVIEW_WORDS[shownItem.position - 1];
      const replacement: DailyChallengeItem = {
        id: shownItem.id, position: shownItem.position, type: 'vocab', word_en: word.word,
        context_sentence_en: null, context_sentence_th: null,
        options_th: word.options.map((text, index) => ({ label: 'ABC'[index], text })),
        audio_lesson_external_id: word.lesson, audio_key: word.audio,
      };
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
      <ResponsivePageShell style={[styles.shell, { paddingTop: insets.top + 8 }]}>
        <View style={styles.header}>
          <View style={styles.headerTitle}>
            <AppText language="en" variant="title" style={styles.title}>Daily Challenge</AppText>
            <Image source={lightning} style={styles.lightning} resizeMode="contain" />
          </View>
          <Pressable motionDisabled accessibilityRole="button" accessibilityLabel={th ? 'ปิด' : 'Close'} hitSlop={10} onPress={handleClose} style={styles.close}>
            <MaterialIcons name="close" size={29} color={theme.colors.text} />
          </Pressable>
        </View>
        {preview ? <AppText language={uiLanguage} variant="caption" style={styles.previewLabel}>{th ? 'ตัวอย่างสำหรับแอดมิน · คำถามตัวอย่าง' : 'ADMIN PREVIEW · SAMPLE QUESTIONS'}</AppText> : null}
        {preview && shownItem?.id === DAILY_CHALLENGE_AUDIO_PREVIEW.id ? <AppText language={uiLanguage} variant="caption" style={styles.previewLabel}>{th ? 'เลเวล 1.7 · คำถามฟังเสียง' : 'LEVEL 1.7 · AUDIO-ONLY QUESTION'}</AppText> : null}
        {preview && !completed ? <Pressable accessibilityRole="button" onPress={showFeedbackPreview} style={styles.previewFeedbackLink}><AppText language={uiLanguage} variant="caption" style={styles.previewFeedbackLinkText}>{th ? 'ดูหน้าสรุปผล' : 'VIEW FEEDBACK PAGES'}</AppText></Pressable> : null}
        {preview && shownItem?.type === 'speaking' ? <AppText language={uiLanguage} variant="caption" style={styles.previewSpeakingLabel}>{th ? 'ผลประเมินการพูดในตัวอย่างเป็นผลจำลอง' : 'SPEAKING FEEDBACK IS SIMULATED IN PREVIEW'}</AppText> : null}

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
            <DailyChallengeCompletion score={score} language={uiLanguage} preview={preview} onContinueLearning={(target) => {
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
            <DailyChallengeSpeakingQuestion key={`${shownItem.id}:${speakingRetryKey}`} item={shownItem} language={uiLanguage} onRecorded={(uri) => { if (uri) void handleSpeakingSubmit(uri); }} onCannotSpeak={handleReplaceSpeaking} error={speakingError} disabled={busy || Boolean(answer)} answer={answer} onContinue={handleContinue} bottomInset={insets.bottom} />
          </>
        ) : shownItem.type === 'grammar' ? (
          <>
            <DailyChallengeGrammarQuestion
              key={shownItem.id} item={shownItem} answer={grammarAnswer} onChange={setGrammarAnswer}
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
  screen: { flex: 1, backgroundColor: theme.colors.background },
  shell: { flex: 1, paddingHorizontal: 22 },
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
  previewLabel: { color: '#777', fontSize: 11, lineHeight: 16, textAlign: 'center' },
  previewSpeakingLabel: { color: '#777', fontSize: 10, lineHeight: 15, textAlign: 'center' },
  previewFeedbackLink: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 3 },
  previewFeedbackLinkText: { color: '#357DAB', fontSize: 10, lineHeight: 15, textDecorationLine: 'underline' },
  loading: { textAlign: 'center', marginTop: 80 },
  completion: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14 },
  previewScoreControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 4 },
  previewScoreLabel: { color: '#777', fontSize: 10, marginRight: 4 },
  previewScoreChoice: { minWidth: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: '#CCC', backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  previewScoreChoiceActive: { borderColor: BLUE, borderWidth: 2 },
});
