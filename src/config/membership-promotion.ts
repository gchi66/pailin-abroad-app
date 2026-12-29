export type MembershipPromotionLanguage = 'en' | 'th';

// New Year campaign stays active until manually disabled.
// Prices always come from the store.
export const MEMBERSHIP_PROMOTION = {
  campaignId: 'pailin-new-year-2027',
  enabled: true,
  endsAt: null as string | null,
  discounts: {
    lifetime: 30,
    monthly: 50,
    '3-month': 50,
  },
  popup: {
    firstSessionActiveUseMs: 75_000,
    returningSessionDelayMs: 4_000,
    dismissalCooldownMs: 72 * 60 * 60 * 1_000,
    backgroundSessionGapMs: 30 * 60 * 1_000,
    maxImpressions: 2,
  },
} as const;

export const isMembershipPromotionActive = (now = Date.now()) =>
  MEMBERSHIP_PROMOTION.enabled
  && (MEMBERSHIP_PROMOTION.endsAt === null || now < Date.parse(MEMBERSHIP_PROMOTION.endsAt));

const PROMOTION_COPY = {
  en: {
    eyebrow: 'New Year, New English!',
    headlinePrefix: 'Save up to ',
    headlineHighlight: '50% off!',
    detail: 'Limited-time offer',
    compactBody: 'Save up to 50% off! Limited-time offer',
  },
  th: {
    eyebrow: 'ปีใหม่ ภาษาอังกฤษใหม่!',
    headlinePrefix: 'ประหยัดสูงสุด ',
    headlineHighlight: '50%!',
    detail: 'ข้อเสนอเวลาจำกัด',
    compactBody: 'ประหยัดสูงสุด 50%! ข้อเสนอเวลาจำกัด',
  },
} as const;

export const getMembershipPromotionCopy = (language: MembershipPromotionLanguage) =>
  PROMOTION_COPY[language];
