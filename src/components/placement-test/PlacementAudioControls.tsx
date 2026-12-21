import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';

export function PlacementAudioControls({ language, playing, loading, progress, onToggle, onSkip, onSeek }: {
  language: 'en' | 'th'; playing: boolean; loading: boolean; progress: number; onToggle: () => void; onSkip: (millis: number) => void; onSeek: (ratio: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const seek = (event: { nativeEvent: { locationX: number } }) => { if (width && !loading) onSeek(Math.max(0, Math.min(1, event.nativeEvent.locationX / width))); };
  return <View style={styles.bar}>
    <Pressable accessibilityRole="button" accessibilityLabel={language === 'th' ? 'ย้อนกลับ 10 วินาที' : 'Rewind 10 seconds'} disabled={loading} onPress={() => onSkip(-10000)} style={styles.control}><MaterialIcons name="replay-10" size={27} color="#202020" /></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={language === 'th' ? (playing ? 'หยุดชั่วคราว' : 'เล่นเสียง') : (playing ? 'Pause audio' : 'Play audio')} disabled={loading} onPress={onToggle} style={styles.control}><View style={[styles.play, loading && styles.loading]}><MaterialIcons name={playing ? 'pause' : 'play-arrow'} size={24} color="#FFFFFF" /></View></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={language === 'th' ? 'ข้ามไป 10 วินาที' : 'Forward 10 seconds'} disabled={loading} onPress={() => onSkip(10000)} style={styles.control}><MaterialIcons name="forward-10" size={27} color="#202020" /></Pressable>
    <View accessible accessibilityRole="adjustable" accessibilityLabel={language === 'th' ? 'ตำแหน่งเสียง' : 'Audio position'} accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => onSkip(event.nativeEvent.actionName === 'increment' ? 10000 : -10000)}
      onLayout={event => setWidth(event.nativeEvent.layout.width)} onStartShouldSetResponder={() => !loading} onMoveShouldSetResponder={() => !loading} onResponderGrant={seek} onResponderMove={seek} style={styles.seek}>
      <View pointerEvents="none" style={styles.track}><View style={[styles.fill, { width: `${progress * 100}%` }]} /></View>
      <View pointerEvents="none" style={[styles.thumb, { left: `${progress * 100}%` }]} />
    </View>
  </View>;
}
const styles = StyleSheet.create({
  bar: { minHeight: 58, backgroundColor: '#F2F2F2', flexDirection: 'row', alignItems: 'center', gap: 1, paddingHorizontal: 8 },
  control: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  play: { width: 28, height: 28, borderRadius: 15, backgroundColor: '#202020', alignItems: 'center', justifyContent: 'center' },
  loading: { opacity: 0.4 },
  seek: { flex: 1, height: 44, marginHorizontal: 10, justifyContent: 'center' },
  track: { height: 7, borderRadius: 6, borderWidth: 1, borderColor: '#202020', backgroundColor: '#FFFFFF', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: '#42C1EB' },
  thumb: { position: 'absolute', width: 13, height: 13, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#202020', marginLeft: -6, top: 15.5 },
});
