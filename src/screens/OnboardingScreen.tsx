import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { CommonActions } from 'expo-router/react-navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePostHog } from 'posthog-react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import skyline1 from '@/assets/images/new-user/onboarding-skyline-1.webp';
import skyline2 from '@/assets/images/new-user/onboarding-skyline-2.webp';
import skyline3 from '@/assets/images/new-user/onboarding-skyline-3.webp';
import skyline4 from '@/assets/images/new-user/onboarding-skyline-4.webp';
import plane from '@/assets/images/new-user/onboarding-plane.webp';
import landingArtwork from '@/assets/images/new-user/account-ready-pailin.webp';
import planPailin from '@/assets/images/speaking-coach/pailin-lesson-finished.webp';
import { completeOnboarding, ensureOnboardingUserRecord, setOnboardingPassword, updateOnboardingProfile } from '@/src/api/onboarding';
import { prefetchPricing } from '@/src/api/pricing';
import { AppText } from '@/src/components/ui/AppText';
import { LanguageToggle } from '@/src/components/ui/LanguageToggle';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { ScriptAwareTextInput } from '@/src/components/ui/ScriptAwareTextInput';
import { useAppSession } from '@/src/context/app-session-context';
import { useDebutPromoCampaign } from '@/src/context/debut-promo-campaign-context';
import { useOnboarding } from '@/src/context/onboarding-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { PRESET_AVATAR_PATHS, resolveAvatarSource } from '@/src/lib/avatar';
import { getOnboardingPasswordRules, getOnboardingSteps, OnboardingStep } from '@/src/lib/onboarding-flow';
import { clearPendingDailyChallengeReturn, hasPendingDailyChallengeReturn } from '@/src/lib/pending-daily-challenge-return';
import { takePendingLessonReturn } from '@/src/lib/pending-lesson-return';
import { getPlanPackageMap, getRevenueCatOffering, isRevenueCatAvailable } from '@/src/lib/revenuecat';
import { theme } from '@/src/theme/theme';

function formatMonthlyPrice(currency: string, price: number) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: currency === 'THB' ? 0 : 2 }).format(price);
}

export function OnboardingScreen({ onBackToTakeoff, preview: previewMode = false, onPreviewComplete, previewSocialSignup = false }: {
  onBackToTakeoff?: () => void;
  preview?: boolean;
  onPreviewComplete?: () => void;
  previewSocialSignup?: boolean;
} = {}) {
  const router = useRouter();
  const rootNavigation = useNavigation('/');
  const { showOnboardingPromotion } = useDebutPromoCampaign();
  const params = useLocalSearchParams<{ devtools?: string; landing?: string }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { uiLanguage } = useUiLanguage();
  const { markOnboardingComplete } = useOnboarding();
  const { user, profile, hasMembership, isGuestConversionPending, refreshProfile } = useAppSession();
  const posthog = usePostHog();
  const preview = (previewMode || params.devtools === '1') && profile?.is_admin === true;
  const provider = user?.app_metadata?.provider;
  const skipPassword = preview ? previewSocialSignup : Boolean(provider && provider !== 'email');
  const skipPlan = !preview && (hasMembership || isGuestConversionPending);
  const steps = getOnboardingSteps(skipPassword, skipPlan);
  const [step, setStep] = useState<OnboardingStep>(params.landing === '1' ? 'landing' : steps[0]);
  const currentStep = step === 'plan' && skipPlan ? 'landing' : step;
  const stepIndex = Math.max(0, steps.indexOf(currentStep));
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [name, setName] = useState(() => {
    const metadata = user?.user_metadata;
    const candidate = profile?.username || profile?.name || metadata?.username || metadata?.name || metadata?.full_name || '';
    return typeof candidate === 'string' && !/\S+@\S+\.\S+/.test(candidate) ? candidate : '';
  });
  const [avatar, setAvatar] = useState<string>(() => PRESET_AVATAR_PATHS.includes(profile?.avatar_image ?? '') ? profile!.avatar_image! : PRESET_AVATAR_PATHS[0]);
  const [plan, setPlan] = useState<'paid' | 'free'>('paid');
  const [monthlyPrice, setMonthlyPrice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const ensurePromise = useRef<Promise<void> | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const confirmationRef = useRef<React.ComponentRef<typeof ScriptAwareTextInput>>(null);
  const rules = getOnboardingPasswordRules(password, confirmation);
  const th = uiLanguage === 'th';
  const optionalName = provider === 'apple';
  const copy = th ? {
    passwordTitle: 'ก่อนอื่น\nมาตั้งรหัสผ่านกัน!', passwordSubtitle: 'เพื่อความปลอดภัยของบัญชีคุณ',
    nameTitle: 'อยากให้ฉัน\nเรียกคุณว่าอะไร?', nameSubtitle: 'เรากำลังจะเป็นเพื่อนร่วมเดินทางกันแล้วนะ!',
    avatarTitle: 'มาเลือก\nรูปโปรไฟล์กัน!', avatarSubtitle: 'เลือกตัวละครที่เป็นตัวคุณ',
    planTitle: 'อยากร่วมเดินทาง\nกับฉันแบบไหน?', planSubtitle: 'เลือกแบบที่เหมาะกับคุณได้เลย!',
    newPassword: 'รหัสผ่านใหม่', confirmPassword: 'ยืนยันรหัสผ่าน', nameLabel: 'ชื่อหรือชื่อเล่น', optional: ' (ไม่บังคับ)',
    ruleLength: 'อย่างน้อย 8 ตัวอักษร', ruleNumber: 'มีตัวเลขและอักขระพิเศษอย่างน้อยอย่างละ 1 ตัว', ruleCases: 'มีตัวพิมพ์ใหญ่และตัวพิมพ์เล็กอย่างน้อยอย่างละ 1 ตัว',
    match: 'รหัสผ่านตรงกันแล้ว!', mismatch: 'รหัสผ่านไม่ตรงกัน', invalidPassword: 'กรุณาตั้งรหัสผ่านให้ตรงตามเงื่อนไขทั้งหมด', invalidName: 'กรุณาใส่ชื่อหรือชื่อเล่นของคุณ',
    setPassword: 'ตั้งรหัสผ่าน', next: 'ถัดไป', pricing: 'ดูราคา', continue: 'ดำเนินการต่อ', back: 'กลับ', close: 'ปิดตัวอย่าง',
    paid: 'สมาชิกแบบเต็ม', free: 'บัญชีฟรี', from: 'เริ่มต้น', perMonth: '/ เดือน',
    paidFeatures: ['ฝึกพูดภาษาอังกฤษกับ AI', 'เรียนได้ครบกว่า 200 บทเรียน', 'เข้าถึงแบบฝึกหัดทั้งหมดใน Exercise Bank', 'เข้าถึงทุกหัวข้อใน Topic Library', 'ดูสถิติการเรียนแบบละเอียด'],
    freeFeatures: ['บทเรียนฟรี 16 บท', 'แบบฝึกหัดแนะนำใน Exercise Bank', 'หัวข้อแนะนำใน Topic Library'],
    accountReady: 'บัญชีพร้อมใช้งานแล้ว!', landingTitle: 'ใกล้ถึงแอลเอแล้ว!', landingDescription: 'ชีวิตใหม่ของฉันในแอลเอกำลังจะเริ่มขึ้น และคุณก็กำลังจะได้เริ่มเรียนภาษาอังกฤษไปกับฉันแล้ว!',
    saving: 'กำลังบันทึก...', failed: 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
  } : {
    passwordTitle: 'First, let’s secure\nyour account!', passwordSubtitle: 'Create your password.',
    nameTitle: 'What should\nI call you?', nameSubtitle: 'We’re going to be travel buddies, after all!',
    avatarTitle: 'Let’s put a face\nto your name!', avatarSubtitle: 'Choose an avatar for your adventure.',
    planTitle: 'How would you like\nto join me?', planSubtitle: 'Choose how you’d like to start!',
    newPassword: 'New password', confirmPassword: 'Confirm password', nameLabel: 'Name or Nickname', optional: ' (optional)',
    ruleLength: 'At least 8 characters', ruleNumber: 'At least 1 number and 1 special character', ruleCases: 'At least 1 uppercase and 1 lowercase letter',
    match: 'Passwords match!', mismatch: 'Passwords do not match.', invalidPassword: 'Please meet all password requirements.', invalidName: 'Please enter your name or nickname.',
    setPassword: 'SET PASSWORD', next: 'NEXT', pricing: 'SEE PRICING', continue: 'CONTINUE', back: 'Back', close: 'Close preview',
    paid: 'Full Membership', free: 'Free Account', from: 'FROM', perMonth: '/ month',
    paidFeatures: ['AI-guided speaking practice', 'Full lesson library access, 250+ lessons!', 'Full Exercise Bank access', 'Full Topic Library access', 'Detailed stats on your progress'],
    freeFeatures: ['16 free lessons', 'Featured exercises in Exercise Bank access', 'Featured topics in Topic Library access'],
    accountReady: 'ACCOUNT READY!', landingTitle: 'Landing soon!', landingDescription: 'My adventure in LA is just beginning,\nand so is your English journey!',
    saving: 'Saving...', failed: 'Could not save. Please try again.',
  };

  const ensureRecord = useCallback(() => {
    if (!ensurePromise.current) {
      ensurePromise.current = ensureOnboardingUserRecord().catch(error => {
        ensurePromise.current = null;
        throw error;
      });
    }
    return ensurePromise.current;
  }, []);

  useEffect(() => {
    if (user && !preview) void ensureRecord().catch(() => {});
  }, [ensureRecord, preview, user]);

  useEffect(() => {
    let active = true;
    const loadPrice = async () => {
      if (Platform.OS === 'web' || !isRevenueCatAvailable()) return;
      try {
        const offering = await getRevenueCatOffering();
        const product = getPlanPackageMap(offering)['3-month']?.product;
        if (active && product?.currencyCode && product.price > 0) setMonthlyPrice(formatMonthlyPrice(product.currencyCode, product.price / 3));
      } catch (error) { console.warn('[onboarding] Could not load storefront price', error); }
    };
    void loadPrice();
    return () => { active = false; };
  }, []);

  const goTo = useCallback((next: OnboardingStep) => {
    Keyboard.dismiss();
    setError('');
    setStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [setStep]);
  const handleBack = useCallback(() => {
    if (isSubmitting) return;
    if (stepIndex > 0) goTo(steps[stepIndex - 1]);
    else if (onBackToTakeoff) onBackToTakeoff();
    else router.replace(preview ? '/pre-onboarding-preview' : '/onboarding');
  }, [goTo, isSubmitting, onBackToTakeoff, preview, router, stepIndex, steps]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { handleBack(); return true; });
    return () => subscription.remove();
  }, [handleBack]);

  const openMembership = async () => {
    prefetchPricing();
    await showOnboardingPromotion(preview, () => {
      rootNavigation.dispatch(CommonActions.reset({
        index: 1,
        routes: [{ name: '(tabs)' }, { name: 'membership', params: { source: 'onboarding' } }],
      }));
    });
  };
  const finish = async (destination: 'normal' | 'membership' = 'normal') => {
    if (preview) {
      if (destination === 'membership') await openMembership();
      else if (onPreviewComplete) onPreviewComplete();
      else router.replace('/(tabs)/account/profile');
      return;
    }
    const returnToDailyChallenge = destination === 'normal' && await hasPendingDailyChallengeReturn();
    await completeOnboarding();
    await markOnboardingComplete();
    await refreshProfile();
    posthog.capture('onboarding_completed', { skipped_password_step: skipPassword, skipped_benefits_step: skipPlan });
    if (destination === 'membership') {
      await clearPendingDailyChallengeReturn();
      await takePendingLessonReturn();
      await openMembership();
      return;
    }
    if (returnToDailyChallenge) { router.replace('/daily-challenge'); return; }
    const lessonDestination = await takePendingLessonReturn().catch(() => null);
    if (lessonDestination) {
      router.replace({ pathname: '/lessons/[id]', params: { id: lessonDestination.lessonId, overview: '1', ...(lessonDestination.libraryRoute ? { libraryRoute: lessonDestination.libraryRoute } : {}) } });
    } else router.replace('/placement-entry');
  };
  const handleNext = async () => {
    if (isSubmitting) return;
    setError('');
    if (currentStep === 'name') {
      if (!optionalName && !name.trim()) { setError(copy.invalidName); return; }
      goTo('avatar');
      return;
    }
    if (currentStep === 'password' && !preview && !rules.valid) {
      setError(rules.matches ? copy.invalidPassword : copy.mismatch);
      return;
    }
    setIsSubmitting(true);
    try {
      if (currentStep === 'password') {
        if (!preview) { await ensureRecord(); await setOnboardingPassword(password); }
        setPassword(''); setConfirmation(''); goTo('name');
      } else if (currentStep === 'avatar') {
        if (!preview) {
          await ensureRecord();
          await updateOnboardingProfile({ username: name.trim() || 'Learner', avatarImage: avatar }, { waitForBackendSync: false });
          void refreshProfile().catch(error => console.warn('[onboarding] Profile refresh failed', error));
        }
        goTo(skipPlan ? 'landing' : 'plan');
      } else if (currentStep === 'plan') {
        if (plan === 'free') {
          if (!preview) posthog.capture('onboarding_free_plan_chosen');
          goTo('landing');
        } else {
          if (!preview) posthog.capture('onboarding_upgrade_pressed');
          await finish('membership');
        }
      } else await finish();
    } catch (error) { setError(error instanceof Error ? error.message : copy.failed); }
    finally { setIsSubmitting(false); }
  };

  const title = currentStep === 'password' ? copy.passwordTitle : currentStep === 'name' ? copy.nameTitle : currentStep === 'avatar' ? copy.avatarTitle : copy.planTitle;
  const subtitle = currentStep === 'password' ? copy.passwordSubtitle : currentStep === 'name' ? copy.nameSubtitle : currentStep === 'avatar' ? copy.avatarSubtitle : copy.planSubtitle;
  const skyline = currentStep === 'password' ? skyline1 : currentStep === 'name' ? skyline2 : currentStep === 'avatar' ? skyline3 : skyline4;
  const label = isSubmitting ? copy.saving : currentStep === 'password' ? copy.setPassword : currentStep === 'landing' ? (th ? 'ไปต่อ' : copy.continue) : currentStep === 'plan' && plan === 'free' ? copy.continue : currentStep === 'plan' ? copy.pricing : copy.next;
  const contentWidth = Math.min(width, 560);
  const skylineHeight = Math.min(contentWidth * 0.27, 130);
  const buttonBottom = Math.max(skylineHeight + 26, insets.bottom + 78, height * 0.155);
  const progress = (stepIndex + 1) / steps.length;

  if (currentStep === 'landing') {
    // Continue the ceiling in the source image's coordinates without resizing its body.
    const ceilingExtension = insets.top * 3032 / Math.max(1, height - insets.top);
    return <View style={[styles.screen, { backgroundColor: '#E2E0EA' }]}>
      <StatusBar style="dark" />
      <View style={[styles.landingPage, { width: contentWidth }]}>
        <Image source={landingArtwork} contentFit="fill" pointerEvents="none" style={[StyleSheet.absoluteFill, { top: insets.top }]} />
        {insets.top > 0 ? <Svg pointerEvents="none" width="100%" height={insets.top} viewBox={`0 ${-ceilingExtension} 1608 ${ceilingExtension}`} preserveAspectRatio="none" style={styles.landingCeiling}>
          <Rect x={0} y={-ceilingExtension} width={1608} height={ceilingExtension} fill="#E2E0EA" />
          <Path d={`M ${623 - ceilingExtension * 0.2875} ${-ceilingExtension} L 623 0 M ${1094.5 + ceilingExtension * 3.9} ${-ceilingExtension} L 1094.5 0`} fill="none" stroke="#000000" strokeWidth={7.5} />
        </Svg> : null}
        <View style={[styles.landingHeader, { top: insets.top + 6 }]}><Pressable accessibilityRole="button" accessibilityLabel={copy.back} onPress={handleBack} disabled={isSubmitting} style={styles.backButton}><Feather name="arrow-left" size={22} color="#202020" /></Pressable><LanguageToggle /></View>
        <View style={[styles.landingFooter, { bottom: Math.max(insets.bottom + 20, 30) }]}>
          <View style={styles.landingCard}>
            <View style={styles.badge}><AppText language={uiLanguage} variant="caption" style={styles.badgeText}>✓ {copy.accountReady}</AppText></View>
            <AppText language={uiLanguage} variant="title" accessibilityRole="header" style={styles.landingTitle}>{copy.landingTitle}</AppText>
            <AppText language={uiLanguage} style={styles.landingDescription}>{copy.landingDescription}</AppText>
          </View>
          {error ? <AppText language={uiLanguage} accessibilityLiveRegion="polite" style={styles.landingError}>{error}</AppText> : null}
          <ActionButton label={label} language={uiLanguage} disabled={isSubmitting} busy={isSubmitting} onPress={() => void handleNext()} landing />
        </View>
      </View>
    </View>;
  }

  return <View style={[styles.screen, { paddingTop: insets.top }]}>
    <StatusBar style="dark" />
    <View style={[styles.page, { width: contentWidth }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.back} accessibilityState={{ disabled: isSubmitting }} disabled={isSubmitting} onPress={handleBack} style={styles.backButton}>
          <Feather name="arrow-left" size={21} color="#202020" />
        </Pressable>
        <View style={styles.progressArea} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: steps.length, now: stepIndex + 1 }}>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progress * 100}%` }]} /></View>
          <Image source={plane} contentFit="contain" style={[styles.progressPlane, { left: `${progress * 100}%` }]} />
        </View>
        <LanguageToggle compact />
      </View>
      <Image source={skyline} contentFit="contain" contentPosition="bottom" pointerEvents="none" style={[styles.skyline, { height: skylineHeight, bottom: 0 }]} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.formArea}>
        <ScrollView key={currentStep} ref={scrollRef} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingBottom: buttonBottom + 90 }]}>
          <AppText language={uiLanguage} variant="title" accessibilityRole="header" style={styles.title}>{title}</AppText>
          <AppText language={uiLanguage} style={styles.subtitle}>{subtitle}</AppText>
          <View style={styles.stepContent}>
            {currentStep === 'password' ? <>
              <PasswordField label={copy.newPassword} value={password} onChangeText={setPassword} visible={showPassword} onToggle={() => setShowPassword(!showPassword)} disabled={isSubmitting} language={uiLanguage} onSubmit={() => confirmationRef.current?.focus()} />
              <PasswordField label={copy.confirmPassword} value={confirmation} onChangeText={setConfirmation} visible={showConfirmation} onToggle={() => setShowConfirmation(!showConfirmation)} disabled={isSubmitting} language={uiLanguage} inputRef={confirmationRef} onSubmit={() => void handleNext()} />
              {confirmation.length > 0 ? <AppText language={uiLanguage} variant="caption" accessibilityLiveRegion="polite" style={[styles.passwordMatch, { color: rules.matches ? '#2563EB' : '#B42318' }]}>{rules.matches ? copy.match : copy.mismatch}</AppText> : null}
              <View style={styles.rules}>{[{ label: copy.ruleLength, met: rules.length }, { label: copy.ruleNumber, met: rules.numberAndSymbol }, { label: copy.ruleCases, met: rules.letterCases }].map(rule => <View key={rule.label} style={styles.rule}>
                <Feather name="check-circle" size={14} color={rule.met ? '#2563EB' : '#D4D4D4'} /><AppText language={uiLanguage} variant="caption" style={styles.ruleText}>{rule.label}</AppText>
              </View>)}</View>
            </> : null}
            {currentStep === 'name' ? <>
              <AppText language={uiLanguage} variant="caption" style={styles.fieldLabel}>{copy.nameLabel}{optionalName ? copy.optional : ''}</AppText>
              <View style={styles.inputShell}><ScriptAwareTextInput accessibilityLabel={copy.nameLabel} value={name} onChangeText={setName} editable={!isSubmitting} autoComplete="given-name" textContentType="givenName" autoCapitalize="words" maxLength={80} returnKeyType="next" onSubmitEditing={() => void handleNext()} style={[styles.input, { fontFamily: theme.typography.fontFaces[uiLanguage].regular }]} /></View>
            </> : null}
            {currentStep === 'avatar' ? <View style={styles.avatarGrid} accessibilityRole="radiogroup">
              {PRESET_AVATAR_PATHS.map((path, index) => <Pressable key={path} accessibilityRole="radio" accessibilityLabel={th ? `อวตาร ${index + 1}` : `Avatar ${index + 1}`} accessibilityState={{ checked: avatar === path, disabled: isSubmitting }} disabled={isSubmitting} onPress={() => setAvatar(path)} style={[styles.avatarOption, avatar === path && styles.avatarSelected]}>
                <Image source={resolveAvatarSource(path)!} contentFit="contain" style={styles.avatarImage} />
              </Pressable>)}
            </View> : null}
            {currentStep === 'plan' ? <View style={styles.plans} accessibilityRole="radiogroup">
              {(['paid', 'free'] as const).map(option => <Pressable key={option} accessibilityRole="radio" accessibilityLabel={option === 'paid' ? copy.paid : copy.free} accessibilityState={{ checked: plan === option, disabled: isSubmitting }} disabled={isSubmitting} onPress={() => setPlan(option)} style={[styles.planCard, plan === option && styles.planSelected]}>
                <View style={[styles.planHeader, option === 'paid' ? styles.paidHeader : styles.freeHeader]}>
                  <View style={styles.planName}><View style={styles.radio}>{plan === option ? <View style={styles.radioDot} /> : null}</View><AppText language={uiLanguage} variant="caption" style={styles.planTitle}>{option === 'paid' ? copy.paid : copy.free}</AppText></View>
                  {option === 'paid' && monthlyPrice ? <AppText language={uiLanguage} variant="caption" style={styles.price}>{copy.from} <AppText language={uiLanguage} style={styles.priceAmount}>{monthlyPrice}</AppText> {copy.perMonth}</AppText> : null}
                </View>
                <View style={styles.planBody}>{(option === 'paid' ? copy.paidFeatures : copy.freeFeatures).map((feature, index) => <View key={feature} style={[styles.featureRow, option === 'paid' && index > 1 && styles.featureWithImage]}>
                  <AppText style={[styles.featureCheck, option === 'free' && styles.freeCheck]}>✓</AppText><AppText language={uiLanguage} variant="caption" style={styles.featureText}>{feature}</AppText>
                </View>)}{option === 'paid' ? <Image source={planPailin} contentFit="contain" style={styles.planPailin} /> : null}</View>
              </Pressable>)}
            </View> : null}
          </View>
          {error ? <AppText language={uiLanguage} accessibilityLiveRegion="polite" style={styles.error}>{error}</AppText> : null}
        </ScrollView>
      </KeyboardAvoidingView>
      <View style={[styles.action, { bottom: buttonBottom }]}><ActionButton label={label} language={uiLanguage} busy={isSubmitting} disabled={isSubmitting || (!preview && currentStep === 'password' && !rules.valid)} onPress={() => void handleNext()} /></View>
    </View>
  </View>;
}

function PasswordField({ label, value, onChangeText, visible, onToggle, disabled, language, onSubmit, inputRef }: {
  label: string; value: string; onChangeText: (value: string) => void; visible: boolean; onToggle: () => void; disabled: boolean; language: 'th' | 'en'; onSubmit: () => void; inputRef?: React.Ref<React.ComponentRef<typeof ScriptAwareTextInput>>;
}) {
  return <View style={styles.passwordField}>
    <AppText language={language} variant="caption" style={styles.fieldLabel}>{label}</AppText>
    <View style={styles.inputShell}>
      <ScriptAwareTextInput ref={inputRef} accessibilityLabel={label} value={value} onChangeText={onChangeText} secureTextEntry={!visible} editable={!disabled} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" returnKeyType="next" onSubmitEditing={onSubmit} style={styles.input} />
      <Pressable accessibilityRole="button" accessibilityLabel={language === 'th' ? (visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน') : (visible ? 'Hide password' : 'Show password')} onPress={onToggle} style={styles.eye}><Feather name={visible ? 'eye-off' : 'eye'} size={18} color="#929292" /></Pressable>
    </View>
  </View>;
}

function ActionButton({ label, language, onPress, disabled, busy, landing = false }: { label: string; language: 'th' | 'en'; onPress: () => void; disabled: boolean; busy: boolean; landing?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, busy }} disabled={disabled} onPress={onPress} style={[styles.button, landing && styles.landingButton, disabled && styles.disabled]}>
    {busy ? <ActivityIndicator size="small" color={landing ? '#202020' : '#FFFFFF'} /> : null}<AppText language={language} variant="caption" style={[styles.buttonLabel, landing && styles.landingButtonLabel]}>{label}</AppText>
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', backgroundColor: '#F6F9FD' },
  page: { flex: 1, width: '100%' },
  header: { height: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, marginTop: 4 },
  backButton: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
  progressArea: { flex: 1, marginRight: 10, height: 36, justifyContent: 'center' },
  progressTrack: { height: 8, borderWidth: 1, borderColor: '#202020', borderRadius: 10, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  progressFill: { height: '100%', backgroundColor: '#B4EBFF' },
  progressPlane: { position: 'absolute', width: 48, height: 40, marginLeft: -24, top: -2 },
  skyline: { position: 'absolute', left: 0, right: 0 },
  formArea: { flex: 1 },
  content: { paddingHorizontal: 36, paddingTop: 24 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', color: '#202020' },
  subtitle: { marginTop: 10, fontSize: 13, lineHeight: 20, color: '#555555' },
  stepContent: { marginTop: 40 },
  fieldLabel: { fontSize: 13, lineHeight: 20, color: '#202020', marginBottom: 5 },
  passwordField: { marginBottom: 24 },
  inputShell: { borderWidth: 1, borderColor: '#202020', borderRadius: 8, backgroundColor: '#FFFFFF', minHeight: 46, flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15, fontFamily: theme.typography.fontFaces.en.regular, color: '#202020' },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  rules: { gap: 6, marginTop: -8 },
  passwordMatch: { marginTop: -16, marginBottom: 16, fontSize: 11, lineHeight: 16, fontWeight: '600' },
  rule: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  ruleText: { flex: 1, fontSize: 11, lineHeight: 16, color: '#555555' },
  action: { position: 'absolute', left: 36, right: 36 },
  button: { minHeight: 48, borderRadius: 28, borderWidth: 1, borderColor: '#202020', backgroundColor: '#2563EB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 10 },
  buttonLabel: { fontSize: 12, lineHeight: 20, fontWeight: '700', textAlign: 'center', color: '#FFFFFF' },
  disabled: { opacity: 0.6 },
  avatarGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14, maxWidth: 390, alignSelf: 'center', width: '100%' },
  avatarOption: { width: '29%', aspectRatio: 1, borderRadius: 100, borderWidth: 2, borderColor: 'transparent', padding: 2 },
  avatarSelected: { borderColor: '#2563FF' },
  avatarImage: { width: '100%', height: '100%' },
  plans: { gap: 18 },
  planCard: { borderWidth: 1, borderColor: '#888888', borderRadius: 4, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  planSelected: { borderWidth: 2, borderColor: '#2563FF' },
  planHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 10 },
  paidHeader: { backgroundColor: '#E0F5FF' },
  freeHeader: { backgroundColor: '#E0E0E0' },
  planName: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  planTitle: { fontSize: 12, lineHeight: 18, fontWeight: '700', color: '#202020' },
  radio: { width: 13, height: 13, borderWidth: 1, borderColor: '#9B9B9B', borderRadius: 10, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 7, height: 7, borderRadius: 5, backgroundColor: '#2563FF' },
  price: { fontSize: 8, lineHeight: 15, color: '#777777' },
  priceAmount: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: '#202020' },
  planBody: { padding: 10, gap: 8 },
  featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  featureWithImage: { paddingRight: 34 },
  featureCheck: { fontSize: 12, lineHeight: 17, color: '#7EBA36' },
  freeCheck: { color: '#B0B0B0' },
  featureText: { flex: 1, fontSize: 10, lineHeight: 17, color: '#202020' },
  planPailin: { position: 'absolute', bottom: 0, right: 4, width: 48, height: 70, transform: [{ scaleX: -1 }] },
  error: { marginTop: 18, fontSize: 13, lineHeight: 20, color: '#B42318' },
  landingPage: { flex: 1, backgroundColor: '#2E5999' },
  landingCeiling: { position: 'absolute', top: 0, left: 0 },
  landingHeader: { position: 'absolute', top: 6, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  landingFooter: { position: 'absolute', left: 36, right: 36, gap: 30 },
  landingCard: { alignSelf: 'center', width: '88%', borderWidth: 1.5, borderColor: '#202020', borderRadius: 9, backgroundColor: '#FFFFFF', paddingTop: 25, paddingBottom: 20, paddingHorizontal: 18, alignItems: 'center', boxShadow: '3px 3px 0px #202020' },
  badge: { position: 'absolute', top: -14, borderWidth: 1, borderColor: '#202020', borderRadius: 20, backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 5 },
  badgeText: { fontSize: 9, lineHeight: 15, color: '#2563EB', fontWeight: '600', letterSpacing: 0.5 },
  landingTitle: { fontSize: 23, lineHeight: 30, color: '#202020', fontWeight: '700', textAlign: 'center' },
  landingDescription: { marginTop: 10, fontSize: 12, lineHeight: 18, color: '#202020', textAlign: 'center' },
  landingButton: { backgroundColor: '#B4EBFF' },
  landingButtonLabel: { color: '#202020' },
  landingError: { color: '#FFFFFF', fontSize: 13, textAlign: 'center' },
});
