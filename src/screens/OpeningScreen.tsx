import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';

import airplaneImage from '@/assets/images/app-opening/app-download-airplane.png';
import backgroundArtworkImage from '@/assets/images/app-opening/app-download-page-background.webp';
import pailinForegroundImage from '@/assets/images/app-opening/app-download-page-pailin.webp';
import fullLogoImage from '@/assets/images/pailin-abroad-full-logo.png';
import { AppText } from '@/src/components/ui/AppText';
import { OpeningContinueButton } from '@/src/components/ui/OpeningContinueButton';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { OpeningIntroduction } from './OpeningIntroduction';
import { useOpeningScreen } from '@/src/context/opening-screen-context';

type OpeningScreenProps = {
  preview?: boolean;
  onPreviewContinue?: () => void;
};

export function OpeningScreen({ preview = false, onPreviewContinue }: OpeningScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { completeOpeningScreen } = useOpeningScreen();
  const [isContinuing, setIsContinuing] = useState(false);
  const [showIntroduction, setShowIntroduction] = useState(false);
  const [introductionLanguage, setIntroductionLanguage] = useState<'th' | 'en'>('th');
  const { setUiLanguage } = useUiLanguage();
  const flightProgress = useSharedValue(reduceMotion ? 0.58 : 0);
  const flightBob = useSharedValue(0);
  const contentWidth = Math.min(width, 560);
  const contentHeight = Math.max(560, height - insets.top);
  const compact = contentHeight < 720;

  useEffect(() => {
    if (reduceMotion || showIntroduction) {
      flightProgress.value = 0.58;
      flightBob.value = 0;
      return;
    }

    flightProgress.value = 0;
    flightProgress.value = withRepeat(
      withTiming(1, { duration: 5200, easing: Easing.linear }),
      -1,
      false
    );
    flightBob.value = withRepeat(
      withSequence(
        withTiming(-4, { duration: 700, easing: Easing.inOut(Easing.sin) }),
        withTiming(4, { duration: 700, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );

    return () => {
      cancelAnimation(flightProgress);
      cancelAnimation(flightBob);
    };
  }, [flightBob, flightProgress, reduceMotion, showIntroduction]);

  const flightStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -125 + flightProgress.value * (contentWidth + 150) },
      { translateY: flightBob.value },
    ],
  }));

  const handleContinue = async () => {
    if (isContinuing) return;
    setUiLanguage(introductionLanguage);
    if (preview) {
      if (onPreviewContinue) { onPreviewContinue(); return; }
      router.replace('/auth-preview');
      return;
    }

    setIsContinuing(true);
    try {
      await completeOpeningScreen();
      router.replace('/(tabs)');
    } catch (error) {
      console.warn('[opening-screen] Could not save completion state', error);
      Alert.alert(
        introductionLanguage === 'th' ? 'ลองอีกครั้ง' : 'Try again',
        introductionLanguage === 'th' ? 'ยังบันทึกไม่ได้ กรุณาลองอีกครั้ง' : 'Could not save your progress. Please try again.'
      );
      setIsContinuing(false);
    }
  };

  if (showIntroduction) {
    return (
      <OpeningIntroduction
        language={introductionLanguage}
        onLanguageChange={setIntroductionLanguage}
        onBack={() => setShowIntroduction(false)}
        onComplete={() => void handleContinue()}
        isContinuing={isContinuing}
      />
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={[styles.page, { width: contentWidth }]}>
        <Animated.View
          pointerEvents="none"
          style={[styles.flight, { top: contentHeight * (compact ? 0.255 : 0.28) }, flightStyle]}>
          <View style={styles.airplaneCrop}>
            <Image source={airplaneImage} contentFit="contain" style={styles.airplane} />
          </View>
        </Animated.View>

        <Image
          pointerEvents="none"
          source={backgroundArtworkImage}
          contentFit="fill"
          style={StyleSheet.absoluteFill}
        />

        <Image
          source={fullLogoImage}
          contentFit="contain"
          style={[styles.logo, { top: contentHeight * 0.028, width: Math.min(contentWidth * 0.43, 210) }]}
        />

        <View style={[styles.headingGroup, { top: contentHeight * (compact ? 0.105 : 0.115) }]}>
          <AppText
            language="th"
            variant="title"
            style={[styles.title, { fontSize: Math.min(compact ? 38 : 44, contentWidth * 0.105) }]}>
            อังกฤษติดปาก
          </AppText>
          <AppText language="th" variant="body" style={[styles.subtitle, compact ? styles.subtitleCompact : null]}>
            ฝึกภาษาอังกฤษจากบทสนทนา{`\n`}ในชีวิตจริง!
          </AppText>
        </View>

        <Image
          pointerEvents="none"
          source={pailinForegroundImage}
          contentFit="fill"
          style={StyleSheet.absoluteFill}
        />

        <View pointerEvents="none" style={[styles.bottomGradient, { height: contentHeight * 0.24 }]}>
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <SvgLinearGradient id="openingBottomFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#EFF5F8" stopOpacity="0" />
                <Stop offset="0.42" stopColor="#EFF5F8" stopOpacity="0.72" />
                <Stop offset="1" stopColor="#EFF5F8" stopOpacity="0.98" />
              </SvgLinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#openingBottomFade)" />
          </Svg>
        </View>

        <OpeningContinueButton
          label="ลุยกันเลย!"
          language="th"
          onPress={() => setShowIntroduction(true)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#BCECFF',
  },
  page: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#BCECFF',
  },
  logo: {
    position: 'absolute',
    alignSelf: 'center',
    height: 36,
  },
  headingGroup: {
    position: 'absolute',
    left: 18,
    right: 18,
    alignItems: 'center',
  },
  title: {
    color: '#171717',
    fontWeight: '700',
    lineHeight: 54,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    color: '#171717',
    fontSize: 20,
    lineHeight: 29,
    fontWeight: '600',
    textAlign: 'center',
  },
  subtitleCompact: {
    marginTop: 2,
    fontSize: 17,
    lineHeight: 24,
  },
  flight: {
    position: 'absolute',
    left: 0,
    width: 79,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  airplaneCrop: {
    width: 79,
    height: 48,
    overflow: 'hidden',
  },
  airplane: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 145,
    height: 48,
  },
  bottomGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});
