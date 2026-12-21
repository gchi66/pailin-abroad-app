import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import clouds from '@/assets/images/new-user/sign-up-cloud-background.webp';
import logo from '@/assets/images/full-logo.webp';
import { LanguageToggle } from './LanguageToggle';

export function AuthPageShell({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const artworkHeight = height - insets.top;
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View pointerEvents="none" style={[styles.cloudCrop, { top: 0, paddingTop: insets.top, height: insets.top + artworkHeight * 0.18 }]}>
        <Image source={clouds} contentFit="fill" style={{ width: '100%', height: artworkHeight * 0.65 }} />
      </View>
      <View pointerEvents="none" style={[styles.cloudCrop, { bottom: 0, height: artworkHeight * 0.16 }]}>
        <Image source={clouds} contentFit="fill" style={{ position: 'absolute', bottom: 0, width: '100%', height: artworkHeight }} />
      </View>
      <KeyboardAvoidingView style={styles.layout} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom + 24, 40) }]}
          bounces={false}>
          <View style={styles.header}>
            <Image source={logo} contentFit="contain" style={styles.logo} accessibilityLabel="Pailin Abroad" />
            <LanguageToggle />
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  cloudCrop: { position: 'absolute', left: 0, right: 0, overflow: 'hidden', backgroundColor: '#B4EBFF' },
  layout: { flex: 1 },
  content: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 30 },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -12 },
  logo: { width: 150, height: 27 },
});
