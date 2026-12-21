import {
  setAudioModeAsync,
  setIsAudioActiveAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  LayoutAnimation,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import {
  getPlacementAudioUrl,
  getPlacementConversations,
  PlacementConversation,
  savePlacementResult,
} from '@/src/api/placement-test';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { PlacementDailyChallengeResult } from '@/src/components/placement/PlacementDailyChallengeResult';
import { PlacementButton, PlacementTablet, PlacementTip } from '@/src/components/placement-test/PlacementTablet';
import { PlacementAudioControls } from '@/src/components/placement-test/PlacementAudioControls';
import { SpeakingCoachLoader } from '@/src/components/speaking/SpeakingCoachLoader';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { posthog } from '@/src/config/posthog';

const MINIMUM_CALCULATION_TIME_MS = 3000;

const configurePlacementPlayback = async (resetSession = false) => {
  if (resetSession) {
    await setIsAudioActiveAsync(false);
  }
  await setAudioModeAsync({
    allowsRecording: false,
    playsInSilentMode: true,
    shouldPlayInBackground: false,
    interruptionMode: 'doNotMix',
  });
  await setIsAudioActiveAsync(true);
};

export function PlacementTestScreen() {
  const router = useRouter();
  const { continueAsGuest, hasAccount, user, profile } = useAppSession();
  const { uiLanguage } = useUiLanguage();
  const params = useLocalSearchParams<{ preview?: string }>();
  const preview = params.preview === '1' && profile?.is_admin === true;
  const [conversations, setConversations] = useState<PlacementConversation[]>([]);
  const [conversationOrder, setConversationOrder] = useState(1);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [resultLevel, setResultLevel] = useState<number | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [hasStartedAudio, setHasStartedAudio] = useState(false);
  const delayedPlaybackRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const calculationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSavingResultRef = useRef(false);
  const [resultReveal] = useState(() => new Animated.Value(0));
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isAudioSessionReady, setIsAudioSessionReady] = useState(false);

  const conversation = useMemo(
    () => conversations.find((item) => item.conversation_order === conversationOrder) ?? null,
    [conversationOrder, conversations]
  );
  const audioUrl = conversation && isAudioSessionReady
    ? getPlacementAudioUrl(conversation.audio_path)
    : null;
  const currentQuestion = conversation?.questions[questionIndex] ?? null;
  const player = useAudioPlayer(audioUrl, { updateInterval: 250 });
  const playerStatus = useAudioPlayerStatus(player);
  const closePreview = async () => {
    posthog.capture('placement_test_exited', {
      conversation_order: conversationOrder,
      question_number: questionIndex + 1,
      audio_started: hasStartedAudio,
      completed: resultLevel !== null,
    });
    if (delayedPlaybackRef.current) {
      clearTimeout(delayedPlaybackRef.current);
      delayedPlaybackRef.current = null;
    }
    if (calculationTimerRef.current) {
      clearTimeout(calculationTimerRef.current);
      calculationTimerRef.current = null;
    }
    player.pause();
    if (preview) { router.back(); return; }
    if (!hasAccount) {
      await continueAsGuest();
    }
    router.replace('/(tabs)');
  };
  const progressRatio = playerStatus.duration > 0
    ? Math.max(0, Math.min(1, playerStatus.currentTime / playerStatus.duration))
    : 0;

  const seekToRatio = (ratio: number) => {
    if (!playerStatus.duration) return;
    void player.seekTo(Math.max(0, Math.min(1, ratio)) * playerStatus.duration);
  };

  const skipAudio = (millis: number) => {
    const nextTime = Math.max(0, Math.min(playerStatus.duration || 0, playerStatus.currentTime + millis / 1000));
    void player.seekTo(nextTime);
  };

  const toggleAudio = async () => {
    if (playerStatus.playing) {
      player.pause();
      return;
    }
    try {
      await configurePlacementPlayback();
    } catch (audioSessionError) {
      console.warn('[placement-test] failed to activate playback session', audioSessionError);
      return;
    }
    if (playerStatus.didJustFinish || (playerStatus.duration > 0 && playerStatus.currentTime >= playerStatus.duration)) {
      await player.seekTo(0);
    }
    player.play();
  };

  const startTestAudio = () => {
    setHasStartedAudio(true);
    if (delayedPlaybackRef.current) {
      clearTimeout(delayedPlaybackRef.current);
    }
    delayedPlaybackRef.current = setTimeout(() => {
      delayedPlaybackRef.current = null;
      void toggleAudio();
    }, 0);
  };

  useEffect(() => {
    let isActive = true;

    void configurePlacementPlayback(true)
      .catch((audioSessionError) => {
        console.warn('[placement-test] failed to configure playback session', audioSessionError);
      })
      .finally(() => {
        if (isActive) {
          setIsAudioSessionReady(true);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    void getPlacementConversations()
      .then((rows) => {
        if (rows.length !== 3) {
          throw new Error(`Expected 3 placement conversations; found ${rows.length}.`);
        }
        setConversations(rows);
      })
      .catch((loadError) => {
        setError(loadError instanceof Error ? loadError.message : 'ไม่สามารถโหลดแบบทดสอบวัดระดับได้');
      })
      .finally(() => setLoading(false));
  }, [loadAttempt]);

  useEffect(() => {
    return () => {
      if (delayedPlaybackRef.current) {
        clearTimeout(delayedPlaybackRef.current);
      }
      if (calculationTimerRef.current) {
        clearTimeout(calculationTimerRef.current);
      }
    };
  }, []);

  const submitConversation = async () => {
    if (!conversation) {
      return;
    }

    const unanswered = conversation.questions.some((question) => answers[question.id] === undefined);
    if (unanswered) {
      Alert.alert('แบบทดสอบวัดระดับ', 'กรุณาตอบคำถามทุกข้อก่อนดำเนินการต่อ');
      return;
    }

    const correctCount = conversation.questions.reduce(
      (count, question) => count + (answers[question.id] === question.correctChoice ? 1 : 0),
      0
    );
    const outcome = conversation.scoring_rules.find(
      (rule) => correctCount >= rule.minCorrect && correctCount <= rule.maxCorrect
    );

    if (!outcome) {
      Alert.alert('แบบทดสอบวัดระดับ', 'ไม่พบเกณฑ์คะแนนที่ตรงกับผลลัพธ์นี้');
      return;
    }

    posthog.capture('placement_test_section_completed', {
      conversation_order: conversation.conversation_order,
      correct_count: correctCount,
      question_count: conversation.questions.length,
      continues_to_section: outcome.nextConversation ?? null,
      result_level: outcome.level ?? null,
    });

    player.pause();
    if (typeof outcome.nextConversation === 'number') {
      setConversationOrder(outcome.nextConversation);
      setQuestionIndex(0);
      setHasStartedAudio(false);
      return;
    }
    if (typeof outcome.level === 'number') {
      if (isSavingResultRef.current) return;
      isSavingResultRef.current = true;
      const level = outcome.level;
      setIsCalculating(true);
      try {
        if (!preview) await savePlacementResult(level, user?.id ?? null);
      } catch (saveError) {
        isSavingResultRef.current = false;
        setIsCalculating(false);
        console.warn('[placement-test] failed to save result', saveError);
        Alert.alert(
          'แบบทดสอบวัดระดับ',
          'ไม่สามารถบันทึกผลการวัดระดับได้ กรุณาลองอีกครั้ง'
        );
        return;
      }
      posthog.capture('placement_test_completed', { result_level: level });
      calculationTimerRef.current = setTimeout(() => {
        calculationTimerRef.current = null;
        LayoutAnimation.configureNext({
          duration: 450,
          create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
          update: { type: LayoutAnimation.Types.easeInEaseOut },
        });
        setResultLevel(level);
        setIsCalculating(false);
        Animated.timing(resultReveal, {
          toValue: 1,
          duration: 450,
          useNativeDriver: true,
        }).start();
      }, MINIMUM_CALCULATION_TIME_MS);
    }
  };

  const goToNextQuestion = () => {
    if (!conversation || !currentQuestion || answers[currentQuestion.id] === undefined) return;

    if (questionIndex < conversation.questions.length - 1) {
      setQuestionIndex((current) => current + 1);
      return;
    }

    void submitConversation();
  };

  if (resultLevel !== null) {
    return <Animated.View style={{ flex: 1, opacity: resultReveal }}>
      <PlacementDailyChallengeResult level={resultLevel} preview={preview} />
    </Animated.View>;
  }

  const th = uiLanguage === 'th';
  const stageTitle = th
    ? conversationOrder === 1 ? 'มาฟังกันเลย' : conversationOrder === 2 ? 'เก่งมาก!' : 'เยี่ยมไปเลย!'
    : conversationOrder === 1 ? 'Let’s listen' : conversationOrder === 2 ? 'Nice work!' : 'Impressive!';
  const stageDescription = th
    ? conversationOrder === 1 ? 'ตอบคำถามไปพร้อมกับฟัง\nและฟังซ้ำได้ตามต้องการ!' : conversationOrder === 2 ? 'พร้อมลองบทสนทนา\nที่ท้าทายขึ้นอีกนิดไหม?' : 'เหลืออีกแค่\nบทสนทนาเดียวแล้ว!'
    : conversationOrder === 1 ? 'Answer the questions as you listen\nand replay if needed!' : conversationOrder === 2 ? 'Ready for something a little\nmore challenging?' : 'Just one more\nconversation to go!';
  const showQuestions = conversation && currentQuestion && hasStartedAudio && !isCalculating && !loading && !error;
  return <PlacementTablet title={th ? 'แบบทดสอบวัดระดับ' : 'PLACEMENT TEST'} onClose={() => void closePreview()}
    footer={showQuestions ? <PlacementAudioControls language={uiLanguage} playing={playerStatus.playing} loading={!playerStatus.isLoaded || playerStatus.isBuffering}
      progress={progressRatio} onToggle={() => void toggleAudio()} onSkip={skipAudio} onSeek={seekToRatio} /> : undefined}>
    {loading ? <View style={styles.center}><ActivityIndicator color="#2563EB" /></View>
      : error ? <View style={styles.errorContent}>
        <AppText language={uiLanguage} style={styles.error}>{error}</AppText>
        <PlacementButton language={uiLanguage} label={th ? 'ลองอีกครั้ง' : 'Try again'} onPress={() => { setLoading(true); setError(null); setLoadAttempt(value => value + 1); }} />
      </View>
      : isCalculating ? <View style={styles.center}><SpeakingCoachLoader accessibilityLabel={th ? 'กำลังคำนวณผลการวัดระดับ' : 'Calculating placement result'} /></View>
      : !hasStartedAudio && conversation ? <ScrollView contentContainerStyle={styles.stageContent} showsVerticalScrollIndicator={false}>
        <AppText language={uiLanguage} variant="title" accessibilityRole="header" style={styles.stageTitle}>{stageTitle}</AppText>
        <AppText language={uiLanguage} style={styles.stageDescription}>{stageDescription}</AppText>
        <View style={styles.playArea}>
          <Pressable accessibilityRole="button" accessibilityLabel={th ? 'เล่นบทสนทนา' : 'Play conversation'} disabled={!playerStatus.isLoaded || playerStatus.isBuffering}
          onPress={startTestAudio} style={[styles.mainPlay, !playerStatus.isLoaded && styles.playLoading]}>
          {!playerStatus.isLoaded || playerStatus.isBuffering ? <ActivityIndicator color="#202020" /> : <Svg width={48} height={55} viewBox="0 0 48 52" style={{ transform: [{ translateX: 3 }] }}><Polygon points="8,3 44,26 8,49" fill="#FFFFFF" stroke="#202020" strokeWidth={1.75} strokeLinejoin="round" /></Svg>}
          </Pressable>
        </View>
        <View style={styles.tip}><PlacementTip language={uiLanguage} /></View>
      </ScrollView>
      : showQuestions ? <ScrollView key={currentQuestion.id} contentContainerStyle={styles.questionContent} showsVerticalScrollIndicator={false}>
        <View style={styles.progress} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: conversation.questions.length, now: questionIndex + 1 }}>
          {conversation.questions.map((question, index) => <View key={question.id} style={[styles.segment, index <= questionIndex && styles.segmentActive]} />)}
        </View>
        <AppText language={uiLanguage} variant="title" accessibilityRole="header" style={styles.question}>{th ? currentQuestion.promptTh ?? currentQuestion.prompt : currentQuestion.prompt}</AppText>
        <View style={styles.choices} accessibilityRole="radiogroup">
          {(th ? currentQuestion.choicesTh ?? currentQuestion.choices : currentQuestion.choices).map((choice, index) => <Pressable key={`${currentQuestion.id}-${index}`} accessibilityRole="radio" accessibilityLabel={choice}
            accessibilityState={{ checked: answers[currentQuestion.id] === index }} onPress={() => setAnswers(current => ({ ...current, [currentQuestion.id]: index }))}
            style={[styles.choice, answers[currentQuestion.id] === index && styles.choiceSelected]}>
            <AppText language={uiLanguage} style={styles.choiceText}>{choice}</AppText>
          </Pressable>)}
        </View>
        <View style={styles.next}><PlacementButton language={uiLanguage} label={th ? 'ถัดไป' : 'NEXT'} disabled={answers[currentQuestion.id] === undefined} onPress={goToNextQuestion} /></View>
      </ScrollView> : null}
  </PlacementTablet>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  errorContent: { flex: 1, justifyContent: 'center', padding: 20, gap: 20 },
  error: { fontSize: 13, lineHeight: 20, color: '#B42318', textAlign: 'center' },
  stageContent: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 58, paddingBottom: 26, alignItems: 'center' },
  stageTitle: { color: '#202020', textAlign: 'center', fontSize: 26, lineHeight: 34, fontWeight: '700' },
  stageDescription: { color: '#202020', textAlign: 'center', fontSize: 12, lineHeight: 20, marginTop: 12 },
  playArea: { flexGrow: 1, minHeight: 186, width: '100%', alignItems: 'center', justifyContent: 'center', paddingVertical: 24 },
  mainPlay: { width: 138, height: 138, borderRadius: 80, borderWidth: 2, borderColor: '#202020', backgroundColor: '#BCE875', boxShadow: '3px 4px 0px #202020', alignItems: 'center', justifyContent: 'center' },
  playLoading: { opacity: 0.6 },
  tip: { width: '100%', paddingTop: 24 },
  questionContent: { flexGrow: 1, paddingHorizontal: 14, paddingTop: 16, paddingBottom: 18 },
  progress: { flexDirection: 'row', gap: 10 },
  segment: { flex: 1, height: 9, borderRadius: 8, borderWidth: 1, borderColor: '#202020', backgroundColor: '#FFFFFF' },
  segmentActive: { backgroundColor: '#B9EBF9' },
  question: { marginTop: 20, color: '#202020', fontSize: 16, lineHeight: 23, fontWeight: '600', paddingHorizontal: 10 },
  choices: { gap: 8, marginTop: 20 },
  choice: { minHeight: 45, borderWidth: 1, borderColor: '#CECECE', borderRadius: 11, paddingHorizontal: 12, paddingVertical: 12, justifyContent: 'center', backgroundColor: '#FFFFFF' },
  choiceSelected: { backgroundColor: '#B9EBF9', borderColor: '#202020' },
  choiceText: { color: '#202020', fontSize: 13, lineHeight: 20 },
  next: { marginTop: 'auto', paddingTop: 24 },
});
