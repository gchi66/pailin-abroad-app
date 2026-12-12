import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/src/lib/supabase';

const GUEST_PLACEMENT_KEY = 'pailin-abroad.guest-placement-result';
// Starting levels include Level 6 from the manual level selector.
const PLACEMENT_LEVELS = new Set([1, 2, 5, 6, 9, 13]);

export async function savePlacementResult(level: number, userId: string | null): Promise<void> {
  if (!PLACEMENT_LEVELS.has(level)) {
    throw new Error(`Invalid placement level: ${level}`);
  }

  const completedAt = new Date().toISOString();
  if (!userId) {
    await AsyncStorage.setItem(GUEST_PLACEMENT_KEY, JSON.stringify({ level, completedAt }));
    return;
  }

  const { data, error } = await supabase
    .from('users')
    .update({ placement_level: level, placement_completed_at: completedAt, current_level: level })
    .eq('id', userId)
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not save the placement result.');
  }
}

export async function transferGuestPlacementResult(userId: string): Promise<void> {
  const stored = await AsyncStorage.getItem(GUEST_PLACEMENT_KEY);
  if (!stored) return;

  const result: unknown = JSON.parse(stored);
  if (
    !result ||
    typeof result !== 'object' ||
    !('level' in result) ||
    typeof result.level !== 'number' ||
    !PLACEMENT_LEVELS.has(result.level) ||
    !('completedAt' in result) ||
    typeof result.completedAt !== 'string' ||
    !Number.isFinite(Date.parse(result.completedAt))
  ) {
    throw new Error('Saved guest placement result is invalid.');
  }

  const { data: existing, error: readError } = await supabase
    .from('users')
    .select('placement_completed_at')
    .eq('id', userId)
    .single();
  if (readError || !existing) {
    throw new Error(readError?.message ?? 'Could not load the account placement state.');
  }

  // An established account keeps its existing placement and current level.
  if (!existing.placement_completed_at) {
    const { data, error } = await supabase
      .from('users')
      .update({
        placement_level: result.level,
        placement_completed_at: result.completedAt,
        current_level: result.level,
      })
      .eq('id', userId)
      .is('placement_completed_at', null)
      .select('id');
    if (error) throw new Error(error.message);
    if (!data?.length) {
      // Another request may have set placement after the read above.
      const { data: latest, error: latestError } = await supabase
        .from('users')
        .select('placement_completed_at')
        .eq('id', userId)
        .single();
      if (latestError || !latest?.placement_completed_at) {
        throw new Error(latestError?.message ?? 'Could not transfer the guest placement result.');
      }
    }
  }

  await AsyncStorage.removeItem(GUEST_PLACEMENT_KEY);
}

export type PlacementQuestion = {
  id: string;
  prompt: string;
  promptTh?: string;
  choices: string[];
  choicesTh?: string[];
  correctChoice: number;
};

export type PlacementScoringRule = {
  minCorrect: number;
  maxCorrect: number;
  level?: number;
  nextConversation?: number;
};

export type PlacementConversation = {
  id: string;
  conversation_order: number;
  audio_path: string;
  questions: PlacementQuestion[];
  scoring_rules: PlacementScoringRule[];
};

export async function getPlacementConversations(): Promise<PlacementConversation[]> {
  const { data, error } = await supabase
    .from('placement_conversations')
    .select('id, conversation_order, audio_path, questions, scoring_rules')
    .order('conversation_order');

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as PlacementConversation[];
}

export function getPlacementAudioUrl(audioPath: string): string {
  return supabase.storage.from('placement-test-audio').getPublicUrl(audioPath).data.publicUrl;
}
