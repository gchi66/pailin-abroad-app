import { Image } from 'expo-image';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import promoCity from '@/assets/images/promos/promo-new-years-city.webp';
import promoFireworks from '@/assets/images/promos/promo-new-years-fireworks.webp';
import promoPailin from '@/assets/images/promos/promo-new-years-pailin.webp';
import { getMembershipPromotionCopy } from '@/src/config/membership-promotion';
import { AppText } from '@/src/components/ui/AppText';
import { UiLanguage } from '@/src/types/home';

type DebutPromoModalProps = {
  language?: UiLanguage;
  visible: boolean;
  onClose: () => void;
  onViewPlans: () => void;
};

const copy = {
  en: {
    accessibilityLabel: "New Year, New English! Save up to 50 percent.",
    close: 'Close promotion',
    headline: 'Save up to',
    body: "Unlock all 231 lessons and\nfollow Pailin’s journey in Los Angeles!",
    cta: 'VIEW PLANS →',
    deadline: 'Limited-time offer.',
  },
  th: {
    accessibilityLabel: 'ปีใหม่ ภาษาอังกฤษใหม่! ประหยัดสูงสุด 50 เปอร์เซ็นต์',
    close: 'ปิดโปรโมชั่น',
    headline: 'ประหยัดสูงสุด',
    body: 'ปลดล็อกบทเรียนทั้งหมด 231 บท\nและติดตามไพลินผจญภัยในลอสแอนเจลิส!',
    cta: 'ดูแพ็กเกจ →',
    deadline: 'ข้อเสนอเวลาจำกัด',
  },
} as const;

const CARD_ASPECT_RATIO = 470 / 875;
const CARD_MAX_WIDTH = 470;
const CARD_OUTER_GUTTER = 32;
const CARD_VERTICAL_GUTTER = 24;
const DISCOUNT_OUTLINE_OFFSETS = [
  [-2, -2], [0, -2], [2, -2],
  [-2, 0], [2, 0],
  [-2, 2], [0, 2], [2, 2],
] as const;

export function DebutPromoModal({
  language = 'en',
  visible,
  onClose,
  onViewPlans,
}: DebutPromoModalProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const text = copy[language];
  const usableHeight = windowHeight - insets.top - insets.bottom - CARD_VERTICAL_GUTTER;
  const cardWidth = Math.min(
    CARD_MAX_WIDTH,
    windowWidth - CARD_OUTER_GUTTER,
    usableHeight * CARD_ASPECT_RATIO
  );
  const scale = cardWidth / CARD_MAX_WIDTH;
  const cardHeight = cardWidth / CARD_ASPECT_RATIO;
  const scaled = (value: number) => value * scale;

  return (
    <Modal
      animationType="fade"
      hardwareAccelerated
      navigationBarTranslucent
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible={visible}>
      <View style={styles.backdrop}>
        <View
          accessibilityLabel={text.accessibilityLabel}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={[
            styles.card,
            {
              borderRadius: scaled(30),
              height: cardHeight,
              width: cardWidth,
            },
          ]}>
          <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
            <Defs>
              <LinearGradient id="newYearBackground" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#271744" />
                <Stop offset="1" stopColor="#7C4C11" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#newYearBackground)" />
          </Svg>
          {[promoCity, promoFireworks].map((source, index) => (
            <Image
              key={index}
              accessible={false}
              contentFit="fill"
              pointerEvents="none"
              source={source}
              style={StyleSheet.absoluteFill}
            />
          ))}
          <Image
            accessible={false}
            contentFit="contain"
            pointerEvents="none"
            source={promoPailin}
            style={[styles.pailinArtwork, { height: scaled(556), width: cardWidth }]}
          />

          <Pressable
            accessibilityLabel={text.close}
            accessibilityRole="button"
            hitSlop={12}
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              {
                height: 44,
                right: Math.max(8, scaled(8)),
                top: Math.max(8, scaled(7)),
                width: 44,
              },
              pressed ? styles.pressed : null,
            ]}>
            <View style={styles.closeCircle}>
              <AppText allowFontScaling={false} language={language} style={styles.closeGlyph}>×</AppText>
            </View>
          </Pressable>

          <View style={[styles.eyebrowShadow, {
            borderRadius: scaled(8),
            height: scaled(49),
            top: scaled(65),
            transform: [{ rotate: '-3deg' }, { translateX: scaled(2) }],
            width: scaled(280),
          }]} />
          <View style={[styles.eyebrow, {
            borderRadius: scaled(8),
            height: scaled(49),
            top: scaled(63),
            width: scaled(280),
          }]}>
            <AppText
              allowFontScaling={false}
              language={language}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[styles.eyebrowText, {
                fontSize: scaled(language === 'th' ? 18 : 21),
                lineHeight: scaled(28),
              }]}>
              {getMembershipPromotionCopy(language).eyebrow}
            </AppText>
          </View>

          <AppText
            allowFontScaling={false}
            language={language}
            style={[styles.headline, {
              fontSize: scaled(language === 'th' ? 24 : 26),
              lineHeight: scaled(35),
              top: scaled(135),
            }]}>
            {text.headline}
          </AppText>

          <View style={[styles.discountWrap, { height: scaled(114), top: scaled(172) }]}>
            <AppText
              accessibilityElementsHidden
              allowFontScaling={false}
              importantForAccessibility="no-hide-descendants"
              language="en"
              style={[styles.discount, styles.discountShadow, {
                fontSize: scaled(96),
                lineHeight: scaled(114),
                transform: [{ translateX: scaled(4) }, { translateY: scaled(5) }],
                width: scaled(300),
              }]}>
              50%
            </AppText>
            {DISCOUNT_OUTLINE_OFFSETS.map(([x, y]) => (
              <AppText
                accessibilityElementsHidden
                allowFontScaling={false}
                importantForAccessibility="no-hide-descendants"
                key={`${x}-${y}`}
                language="en"
                style={[styles.discount, styles.discountOutline, {
                  fontSize: scaled(96),
                  lineHeight: scaled(114),
                  transform: [{ translateX: scaled(x) }, { translateY: scaled(y) }],
                  width: scaled(300),
                }]}>
                50%
              </AppText>
            ))}
            <AppText
              accessibilityLabel="50 percent"
              allowFontScaling={false}
              language="en"
              style={[styles.discount, {
                fontSize: scaled(96),
                lineHeight: scaled(114),
                width: scaled(300),
              }]}>
              50%
            </AppText>
          </View>

          <AppText
            allowFontScaling={false}
            language={language}
            style={[styles.body, {
              fontSize: scaled(language === 'th' ? 16 : 17),
              lineHeight: scaled(27),
              top: scaled(288),
            }]}>
            {text.body}
          </AppText>

          <Pressable
            accessibilityRole="button"
            onPress={onViewPlans}
            style={({ pressed }) => [
              styles.cta,
              {
                borderRadius: scaled(28),
                height: scaled(52),
                top: scaled(361),
                width: scaled(247),
              },
              pressed ? styles.ctaPressed : null,
            ]}>
            <AppText
              allowFontScaling={false}
              language={language}
              style={[styles.ctaText, { fontSize: scaled(15), lineHeight: scaled(21) }]}>
              {text.cta}
            </AppText>
          </Pressable>

          <AppText
            allowFontScaling={false}
            language={language}
            style={[styles.deadline, {
              fontSize: scaled(16),
              lineHeight: scaled(23),
              top: scaled(425),
            }]}>
            {text.deadline}
          </AppText>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(30, 30, 30, 0.55)',
    flex: 1,
    justifyContent: 'center',
  },
  card: {
    alignItems: 'center',
    backgroundColor: '#271744',
    borderColor: '#1E1E1E',
    borderWidth: 2,
    overflow: 'hidden',
  },
  pailinArtwork: {
    bottom: -2,
    position: 'absolute',
  },
  closeButton: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
    zIndex: 10,
  },
  closeCircle: {
    alignItems: 'center',
    backgroundColor: '#271744',
    borderRadius: 16,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  closeGlyph: {
    color: '#FFF2BC',
    fontSize: 24,
    lineHeight: 30,
    fontFamily: 'Poppins-Medium',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
  eyebrowShadow: {
    backgroundColor: '#1E1E1E',
    position: 'absolute',
    transform: [{ rotate: '-3deg' }],
  },
  eyebrow: {
    transform: [{ rotate: '-3deg' }],
    alignItems: 'center',
    backgroundColor: '#F4FF65',
    borderColor: '#1E1E1E',
    borderWidth: 2,
    justifyContent: 'center',
    position: 'absolute',
  },
  eyebrowText: {
    color: '#1E1E1E',
    fontWeight: '700',
    textAlign: 'center',
  },
  headline: {
    color: '#FFF2BC',
    fontWeight: '700',
    position: 'absolute',
    textAlign: 'center',
  },
  discountWrap: {
    alignItems: 'center',
    position: 'absolute',
    width: '100%',
  },
  discount: {
    color: '#FF57A3',
    fontFamily: 'Poppins-ExtraBold',
    includeFontPadding: true,
    letterSpacing: -4,
    position: 'absolute',
    textAlign: 'center',
  },
  discountShadow: {
    color: '#1E1E1E',
  },
  discountOutline: {
    color: '#1E1E1E',
  },
  body: {
    color: '#FFF2BC',
    fontWeight: '600',
    paddingHorizontal: 10,
    position: 'absolute',
    textAlign: 'center',
    width: '100%',
  },
  cta: {
    alignItems: 'center',
    backgroundColor: '#FF57A3',
    borderColor: '#1E1E1E',
    borderWidth: 2,
    justifyContent: 'center',
    position: 'absolute',
  },
  ctaPressed: {
    backgroundColor: '#F43F92',
    transform: [{ translateY: 2 }],
  },
  ctaText: {
    color: '#FFFFFF',
    fontWeight: '700',
    textAlign: 'center',
  },
  deadline: {
    color: '#FFF2BC',
    fontWeight: '600',
    position: 'absolute',
    textAlign: 'center',
  },
});
