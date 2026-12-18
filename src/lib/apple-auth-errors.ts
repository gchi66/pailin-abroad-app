import type { UiLanguage } from '../types/home';

export const APPLE_SIGN_IN_FAILED = 'apple_sign_in_failed';
export const APPLE_SIGN_IN_UNAVAILABLE = 'apple_sign_in_unavailable';

export function isAppleSignInCancelled(error: unknown): boolean {
  return typeof error === 'object' && error !== null &&
    'code' in error && error.code === 'ERR_REQUEST_CANCELED';
}

export function localizeAppleAuthError(error: string, language: UiLanguage): string {
  if (error === APPLE_SIGN_IN_FAILED) {
    return language === 'th'
      ? 'ยังเข้าสู่ระบบด้วย Apple ไม่สำเร็จ ลองอีกครั้งได้เลย'
      : 'Apple sign-in didn’t finish. Please try again.';
  }
  if (error === APPLE_SIGN_IN_UNAVAILABLE) {
    return language === 'th'
      ? 'อุปกรณ์นี้ไม่รองรับการเข้าสู่ระบบด้วย Apple กรุณาใช้ Google หรืออีเมล'
      : 'Apple sign-in isn’t available on this device. Please use Google or email.';
  }
  return error;
}
