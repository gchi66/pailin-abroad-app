export type OnboardingStep = 'password' | 'name' | 'avatar' | 'plan' | 'landing';

export function getOnboardingSteps(skipPassword: boolean, skipPlan: boolean): OnboardingStep[] {
  return [
    ...(!skipPassword ? ['password' as const] : []),
    'name', 'avatar',
    ...(!skipPlan ? ['plan' as const] : []),
    'landing',
  ];
}

export function getOnboardingPasswordRules(password: string, confirmation: string) {
  const length = password.length >= 8;
  const numberAndSymbol = /\d/.test(password) && /[!@#$%^&*(),.?":{}|<>_;'\-+=/\\[\]~`]/.test(password);
  const letterCases = /[A-Z]/.test(password) && /[a-z]/.test(password);
  const matches = password.length > 0 && password === confirmation;
  return { length, numberAndSymbol, letterCases, matches, valid: length && numberAndSymbol && letterCases && matches };
}
