// Match Exercise Bank: translations can contain an English copy followed by Thai.
// Render only the Thai lines beneath the original English question/option.
export const extractChallengeThaiTranslation = (value?: string | null) =>
  String(value ?? '')
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter((line) => line && /[\u0E00-\u0E7F]/.test(line))
    .join('\n');

const thaiLabels: Record<string, string> = {
  'choose the answer': 'เลือกคำตอบที่ถูกต้อง',
  'choose the correct answer': 'เลือกคำตอบที่ถูกต้อง',
  'what does it mean': 'คำนี้แปลว่าอะไร?',
  'correct or incorrect': 'ถูกต้องหรือไม่ถูกต้อง',
  'is this sentence correct or incorrect': 'ประโยคนี้ถูกต้องหรือไม่ถูกต้อง?',
  'choose the correct words to complete the sentence': 'เลือกคำที่ถูกต้องเพื่อเติมประโยคให้สมบูรณ์',
  'choose the correct word to complete the sentence': 'เลือกคำที่ถูกต้องเพื่อเติมประโยคให้สมบูรณ์',
  'listen and choose the age you hear': 'ฟังแล้วเลือกอายุที่ได้ยิน',
  'practice numbers': 'ฝึกตัวเลข',
};

export function dailyChallengeThaiLabel(thai: string | null | undefined, english: string) {
  const translated = extractChallengeThaiTranslation(thai);
  if (translated) return translated;
  const key = english.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
  return thaiLabels[key] || english;
}
