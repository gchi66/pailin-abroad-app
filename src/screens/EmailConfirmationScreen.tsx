import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import pailin from '@/assets/images/new-user/email-verification-pailin.webp';
import backArrow from '@/assets/images/new-user/email-verification-back-arrow.webp';
import trash from '@/assets/images/new-user/email-verification-trash.webp';
import archive from '@/assets/images/new-user/email-verification-archive.webp';
import more from '@/assets/images/new-user/email-verification-more.webp';
import avatar from '@/assets/images/characters/pailin_blue_circle.webp';
import { AppText } from '@/src/components/ui/AppText';
import { Button } from '@/src/components/ui/Button';
import { LanguageToggle } from '@/src/components/ui/LanguageToggle';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';

export function EmailConfirmationScreen({ preview = false, onPreviewContinue }: { preview?: boolean; onPreviewContinue?: () => void }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; mode?: string }>();
  const { uiLanguage } = useUiLanguage();
  const { resendSignUpEmail } = useAppSession();
  const [isResending, setIsResending] = useState(false);
  const [resendStatus, setResendStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const email = preview ? 'pailin@example.com' : params.email?.trim() ?? '';
  const th = uiLanguage === 'th';
  const isSignup = !params.mode || params.mode === 'signup';
  const copy = th ? {
    heading: 'คุณได้รับอีเมลแล้ว!', toMe: 'ถึงฉัน', prefix: isSignup ? 'เราส่งอีเมลยืนยันไปที่:' : 'เราส่งลิงก์เข้าใช้งานไปที่:',
    instructions: isSignup ? 'คลิกลิงก์ในอีเมลเพื่อยืนยันบัญชีและสมัครให้เรียบร้อย!' : 'คลิกลิงก์ในอีเมลเพื่อเข้าสู่ระบบได้เลย!',
    help: 'ยังไม่ได้รับอีเมล? ลองตรวจสอบโฟลเดอร์สแปมหรือจดหมายขยะ',
    resend: 'ส่งอีเมลอีกครั้ง', sending: 'กำลังส่ง...', success: 'ส่งลิงก์แล้ว! กรุณาตรวจสอบกล่องจดหมายของคุณ',
    failure: 'ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง', missingEmail: 'ไม่พบอีเมล กรุณากลับไปสมัครอีกครั้ง',
    previewStatus: 'นี่คือตัวอย่างหน้าจอ ยังไม่มีการส่งอีเมลจริง', back: preview ? 'กลับจากตัวอย่าง' : 'แก้ไขอีเมล',
  } : {
    heading: 'You’ve got mail!', toMe: 'to me', prefix: isSignup ? 'We’ve sent a verification email to:' : 'We’ve sent a login link to:',
    instructions: isSignup ? 'Click the link in your email to verify your account and finish signing up!' : 'Click the link in your email to log in!',
    help: 'Didn’t receive it? Check your spam or junk folder.',
    resend: 'Resend email', sending: 'Sending...', success: 'Login link sent! Check your inbox.',
    failure: 'Failed to send the email. Please try again.', missingEmail: 'No email was found. Please return and sign up again.',
    previewStatus: 'This is a preview. No email has been sent.', back: preview ? 'Close preview' : 'Edit email',
  };

  const handleResend = async () => {
    if (isResending) return;
    if (preview) { setResendStatus({ type: 'success', message: copy.previewStatus }); return; }
    if (!email) { setResendStatus({ type: 'error', message: copy.missingEmail }); return; }
    setIsResending(true);
    setResendStatus(null);
    try {
      const { error } = await resendSignUpEmail(email);
      setResendStatus({ type: error ? 'error' : 'success', message: error ?? copy.success });
    } catch {
      setResendStatus({ type: 'error', message: copy.failure });
    } finally { setIsResending(false); }
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView bounces={false} contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom + 24, 40) }]}>
        <View style={styles.languageRow}><LanguageToggle /></View>
        <View style={styles.cardArea}>
          <View style={styles.card}>
            <View style={styles.toolbar}>
              <Pressable accessibilityRole="button" accessibilityLabel={copy.back} disabled={isResending}
                onPress={() => preview ? router.back() : router.replace({ pathname: '/account/auth', params: { email, mode: isSignup ? 'signup' : 'signin', form: 'email' } })}
                style={styles.backButton}>
                <Image source={backArrow} contentFit="contain" style={styles.toolbarIcon} />
              </Pressable>
              <View style={styles.toolbarDecorations} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Image source={trash} contentFit="contain" style={styles.toolbarIcon} />
                <Image source={archive} contentFit="contain" style={styles.toolbarIcon} />
                <Image source={more} contentFit="contain" style={styles.toolbarIcon} />
              </View>
            </View>
            <View style={styles.cardBody}>
              <AppText language={uiLanguage} variant="title" accessibilityRole="header" style={styles.heading}>{copy.heading}</AppText>
              <View style={styles.sender}>
                <Image source={avatar} contentFit="contain" style={styles.avatar} />
                <View>
                  <AppText language="en" variant="caption" style={styles.senderName}>Pailin Abroad</AppText>
                  <View style={styles.recipientRow}><AppText language={uiLanguage} variant="caption" style={styles.toMe}>{copy.toMe}</AppText><Feather name="chevron-down" size={12} color="#777777" /></View>
                </View>
              </View>
              <View style={styles.rule} />
              <Image source={pailin} contentFit="contain" style={styles.pailin} />
              <AppText language={uiLanguage} style={styles.message}>{copy.prefix}</AppText>
              {email ? <View style={styles.emailPill}>
                <Feather name="mail" size={18} color="#578297" />
                <AppText language="en" style={styles.email}>{email}</AppText>
              </View> : null}
              <AppText language={uiLanguage} style={styles.instructions}>{email ? copy.instructions : copy.missingEmail}</AppText>
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: isResending || !email, busy: isResending }} disabled={isResending || !email}
                onPress={() => void handleResend()} style={[styles.resendButton, (isResending || !email) && styles.disabled]}>
                {isResending ? <ActivityIndicator color="#202020" /> : null}
                <AppText language={uiLanguage} variant="caption" style={styles.resendText}>{isResending ? copy.sending : copy.resend}</AppText>
              </Pressable>
              <AppText language={uiLanguage} variant="caption" style={styles.help}>{copy.help}</AppText>
              {preview && onPreviewContinue ? <Button
                title={th ? 'ยืนยันอีเมลและดำเนินการต่อ' : 'Verify email and continue'}
                language={uiLanguage}
                onPress={onPreviewContinue}
              /> : null}
              {resendStatus ? <AppText language={uiLanguage} variant="caption" accessibilityLiveRegion="polite" style={[styles.status, resendStatus.type === 'error' && styles.error]}>{preview ? copy.previewStatus : resendStatus.message}</AppText> : null}
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F9FD' },
  content: { flexGrow: 1, paddingHorizontal: 28, width: '100%', maxWidth: 480, alignSelf: 'center' },
  languageRow: { alignItems: 'flex-end', height: 44 },
  cardArea: { flex: 1, justifyContent: 'center', paddingVertical: 24 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1.5, borderColor: '#202020', boxShadow: '4px 5px 0px #202020', overflow: 'hidden' },
  toolbar: { minHeight: 52, backgroundColor: '#B4EBFF', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10 },
  backButton: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  toolbarIcon: { width: 23, height: 23 },
  toolbarDecorations: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingRight: 8 },
  cardBody: { padding: 16, paddingBottom: 24 },
  heading: { fontSize: 28, lineHeight: 37, fontWeight: '700', color: '#202020' },
  sender: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 12 },
  avatar: { width: 32, height: 32 },
  senderName: { fontSize: 12, lineHeight: 17, fontWeight: '600', color: '#202020' },
  recipientRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  toMe: { fontSize: 10, lineHeight: 15, color: '#777777' },
  rule: { height: 1, backgroundColor: '#DDDDDD' },
  pailin: { width: 160, height: 145, alignSelf: 'center', marginTop: 18 },
  message: { textAlign: 'center', fontSize: 15, lineHeight: 23, marginTop: 6, color: '#202020' },
  emailPill: { alignSelf: 'center', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 6, backgroundColor: '#B4EBFF', marginTop: 8 },
  email: { flexShrink: 1, fontSize: 14, lineHeight: 21, fontWeight: '600', color: '#202020', textAlign: 'center' },
  instructions: { fontSize: 15, lineHeight: 23, color: '#202020', textAlign: 'center', marginTop: 12 },
  resendButton: { minHeight: 46, borderRadius: 28, borderWidth: 1, borderColor: '#202020', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8, gap: 8, marginTop: 18 },
  resendText: { fontSize: 13, lineHeight: 20, fontWeight: '600', color: '#202020' },
  help: { fontSize: 9, lineHeight: 15, color: '#454545', textAlign: 'center', marginTop: 10 },
  disabled: { opacity: 0.6 },
  status: { marginTop: 12, textAlign: 'center', color: '#26703B', fontSize: 12, lineHeight: 19 },
  error: { color: '#B42318' },
});
