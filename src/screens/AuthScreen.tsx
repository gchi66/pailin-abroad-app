import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Feather } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { usePostHog } from 'posthog-react-native';

import signupPailin from '@/assets/images/new-user/sign-up-pailin.webp';
import loginPailin from '@/assets/images/new-user/log-in-pailin.webp';
import googleLogo from '@/assets/images/google_logo.png';
import { AppText } from '@/src/components/ui/AppText';
import { AuthPageShell } from '@/src/components/ui/AuthPageShell';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { ScriptAwareTextInput } from '@/src/components/ui/ScriptAwareTextInput';
import { useAppSession } from '@/src/context/app-session-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { clearPendingDailyChallengeReturn, hasPendingDailyChallengeReturn } from '@/src/lib/pending-daily-challenge-return';
import { localizeSocialAuthError } from '@/src/lib/social-auth-errors';
import { theme } from '@/src/theme/theme';

type AuthMode = 'signup' | 'signin';
type EmailForm = 'account' | 'link' | 'recovery' | null;

export function AuthScreen({ preview = false, onPreviewContinue }: {
  preview?: boolean;
  onPreviewContinue?: (method: 'email' | 'social' | 'guest') => void;
}) {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; email?: string; form?: string }>();
  const { height } = useWindowDimensions();
  const { uiLanguage } = useUiLanguage();
  const session = useAppSession();
  const posthog = usePostHog();
  const [mode, setMode] = useState<AuthMode>(params.mode === 'signin' ? 'signin' : 'signup');
  const [emailForm, setEmailForm] = useState<EmailForm>(params.form === 'email' ? 'account' : null);
  const [email, setEmail] = useState(params.email ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [isAppleAvailable, setIsAppleAvailable] = useState(false);
  const isBusy = busyAction !== null || session.isLoading;
  const th = uiLanguage === 'th';
  const copy = th ? {
    signupTitle: 'สร้างบัญชีฟรีของคุณ', signupSubtitle: 'บันทึกความคืบหน้า เรียนต่อเนื่องทุกวัน\nและปลดล็อกวิธีเรียนรู้อีกมากมาย!',
    signinTitle: 'ยินดีต้อนรับกลับมา!', signinSubtitle: 'พร้อมเรียนต่อจากครั้งที่แล้วหรือยัง?',
    signup: 'สมัครสมาชิก', signin: 'เข้าสู่ระบบ', withApple: 'ด้วย Apple', withGoogle: 'ด้วย Google', withEmail: 'ด้วยอีเมล',
    email: 'อีเมล', password: 'รหัสผ่าน', next: 'ดำเนินการต่อ', forgot: 'ลืมรหัสผ่าน?',
    link: 'เข้าสู่ระบบโดยไม่ใช้รหัสผ่าน', recovery: 'รีเซ็ตรหัสผ่าน', sendLink: 'ส่งลิงก์เข้าใช้งาน',
    linkHelp: 'เราจะส่งลิงก์ให้คุณเข้าสู่ระบบผ่านอีเมลได้ทันที',
    recoveryHelp: 'เราจะส่งลิงก์เข้าใช้งานให้ทางอีเมล เมื่อเข้าสู่ระบบแล้ว คุณสามารถรีเซ็ตรหัสผ่านได้ที่หน้าโปรไฟล์',
    member: 'เป็นสมาชิกอยู่แล้ว? ', noAccount: 'ยังไม่มีบัญชี? ', guest: 'เข้าใช้งานแบบผู้เยี่ยมชม', or: 'หรือ',
    error: 'เกิดข้อผิดพลาด', invalidEmail: 'กรุณากรอกอีเมลให้ถูกต้อง', missingPassword: 'กรุณากรอกรหัสผ่าน',
    previewTitle: 'ตัวอย่าง', previewBody: 'นี่คือตัวอย่างหน้าจอ จะไม่มีการเข้าสู่ระบบหรือส่งอีเมลจริง', close: 'ปิดตัวอย่าง', back: 'กลับ',
  } : {
    signupTitle: 'Create your free account', signupSubtitle: 'Save your progress, build your streak, and\nunlock more ways to learn!',
    signinTitle: 'Welcome back!', signinSubtitle: 'Ready to pick up where we left off?',
    signup: 'Sign up', signin: 'Log in', withApple: 'with Apple', withGoogle: 'with Google', withEmail: 'with Email',
    email: 'Email', password: 'Password', next: 'CONTINUE', forgot: 'Forgot password?',
    link: 'Log in without a password', recovery: 'Reset your password', sendLink: 'Send login link',
    linkHelp: 'We’ll email you a link to log in instantly.',
    recoveryHelp: 'We’ll email you a login link. Once you’re signed in, you can reset your password from your profile.',
    member: 'Already a member? ', noAccount: 'Don’t have an account? ', guest: 'Continue as guest', or: 'OR',
    error: 'Error', invalidEmail: 'Please enter a valid email address.', missingPassword: 'Please enter your password.',
    previewTitle: 'Preview', previewBody: 'This is a screen preview. No sign-in or email will be sent.', close: 'Close preview', back: 'Back',
  };
  const showPasswordField = mode === 'signin' && emailForm === 'account';
  const showApple = Platform.OS === 'ios' && isAppleAvailable;
  const action = mode === 'signup' ? copy.signup : copy.signin;

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;
    void AppleAuthentication.isAvailableAsync().then(value => { if (active) setIsAppleAvailable(value); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!emailForm) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isBusy) setEmailForm(emailForm === 'account' ? null : 'account');
      return true;
    });
    return () => listener.remove();
  }, [emailForm, isBusy]);

  const showPreviewNotice = () => Alert.alert(copy.previewTitle, copy.previewBody);
  const switchMode = () => {
    setMode(mode === 'signup' ? 'signin' : 'signup');
    setEmailForm(null);
    setPassword('');
    setShowPassword(false);
  };
  const handleSubmit = async () => {
    if (isBusy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      Alert.alert(copy.error, copy.invalidEmail);
      return;
    }
    if (showPasswordField && !password) {
      Alert.alert(copy.error, copy.missingPassword);
      return;
    }
    if (preview) {
      if (onPreviewContinue && !showPasswordField) { onPreviewContinue('email'); return; }
      if (showPasswordField) showPreviewNotice();
      else router.push('/email-confirmation-preview');
      return;
    }
    setBusyAction('email');
    try {
      if (showPasswordField) {
        const { error } = await session.signIn({ email, password });
        if (error) Alert.alert(copy.error, error);
        else posthog.capture('sign_in_completed', { method: 'email' });
      } else {
        // The existing email endpoint handles signup and existing-account login links.
        const { error } = await session.signUp({ email });
        if (error) { Alert.alert(copy.error, error); return; }
        posthog.capture('email_access_link_requested', { mode: emailForm === 'account' ? mode : emailForm });
        router.replace({ pathname: '/email-confirmation', params: { email: email.trim(), mode: emailForm === 'account' ? mode : emailForm ?? mode } });
      }
    } catch {
      Alert.alert(copy.error, th ? 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่' : 'Could not connect. Please try again.');
    } finally { setBusyAction(null); }
  };
  const handleSocial = async (provider: 'apple' | 'google') => {
    if (isBusy) return;
    if (preview) { if (onPreviewContinue) onPreviewContinue('social'); else showPreviewNotice(); return; }
    setBusyAction(provider);
    posthog.capture(`${provider}_sign_in_started`, { mode });
    try {
      const { error } = await (provider === 'apple' ? session.signInWithApple() : session.signInWithGoogle());
      if (error) Alert.alert(copy.error, localizeSocialAuthError(error, uiLanguage));
    } catch {
      Alert.alert(copy.error, th ? 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่' : 'Could not connect. Please try again.');
    } finally { setBusyAction(null); }
  };
  const handleGuest = async () => {
    if (isBusy) return;
    if (preview) { if (onPreviewContinue) onPreviewContinue('guest'); else showPreviewNotice(); return; }
    setBusyAction('guest');
    posthog.capture('guest_mode_started');
    try {
      const fromDailyChallenge = await hasPendingDailyChallengeReturn();
      await clearPendingDailyChallengeReturn();
      await session.continueAsGuest();
      if (fromDailyChallenge) { router.replace('/(tabs)'); return; }
      router.replace({ pathname: '/placement-entry', params: { source: 'guest' } });
    } catch { setBusyAction(null); }
  };

  return (
    <AuthPageShell>
      <View style={styles.backRow}>
        {emailForm || preview ? (
          <Pressable accessibilityRole="button" accessibilityLabel={emailForm ? copy.back : copy.close} disabled={isBusy}
            onPress={() => emailForm ? setEmailForm(emailForm === 'account' ? null : 'account') : router.back()} style={styles.backButton}>
            <Feather name={emailForm ? 'arrow-left' : 'x'} size={22} color="#202020" />
          </Pressable>
        ) : null}
      </View>
      <View style={[
        styles.panel,
        emailForm === 'account'
          ? styles.centeredEmailPanel
          : { marginTop: emailForm ? (mode === 'signup' ? 64 : 8) : Math.max(34, Math.min(72, height * 0.075)) },
        mode === 'signin' && emailForm === 'account' && styles.emailLoginPanel,
      ]}>
        <AppText language={uiLanguage} variant="title" style={styles.title} accessibilityRole="header">
          {emailForm === 'link' ? copy.link : emailForm === 'recovery' ? copy.recovery : emailForm ? `${action} ${copy.withEmail}` : mode === 'signup' ? copy.signupTitle : copy.signinTitle}
        </AppText>
        {!emailForm ? (
          <>
            <AppText language={uiLanguage} style={styles.subtitle}>{mode === 'signup' ? copy.signupSubtitle : copy.signinSubtitle}</AppText>
            <Image source={mode === 'signup' ? signupPailin : loginPailin} contentFit="contain" contentPosition="bottom" style={styles.pailin} />
            <View style={styles.buttons}>
              {showApple ? <AuthButton language={uiLanguage} label={`${action} ${copy.withApple}`} busy={busyAction === 'apple'} disabled={isBusy} onPress={() => void handleSocial('apple')} icon={<FontAwesome name="apple" size={20} color="#202020" />} /> : null}
              <AuthButton language={uiLanguage} label={`${action} ${copy.withGoogle}`} busy={busyAction === 'google'} disabled={isBusy} onPress={() => void handleSocial('google')} icon={<Image source={googleLogo} style={styles.googleLogo} />} />
              <AuthButton language={uiLanguage} label={`${action} ${copy.withEmail}`} disabled={isBusy} onPress={() => setEmailForm('account')} icon={<Feather name="mail" size={18} color="#777777" />} />
            </View>
          </>
        ) : (
          <View style={[styles.form, mode === 'signup' && emailForm === 'account' && styles.signupForm]}>
            {emailForm !== 'account' ? <AppText language={uiLanguage} style={styles.subtitle}>{emailForm === 'recovery' ? copy.recoveryHelp : copy.linkHelp}</AppText> : null}
            <View style={styles.inputShell}>
              <ScriptAwareTextInput accessibilityLabel={copy.email} placeholder={copy.email} placeholderTextColor="#939393" value={email} onChangeText={setEmail} editable={!isBusy}
                autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" autoComplete="email"
                style={[styles.input, { fontFamily: theme.typography.fontFaces[uiLanguage].regular }]} returnKeyType={showPasswordField ? 'next' : 'go'} onSubmitEditing={showPasswordField ? undefined : () => void handleSubmit()} />
            </View>
            {showPasswordField ? (
              <>
                <View style={styles.inputShell}>
                  <ScriptAwareTextInput accessibilityLabel={copy.password} placeholder={copy.password} placeholderTextColor="#939393" value={password} onChangeText={setPassword} editable={!isBusy}
                    secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="password"
                    style={[styles.input, { fontFamily: theme.typography.fontFaces[uiLanguage].regular }]} returnKeyType="go" onSubmitEditing={() => void handleSubmit()} />
                  <Pressable accessibilityRole="button" accessibilityLabel={th ? (showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน') : (showPassword ? 'Hide password' : 'Show password')}
                    onPress={() => setShowPassword(!showPassword)} style={styles.eye}>
                    <Feather name={showPassword ? 'eye-off' : 'eye'} size={20} color="#939393" />
                  </Pressable>
                </View>
                <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => setEmailForm('recovery')} style={styles.forgot}>
                  <AppText language={uiLanguage} variant="caption" style={styles.link}>{copy.forgot}</AppText>
                </Pressable>
              </>
            ) : null}
            <AuthButton primary language={uiLanguage} label={emailForm !== 'account' ? copy.sendLink : mode === 'signup' ? copy.next : th ? copy.signin : 'LOG IN'} busy={busyAction === 'email'} disabled={isBusy} onPress={() => void handleSubmit()} />
            {showPasswordField ? (
              <>
                <View style={styles.divider}><View style={styles.line} /><AppText language={uiLanguage} variant="caption" style={styles.or}>{copy.or}</AppText><View style={styles.line} /></View>
                <AuthButton language={uiLanguage} label={copy.link} disabled={isBusy} onPress={() => setEmailForm('link')} />
              </>
            ) : null}
          </View>
        )}
        {session.authError && !preview ? <AppText language={uiLanguage} variant="caption" style={styles.error}>{localizeSocialAuthError(session.authError, uiLanguage)}</AppText> : null}
        <Pressable accessibilityRole="button" disabled={isBusy} onPress={switchMode} style={styles.footer}>
          <AppText language={uiLanguage} variant="caption" style={styles.footerText}>
            {mode === 'signup' ? copy.member : copy.noAccount}<AppText language={uiLanguage} variant="caption" style={styles.link}>{mode === 'signup' ? copy.signin : copy.signup}</AppText>
          </AppText>
        </Pressable>
        {mode === 'signup' && !emailForm ? <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => void handleGuest()} style={styles.guest}>
          <AppText language={uiLanguage} variant="caption" style={styles.guestLabel}>{copy.guest}</AppText>
        </Pressable> : null}
      </View>
    </AuthPageShell>
  );
}

function AuthButton({ label, language, onPress, icon, primary = false, busy = false, disabled = false }: {
  label: string; language: 'th' | 'en'; onPress: () => void; icon?: React.ReactNode; primary?: boolean; busy?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, busy }} onPress={onPress} disabled={disabled} style={[styles.button, primary && styles.primary, disabled && styles.disabled]}>
    {busy ? <ActivityIndicator size="small" color={primary ? '#FFFFFF' : '#202020'} /> : icon}
    <AppText language={language} variant="caption" style={[styles.buttonLabel, primary && styles.primaryLabel]}>{label}</AppText>
  </Pressable>;
}

const styles = StyleSheet.create({
  backRow: { height: 44, marginLeft: -12 },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  panel: { width: '100%', paddingBottom: 80 },
  centeredEmailPanel: { flexGrow: 1, justifyContent: 'center' },
  emailLoginPanel: { paddingTop: 24, paddingBottom: 56 },
  title: { fontSize: 27, lineHeight: 36, fontWeight: '700', textAlign: 'center', color: '#202020' },
  subtitle: { marginTop: 10, fontSize: 14, lineHeight: 21, textAlign: 'center', color: '#454545' },
  pailin: { width: 170, height: 136, alignSelf: 'center', marginTop: 22 },
  buttons: { gap: 12 },
  button: { minHeight: 50, borderRadius: 10, borderWidth: 1.5, borderColor: '#202020', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, boxShadow: '2px 2px 0px #202020' },
  buttonLabel: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: '#202020', textAlign: 'center' },
  primary: { backgroundColor: '#2563EB', marginTop: 10 },
  primaryLabel: { color: '#FFFFFF' },
  disabled: { opacity: 0.65 },
  googleLogo: { width: 18, height: 18 },
  footer: { marginTop: 12, minHeight: 36, justifyContent: 'center' },
  footerText: { textAlign: 'center', color: '#454545', fontSize: 13, lineHeight: 20 },
  link: { color: '#1554F6', textDecorationLine: 'underline', fontSize: 13, lineHeight: 20 },
  guest: { minHeight: 32, marginTop: -4, justifyContent: 'center', alignSelf: 'center' },
  guestLabel: { color: '#777777', fontSize: 12, lineHeight: 19, textDecorationLine: 'underline' },
  form: { gap: 16, marginTop: 30 },
  signupForm: { marginTop: 20 },
  inputShell: { flexDirection: 'row', alignItems: 'center', minHeight: 50, borderWidth: 1.5, borderColor: '#202020', borderRadius: 10, backgroundColor: '#FFFFFF', boxShadow: '2px 2px 0px #202020' },
  input: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: '#202020' },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  forgot: { alignSelf: 'flex-end', minHeight: 30, justifyContent: 'center', marginTop: -12, marginBottom: -8 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 24, marginVertical: 12 },
  line: { flex: 1, height: 1, backgroundColor: '#B5B5B5' },
  or: { fontSize: 10, lineHeight: 15, color: '#777777' },
  error: { marginTop: 18, color: '#B42318', textAlign: 'center' },
});
