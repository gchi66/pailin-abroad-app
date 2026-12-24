import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import {
  AudioQuality, IOSOutputFormat, RecordingPresets, requestRecordingPermissionsAsync,
  setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus,
  useAudioRecorder,
} from 'expo-audio';
import { Image } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Platform, ScrollView, StyleSheet, View } from 'react-native';


import type { DailyChallengeAnswer, DailyChallengeSpeakingItem } from '@/src/api/daily-challenge';
import { practiceColors } from '@/src/components/practice/PracticeExerciseUI';
import { AppText } from '@/src/components/ui/AppText';
import { SpeakingCoachLoader } from '@/src/components/speaking/SpeakingCoachLoader';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { waitForAudioLoaded } from '@/src/lib/audio-playback';
import { DAILY_CHALLENGE_AUDIO_TIMEOUT_MS } from '@/src/lib/daily-challenge-audio';
import { createAudioPlaybackGate } from '@/src/lib/audio-playback-gate';
import { activatePlaybackAudioSession } from '@/src/lib/audio-session';
import { SpeakingBanner, SpeakingMicrophone, speakingStyles as ui } from '@/src/components/speaking/SpeakingExerciseUI';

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
  const held = useRef(false);
  const capturing = useRef(false);
  const [phase, setPhase] = useState<'prompt' | 'recording' | 'review'>('prompt');
  const [recordedUri, setRecordedUri] = useState<string | null>(null);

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

  const start = async () => {
    if (transition.current || disabled || phase === 'recording') return;
    held.current = true;
    transition.current = true;
    setTransitioning(true);
    let stage = 'permission';
    let recordingMode = false;
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!held.current || !mounted.current || AppState.currentState !== 'active') return;
      if (!permission.granted) { Alert.alert('Microphone permission needed', 'Allow microphone access to record your answer.'); return; }
      stage = 'stop-playback';
      promptPlayer.pause(); recordedPlayer.pause();
      await playbackGate.stop();
      await onBeforeRecord();
      if (!held.current || !mounted.current || AppState.currentState !== 'active') return;
      setRecordedUri(null);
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
      if (!held.current) {
        await recorder.stop();
        await activatePlaybackAudioSession();
        return;
      }
      recorder.record();
      capturing.current = true;
      setPhase('recording');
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
    held.current = false;
    if (transition.current || !capturing.current) return;
    capturing.current = false;
    transition.current = true;
    setTransitioning(true);
    try {
      await recorder.stop();
      const uri = recorder.uri ?? recorder.getStatus().url;
      if (!uri) throw new Error('The recording did not produce an audio file.');
      // Preserve a successful capture even if restoring playback fails.
      try { await activatePlaybackAudioSession(); } catch (error) { console.warn('[daily-challenge] playback restore failed', error); }
      if (!mounted.current) return;
      setRecordedUri(uri);
      setPhase('review');
      await onSubmit(uri);
    } catch (cause) {
      console.warn('[daily-challenge] recording stop failed', cause);
      if (mounted.current) {
        setPhase('prompt');
        Alert.alert(tr('Could not save recording', 'บันทึกเสียงไม่ได้'), tr('Please record your answer again.', 'กรุณาบันทึกคำตอบอีกครั้ง'));
      }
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

  const open = item.practice_type === 'open';
  const translation = item.practice_type === 'translation';
  const outcome = isUnclear ? 'unclear' : isCorrect ? 'correct' : hasResult ? 'incorrect' : 'prompt';
  const title = isUnclear ? tr('Didn’t catch that!', 'ฟังไม่ชัดเลย!')
    : isCorrect ? tr('Correct!', 'ถูกต้อง!') : hasResult ? tr('Not quite!', 'เกือบแล้ว!')
    : open ? tr('Answer the question!', 'ตอบคำถาม!') : translation ? tr('Let’s translate!', 'มาแปลกัน!')
    : tr('Listen, then repeat!', 'ฟังแล้วพูดตาม!');
  const feedback = answer?.evaluation?.displayed_issues?.map(issue =>
    th ? issue.description_th || issue.description_en : issue.description_en).filter(Boolean).join('\n');
  const detail = feedback || (th && answer?.feedback_th) || answer?.feedback_en ||
    (open ? (th && item.tip_th) || item.tip_en || tr('Answer in English.', 'ตอบเป็นภาษาอังกฤษ')
      : translation ? tr('Tell me how you’d say this in English.', 'พูดประโยคนี้เป็นภาษาอังกฤษ')
      : tr('Try to match my pronunciation.', 'ลองออกเสียงตามไพลิน'));
  const recording = phase === 'recording';
  const busy = transitioning || replacing || recording;
  const tryAgain = () => {
    setPhase('prompt');
    setRecordedUri(null);
    onRetry?.();
  };
  const button = (label: string, action: () => void, accessibilityLabel = label) => (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} disabled={busy}
      onPress={action} style={[ui.conversationResultButton, { backgroundColor: isCorrect ? '#B9E671' : practiceColors.checkButton }]}>
      <AppText language={language} style={[ui.conversationResultButtonLabel, { color: isCorrect ? practiceColors.text : '#FFF' }]}>{label}</AppText>
    </Pressable>
  );
  const promptAudio = item.prompt_audio_url && (
    <Pressable accessibilityRole="button" accessibilityLabel={open ? "Play Pailin's question" : 'Play Pailin'}
      accessibilityState={{ busy: promptLoading }} disabled={busy || promptLoading} onPress={playPrompt} style={hasResult ? ui.audioPill : ui.audioCircle}>
      {promptLoading ? <ActivityIndicator size="small" color={practiceColors.checkButton} />
        : <MaterialIcons name={promptStatus.playing ? 'pause' : 'volume-up'} size={25} color={practiceColors.checkButton} />}
      {hasResult && <AppText language={language} style={ui.controlLabel}>{tr('Pailin', 'ไพลิน')}</AppText>}
    </Pressable>
  );

  if (evaluating) return <View style={styles.container}><SpeakingCoachLoader accessibilityLabel={tr('Evaluating your answer', 'กำลังประเมินคำตอบ')} /></View>;

  return <View style={styles.container}>
    <ScrollView style={styles.scroll} contentContainerStyle={ui.exerciseContent} showsVerticalScrollIndicator={false}>
      <SpeakingBanner language={language} title={title} detail={detail} outcome={outcome} />
      <View style={[ui.promptArea, open && ui.openPromptArea]}>
        {open && promptAudio}
        <AppText language={translation ? 'th' : 'en'} style={ui.promptTitle}>{translation ? item.prompt_th : item.prompt_en}</AppText>
        {!translation && !!item.prompt_th && <AppText language="th" style={ui.promptTranslation}>{item.prompt_th}</AppText>}
        <View style={ui.inlineRow}>
          {!open && (!translation || hasResult) && promptAudio}
          {recordedUri && (hasResult || error) && <Pressable accessibilityRole="button" accessibilityLabel="Play your recording"
            disabled={busy} onPress={playRecording} style={ui.audioPill}>
            <MaterialIcons name={recordedStatus.playing ? 'pause' : 'volume-up'} size={20} color={practiceColors.text} />
            <AppText language={language} style={ui.controlLabel}>{tr('You', 'คุณ')}</AppText>
          </Pressable>}
        </View>
        {open && !hasResult && !!example?.en && <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showExample }} onPress={() => setShowExample(!showExample)} style={ui.inlineRow}>
            <MaterialIcons name="visibility" size={15} color={practiceColors.checkButton} />
            <AppText language={language} style={ui.textLink}>{showExample ? tr('Hide example answer', 'ซ่อนตัวอย่างคำตอบ') : tr('Example answer', 'ตัวอย่างคำตอบ')}</AppText>
          </Pressable>
          {showExample && <View style={ui.exampleCopy}><AppText style={ui.controlLabel}>{example.en}</AppText>
            {!!example.th && <AppText language="th" style={ui.bannerDetail}>{example.th}</AppText>}</View>}
        </>}
        {hasResult && open && simulated && <AppText language={language} style={ui.bannerDetail}>{tr('Preview recording — not transcribed.', 'เสียงตัวอย่าง — ไม่มีการถอดเสียง')}</AppText>}
        {hasResult && !!answer?.evaluation?.transcript && <AppText style={ui.controlLabel}>{answer.evaluation.transcript}</AppText>}
        {!isCorrect && !!answer?.evaluation?.corrected_answer && <AppText style={ui.bannerDetail}>{answer.evaluation.corrected_answer}</AppText>}
        {!!error && <AppText language={language} style={ui.bannerDetail}>{error}</AppText>}
      </View>
    </ScrollView>
    <View style={[ui.speakingFooter, { paddingBottom: Math.max(10, bottomInset + 6) }]}>
      {!hasResult && <SpeakingMicrophone language={language} recording={recording} disabled={Boolean(disabled) || replacing}
        onPressIn={start} onPressOut={stop} />}
      {!hasResult && attemptNumber > 1 && <AppText language={language} style={ui.controlLabel}>{tr(`Try ${attemptNumber} of 2`, `ครั้งที่ ${attemptNumber} จาก 2`)}</AppText>}
      {!hasResult && error && recordedUri && button(tr('RETRY SUBMISSION', 'ลองส่งอีกครั้ง'), submit)}
      {hasResult && (retryAllowed ? button(tr('TRY AGAIN', 'ลองอีกครั้ง'), tryAgain, 'Record another attempt')
        : unclearLimitReached ? button(tr('SKIP QUESTION', 'ข้ามคำถาม'), replaceSpeaking)
        : button(tr('CONTINUE', 'ไปต่อ'), onContinue))}
      {(!hasResult || retryAllowed) && <View style={ui.skipSlot}>
        {!recording && <Pressable accessibilityRole="button" disabled={busy || disabled} onPress={replaceSpeaking} style={ui.conversationResultSkipButton}>
          <AppText language={language} style={ui.conversationResultSkipLabel}>{replacing ? tr('REPLACING QUESTION…', 'กำลังเปลี่ยนคำถาม…') : cannotRecordLabel}</AppText>
        </Pressable>}
      </View>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, marginHorizontal: -22 },
  scroll: { flex: 1 },
});
