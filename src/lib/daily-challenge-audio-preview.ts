import type { DailyChallengeGrammarItem } from '@/src/api/daily-challenge';
import { fetchLessonAudioSnippetIndex, fetchSignedLessonAudioUrl, getLessonsIndex } from '@/src/api/lessons';

// Real Level 1.7 audio-only question: an empty stem with a structured blank.
export const DAILY_CHALLENGE_AUDIO_PREVIEW: DailyChallengeGrammarItem = {
  id: 'preview-audio-1.7', position: 1, type: 'grammar', exercise_type: 'fill_blank',
  display_type: 'PRACTICE NUMBERS', display_type_th: 'ฝึกตัวเลข',
  prompt: 'Listen and type the age you hear as a number, like 25.',
  prompt_th: 'ฟังแล้วพิมพ์อายุที่ได้ยินเป็นตัวเลข เช่น 25',
  content: { text: '', audio_key: '1.7_practice_03', blanks: [{ id: 'b1', min_len: 5 }] },
};
export const DAILY_CHALLENGE_AUDIO_PREVIEW_ANSWER = '38';

export async function fetchDailyChallengePreviewAudioUrl(): Promise<string> {
  const lessons = await getLessonsIndex();
  const lesson = lessons.find((entry) => entry.lesson_external_id === '1.7' || (entry.level === 1 && entry.lesson_order === 7));
  if (!lesson) throw new Error('Could not find Lesson 1.7 for the audio preview.');
  const index = await fetchLessonAudioSnippetIndex({ id: lesson.id, lesson_external_id: '1.7' });
  const snippet = index.byKey['1.7_practice_03'];
  if (snippet?.signed_url) return snippet.signed_url;
  if (!snippet?.storage_path) throw new Error('The Level 1.7 audio clip is unavailable. Please try again.');
  const url = await fetchSignedLessonAudioUrl(snippet.storage_path);
  if (!url) throw new Error('Could not load the Level 1.7 audio clip. Please try again.');
  return url;
}
