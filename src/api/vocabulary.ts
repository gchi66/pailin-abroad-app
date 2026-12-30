import { env } from '@/src/config/env';

export type VocabularyTopic = {
  id: string; source_key: string; title_en: string; title_th: string; word_count: number;
};
export type VocabularyWord = {
  id: string; word_en: string; meaning_th: string; part_of_speech: string;
  example_en: string; example_th: string; word_audio_url: string;
  example_audio_url: string; image_key: string | null; image_url: string | null;
  word_variants?: { text: string; audio_key: string; audio_url: string }[];
  images?: { image_key: string; image_url: string }[];
  examples?: { en: string; th: string; audio_key: string; audio_url: string }[];
};
export type VocabularyQuestionType = 'audio_eng' | 'audio_thai' | 'audio_img' | 'eng_thai'
  | 'thai_eng' | 'img_eng' | 'eng_img' | 'audio_sentence_eng';
export type VocabularyQuestion = {
  id: string; vocabulary_entry_id: string; question_type: VocabularyQuestionType;
  prompt: string; options: { label: string; value: string }[]; answer: string;
  prompt_audio_url?: string;
};
export type Collection = { topic: VocabularyTopic; entries: VocabularyWord[]; questions?: VocabularyQuestion[] };

async function catalog<T>(path: string): Promise<T> {
  const base = env.apiBaseUrl.trim().replace(/\/+$/, '');
  const response = await fetch(`${base}/api/vocabulary/topics${path}`, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Vocabulary request failed (${response.status})`);
  const data = await response.json();
  const resolveAudio = (url: string) => url.startsWith('/') ? base + url : url;
  for (const word of data.entries ?? []) {
    word.word_audio_url = resolveAudio(word.word_audio_url);
    word.example_audio_url = resolveAudio(word.example_audio_url);
    for (const variant of word.word_variants ?? []) variant.audio_url = resolveAudio(variant.audio_url);
    for (const example of word.examples ?? []) example.audio_url = resolveAudio(example.audio_url);
  }
  for (const question of data.questions ?? []) {
    if (question.prompt_audio_url) question.prompt_audio_url = resolveAudio(question.prompt_audio_url);
  }
  return data;
}
export const getVocabularyTopics = () => catalog<{ topics: VocabularyTopic[] }>('');
export async function getVocabularyCollection(key: string, practice = false): Promise<Collection> {
  const path = '/' + encodeURIComponent(key);
  const [collection, bank] = await Promise.all([
    catalog<Collection>(path),
    practice ? catalog<{ questions: VocabularyQuestion[] }>(path + '/questions') : undefined,
  ]);
  return bank ? { ...collection, questions: bank.questions } : collection;
}
