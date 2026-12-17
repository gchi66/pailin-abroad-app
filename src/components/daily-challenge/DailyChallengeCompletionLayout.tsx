import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React from 'react';
import { Image, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';
import highScoreBanner from '@/assets/images/daily-challenge/daily-challenge-high-score.webp';
import midScoreBanner from '@/assets/images/daily-challenge/daily-challenge-mid-score.webp';
import lowScoreBanner from '@/assets/images/daily-challenge/daily-challenge-low-score.webp';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { theme } from '@/src/theme/theme';

const OUTLINE_OFFSETS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const;

function ScoreSparkle({ style }: { style: React.ComponentProps<typeof Svg>['style'] }) {
  return <Svg width={16} height={16} viewBox="0 0 20 20" style={style} accessible={false}>
    <Polygon points="10,1 12,7 19,10 12,12 10,19 7,12 1,10 7,7" fill="#FFCF44" stroke="#1E1E1E" strokeWidth={1} />
  </Svg>;
}

export function DailyChallengeCompletionLayout({ score, language, onClose, children, bannerExtraHeight = 0 }: {
  score: number; language: 'en' | 'th'; onClose: () => void; children: React.ReactNode; bannerExtraHeight?: number;
}) {
  const th = language === 'th';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const perfect = score === 5;
  const bannerImage = perfect ? highScoreBanner : score >= 3 ? midScoreBanner : lowScoreBanner;
  const bannerAsset = Image.resolveAssetSource(bannerImage);
  const bannerAspectRatio = bannerAsset?.width && bannerAsset?.height ? bannerAsset.width / bannerAsset.height : 1608 / 1116;
  const bannerFrameRatio = width / (width / bannerAspectRatio + bannerExtraHeight);
  const headline = perfect ? (th ? 'เยี่ยมมาก!' : 'Amazing!') : score >= 3 ? (th ? 'ทำได้ดี!' : 'Nice work!') : (th ? 'สู้ต่อไป!' : 'Keep going!');
  const color = perfect ? '#B9E671' : score >= 3 ? '#FFCF44' : '#FF9299';
  return <View style={[s.screen, { paddingTop: insets.top }]}>
    <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={s.scrollContent}>
      <View accessibilityRole="image" accessibilityLabel={th ? 'ภาพประกอบผลชาเลนจ์' : 'Challenge result illustration'} style={[s.banner, { aspectRatio: bannerFrameRatio }]}>
        <Image source={bannerImage} resizeMode={bannerExtraHeight > 0 ? 'cover' : 'contain'} style={s.bannerImage} accessible={false} />
      </View>
      <View style={s.headerActions}>
        <Pressable accessibilityRole="button" accessibilityLabel={th ? 'ไปยังเส้นทางการเรียนของฉัน' : 'Go to My Pathway'} hitSlop={8} onPress={onClose} style={s.close}><MaterialIcons name="close" size={25} color={theme.colors.text} /></Pressable>
      </View>
      <View style={s.panel}><View style={[s.content, { paddingBottom: Math.max(insets.bottom + 12, 24) }]}>
        <AppText language={language} style={s.headline}>{headline}</AppText>
        <View style={s.scoreWrap} accessible accessibilityLabel={th ? `ได้ ${score} จาก 5 คะแนน` : `${score} out of 5`}>
          <View style={s.scoreNumber}>
            {OUTLINE_OFFSETS.map(([x, y]) => <AppText key={`${x}:${y}`} accessible={false} importantForAccessibility="no-hide-descendants" language="en" style={[s.score, s.scoreLayer, s.outline, { transform: [{ translateX: x }, { translateY: y }] }]}>{score}/5</AppText>)}
            <AppText accessible={false} importantForAccessibility="no-hide-descendants" language="en" style={[s.score, { color }]}>{score}/5</AppText>
            {perfect ? <><ScoreSparkle style={s.sparkleLeft} /><ScoreSparkle style={s.sparkleRight} /></> : null}
          </View>
        </View>
        {children}
      </View></View>
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { flexGrow: 1, backgroundColor: '#B79BE5' },
  banner: { width: '100%', flexShrink: 0, overflow: 'hidden', backgroundColor: '#B79BE5' },
  bannerImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  headerActions: { position: 'absolute', top: 12, right: 16, zIndex: 2, flexDirection: 'row', alignItems: 'center', gap: 4 },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  panel: { flexGrow: 1, borderWidth: 1, borderColor: '#1E1E1E', marginTop: -24, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#FFFFFF', paddingTop: 24 },
  content: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', alignItems: 'center', paddingHorizontal: 20 },
  headline: { fontSize: 25, lineHeight: 32, fontWeight: '700', textAlign: 'center' },
  scoreWrap: { width: '100%', alignItems: 'center', marginTop: 4, marginBottom: 12 },
  scoreNumber: { position: 'relative' },
  score: { fontSize: 72, lineHeight: 88, fontWeight: '800', textAlign: 'center', includeFontPadding: false },
  scoreLayer: { ...StyleSheet.absoluteFill },
  outline: { color: '#1E1E1E' },
  sparkleLeft: { position: 'absolute', bottom: 8, left: -22 },
  sparkleRight: { position: 'absolute', top: 12, right: -22 },
});
