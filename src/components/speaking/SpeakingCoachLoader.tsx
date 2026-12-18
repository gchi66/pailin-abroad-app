import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { membershipImages } from '@/src/assets/app-images';

type SpeakingCoachLoaderProps = {
  accessibilityLabel?: string;
};

export function SpeakingCoachLoader({
  accessibilityLabel = 'Loading speaking practice',
}: SpeakingCoachLoaderProps) {
  const [scale] = useState(() => new Animated.Value(0.95));
  const [opacity] = useState(() => new Animated.Value(0.85));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.05, duration: 700, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 0.95, duration: 700, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0.85, duration: 700, useNativeDriver: true }),
        ]),
      ])
    );

    animation.start();

    return () => animation.stop();
  }, [opacity, scale]);

  return (
    <View style={styles.loader} accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel}>
      <View style={styles.graphic}>
        <Animated.Image
          source={membershipImages.state}
          resizeMode="contain"
          style={[styles.pailin, { opacity, transform: [{ scale }] }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  loader: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  graphic: {
    width: 250,
    height: 250,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pailin: { width: 140, height: 140 },
});
