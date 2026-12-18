import React from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from './AppText';
import { MotionPressable } from './MotionPressable';

export function OpeningContinueButton({ label, language, onPress, disabled = false }: {
  label: string;
  language: 'th' | 'en';
  onPress: () => void;
  disabled?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, { bottom: Math.max(18, insets.bottom + 10) }]}>
      <AppText language={language} variant="caption" style={styles.label}>{label}</AppText>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    left: 20,
    right: 20,
    minHeight: 54,
    borderWidth: 1.5,
    borderColor: '#14213B',
    borderRadius: 28,
    backgroundColor: '#2F6EEA',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 8,
    boxShadow: '4px 4px 0px #14213B',
  },
  label: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    textAlign: 'center',
  },
});
