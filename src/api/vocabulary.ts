import { env } from '@/src/config/env';

export type VocabularyTopic = {
  id: string; source_key: string; title_en: string; title_th: string; word_count: number;
};
export type VocabularyWord = {
  id: string; word_en: string; meaning_th: string; part_of_speech: string;
  example_en: string; example_th: string; word_audio_url: string;
  example_audio_url: string; image_key: string; image_url: string;
};
export type Collection = { topic: VocabularyTopic; entries: VocabularyWord[] };

async function catalog<T>(path: string): Promise<T> {
  const base = env.apiBaseUrl.trim().replace(/\/+$/, '');
  const response = await fetch(`${base}/api/vocabulary/topics${path}`, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Vocabulary request failed (${response.status})`);
  return response.json();
}
export const getVocabularyTopics = () => catalog<{ topics: VocabularyTopic[] }>('');
export const getVocabularyCollection = (key: string) => catalog<Collection>('/' + encodeURIComponent(key));
