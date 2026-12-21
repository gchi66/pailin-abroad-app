import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import firstIllustration from '@/assets/images/new-user/opening-pailin-1.webp';
import secondIllustration from '@/assets/images/new-user/opening-pailin-2.webp';
import thirdIllustration from '@/assets/images/new-user/opening-pailin-3.webp';
import { AppText } from '@/src/components/ui/AppText';
import { LanguageToggle } from '@/src/components/ui/LanguageToggle';
import { MotionPressable } from '@/src/components/ui/MotionPressable';
import { OpeningContinueButton } from '@/src/components/ui/OpeningContinueButton';

const pages = [
  {
    image: firstIllustration,
    th: {
      title: 'สวัสดี ฉันไพลิน!',
      description: 'ฉันมาจากเมืองไทย และกำลังจะไปเรียนที่แอลเอหนึ่งปี! ตื่นเต้นที่จะได้เจอเพื่อนใหม่และออกไปสำรวจเมืองแล้ว!',
    },
    en: {
      title: 'Hi, I’m Pailin!',
      description: 'I’m from Thailand, and I’ll be studying in LA for a year! I can’t wait to make new friends and explore the city!',
    },
  },
  {
    image: secondIllustration,
    th: {
      title: 'มาคุยภาษาอังกฤษ\nที่ใช้ได้จริงกัน',
      description: 'เรียนรู้ภาษาอังกฤษในชีวิตประจำวันผ่านบทสนทนาของฉัน ไม่ใช่แค่ภาษาในตำรา แต่เป็นภาษาที่ใช้ได้จริง!',
    },
    en: {
      title: 'Let’s speak\nreal English',
      description: 'Pick up everyday English through my conversations. No textbook English, just actually useful language!',
    },
  },
  {
    image: thirdIllustration,
    th: {
      title: 'เรียนรู้ผ่านการลงมือทำ',
      description: 'เรียนไวยากรณ์ผ่านสถานการณ์จริง เพิ่มคลังคำศัพท์ และฝึกพูด พร้อมรับคำแนะนำจาก AI ได้ทันที!',
    },
    en: {
      title: 'Learn by doing',
      description: 'Learn grammar in context, build your vocabulary, and practice speaking with instant AI feedback!',
    },
  },
];

export function OpeningIntroduction({ language, onLanguageChange, onBack, onComplete, isContinuing }: {
  language: 'th' | 'en';
  onLanguageChange: (language: 'th' | 'en') => void;
  onBack: () => void;
  onComplete: () => void;
  isContinuing: boolean;
}) {
  const [pageIndex, setPageIndex] = useState(0);
  const pagerRef = useRef<ScrollView>(null);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const buttonBottom = Math.max(18, insets.bottom + 10);
  const pageWidth = Math.min(width, 560);
  const previousPageWidth = useRef(pageWidth);
  const goToPage = (index: number) => {
    if (isContinuing) return;
    setPageIndex(index);
    pagerRef.current?.scrollTo({ x: index * pageWidth, animated: true });
  };

  useEffect(() => {
    // Keep the selected page aligned after a rotation or window resize.
    if (previousPageWidth.current !== pageWidth) {
      pagerRef.current?.scrollTo({ x: pageIndex * pageWidth, animated: false });
      previousPageWidth.current = pageWidth;
    }
  }, [pageIndex, pageWidth]);
  const compact = height - insets.top - insets.bottom < 650;

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isContinuing) {
        if (pageIndex > 0) {
          setPageIndex(pageIndex - 1);
          pagerRef.current?.scrollTo({ x: (pageIndex - 1) * pageWidth, animated: true });
        }
        else onBack();
      }
      return true;
    });
    return () => subscription.remove();
  }, [isContinuing, onBack, pageIndex, pageWidth]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={[styles.page, { width: pageWidth }]}>
        <View style={styles.header}>
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel={language === 'th' ? 'กลับ' : 'Back'}
            disabled={isContinuing}
            onPress={() => pageIndex > 0 ? goToPage(pageIndex - 1) : onBack()}
            style={styles.backButton}>
            <Feather name="arrow-left" size={23} color="#202020" />
          </MotionPressable>
          <LanguageToggle language={language} onLanguageChange={onLanguageChange} />
        </View>

        <ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          directionalLockEnabled
          bounces={false}
          scrollEnabled={!isContinuing}
          showsHorizontalScrollIndicator={false}
          style={{ marginBottom: buttonBottom + 108 }}
          onMomentumScrollEnd={event => setPageIndex(Math.max(0, Math.min(pages.length - 1, Math.round(event.nativeEvent.contentOffset.x / pageWidth))))}>
          {pages.map((page, index) => <ScrollView
            key={index}
            style={{ width: pageWidth }}
            accessibilityElementsHidden={index !== pageIndex}
            importantForAccessibility={index === pageIndex ? 'auto' : 'no-hide-descendants'}
            nestedScrollEnabled
            directionalLockEnabled
            contentContainerStyle={[styles.content, { paddingTop: compact ? 8 : index === 2 ? 36 : 22 }]}
            showsVerticalScrollIndicator={false}>
            <View style={[styles.artwork, { height: Math.min(410, Math.max(200, (height - insets.top - insets.bottom) * 0.49)) }]}>
              <Image
                source={page.image}
                contentFit="contain"
                style={index === 2 ? styles.tallIllustration : styles.illustration}
              />
            </View>
            <View style={[styles.copy, compact && styles.compactCopy]} accessibilityLiveRegion={index === pageIndex ? 'polite' : 'none'}>
              <AppText language={language} variant="title" accessibilityRole="header" style={[styles.title, compact && styles.compactTitle]}>
                {page[language].title}
              </AppText>
              <AppText language={language} style={[styles.description, language === 'th' && styles.thaiDescription]}>{page[language].description}</AppText>
            </View>
          </ScrollView>)}
        </ScrollView>

        <View
          accessible
          accessibilityLabel={language === 'th' ? `หน้า ${pageIndex + 1} จาก 3` : `Page ${pageIndex + 1} of 3`}
          style={[styles.dots, { bottom: buttonBottom + 78 }]}>
          {pages.map((_, index) => <View key={index} style={[styles.dot, index === pageIndex && styles.activeDot]} />)}
        </View>
        <OpeningContinueButton
          language={language}
          label={pageIndex === pages.length - 1 ? (language === 'th' ? 'เริ่มกันเลย!' : 'LET’S GET STARTED!') : (language === 'th' ? 'ถัดไป' : 'NEXT')}
          disabled={isContinuing}
          onPress={() => pageIndex < pages.length - 1 ? goToPage(pageIndex + 1) : onComplete()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', backgroundColor: '#F6F9FD' },
  page: { flex: 1 },
  header: { height: 48, marginHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { flexGrow: 1, paddingHorizontal: 28, paddingBottom: 12 },
  artwork: { alignItems: 'center', justifyContent: 'flex-end' },
  illustration: { width: '100%', height: '86%' },
  tallIllustration: { width: '100%', height: '100%' },
  copy: { paddingTop: 28, alignItems: 'center' },
  compactCopy: { paddingTop: 16 },
  title: { color: '#202020', fontSize: 30, lineHeight: 38, fontWeight: '700', textAlign: 'center' },
  compactTitle: { fontSize: 27, lineHeight: 34 },
  description: { marginTop: 18, maxWidth: 390, color: '#202020', fontSize: 17, lineHeight: 25, textAlign: 'center' },
  thaiDescription: { width: '88%', maxWidth: 290 },
  dots: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 14 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#E0E1E4' },
  activeDot: { backgroundColor: '#B4EBFF' },
});
