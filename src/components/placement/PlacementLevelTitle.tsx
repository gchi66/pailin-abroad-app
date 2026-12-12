import React from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import { AppText } from '@/src/components/ui/AppText';
import { placementColors } from '@/src/theme/placement';
import { theme } from '@/src/theme/theme';

type PlacementLevelTitleProps = {
  language: 'en' | 'th';
  children: string;
  textStyle?: StyleProp<TextStyle>;
};

const OUTLINE_OFFSETS = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
] as const;

export function PlacementLevelTitle({ language, children, textStyle }: PlacementLevelTitleProps) {
  return (
    <View style={styles.container}>
      <AppText
        language={language}
        variant="title"
        style={[styles.text, textStyle, styles.layer, styles.shadow]}>
        {children}
      </AppText>
      {OUTLINE_OFFSETS.map(([x, y]) => (
        <AppText
          key={`${x}-${y}`}
          language={language}
          variant="title"
          style={[styles.text, textStyle, styles.layer, styles.outline, { transform: [{ translateX: x }, { translateY: y }] }]}>
          {children}
        </AppText>
      ))}
      <AppText language={language} variant="title" style={[styles.text, textStyle]}>
        {children}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    marginTop: 6,
    marginBottom: 4,
  },
  text: {
    color: placementColors.level,
    fontSize: 40,
    lineHeight: 50,
    fontWeight: theme.typography.weights.bold,
    textAlign: 'center',
  },
  layer: {
    ...StyleSheet.absoluteFill,
  },
  outline: {
    color: theme.colors.shadow,
  },
  shadow: {
    color: theme.colors.shadow,
    transform: [{ translateX: 2 }, { translateY: 3 }],
  },
});
