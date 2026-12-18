import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import {
  AudioQuality, IOSOutputFormat, RecordingPresets, requestRecordingPermissionsAsync,
  setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus,
  useAudioRecorder, useAudioRecorderState,
} from 'expo-audio';
import { Image } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, AppState, Easing, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import audioRedoImage from '@/assets/images/speaking-coach/audio-redo.png';
import microphoneWhiteImage from '@/assets/images/speaking-coach/mic-white.png';
import pailinCantHearImage from '@/assets/images/speaking-coach/pailin-cant-hear.webp';
import pailinDoTheTaskImage from '@/assets/images/speaking-coach/pailin-do-the-task.webp';
import pailinGoodJobImage from '@/assets/images/speaking-coach/pailin-good-job.webp';
import pailinTryAgainImage from '@/assets/images/speaking-coach/pailin-try-again.webp';
import pauseBlueImage from '@/assets/images/speaking-coach/pause-blue.png';
import pauseGreenImage from '@/assets/images/speaking-coach/pause-green.png';
import pauseRedImage from '@/assets/images/speaking-coach/pause-red.png';
import playBlueImage from '@/assets/images/speaking-coach/play-blue.png';
import playGreenImage from '@/assets/images/speaking-coach/play-green.png';
import playRedImage from '@/assets/images/speaking-coach/play-red.png';
import speakerBlueImage from '@/assets/images/speaking-coach/speaker-blue.png';
import starsGreenImage from '@/assets/images/speaking-coach/stars-green.png';
import starsRedImage from '@/assets/images/speaking-coach/stars-red.png';
import stopRecordRedImage from '@/assets/images/speaking-coach/stop-record-red.png';
import type { DailyChallengeAnswer, DailyChallengeSpeakingItem } from '@/src/api/daily-challenge';
import { PracticeAnswerFooter, practiceColors } from '@/src/components/practice/PracticeExerciseUI';
import { AppText } from '@/src/components/ui/AppText';
import { SpeakingCoachLoader } from '@/src/components/speaking/SpeakingCoachLoader';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { waitForAudioLoaded } from '@/src/lib/audio-playback';
import { DAILY_CHALLENGE_AUDIO_TIMEOUT_MS } from '@/src/lib/daily-challenge-audio';
import { createAudioPlaybackGate } from '@/src/lib/audio-playback-gate';
import { activatePlaybackAudioSession } from '@/src/lib/audio-session';
import { theme } from '@/src/theme/theme';

const IOS_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY, extension: '.wav', sampleRate: 16000,
  numberOfChannels: 1, bitRate: 256000,
  ios: { ...RecordingPresets.HIGH_QUALITY.ios, extension: '.wav', sampleRate: 16000,
    outputFormat: IOSOutputFormat.LINEARPCM, audioQuality: AudioQuality.HIGH,
    linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
};
const OPTIONS = Platform.OS === 'ios' ? IOS_OPTIONS : RecordingPresets.HIGH_QUALITY;
export const DAILY_SPEAKING_FILE = Platform.OS === 'ios'
  ? { name: 'speaking-recording.wav', mimeType: 'audio/wav' }
  : { name: 'speaking-recording.m4a', mimeType: 'audio/mp4' };

function RecordingButtonEmphasis({ children }: { children: React.ReactNode }) {
  return <View style={styles.recordingButtonEmphasis}>
    {['leftTop', 'leftMiddle', 'leftBottom', 'rightTop', 'rightMiddle', 'rightBottom'].map((key) =>
      <View key={key} pointerEvents="none" style={[styles.recordingEmphasisRay, emphasisRays[key as keyof typeof emphasisRays]]} />)}
    {children}
  </View>;
}

function PulsingRecordingControl({ onPress }: { onPress: () => void }) {
  const [pulse] = useState(() => new Animated.Value(0));
  const [breath] = useState(() => new Animated.Value(0));
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (reduceMotion) return;
    const ring = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1000, easing: Easing.out(Easing.ease), useNativeDriver: true }));
    const breathing = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(breath, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    ring.start(); breathing.start();
    return () => { ring.stop(); breathing.stop(); };
  }, [breath, pulse, reduceMotion]);
  return <View style={styles.recordingPulseContainer}>
    <Animated.View pointerEvents="none" style={[styles.recordingPulseRing, {
      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0] }),
      transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.35] }) }],
    }]} />
    <Animated.View style={{ transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] }) }] }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Stop recording" onPress={onPress}>
        <Image source={stopRecordRedImage} contentFit="contain" style={styles.pronunciationRecordControl} />
      </Pressable>
    </Animated.View>
  </View>;
}

export function DailyChallengeSpeakingQuestion({ item, language, onSubmit, simulated = false, evaluating = false, attemptNumber = 1, onRetry, onCannotSpeak, onBeforeRecord, onCaptureBusyChange, error, disabled, answer, onContinue, bottomInset }: {
  item: DailyChallengeSpeakingItem; language: 'en' | 'th';
  onSubmit: (uri: string) => Promise<void>; onCannotSpeak: () => Promise<void>;
  simulated?: boolean; evaluating?: boolean; attemptNumber?: number; onRetry?: () => void;
  onBeforeRecord: () => Promise<void>;
  onCaptureBusyChange?: (busy: boolean) => void;
  error?: string | null; disabled?: boolean; answer: DailyChallengeAnswer | null;
  onContinue: () => void; bottomInset: number;
}) {
  const transition = useRef(false);
  const mounted = useRef(true);
  const playbackGate = useMemo(() => createAudioPlaybackGate(), []);
  const [transitioning, setTransitioning] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; void playbackGate.stop(); };
  }, [playbackGate]);
  const th = language === 'th';
  const tr = (en: string, thai: string) => th ? thai : en;
  const cannotRecordLabel = tr("I can’t record right now", 'ตอนนี้ฉันบันทึกเสียงไม่ได้');
  const recorder = useAudioRecorder(OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 200);
  const [phase, setPhase] = useState<'prompt' | 'recording' | 'review'>('prompt');
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [recordedDuration, setRecordedDuration] = useState(0);
  const [showExample, setShowExample] = useState(false);
  const [replacing, setReplacing] = useState(false);
  useEffect(() => {
    onCaptureBusyChange?.(transitioning || replacing || phase === 'recording');
  }, [onCaptureBusyChange, transitioning, replacing, phase]);
  useEffect(() => () => { onCaptureBusyChange?.(false); }, [onCaptureBusyChange]);
  // Keep a paused prompt from asynchronously deactivating the session while
  // the recorder is taking ownership of it.
  const [promptLoading, setPromptLoading] = useState(false);
  const promptNeedsReload = useRef(false);
  useEffect(() => { promptNeedsReload.current = false; }, [item.prompt_audio_url]);
  const promptPlayer = useAudioPlayer(item.prompt_audio_url, { downloadFirst: true, keepAudioSessionActive: true });
  const promptStatus = useAudioPlayerStatus(promptPlayer);
  const recordedPlayer = useAudioPlayer(recordedUri, { keepAudioSessionActive: true });
  const recordedStatus = useAudioPlayerStatus(recordedPlayer);
  const resultStatus = answer?.evaluation?.status;
  const isCorrect = Boolean(answer?.is_correct);
  const isUnclear = resultStatus === 'unclear_audio';
  const hasResult = Boolean(answer);
  const retryRequired = answer?.requires_retry === true;
  const retryAllowed = retryRequired && answer.retry_allowed !== false;
  const unclearLimitReached = retryRequired && answer.retry_allowed === false;
  const example = item.examples[0];
  const duration = (milliseconds: number) => `${Math.floor(milliseconds / 60000)}:${String(Math.floor(milliseconds / 1000) % 60).padStart(2, '0')}`;

  const start = async () => {
    if (transition.current || disabled || phase === 'recording') return;
    transition.current = true;
    setTransitioning(true);
    let stage = 'permission';
    let recordingMode = false;
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!mounted.current || AppState.currentState !== 'active') return;
      if (!permission.granted) { Alert.alert('Microphone permission needed', 'Allow microphone access to record your answer.'); return; }
      if (answer?.requires_retry) onRetry?.();
      stage = 'stop-playback';
      promptPlayer.pause(); recordedPlayer.pause();
      await playbackGate.stop();
      await onBeforeRecord();
      if (!mounted.current || AppState.currentState !== 'active') return;
      setRecordedUri(null); setRecordedDuration(0);
      stage = 'recording-mode';
      recordingMode = true;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, interruptionMode: 'doNotMix', shouldPlayInBackground: false });
      if (!mounted.current || AppState.currentState !== 'active') throw new Error('Recording was interrupted. Please try again.');
      stage = 'prepare';
      // The native recorder activates its session during preparation. Activating
      // separately here can fail during the playback-to-recording handoff on iOS.
      await recorder.prepareToRecordAsync(OPTIONS);
      if (!mounted.current || AppState.currentState !== 'active') throw new Error('Recording was interrupted. Please try again.');
      stage = 'record';
      recorder.record(); setPhase('recording');
    } catch (cause) {
      console.warn('[daily-challenge] recording start failed', { stage, error: cause instanceof Error ? cause.message : String(cause) });
      if (recordingMode && mounted.current) {
        try { await recorder.stop(); } catch { /* Preparation may not have completed. */ }
        try { await activatePlaybackAudioSession(); } catch (error) { console.warn('[daily-challenge] audio recovery failed', error); }
      }
      if (mounted.current) {
        setPhase('prompt');
        Alert.alert(tr('Could not record', 'บันทึกเสียงไม่ได้'), tr('Please try recording again. If it keeps failing, close and reopen the challenge.', 'กรุณาลองบันทึกเสียงอีกครั้ง หากยังไม่ได้ ให้ปิดแล้วเปิดชาเลนจ์ใหม่'));
      }
    } finally {
      transition.current = false;
      if (mounted.current) setTransitioning(false);
    }
  };
  const stop = async () => {
    if (transition.current || phase !== 'recording') return;
    transition.current = true;
    setTransitioning(true);
    try {
      const elapsed = recorderState.durationMillis;
      await recorder.stop();
      const uri = recorder.uri ?? recorder.getStatus().url;
      if (!uri) throw new Error('The recording did not produce an audio file.');
      // Preserve a successful capture even if restoring playback fails.
      try { await activatePlaybackAudioSession(); } catch (error) { console.warn('[daily-challenge] playback restore failed', error); }
      if (!mounted.current) return;
      setRecordedDuration(elapsed); setRecordedUri(uri); setPhase('review');
    } catch (cause) {
      console.warn('[daily-challenge] recording stop failed', cause);
      if (mounted.current) Alert.alert('Could not save recording', 'Please try stopping the recording again.');
    } finally {
      transition.current = false;
      if (mounted.current) setTransitioning(false);
    }
  };
  const submit = async () => {
    if (transition.current || disabled || hasResult || phase !== 'review' || !recordedUri) return;
    transition.current = true;
    setTransitioning(true);
    try {
      promptPlayer.pause(); recordedPlayer.pause();
      await playbackGate.stop();
      await onSubmit(recordedUri);
    }
    finally {
      transition.current = false;
      if (mounted.current) setTransitioning(false);
    }
  };
  const playPrompt = () => {
    if (transition.current || phase === 'recording' || promptLoading || !item.prompt_audio_url) return;
    return playbackGate.run(async (isCurrent) => {
      let stage = 'playback-session';
      try {
        recordedPlayer.pause();
        if (promptStatus.playing) { promptPlayer.pause(); return; }
        setPromptLoading(true);
        await activatePlaybackAudioSession();
        if (!isCurrent()) return;
        if (promptNeedsReload.current) {
          stage = 'reload';
          promptPlayer.replace(item.prompt_audio_url);
          promptNeedsReload.current = false;
        }
        stage = 'load';
        if (!await waitForAudioLoaded(promptPlayer, isCurrent, DAILY_CHALLENGE_AUDIO_TIMEOUT_MS)) return;
        stage = 'play';
        if (promptStatus.didJustFinish || (promptStatus.duration > 0 && promptStatus.currentTime >= promptStatus.duration - 0.05)) await promptPlayer.seekTo(0);
        if (isCurrent()) promptPlayer.play();
      } catch (cause) {
        if (isCurrent()) {
          promptNeedsReload.current = true;
          console.warn('[daily-challenge] prompt audio failed', {
            item_id: item.id, practice_type: item.practice_type, platform: Platform.OS, stage,
            error: cause instanceof Error ? cause.message : String(cause),
          });
          Alert.alert(tr('Audio unavailable', 'เล่นเสียงไม่ได้'), tr(
            'Check your connection and tap Pailin’s audio button to try again. You can also choose “I can’t record right now” to replace this question.',
            'ตรวจสอบการเชื่อมต่อแล้วแตะปุ่มเสียงของไพลินเพื่อลองอีกครั้ง หรือเลือก “ตอนนี้ฉันบันทึกเสียงไม่ได้” เพื่อเปลี่ยนคำถาม',
          ));
        }
      } finally {
        if (mounted.current) setPromptLoading(false);
      }
    });
  };
  const playRecording = () => {
    if (!recordedUri || transition.current || phase === 'recording') return;
    return playbackGate.run(async (isCurrent) => {
      try {
        promptPlayer.pause();
        if (recordedStatus.playing) { recordedPlayer.pause(); return; }
        await activatePlaybackAudioSession();
        if (!isCurrent()) return;
        if (!await waitForAudioLoaded(recordedPlayer, isCurrent)) return;
        if (recordedStatus.didJustFinish || (recordedStatus.duration > 0 && recordedStatus.currentTime >= recordedStatus.duration - 0.05)) await recordedPlayer.seekTo(0);
        if (isCurrent()) recordedPlayer.play();
      } catch { if (isCurrent()) Alert.alert('Audio unavailable'); }
    });
  };
  const replaceSpeaking = async () => {
    if (replacing || disabled || transition.current) return;
    transition.current = true;
    setReplacing(true);
    try {
      promptPlayer.pause(); recordedPlayer.pause();
      await playbackGate.stop();
      if (phase === 'recording') { await recorder.stop(); await activatePlaybackAudioSession(); }
      setRecordedUri(null); await onCannotSpeak();
    } catch (cause) {
      console.warn('[daily-challenge] speaking replacement failed', cause);
      if (mounted.current) Alert.alert('Could not replace question', 'Please try again.');
    } finally { transition.current = false; if (mounted.current) setReplacing(false); }
  };

  const unclearRecording = isUnclear || Boolean(error && !hasResult);
  const coachImage = isCorrect ? pailinGoodJobImage : unclearRecording ? pailinCantHearImage : hasResult ? pailinTryAgainImage : pailinDoTheTaskImage;
  const instruction = item.practice_type === 'pronunciation' ? tr('Listen, then repeat!', 'ฟังแล้วพูดตาม!')
    : item.practice_type === 'translation' ? tr('Say it in English!', 'พูดเป็นภาษาอังกฤษ!') : tr('Let’s chat!', 'มาคุยกัน!');
  const coachText = unclearRecording ? tr('Hmm...what was that?', 'อืม... พูดว่าอะไรนะ?') : hasResult ? isCorrect ? tr('Correct!', 'ถูกต้อง!') : tr('Not quite!', 'ยังไม่ถูกนะ!') : instruction;
  const playbackIcon = recordedStatus.playing ? pauseBlueImage : playBlueImage;

  const renderExample = () => !example?.en ? null : !showExample ?
    <Pressable accessibilityRole="button" onPress={() => setShowExample(true)} style={styles.conversationExampleButton}>
      <MaterialIcons name="visibility" size={14} color="#9D9D9D" />
      <AppText language={language} variant="caption" style={styles.conversationExampleButtonLabel}>{tr('Example Answer', 'ตัวอย่างคำตอบ')}</AppText>
    </Pressable> :
    <View style={styles.conversationExampleAnswer}>
      <AppText variant="caption" style={styles.conversationExampleEnglish}>{example.en}</AppText>
      {example.th ? <AppText language="th" variant="caption" style={styles.conversationExampleThai}>{example.th}</AppText> : null}
      <Pressable accessibilityRole="button" onPress={() => setShowExample(false)}><AppText language={language} variant="caption" style={styles.conversationExampleHide}>{tr('HIDE', 'ซ่อน')}</AppText></Pressable>
    </View>;

  const renderAction = () => <View style={[styles.actionCard, phase === 'recording' && styles.recordingActionCard, item.practice_type !== 'pronunciation' && styles.conversationActionCard]}>
    {phase === 'recording' ? <>
      <AppText language={language} variant="caption" style={styles.actionTitle}>{tr('Recording…', 'กำลังบันทึก…')}</AppText>
      <AppText language={language} variant="caption" style={styles.actionHint}>{tr('Tap to stop', 'แตะเพื่อหยุด')}</AppText>
      <PulsingRecordingControl onPress={() => void stop()} />
      <View style={styles.timerRow}><View style={styles.timerDot} /><AppText variant="caption" style={styles.timerText}>{duration(recorderState.durationMillis)}</AppText></View>
    </> : phase === 'review' || hasResult ? <>
      <AppText language={language} variant="caption" style={styles.actionTitle}>{disabled ? tr('Checking your answer…', 'กำลังตรวจคำตอบ…') : tr('Review your recording', 'ตรวจสอบเสียงบันทึก')}</AppText>
      <Pressable accessibilityRole="button" accessibilityLabel="Play your recording" disabled={!recordedUri} onPress={() => void playRecording()} style={[styles.reviewPlayback, item.practice_type === 'pronunciation' && styles.reviewPlaybackDeepBlue]}>
        <Image source={playbackIcon} contentFit="contain" style={styles.reviewPlayIcon} />
        <AppText language={language} variant="caption" style={styles.reviewLabel}>{item.practice_type === 'open' ? tr('Your answer', 'คำตอบของคุณ') : tr('Your recording', 'เสียงบันทึกของคุณ')}</AppText>
        <AppText variant="caption" style={styles.reviewDuration}>{duration(recordedDuration)}</AppText>
      </Pressable>
      {error ? <AppText language={language} variant="caption" style={styles.submitError}>{error}</AppText> : null}
      {!hasResult ? <Pressable accessibilityRole="button" disabled={disabled || transitioning} onPress={() => void start()} style={styles.redoButton}>
        <Image source={audioRedoImage} contentFit="contain" style={styles.redoIcon} />
        <AppText language={language} variant="caption" style={styles.redoLabel}>{tr('Record again', 'บันทึกใหม่')}</AppText>
      </Pressable> : null}
    </> : <>
      <AppText language={language} variant="caption" style={styles.actionTitle}>{item.practice_type === 'pronunciation' ? tr('Your turn!', 'ตาคุณแล้ว!') : item.practice_type === 'translation' ? tr('Translate the sentence', 'แปลประโยค') : tr('Respond to the question', 'ตอบคำถาม')}</AppText>
      <AppText language={language} variant="caption" style={styles.actionHint}>{tr('Tap to speak', 'แตะเพื่อพูด')}</AppText>
      <RecordingButtonEmphasis><Pressable accessibilityRole="button" accessibilityLabel="Start recording" disabled={disabled || transitioning} onPress={() => void start()} style={styles.micButton}>
        <Image source={microphoneWhiteImage} contentFit="contain" style={styles.micIcon} />
      </Pressable></RecordingButtonEmphasis>
      <AppText language={language} variant="caption" style={styles.attemptLabel}>{tr(`Try ${attemptNumber} of 2`, `ครั้งที่ ${attemptNumber} จาก 2`)}</AppText>
      {error ? <AppText language={language} variant="caption" style={styles.submitError}>{error}</AppText> : null}
      {item.practice_type !== 'pronunciation' ? renderExample() : null}
    </>}
  </View>;

  if (evaluating) return <View style={styles.container}><SpeakingCoachLoader accessibilityLabel={tr('Evaluating your answer', 'กำลังประเมินคำตอบ')} /></View>;

  return <View style={styles.container}>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.coachRow, item.practice_type === 'open' && styles.coachRowConversation]}>
        <Image source={coachImage} contentFit="contain" style={styles.coachImage} />
        <AppText language={language} variant="caption" style={[styles.coachText, hasResult && (isCorrect ? styles.coachTextCorrect : styles.coachTextIncorrect)]}>{coachText}</AppText>
      </View>
      {item.practice_type === 'pronunciation' ? <View style={styles.promptCard}>
        <AppText variant="title" style={styles.pronunciationEnglish}>{item.prompt_en}</AppText>
        {item.prompt_th ? <AppText language="th" variant="caption" style={styles.pronunciationThai}>{item.prompt_th}</AppText> : null}
        <View style={styles.playbackRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Play Pailin" accessibilityState={{ busy: promptLoading }} disabled={!item.prompt_audio_url || promptLoading} onPress={() => void playPrompt()} style={styles.playbackPill}>
            {promptLoading ? <ActivityIndicator size="small" color={practiceColors.checkButton} /> : <Image source={promptStatus.playing ? pauseBlueImage : playBlueImage} contentFit="contain" style={styles.playbackIcon} />}<AppText variant="caption" style={styles.playbackLabel}>Pailin</AppText>
          </Pressable>
          {hasResult && recordedUri ? <Pressable accessibilityRole="button" accessibilityLabel="Play your recording" onPress={() => void playRecording()} style={styles.playbackPill}>
            <Image source={recordedStatus.playing ? pauseRedImage : playRedImage} contentFit="contain" style={styles.playbackIcon} /><AppText variant="caption" style={styles.playbackLabel}>You</AppText>
          </Pressable> : null}
        </View>
      </View> : item.practice_type === 'open' ? <View style={styles.promptCard}>
        <View style={styles.conversationPromptRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Play Pailin's question" accessibilityState={{ busy: promptLoading }} disabled={!item.prompt_audio_url || promptLoading} onPress={() => void playPrompt()}>{promptLoading ? <ActivityIndicator size="small" color={practiceColors.checkButton} style={styles.conversationAudioIcon} /> : <Image source={promptStatus.playing ? pauseBlueImage : speakerBlueImage} contentFit="contain" style={styles.conversationAudioIcon} />}</Pressable>
          <AppText variant="title" style={styles.conversationEnglish}>{item.prompt_en}</AppText>
          <View style={styles.conversationAudioSpacer} />
        </View>
        {item.prompt_th ? <AppText language="th" variant="caption" style={styles.conversationThai}>{item.prompt_th}</AppText> : null}
        {item.tip_en || item.tip_th ? <View style={styles.conversationTip}><AppText language={language} variant="caption" style={styles.conversationTipText}>{th ? item.tip_th || item.tip_en : item.tip_en || item.tip_th}</AppText></View> : null}
      </View> : <View style={styles.translationPromptCard}>
        <AppText language="th" variant="title" style={styles.translationThai}>{item.prompt_th}</AppText>
        <View style={styles.translationPill}><AppText variant="caption" style={styles.translationPillText}>Thai</AppText><MaterialIcons name="arrow-forward" size={20} color="#C4A807" /><AppText variant="caption" style={styles.translationPillText}>English</AppText></View>
      </View>}
      {hasResult && item.practice_type !== 'pronunciation' ? <View style={[styles.learnerCard, isCorrect ? styles.learnerCardCorrect : styles.learnerCardIncorrect]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Play your answer" disabled={!recordedUri} onPress={() => void playRecording()}>
          <Image source={recordedStatus.playing ? isCorrect ? pauseGreenImage : pauseRedImage : isCorrect ? playGreenImage : playRedImage} contentFit="contain" style={styles.learnerPlayIcon} />
        </Pressable>
        <View style={styles.learnerCopy}><AppText language={language} variant="caption" style={styles.learnerTitle}>{tr('Your answer:', 'คำตอบของคุณ:')}</AppText><AppText language={language} variant="caption" style={styles.learnerTranscript}>{simulated ? tr('Preview recording — not transcribed.', 'เสียงตัวอย่าง — ไม่มีการถอดเสียง') : answer?.evaluation?.transcript || tr('Transcript unavailable.', 'ไม่มีข้อความถอดเสียง')}</AppText>
          {!isCorrect && answer?.evaluation?.corrected_answer ? <AppText language="en" variant="caption" style={styles.learnerTranscript}>{answer.evaluation.corrected_answer}</AppText> : null}
        </View>
      </View> : null}
      {!hasResult ? renderAction() : null}

    </ScrollView>
    {hasResult ? <View style={[styles.resultFooter, isCorrect ? styles.resultFooterCorrect : styles.resultFooterIncorrect, { paddingBottom: Math.max(10, bottomInset + 6) }]}>
      <View style={styles.feedbackDetail}><Image source={isCorrect ? starsGreenImage : starsRedImage} contentFit="contain" style={styles.feedbackStars} /><View style={styles.feedbackCopy}>
        {(answer?.evaluation?.displayed_issues?.length ? answer.evaluation.displayed_issues.map((issue) => th ? issue.description_th || issue.description_en : issue.description_en) : [th ? answer?.feedback_th || answer?.feedback_en : answer?.feedback_en]).filter(Boolean).map((message, index) => <AppText key={`${index}-${message}`} language={language} variant="caption" style={styles.feedbackText}>{message}</AppText>)}
      </View></View>
      <Pressable accessibilityRole="button" accessibilityLabel={retryAllowed ? 'Record another attempt' : unclearLimitReached ? 'Skip speaking question' : 'Continue'} disabled={transitioning || replacing} onPress={() => { if (retryAllowed) void start(); else if (unclearLimitReached) void replaceSpeaking(); else onContinue(); }} style={[styles.continueButton, isCorrect ? styles.continueCorrect : styles.continueIncorrect]}><AppText language={language} variant="caption" style={styles.continueLabel}>{unclearLimitReached ? tr('SKIP QUESTION', 'ข้ามคำถาม') : retryAllowed ? isUnclear ? tr('RECORD AGAIN', 'บันทึกใหม่') : tr('TRY AGAIN', 'ลองอีกครั้ง') : tr('CONTINUE', 'ไปต่อ')}</AppText></Pressable>
      {retryAllowed ? <Pressable accessibilityRole="button" disabled={transitioning || replacing} onPress={() => void replaceSpeaking()} style={styles.cannotSpeakButton}><AppText language={language} variant="caption" style={styles.cannotSpeakText}>{replacing ? tr('REPLACING QUESTION…', 'กำลังเปลี่ยนคำถาม…') : cannotRecordLabel}</AppText></Pressable> : null}
    </View> : <PracticeAnswerFooter
      disabled={phase !== 'review' || !recordedUri || Boolean(disabled) || transitioning}
      language={language} status="idle"
      labels={{ check: simulated ? tr('SHOW TEST RESULT', 'ดูผลจำลอง') : tr('SUBMIT ANSWER', 'ส่งคำตอบ'), checking: tr('SUBMITTING…', 'กำลังส่ง…'), continue: tr('CONTINUE', 'ไปต่อ'), correct: tr('Correct!', 'ถูกต้อง!'), incorrect: tr('Try again', 'ลองอีกครั้ง'), clear: tr('TRY AGAIN', 'ลองอีกครั้ง'), skip: replacing ? tr('REPLACING QUESTION…', 'กำลังเปลี่ยนคำถาม…') : cannotRecordLabel }}
      onPrimary={() => void submit()} onSkip={() => void replaceSpeaking()}
      style={{ paddingBottom: Math.max(10, bottomInset + 6) }}
    />}
  </View>;
}

const emphasisRays = StyleSheet.create({
  leftTop: { left: 13, top: 18, transform: [{ rotate: '28deg' }] }, leftMiddle: { left: 5, top: 42 },
  leftBottom: { left: 13, bottom: 18, transform: [{ rotate: '-28deg' }] },
  rightTop: { right: 13, top: 18, transform: [{ rotate: '-28deg' }] }, rightMiddle: { right: 5, top: 42 },
  rightBottom: { right: 13, bottom: 18, transform: [{ rotate: '28deg' }] },
});

const styles = StyleSheet.create({
  container: { flex: 1, marginHorizontal: -22 },
  scroll: { flex: 1, marginHorizontal: 14 },
  content: { flexGrow: 1, paddingHorizontal: 8, paddingTop: 10, paddingBottom: 20 },
  coachRow: { zIndex: 0, minHeight: 106, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 8, paddingLeft: 20, marginTop: 12, transform: [{ translateY: 26 }] },
  coachRowConversation: { left: 12 },
  coachImage: { width: 150, height: 130 },
  coachText: { marginLeft: -24, flexShrink: 1, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  coachTextCorrect: { color: '#84B53C' }, coachTextIncorrect: { color: '#F65555' },
  promptCard: { zIndex: 1, width: '100%', minHeight: 142, borderWidth: theme.borderWidths.primaryCard, borderColor: theme.colors.border, borderRadius: 10, backgroundColor: theme.colors.surface, paddingHorizontal: 18, paddingTop: 20, paddingBottom: 14, alignItems: 'center', boxShadow: `4px 4px 0px ${theme.colors.border}` },
  pronunciationEnglish: { fontSize: 19, lineHeight: 27, fontWeight: '700', textAlign: 'center' },
  pronunciationThai: { width: '100%', marginVertical: 9, color: '#777', fontSize: 14, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
  playbackRow: { width: '100%', marginTop: 8, borderTopWidth: 1, borderTopColor: '#D9D9D9', borderStyle: 'dashed', paddingTop: 8, flexDirection: 'row', justifyContent: 'center', gap: 10 },
  playbackPill: { width: 140, maxWidth: '47%', minHeight: 38, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 20, backgroundColor: theme.colors.surface, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  playbackIcon: { width: 23, height: 23 }, playbackLabel: { fontSize: 12, lineHeight: 17, fontWeight: '600' },
  conversationPromptRow: { width: '100%', flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 9 },
  conversationAudioIcon: { width: 24, height: 24, marginTop: 2 }, conversationAudioSpacer: { width: 24 },
  conversationEnglish: { flex: 1, fontSize: 20, lineHeight: 28, fontWeight: '700', textAlign: 'center' },
  conversationThai: { marginTop: 7, color: '#9A9A9A', fontSize: 14, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
  conversationTip: { width: '100%', minHeight: 36, marginTop: 20, borderWidth: 1, borderColor: '#C4A807', borderRadius: 10, backgroundColor: '#FFFCE5', paddingHorizontal: 48, paddingVertical: 2, alignItems: 'center', justifyContent: 'center' },
  conversationTipText: { color: '#C4A807', fontSize: 11, lineHeight: 16, fontWeight: '600', textAlign: 'center' },
  translationPromptCard: { width: '100%', minHeight: 122, borderWidth: theme.borderWidths.primaryCard, borderColor: theme.colors.border, borderRadius: 10, backgroundColor: theme.colors.surface, paddingHorizontal: 18, paddingVertical: 18, alignItems: 'center', justifyContent: 'center', boxShadow: `4px 4px 0px ${theme.colors.border}` },
  translationThai: { fontSize: 25, lineHeight: 36, fontWeight: '700', textAlign: 'center' },
  translationPill: { marginTop: 8, borderWidth: 1, borderColor: '#C4A807', borderRadius: 18, backgroundColor: theme.colors.surface, paddingHorizontal: 16, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 10 },
  translationPillText: { color: '#C4A807', fontSize: 10, lineHeight: 15 },
  actionCard: { width: '100%', minHeight: 230, marginTop: 18, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 11, backgroundColor: '#D9F4FF', paddingHorizontal: 20, paddingVertical: 24, alignItems: 'center', justifyContent: 'center', boxShadow: `4px 4px 0px ${theme.colors.border}` },
  recordingActionCard: { backgroundColor: practiceColors.incorrectPanel },
  conversationActionCard: { minHeight: 270 },
  actionTitle: { fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.5 },
  actionHint: { marginTop: 2, color: '#777', fontSize: 12, lineHeight: 18, fontWeight: '600' },
  recordingButtonEmphasis: { width: 172, height: 90, marginTop: 12, position: 'relative', alignItems: 'center', justifyContent: 'center' },
  recordingEmphasisRay: { position: 'absolute', width: 28, height: 5, borderRadius: 3, backgroundColor: '#286BEA' },
  micButton: { width: 78, height: 78, borderRadius: 39, borderWidth: 8, borderColor: '#DBECFF', backgroundColor: '#2F6EEA', alignItems: 'center', justifyContent: 'center' },
  micIcon: { width: 43, height: 43 },
  attemptLabel: { marginTop: 11, color: '#777', fontSize: 12, lineHeight: 18, fontWeight: '600' },
  recordingPulseContainer: { width: 90, height: 90, marginTop: 12, alignItems: 'center', justifyContent: 'center' },
  recordingPulseRing: { position: 'absolute', width: 70, height: 70, borderRadius: 35, backgroundColor: '#FFB5B8' },
  pronunciationRecordControl: { width: 70, height: 70 },
  timerRow: { marginTop: 11, flexDirection: 'row', alignItems: 'center', gap: 4 }, timerDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#FF6268' },
  timerText: { color: '#9A9A9A', fontSize: 10, lineHeight: 15 },
  reviewPlayback: { width: '100%', minHeight: 38, marginTop: 14, borderWidth: 1, borderColor: '#62BDF4', borderRadius: 7, backgroundColor: theme.colors.surface, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center' },
  reviewPlaybackDeepBlue: { borderColor: practiceColors.checkButton }, reviewPlayIcon: { width: 23, height: 23 },
  reviewLabel: { flex: 1, marginLeft: 6, fontSize: 11, lineHeight: 16, fontWeight: '600' }, reviewDuration: { color: '#969696', fontSize: 10, lineHeight: 15 },
  redoButton: { marginTop: 19, flexDirection: 'row', alignItems: 'center', gap: 4 }, redoIcon: { width: 14, height: 14 }, redoLabel: { fontSize: 10, lineHeight: 15 },
  submitError: { marginTop: 7, color: theme.colors.error, fontSize: 10, lineHeight: 15, textAlign: 'center' },
  conversationExampleButton: { minHeight: 28, marginTop: 12, borderWidth: 1, borderColor: '#9D9D9D', borderRadius: 10, backgroundColor: theme.colors.surface, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  conversationExampleButtonLabel: { color: '#9D9D9D', fontSize: 11, lineHeight: 16, fontWeight: '600' },
  conversationExampleAnswer: { width: '72%', minHeight: 58, marginTop: 12, borderWidth: 1, borderColor: '#9D9D9D', borderRadius: 10, backgroundColor: theme.colors.surface, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' },
  conversationExampleEnglish: { fontSize: 12, lineHeight: 18, fontWeight: '600', textAlign: 'center' }, conversationExampleThai: { color: '#9D9D9D', fontSize: 11, lineHeight: 16, textAlign: 'center' },
  conversationExampleHide: { marginTop: 3, color: '#9D9D9D', fontSize: 9, lineHeight: 13, textDecorationLine: 'underline' },
  learnerCard: { width: '100%', minHeight: 65, marginTop: 18, borderWidth: 1, borderRadius: 9, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  learnerCardCorrect: { borderColor: practiceColors.correctButton, backgroundColor: practiceColors.correctPanel }, learnerCardIncorrect: { borderColor: practiceColors.incorrectButton, backgroundColor: practiceColors.incorrectPanel },
  learnerPlayIcon: { width: 38, height: 38 }, learnerCopy: { flex: 1, gap: 2 }, learnerTitle: { fontSize: 12, lineHeight: 17, fontWeight: '700' }, learnerTranscript: { color: '#555', fontSize: 12, lineHeight: 18 },
  cannotSpeakButton: { alignSelf: 'center', paddingVertical: 2, paddingHorizontal: 12 }, cannotSpeakText: { color: '#5E5E5E', fontSize: 10, lineHeight: 14, textDecorationLine: 'underline' },
  resultFooter: { width: '100%', borderWidth: 1.5, borderBottomWidth: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 14, gap: 12 },
  resultFooterCorrect: { borderColor: practiceColors.correctButton, backgroundColor: practiceColors.correctPanel }, resultFooterIncorrect: { borderColor: practiceColors.incorrectButton, backgroundColor: practiceColors.incorrectPanel },
  feedbackDetail: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 }, feedbackStars: { width: 42, height: 42 }, feedbackCopy: { flex: 1, gap: 3 }, feedbackText: { fontSize: 12, lineHeight: 18 },
  continueButton: { width: '100%', minHeight: 44, borderWidth: 1.5, borderColor: practiceColors.text, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  continueCorrect: { backgroundColor: practiceColors.correctButton }, continueIncorrect: { backgroundColor: practiceColors.incorrectButton }, continueLabel: { ...theme.typography.buttonLabel },
});
