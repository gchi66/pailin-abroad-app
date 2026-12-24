import React, { useEffect, useMemo } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { Image } from 'expo-image';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { practiceColors, practiceNeoShadowStyle } from '@/src/components/practice/PracticeExerciseUI';
import { theme } from '@/src/theme/theme';
import pailinCantHearImage from '@/assets/images/speaking-coach/speaking-practice-cant-understand.webp';
import pailinDoTheTaskImage from '@/assets/images/speaking-coach/speaking-practice-pailin.webp';
import pailinGoodJobImage from '@/assets/images/speaking-coach/speaking-practice-good-job.webp';
import pailinTryAgainImage from '@/assets/images/speaking-coach/speaking-practice-try-again.webp';

function RecordingButtonEmphasis() {
  return (
    <View style={speakingStyles.recordingButtonEmphasis}>
      <View pointerEvents="none" style={[speakingStyles.recordingEmphasisRay, speakingStyles.recordingEmphasisLeftTop]} />
      <View pointerEvents="none" style={[speakingStyles.recordingEmphasisRay, speakingStyles.recordingEmphasisLeftMiddle]} />
      <View pointerEvents="none" style={[speakingStyles.recordingEmphasisRay, speakingStyles.recordingEmphasisLeftBottom]} />
      <View pointerEvents="none" style={[speakingStyles.recordingEmphasisRay, speakingStyles.recordingEmphasisRightTop]} />
      <View pointerEvents="none" style={[speakingStyles.recordingEmphasisRay, speakingStyles.recordingEmphasisRightMiddle]} />
      <View pointerEvents="none" style={[speakingStyles.recordingEmphasisRay, speakingStyles.recordingEmphasisRightBottom]} />
    </View>
  );
}

type BannerProps = {
  language: 'en' | 'th';
  title: string;
  detail: string;
  outcome: 'prompt' | 'correct' | 'incorrect' | 'unclear';
};

export function SpeakingBanner({ language, title, detail, outcome }: BannerProps) {
  const unclear = outcome === 'unclear';
  const correct = outcome === 'correct';
  const graded = outcome === 'incorrect';
  const accent = unclear ? '#FFCF36' : correct ? '#B9E671' : graded ? '#FD6969' : practiceColors.checkButton;
  return (
    <View style={[speakingStyles.banner, { boxShadow: `4px 4px 0px ${accent}, 4px 4px 0px 1.5px ${practiceColors.text}` }]}>
      <View style={speakingStyles.bannerCopy}>
        <AppText language={language} style={speakingStyles.bannerTitle}>{title}</AppText>
        <AppText language={language} style={speakingStyles.bannerDetail}>{detail}</AppText>
      </View>
      <Image source={unclear ? pailinCantHearImage : correct ? pailinGoodJobImage : graded ? pailinTryAgainImage : pailinDoTheTaskImage} contentFit="contain" contentPosition="bottom" style={speakingStyles.bannerImage} />
    </View>
  );
}

type MicrophoneProps = {
  language: 'en' | 'th';
  recording: boolean;
  disabled: boolean;
  onPressIn: () => void;
  onPressOut: () => void;
};

export function SpeakingMicrophone({ language, recording, disabled, onPressIn, onPressOut }: MicrophoneProps) {
  const reduceMotion = useReducedMotion();
  const pulse = useMemo(() => new Animated.Value(0), []);
  useEffect(() => {
    pulse.setValue(0);
    if (!recording || reduceMotion) return;
    const loop = Animated.loop(Animated.timing(pulse, {
      toValue: 1, duration: 1200, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    loop.start();
    return () => loop.stop();
  }, [pulse, recording, reduceMotion]);
  const micLabel = recording
    ? (language === 'th' ? 'ปล่อยเพื่อจบการบันทึก' : 'Release to finish')
    : (language === 'th' ? 'กดค้างเพื่อพูด' : 'Hold to speak');
  return (
    <View style={speakingStyles.micArea}>
      <View style={speakingStyles.bubble}>
        {recording && <Animated.View style={[speakingStyles.recordingDot, {
          opacity: pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.15, 1] }),
        }]} />}
        <AppText language={language} style={speakingStyles.controlLabel}>{micLabel}</AppText>
        <View style={speakingStyles.bubbleTail} />
      </View>
      <View style={speakingStyles.micFrame}>
        {recording ? [0, 1].map(ring => (
          <Animated.View key={ring} pointerEvents="none" style={[speakingStyles.recordingRing, {
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.65, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1.04 + ring * 0.12, 1.23 + ring * 0.12] }) }],
          }]} />
        )) : <RecordingButtonEmphasis />}
        <Pressable motionDisabled accessibilityRole="button" accessibilityLabel={micLabel} disabled={disabled} onPressIn={onPressIn} onPressOut={onPressOut} style={[speakingStyles.mic, recording && speakingStyles.activeMic]}>
          <MaterialIcons name="mic" size={60} color={recording ? practiceColors.text : '#FFF'} />
        </Pressable>
      </View>
    </View>
  );
}

export const speakingStyles = StyleSheet.create({
  exerciseContent: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 16, gap: 12 },
  banner: { minHeight: 86, flexDirection: 'row', alignItems: 'center', backgroundColor: 'white', borderRadius: 10, borderWidth: 1.5, borderColor: practiceColors.text, marginRight: 4 },
  bannerCopy: { flex: 1, paddingLeft: 18, paddingVertical: 12, gap: 3 },
  bannerTitle: { fontSize: 21, lineHeight: 28, fontWeight: '700' },
  bannerDetail: { fontSize: 13, lineHeight: 19, color: '#636363', fontWeight: '600' },
  bannerImage: { width: 84, height: 78, alignSelf: 'flex-end', marginHorizontal: 6 },
  gradedPromptArea: { paddingBottom: 110 },
  promptArea: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 18, gap: 12 },
  openPromptArea: { justifyContent: 'flex-start', paddingTop: 24 },
  promptTitle: { fontWeight: '700', fontSize: 29, lineHeight: 39, textAlign: 'center' },
  promptTranslation: { color: '#666', fontWeight: '600', textAlign: 'center' },
  inlineRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  audioCircle: { ...practiceNeoShadowStyle, backgroundColor: 'white', width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  audioPill: { ...practiceNeoShadowStyle, boxShadow: '3px 3px 0px #FFCF36, 3px 3px 0px 1.5px #1E1E1E', flexDirection: 'row', gap: 6, backgroundColor: 'white', borderRadius: 24, minHeight: 42, paddingHorizontal: 16, alignItems: 'center' },
  controlLabel: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  textLink: { fontSize: 13, color: practiceColors.checkButton, fontWeight: '600', textAlign: 'center' },
  exampleCopy: { alignItems: 'center', gap: 3 },
  speakingFooter: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 16, gap: 10 },
  skipSlot: { minHeight: 18, justifyContent: 'center' },
  micArea: { alignItems: 'center', paddingBottom: 12 },
  bubble: { flexDirection: 'row', gap: 7, minWidth: 164, minHeight: 34, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 3, borderWidth: 2, borderColor: practiceColors.text, borderRadius: 11, backgroundColor: 'white', zIndex: 1 },
  bubbleTail: { position: 'absolute', bottom: -7, alignSelf: 'center', width: 12, height: 12, transform: [{ rotate: '45deg' }], borderRightWidth: 2, borderBottomWidth: 2, borderColor: practiceColors.text, backgroundColor: 'white' },
  recordingDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#FD6969' },
  micFrame: { height: 138, justifyContent: 'center', alignItems: 'center', width: 220 },
  mic: { ...practiceNeoShadowStyle, width: 106, height: 106, borderRadius: 53, alignItems: 'center', justifyContent: 'center', backgroundColor: practiceColors.checkButton },
  activeMic: { backgroundColor: '#BCECFF' },
  recordingRing: { position: 'absolute', width: 106, height: 106, borderRadius: 53, borderWidth: 3, borderColor: '#77D7FA' },
  recordingButtonEmphasis: {
    width: 214,
    height: 90,
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingEmphasisRay: {
    position: 'absolute',
    width: 28,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#FFCA24',
  },
  recordingEmphasisLeftTop: { left: 13, top: 18, transform: [{ rotate: '28deg' }] },
  recordingEmphasisLeftMiddle: { left: 5, top: 42 },
  recordingEmphasisLeftBottom: { left: 13, bottom: 18, transform: [{ rotate: '-28deg' }] },
  recordingEmphasisRightTop: { right: 13, top: 18, transform: [{ rotate: '-28deg' }] },
  recordingEmphasisRightMiddle: { right: 5, top: 42 },
  recordingEmphasisRightBottom: { right: 13, bottom: 18, transform: [{ rotate: '28deg' }] },
  conversationResultButton: {
    ...practiceNeoShadowStyle,
    width: '100%',
    minHeight: 44,
    borderWidth: 1.5,
    borderColor: practiceColors.text,
    borderRadius: 24,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conversationResultButtonLabel: {
    color: practiceColors.text,
    ...theme.typography.buttonLabel,
  },
  conversationResultSkipButton: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 2 },
  conversationResultSkipLabel: {
    color: '#5E5E5E',
    fontSize: 10,
    lineHeight: 14,
    textDecorationLine: 'underline',
  },
});
