import type { UiLanguage } from '../types/home';
import { localizeAppleAuthError } from './apple-auth-errors';

export const GOOGLE_SIGN_IN_FAILED = 'google_sign_in_failed';
export const GOOGLE_SIGN_IN_UNAVAILABLE = 'google_sign_in_unavailable';
export const GOOGLE_PLAY_SERVICES_UNAVAILABLE = 'google_play_services_unavailable';

export function localizeSocialAuthError(error: string, language: UiLanguage): string {
  if (error === GOOGLE_SIGN_IN_FAILED) {
    return language === 'th'
      ? 'ยังเข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองอีกครั้งได้เลย'
      : 'Google sign-in didn’t finish. Please try again.';
  }
  if (error === GOOGLE_SIGN_IN_UNAVAILABLE) {
    return language === 'th'
      ? 'ขณะนี้ยังเข้าสู่ระบบด้วย Google ไม่ได้ กรุณาเข้าสู่ระบบด้วยอีเมล'
      : 'Google sign-in is currently unavailable. Please sign in with email.';
  }
  if (error === GOOGLE_PLAY_SERVICES_UNAVAILABLE) {
    return language === 'th'
      ? 'กรุณาอัปเดต Google Play Services แล้วลองอีกครั้ง หรือเข้าสู่ระบบด้วยอีเมล'
      : 'Please update Google Play Services and try again, or sign in with email.';
  }
  return localizeAppleAuthError(error, language);
}
