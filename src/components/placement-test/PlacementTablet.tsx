import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import background from '@/assets/images/new-user/placement-test-carseat.webp';
import wifi from '@/assets/images/placement-test/placement-test-wifi.png';
import bulb from '@/assets/images/new-user/placement-test-light-bulb.webp';
import { AppText } from '@/src/components/ui/AppText';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { LanguageToggle } from '@/src/components/ui/LanguageToggle';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';

export function PlacementTablet({ title, children, onClose, footer }: {
  title: string; children: React.ReactNode; onClose: () => void; footer?: React.ReactNode;
}) {
  const { height, width } = useWindowDimensions();
  const { uiLanguage } = useUiLanguage();
  const insets = useSafeAreaInsets();
  const availableHeight = height - insets.top;
  const compact = availableHeight < 600;
  return <View style={[styles.screen, { paddingTop: insets.top }]}>
    <StatusBar style="dark" />
    <View style={styles.scene}>
      <Image source={background} contentFit="cover" contentPosition="top" pointerEvents="none" style={StyleSheet.absoluteFill} />
      <View style={styles.sceneHeader}>
        <LanguageToggle compact />
        <Pressable accessibilityRole="button" accessibilityLabel={uiLanguage === 'th' ? 'ปิดการวัดระดับ' : 'Close placement'} onPress={onClose} style={styles.close}><Feather name="x" size={23} color="#202020" /></Pressable>
      </View>
      <View style={[styles.tablet, { width: Math.min(width - 32, 620), marginTop: compact ? 56 : Math.min(130, availableHeight * 0.14), marginBottom: compact ? Math.max(insets.bottom + 8, 16) : Math.max(insets.bottom + 20, availableHeight * 0.08), padding: width < 350 ? 14 : 20 }]}>
        <View style={styles.display}>
          <View style={styles.tabletHeader}><AppText variant="caption" style={styles.headerLabel}>{title}</AppText><Image source={wifi} contentFit="contain" style={styles.wifi} /></View>
          <View style={styles.body}>{children}</View>
          {footer}
        </View>
      </View>
    </View>
  </View>;
}

export function PlacementButton({ label, language, onPress, disabled = false, busy = false }: {
  label: string; language: 'th' | 'en'; onPress: () => void; disabled?: boolean; busy?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress} style={[styles.button, (disabled || busy) && styles.disabled]}>
    {busy ? <ActivityIndicator size="small" color="#555555" /> : null}<AppText language={language} variant="caption" style={[styles.buttonLabel, (disabled || busy) && styles.disabledLabel]}>{label}</AppText>
  </Pressable>;
}

export function PlacementTip({ language }: { language: 'th' | 'en' }) {
  return <View style={styles.tip}>
    <Image source={bulb} contentFit="contain" style={styles.bulb} />
    <View style={styles.tipCopy}>
      <AppText language={language} variant="caption" style={styles.tipTitle}>{language === 'th' ? 'ไม่แน่ใจว่าข้อไหนถูก?' : 'Not sure which answer?'}</AppText>
      <AppText language={language} variant="caption" style={styles.tipBody}>{language === 'th' ? 'เลือก “ไม่รู้” แทนการเดานะ\nจะได้หาระดับที่เหมาะกับคุณที่สุด!' : 'Choose “I don’t know” instead of guessing so we can find an accurate level for you!'}</AppText>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  scene: { flex: 1, alignItems: 'center', backgroundColor: '#3C3E4B', borderTopWidth: 1, borderTopColor: '#3C3E4B' },
  sceneHeader: { position: 'absolute', top: 4, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, zIndex: 1 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tablet: { flex: 1, maxHeight: 950, borderWidth: 3, borderColor: '#BFBFBF', borderRadius: 24, backgroundColor: '#494949', boxShadow: '0px 0px 0px 1.5px #202020' },
  display: { flex: 1, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  tabletHeader: { minHeight: 46, paddingHorizontal: 18, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, backgroundColor: '#B9EBF9' },
  headerLabel: { flex: 1, fontSize: 11, lineHeight: 17, letterSpacing: 1, fontWeight: '700', color: '#202020' },
  wifi: { width: 20, height: 20 },
  body: { flex: 1 },
  button: { minHeight: 44, borderRadius: 28, borderWidth: 1.5, borderColor: '#202020', backgroundColor: '#2563EB', paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonLabel: { color: '#FFFFFF', fontSize: 12, lineHeight: 18, fontWeight: '700', textAlign: 'center' },
  disabled: { backgroundColor: '#EAEAEA', borderColor: '#A5A5A5' },
  disabledLabel: { color: '#999999' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bulb: { width: 40, height: 44 },
  tipCopy: { flex: 1, gap: 4 },
  tipTitle: { fontSize: 10, lineHeight: 16, fontWeight: '700', color: '#202020' },
  tipBody: { fontSize: 10, lineHeight: 16, color: '#202020' },
});
