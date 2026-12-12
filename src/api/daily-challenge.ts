import { File } from 'expo-file-system';

import { env } from '@/src/config/env';
import { supabase } from '@/src/lib/supabase';
import type { SpeakingEvaluation } from '@/src/types/speaking-coach';

export type DailyChallengeOption = { label: string; text: string };
export type DailyChallengeVocabItem = {
  id: string;
  position: number;
  type: 'vocab';
  word_en: string;
  context_sentence_en: string | null;
  context_sentence_th: string | null;
  options_th: DailyChallengeOption[];
  audio_lesson_external_id: string;
  audio_key: string;
};
export type DailyChallengeGrammarItem = {
  id: string;
  position: number;
  type: 'grammar';
  exercise_type: string;
  display_type: string;
  display_type_th?: string | null;
  prompt: string;
  prompt_th?: string | null;
  prompt_images?: { image_key: string; url: string; alt_text?: string }[];
  content: { audio_key?: string | null; text?: string; stem?: string; options?: DailyChallengeOption[]; blanks?: { id?: string; min_len?: number }[]; image_url?: string | null; [key: string]: unknown };
  content_th?: { text?: string; stem?: string; options?: DailyChallengeOption[] };
  example?: { text?: string; stem?: string; example_answer?: string; example_is_correct?: boolean; stem_runs?: { text?: string | null; bold?: boolean | null; underline?: boolean | null }[] } | null;
};
export type DailyChallengeSpeakingItem = {
  id: string; position: number; type: 'speaking'; practice_type: 'pronunciation' | 'open' | 'translation';
  prompt_en: string | null; prompt_th: string | null; tip_en: string | null; tip_th: string | null;
  examples: { en?: string; th?: string }[]; prompt_audio_url: string | null;
};
export type DailyChallengeItem = DailyChallengeVocabItem | DailyChallengeGrammarItem | DailyChallengeSpeakingItem;
export type DailyChallengeAnswer = { item_id: string; selected_option?: string | null; is_correct?: boolean; correct_option?: string; user_answer?: unknown; requires_rewrite?: boolean; feedback_en?: string; feedback_th?: string; review_answer?: string; evaluation?: Partial<SpeakingEvaluation> };
export type DailyChallengeSession = {
  session_id: string;
  challenge_date: string;
  timezone: string;
  deadline_at: string;
  level: number;
  status: 'in_progress' | 'completed' | 'expired';
  completed_count: number;
  total_count: number;
  current_item: DailyChallengeItem | null;
  last_answer: DailyChallengeAnswer | null;
  results?: { position: number; is_correct: boolean }[];
};

export type DailyChallengeStatus = {
  challenge_date: string;
  status: 'in_progress' | 'completed' | 'expired' | null;
  closed: boolean;
};

export async function fetchDailyChallengeStatus(): Promise<DailyChallengeStatus> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Sign in to view the Daily Challenge.');
  if (!env.apiBaseUrl) throw new Error('Daily Challenge API is not configured.');
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const response = await fetch(`${env.apiBaseUrl.replace(/\/+$/, '')}/api/daily-challenge/status?timezone=${encodeURIComponent(timezone)}`, {
    headers: { Authorization: `Bearer ${data.session.access_token}`, Accept: 'application/json' },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || 'Could not load the Daily Challenge.');
  return payload as DailyChallengeStatus;
}

async function request(path: string, body: object): Promise<DailyChallengeSession> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Sign in to play the Daily Challenge.');
  if (!env.apiBaseUrl) throw new Error('Daily Challenge API is not configured.');
  const response = await fetch(`${env.apiBaseUrl.replace(/\/+$/, '')}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${data.session.access_token}`, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || 'Could not load the Daily Challenge.');
  return payload as DailyChallengeSession;
}

export function startDailyChallenge() {
  return request('/api/daily-challenge/start', { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
}

export function answerDailyChallengeItem(itemId: string, selectedOption: string) {
  return request(`/api/daily-challenge/items/${encodeURIComponent(itemId)}/answer`, { selected_option: selectedOption });
}

export function answerDailyChallengeGrammarItem(itemId: string, userAnswer: unknown) {
  return request(`/api/daily-challenge/items/${encodeURIComponent(itemId)}/answer`, { user_answer: userAnswer });
}

export function replaceDailyChallengeSpeakingItem(itemId: string) {
  return request(`/api/daily-challenge/items/${encodeURIComponent(itemId)}/replace-speaking`, {});
}

export async function evaluateDailyChallengeSpeakingItem(itemId: string, uri: string, file: { name: string; mimeType: string }): Promise<DailyChallengeSession | { retry_recording: true; evaluation: { feedback_en?: string; feedback_th?: string } }> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Sign in to play the Daily Challenge.');
  if (!env.apiBaseUrl) throw new Error('Daily Challenge API is not configured.');
  const body = new FormData();
  body.append('audio', new File(uri), file.name);
  const response = await fetch(`${env.apiBaseUrl.replace(/\/+$/, '')}/api/daily-challenge/items/${encodeURIComponent(itemId)}/speaking-evaluate`, {
    method: 'POST', headers: { Authorization: `Bearer ${data.session.access_token}`, Accept: 'application/json' }, body,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || 'Could not check your recording.');
  return payload;
}

export async function fetchDailyChallengeAudioUrl(item: DailyChallengeVocabItem | DailyChallengeGrammarItem): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Sign in to play Prepare audio.');
  if (!env.apiBaseUrl) throw new Error('Daily Challenge API is not configured.');
  const response = await fetch(`${env.apiBaseUrl.replace(/\/+$/, '')}/api/daily-challenge/items/${encodeURIComponent(item.id)}/audio-url`, {
    headers: { Authorization: `Bearer ${data.session.access_token}`, Accept: 'application/json' },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.url) throw new Error(payload?.error || 'Audio is unavailable for this word.');
  return payload.url as string;
}
