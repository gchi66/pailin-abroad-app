import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useFocusEffect, useRouter } from 'expo-router';
import { createAudioPlayer } from 'expo-audio';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/src/components/ui/AppText';
import { PageHeader } from '@/src/components/ui/PageHeader';
import { LanguageToggle } from '@/src/components/ui/LanguageToggle';
import { Button } from '@/src/components/ui/Button';
import { MotionPressable } from '@/src/components/ui/MotionPressable';
import { ResponsivePageShell } from '@/src/components/ui/ResponsivePageShell';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { createDailyChallengeAudio } from '@/src/lib/daily-challenge-audio';
import { activatePlaybackAudioSession } from '@/src/lib/audio-session';
import { vocabularyAudioCache } from '@/src/lib/vocabulary-audio-cache';
import { theme } from '@/src/theme/theme';

export const blue = '#2861ED';
export const audioBlue = '#2563EB';
export const green = '#BCE86C';
export function useCopy() {
  const { uiLanguage } = useUiLanguage();
  return (en: string, th: string) => uiLanguage === 'th' ? th : en;
}
export function useExit() {
  const router = useRouter();
  return () => router.canGoBack() ? router.back() : router.replace('/(tabs)/resources');
}
export function Page({ children }: React.PropsWithChildren) {
  const insets = useSafeAreaInsets();
  return <ResponsivePageShell style={[s.page, { paddingBottom: Math.max(insets.bottom, 12) }]}>{children}</ResponsivePageShell>;
}
export function Action({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  return <Button title={title} onPress={onPress} disabled={disabled} style={{ backgroundColor: blue, borderRadius: 28, marginVertical: 8 }} />;
}
export function LoadState({ failed, retry }: { failed: boolean; retry: () => void }) {
  const t = useCopy();
  return <View style={s.center}>{failed ? <>
    <AppText>{t('Vocabulary could not load.', 'โหลดคำศัพท์ไม่สำเร็จ')}</AppText>
    <Action title={t('Try again', 'ลองอีกครั้ง')} onPress={retry} />
  </> : <ActivityIndicator color={blue} />}</View>;
}
export function VocabularyHeader({ title, subtitle, backLabel, wordCount }: {
  title: string; subtitle?: string; backLabel?: string; wordCount?: number;
}) {
  const { uiLanguage } = useUiLanguage();
  const exit = useExit();
  return <PageHeader language={uiLanguage} title={title} subtitle={subtitle}
    onBackPress={exit} backLabel={backLabel}
    titleRightElement={wordCount !== undefined ? <AppText language={uiLanguage} style={s.wordCount}>
      {uiLanguage === 'th' ? 'คำศัพท์' : 'WORDS'} ({wordCount})
    </AppText> : undefined}
    rightElement={<View style={{ transform: [{ translateY: 5 }] }}><LanguageToggle /></View>} />;
}
export function useClip() {
  const t = useCopy();
  const source = useRef<string | null>(null);
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const audio = useMemo(() => createDailyChallengeAudio({
    createPlayer: uri => createAudioPlayer(uri, { updateInterval: 100, keepAudioSessionActive: true }),
    activate: activatePlaybackAudioSession,
    onState: setState,
  }), []);
  const stop = useCallback(() => {
    audio.clear();
    source.current = null;
  }, [audio]);
  useFocusEffect(useCallback(() => stop, [stop]));
  async function play(url: string) {
    try {
      if (source.current !== url) {
        source.current = url;
        setActiveUrl(url);
        audio.setSource(() => vocabularyAudioCache.load(url));
      }
      await audio.toggle();
    } catch {
      if (source.current === url) Alert.alert(t('Could not play audio', 'เล่นเสียงไม่สำเร็จ'));
    }
  }
  return { play, stop, activeUrl: state === 'idle' ? null : activeUrl, state };
}
export function Play({ onPress, label, state = 'idle', size = 25, style, hitSlop = 5 }: {
  onPress: () => void; label: string; state?: 'idle' | 'loading' | 'playing'; size?: number; style?: StyleProp<ViewStyle>; hitSlop?: number;
}) {
  return <MotionPressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: state === 'loading' }}
    hitSlop={hitSlop} onPress={onPress} style={[s.play, style]}>
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {state === 'loading' ? <ActivityIndicator size="small" color={audioBlue} /> :
        <MaterialIcons name={state === 'playing' ? 'pause-circle-filled' : 'play-circle-filled'} size={size} color={audioBlue} />}
    </View>
  </MotionPressable>;
}
export const s = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 18, paddingTop: 12, backgroundColor: theme.colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 36 },
  bold: { fontWeight: '700' }, title: { fontSize: 24, lineHeight: 34, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '600', letterSpacing: 1, marginVertical: 12 },
  wordCount: { flexShrink: 0, fontSize: 11, lineHeight: 18, fontWeight: '600', letterSpacing: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: { backgroundColor: '#FFF', borderWidth: 1, borderColor: '#252525', borderRadius: 11, padding: 12 },
  tile: { borderWidth: 1, borderColor: '#292929', borderRadius: 12, backgroundColor: 'white',
    padding: 16, boxShadow: '3px 4px 0px #202020', gap: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  play: { minWidth: 32, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
});
