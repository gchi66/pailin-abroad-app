import { Feather } from '@expo/vector-icons';
import { useAudioPlayer } from 'expo-audio';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Ellipse, Rect } from 'react-native-svg';

import bedroom from '@/assets/images/new-user/email-verified-yellow.webp';
import ceilingLight from '@/assets/images/new-user/takeoff-ceiling-light.png';
import boardingPass from '@/assets/images/new-user/boarding-pass-white.webp';
import takeoffSound from '@/assets/images/new-user/airplane-takeoff-sound.mp3';
import { AppText } from '@/src/components/ui/AppText';
import { LanguageToggle } from '@/src/components/ui/LanguageToggle';
import { MotionPressable } from '@/src/components/ui/MotionPressable';
import { OpeningContinueButton } from '@/src/components/ui/OpeningContinueButton';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { activatePlaybackAudioSession } from '@/src/lib/audio-session';

export function PreOnboardingScreen({ onComplete, onClose, emailVerified = true }: {
  onComplete: () => void;
  onClose?: () => void;
  emailVerified?: boolean;
}) {
  const { uiLanguage } = useUiLanguage();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [isBoarding, setIsBoarding] = useState(false);
  const passScale = useSharedValue(0.12);
  const passRotation = useSharedValue(-540);
  const passOpacity = useSharedValue(0);
  const passX = useSharedValue(0);
  const passY = useSharedValue(0);
  const player = useAudioPlayer(takeoffSound, { downloadFirst: true });
  const pageWidth = Math.min(width, 560);
  const pageHeight = height - insets.top;
  // Match the original 1604 × 3008 illustration's contained, bottom-aligned size.
  const artworkWidth = Math.min(isBoarding ? width : pageWidth, height * 1604 / 3008);
  const artworkScale = artworkWidth / 1604;
  const th = uiLanguage === 'th';
  const copy = th ? {
    badge: emailVerified ? 'ยืนยันอีเมลแล้ว!' : 'บัญชีพร้อมแล้ว!',
    title: 'พร้อมออกเดินทางหรือยัง?',
    description: 'ฉันเก็บกระเป๋าพร้อมไปแอลเอแล้ว! ไปด้วยกันนะ มาเตรียมตัวเรียนภาษาอังกฤษกันเลย',
    go: 'ไปกันเลย!', boarding: 'บอร์ดดิ้งพาสของไพลิน เที่ยวบิน PA001 จากกรุงเทพฯ ไปแอลเอ', close: 'ปิดตัวอย่าง',
  } : {
    badge: emailVerified ? 'EMAIL VERIFIED!' : 'ACCOUNT READY!',
    title: 'Ready for takeoff?',
    description: 'My bags are packed, and I’m off to LA! Come along, and let’s get you ready for your English adventure.',
    go: 'LET’S GO!', boarding: 'Pailin’s boarding pass. Flight PA001 from Bangkok to Los Angeles.', close: 'Close preview',
  };

  useFocusEffect(useCallback(() => {
    if (!isBoarding) return;
    let active = true;
    let exitTimer: ReturnType<typeof setTimeout> | undefined;
    let completeTimer: ReturnType<typeof setTimeout> | undefined;
    // Reset the sequence if the user leaves and returns to this screen.
    passOpacity.set(0);
    passRotation.set(reduceMotion ? 0 : -540);
    passScale.set(reduceMotion ? 1 : 0.12);
    passX.set(0);
    passY.set(0);
    const startBoarding = async () => {
      try {
        await activatePlaybackAudioSession();
        const startedAt = Date.now();
        while (active && !player.isLoaded && Date.now() - startedAt < 1000) {
          await new Promise(resolve => setTimeout(resolve, 25));
        }
        if (active && player.isLoaded) {
          await player.seekTo(0);
          if (active) player.play();
        }
      } catch (error) {
        console.warn('[pre-onboarding] Could not play takeoff sound', error);
      }
      if (!active) return;
      // Start the visual timeline with playback, leaving room for the entire clip.
      const duration = Math.max(4700, player.isLoaded ? player.duration * 1000 + 200 : 0);
      const exitAt = reduceMotion ? duration - 250 : 2220;
      passOpacity.set(withTiming(1, { duration: reduceMotion ? 200 : 100 }));
      passRotation.set(reduceMotion ? 0 : withTiming(0, { duration: 1100, easing: Easing.out(Easing.cubic) }));
      passScale.set(reduceMotion ? 1 : withSequence(
        withTiming(1.06, { duration: 1000, easing: Easing.out(Easing.cubic) }),
        withTiming(1, { duration: 220, easing: Easing.inOut(Easing.quad) })
      ));
      exitTimer = setTimeout(() => {
        if (!active) return;
        if (reduceMotion) {
          passOpacity.set(withTiming(0, { duration: 250 }));
        } else {
          const flightDuration = duration - exitAt;
          passRotation.set(withTiming(-16, { duration: 450, easing: Easing.inOut(Easing.quad) }));
          passX.set(withTiming(width * 1.4, { duration: flightDuration, easing: Easing.in(Easing.cubic) }));
          passY.set(withTiming(-height * 0.35, { duration: flightDuration, easing: Easing.in(Easing.cubic) }));
          passScale.set(withTiming(0.9, { duration: flightDuration, easing: Easing.in(Easing.quad) }));
        }
      }, exitAt);
      completeTimer = setTimeout(() => { if (active) onComplete(); }, duration);
    };
    void startBoarding();
    return () => {
      active = false;
      clearTimeout(exitTimer);
      clearTimeout(completeTimer);
      cancelAnimation(passOpacity);
      cancelAnimation(passRotation);
      cancelAnimation(passScale);
      cancelAnimation(passX);
      cancelAnimation(passY);
      try { player.pause(); } catch { /* useAudioPlayer may already have released it on unmount. */ }
    };
  }, [height, isBoarding, onComplete, passOpacity, passRotation, passScale, passX, passY, player, reduceMotion, width]));

  const passStyle = useAnimatedStyle(() => ({
    opacity: passOpacity.value,
    transform: [{ translateX: passX.value }, { translateY: passY.value }, { rotate: `${passRotation.value}deg` }, { scale: passScale.value }],
  }));

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <View style={[styles.page, { width: isBoarding ? width : pageWidth }]}>
        <View pointerEvents="none" style={[styles.artwork, { width: artworkWidth, height: artworkScale * 3008 }]}>
          <Image source={bedroom} contentFit="fill" style={StyleSheet.absoluteFill} />
          {/* Cover only the clipped fixture; preserve every other part of the original art. */}
          <Svg viewBox="0 0 1604 3008" style={StyleSheet.absoluteFill}>
            <Rect x={600} y={0} width={410} height={65} fill="#F3E6A9" />
            <Ellipse cx={800} cy={65} rx={215} ry={110} fill="#F3E6A9" />
          </Svg>
          <Image source={ceilingLight} contentFit="fill" style={{ position: 'absolute', left: artworkScale * 547, top: artworkScale * -57, width: artworkScale * 521, height: artworkScale * 206 }} />
        </View>
        {!isBoarding ? <View style={[styles.header, { top: insets.top + 6 }]}>
          {onClose ? <MotionPressable accessibilityRole="button" accessibilityLabel={copy.close} onPress={onClose} style={styles.closeButton}>
            <Feather name="x" size={22} color="#202020" />
          </MotionPressable> : <View />}
          <LanguageToggle />
        </View> : null}
        {!isBoarding ? (
          <>
            <ScrollView style={[styles.messageArea, { top: insets.top + pageHeight * 0.115 + 16, maxHeight: pageHeight * 0.31 }]} contentContainerStyle={styles.messageContent} showsVerticalScrollIndicator={false}>
              <View style={styles.messageCard}>
                <View style={styles.badge}>
                  <AppText language={uiLanguage} variant="caption" style={styles.badgeLabel}>✓ {copy.badge}</AppText>
                </View>
                <AppText language={uiLanguage} variant="title" accessibilityRole="header" style={styles.title}>{copy.title}</AppText>
                <AppText language={uiLanguage} style={styles.description}>{copy.description}</AppText>
              </View>
            </ScrollView>
            <OpeningContinueButton language={uiLanguage} label={copy.go} onPress={() => setIsBoarding(true)} />
          </>
        ) : (
          <Animated.View accessible accessibilityLabel={copy.boarding} accessibilityLiveRegion="polite" style={[styles.boardingPass, { top: insets.top + pageHeight * 0.29, height: pageWidth * 0.68 }, passStyle]}>
            <Image source={boardingPass} contentFit="contain" style={styles.passImage} />
          </Animated.View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', backgroundColor: '#FFFFFF' },
  page: { flex: 1, overflow: 'hidden', backgroundColor: '#F3E6A9' },
  artwork: { position: 'absolute', bottom: 0, alignSelf: 'center' },
  header: { position: 'absolute', top: 6, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 1 },
  closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  messageArea: { position: 'absolute', left: '14%', right: '14%' },
  messageContent: { paddingTop: 15, paddingRight: 5, paddingBottom: 6 },
  messageCard: { borderRadius: 11, borderWidth: 1.5, borderColor: '#202020', backgroundColor: '#FFFFFF', boxShadow: '4px 4px 0px #202020', alignItems: 'center', paddingHorizontal: 18, paddingTop: 28, paddingBottom: 22 },
  badge: { position: 'absolute', top: -15, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 5, borderRadius: 20, borderWidth: 1, borderColor: '#202020', backgroundColor: '#FFFFFF' },
  badgeLabel: { fontSize: 10, lineHeight: 16, fontWeight: '600', letterSpacing: 0.4, color: '#2563EB', textAlign: 'center' },
  title: { color: '#202020', fontSize: 23, lineHeight: 31, fontWeight: '700', textAlign: 'center' },
  description: { marginTop: 10, fontSize: 12, lineHeight: 18, color: '#202020', textAlign: 'center' },
  boardingPass: { position: 'absolute', left: '8%', right: '8%' },
  passImage: { width: '100%', height: '100%' },
});
