import type { DailyChallengeAnswer, DailyChallengeGrammarItem, DailyChallengeItem, DailyChallengeSession, DailyChallengeSpeakingItem, DailyChallengeVocabItem } from '@/src/api/daily-challenge';
import type { DailyStreakResponse } from '@/src/api/user';
import { localDateKey } from '@/src/lib/streak-week';
import { DAILY_CHALLENGE_AUDIO_PREVIEW, DAILY_CHALLENGE_AUDIO_PREVIEW_ANSWER } from '@/src/lib/daily-challenge-audio-preview';

export const PREVIEW_WORDS = [
  { word: 'nervous', options: ['ตื่นเต้น', 'ประหม่า', 'เหนื่อย'], correct: 'B', lesson: '1.6', audio: '1.6_prepare_4' },
  { word: 'excited', options: ['ตื่นเต้น', 'ประหม่า', 'เงียบ'], correct: 'A', lesson: '1.6', audio: '1.6_prepare_3' },
  { word: 'tired', options: ['เร็ว', 'เหนื่อย', 'หนัก'], correct: 'B', lesson: '1.16', audio: '1.16_prepare_2' },
  { word: 'travel', options: ['ทำอาหาร', 'เดินทาง', 'รอ'], correct: 'B', lesson: '4.3', audio: '4.3_prepare_4' },
  { word: 'remember', options: ['ลืม', 'ถาม', 'จำได้'], correct: 'C', lesson: '10.9', audio: '10.9_prepare_1' },
];

export function previewItem(position: number): DailyChallengeItem {
  if (!Number.isInteger(position) || position < 1 || position > 5) throw new Error('Invalid preview question');
  if (position === 5) return {
    id: 'preview-5', position, type: 'speaking', practice_type: 'open',
    prompt_en: 'What do you like to do on weekends?', prompt_th: 'คุณชอบทำอะไรในวันหยุดสุดสัปดาห์',
    tip_en: 'Answer in a complete sentence.', tip_th: null,
    examples: [{ en: 'I like to read books on weekends.', th: 'ฉันชอบอ่านหนังสือในวันหยุดสุดสัปดาห์' }],
    prompt_audio_url: null,
  };
  if (position === 2) return {
    id: 'preview-2', position, type: 'grammar', exercise_type: 'multiple_choice',
    display_type: 'CHOOSE THE ANSWER', display_type_th: 'เลือกคำตอบที่ถูกต้อง',
    show_prompt: true,
    prompt: 'Choose the correct words to complete the sentence.', prompt_th: 'เลือกคำที่ถูกต้องเพื่อเติมประโยคให้สมบูรณ์',
    content: { text: '_____ keys.', options: [
      { label: 'A', text: 'This is' }, { label: 'B', text: 'These are' }, { label: 'C', text: 'These is' },
    ] },
  };
  if (position === 3) return previewJudgment();
  return previewVocabulary(position);
}

export function previewSession(audioOnly = false): DailyChallengeSession {
  return {
    session_id: 'admin-preview', challenge_date: '', timezone: '', deadline_at: '',
    level: 1, status: 'in_progress', completed_count: 0, total_count: 5,
    current_item: audioOnly ? DAILY_CHALLENGE_AUDIO_PREVIEW : previewItem(1), last_answer: null, results: [],
  };
}

export function previewVocabulary(position: number): DailyChallengeVocabItem {
  const word = PREVIEW_WORDS[position - 1];
  if (!word) throw new Error('Invalid preview question');
  return { id: `preview-vocab-${position}`, position, type: 'vocab', word_en: word.word,
    context_sentence_en: null, context_sentence_th: null,
    options_th: word.options.map((text, index) => ({ label: 'ABC'[index], text })),
    audio_lesson_external_id: word.lesson, audio_key: word.audio };
}

export function previewSpeaking(type: DailyChallengeSpeakingItem['practice_type']): DailyChallengeSpeakingItem {
  const item = previewItem(5) as DailyChallengeSpeakingItem;
  if (type === 'open') return item;
  return { ...item, id: `preview-speaking-${type}`, practice_type: type,
    prompt_en: 'nervous', prompt_th: 'ประหม่า', tip_en: null,
    examples: [{ en: 'nervous', th: 'ประหม่า' }] };
}

export function previewJudgment(correct = true): DailyChallengeGrammarItem {
  return { id: correct ? 'preview-judgment-correct' : 'preview-judgment-incorrect', position: correct ? 3 : 4,
    type: 'grammar', exercise_type: 'sentence_transform', display_type: 'CORRECT OR INCORRECT',
    prompt: 'Is this sentence correct or incorrect?', prompt_th: 'ประโยคนี้ถูกต้องหรือไม่ถูกต้อง',
    content: { text: correct ? 'She is at home.' : 'They is late.' },
    example: correct ? { text: 'He is ready.', example_is_correct: true }
      : { text: 'She are happy.', example_is_correct: false, example_answer: 'She is happy.' } };
}

export function previewGrammarAnswer(item: DailyChallengeItem, answer: unknown): DailyChallengeAnswer {
  if (item.type !== 'grammar') throw new Error('Expected a grammar question');
  if (item.exercise_type === 'sentence_transform') {
    const expected = item.id === 'preview-judgment-correct';
    const response = answer && typeof answer === 'object' ? answer as { marked_as_correct?: boolean; rewrite?: string } : {};
    const matches = response.marked_as_correct === expected;
    if (matches && !expected && !response.rewrite?.trim()) return { item_id: item.id, user_answer: answer, requires_rewrite: true };
    const rewrite = response.rewrite?.trim().toLowerCase().replace(/[.!?]$/, '');
    return { item_id: item.id, user_answer: answer, is_correct: matches && (expected || rewrite === 'they are late'),
      review_answer: expected ? 'The sentence is correct.' : 'They are late.' };
  }
  const audioOnly = item.id === DAILY_CHALLENGE_AUDIO_PREVIEW.id;
  const correct = audioOnly ? 'B' : item.position === 2 ? 'B' : 'C';
  return { item_id: item.id, user_answer: answer,
    correct_option: correct,
    is_correct: typeof answer === 'string' && answer.trim() === correct,
    review_answer: audioOnly ? DAILY_CHALLENGE_AUDIO_PREVIEW_ANSWER : item.content.options?.find(option => option.label === correct)?.text };
}

export function previewAnswerSession(session: DailyChallengeSession, item: DailyChallengeItem, answer: DailyChallengeAnswer): DailyChallengeSession {
  const results = [...(session.results ?? []).filter(result => result.position !== item.position),
    { position: item.position, is_correct: Boolean(answer.is_correct) }];
  const next = item.position + 1;
  return { ...session, completed_count: results.length, results, last_answer: answer,
    status: next > 5 ? 'completed' : 'in_progress', current_item: next > 5 ? null : previewItem(next) };
}

export function previewCompletedStreak(count: number, today = new Date()): DailyStreakResponse {
  const safeCount = Math.max(1, Math.min(365, Math.floor(count) || 1));
  const dates = Array.from({ length: Math.min(safeCount, 7) }, (_, index) => {
    const day = new Date(today);
    day.setDate(day.getDate() - index);
    return localDateKey(day);
  });
  return { daily_streak: safeCount, streak_if_completed_today: safeCount, checked_in_today: true,
    opened_on: localDateKey(today), last_checkin_date: localDateKey(today), week_completed_dates: dates };
}

export function previewOpeningStreak(count: number, today = new Date()): DailyStreakResponse {
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const previous = previewCompletedStreak(count, yesterday);
  return { ...previous, daily_streak: 0, checked_in_today: false, opened_on: localDateKey(today),
    streak_if_completed_today: count > 0 ? previous.daily_streak + 1 : 1,
    last_checkin_date: count > 0 ? previous.last_checkin_date : null,
    week_completed_dates: count > 0 ? previous.week_completed_dates : [] };
}
