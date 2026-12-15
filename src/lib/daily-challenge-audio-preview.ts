import type { DailyChallengeGrammarItem, DailyChallengeVocabItem } from '@/src/api/daily-challenge';
import { fetchLessonAudioSnippetIndex, fetchSignedLessonAudioUrl, getLessonsIndex } from '@/src/api/lessons';

// Real Level 1.7 audio clip with multiple-choice answers for challenge testing.
export const DAILY_CHALLENGE_AUDIO_PREVIEW: DailyChallengeGrammarItem = {
  id: 'preview-audio-1.7', position: 1, type: 'grammar', exercise_type: 'multiple_choice',
  display_type: 'PRACTICE NUMBERS', display_type_th: 'ฝึกตัวเลข',
  prompt: 'Listen and choose the age you hear.',
  prompt_th: 'ฟังแล้วเลือกอายุที่ได้ยิน',
  content: { text: '', audio_key: '1.7_practice_03', options: [
    { label: 'A', text: '28' }, { label: 'B', text: '38' }, { label: 'C', text: '48' },
  ] },
};
export const DAILY_CHALLENGE_AUDIO_PREVIEW_ANSWER = '38';

export async function fetchDailyChallengePreviewAudioUrl(item: DailyChallengeVocabItem | DailyChallengeGrammarItem = DAILY_CHALLENGE_AUDIO_PREVIEW): Promise<string> {
  const audioKey = item.type === 'vocab' ? item.audio_key : item.content.audio_key;
  const externalId = item.type === 'vocab' ? item.audio_lesson_external_id : audioKey?.split('_', 1)[0];
  if (!audioKey || !externalId) throw new Error('This preview question has no audio clip.');
  const lessons = await getLessonsIndex();
  const lesson = lessons.find((entry) => entry.lesson_external_id === externalId || `${entry.level}.${entry.lesson_order}` === externalId);
  if (!lesson) throw new Error(`Could not find Lesson ${externalId} for the audio preview.`);
  const index = await fetchLessonAudioSnippetIndex({ id: lesson.id, lesson_external_id: externalId });
  const snippet = index.byKey[audioKey];
  if (snippet?.signed_url) return snippet.signed_url;
  if (!snippet?.storage_path) throw new Error(`Audio clip ${audioKey} is unavailable. Please try again.`);
  const url = await fetchSignedLessonAudioUrl(snippet.storage_path);
  if (!url) throw new Error('Could not load the preview audio clip. Please try again.');
  return url;
}
