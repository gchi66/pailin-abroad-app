import type { VocabularyQuestion, VocabularyQuestionType, VocabularyWord } from '../api/vocabulary';

type Prompt = 'english' | 'thai' | 'audio' | 'image';
type Answer = Exclude<Prompt, 'audio'>;
type Format = { prompt: Prompt; answer: Answer };
export type Choice = { id: string; value: string; image_key: string; word_en: string };
export type Question = Format & {
  id: string; type: VocabularyQuestionType; target: VocabularyWord; choices: Choice[];
  correctChoiceId: string; promptText: string; promptImageKey: string; audioUrl?: string;
};

type PracticeSessionState = { index: number; score: number; picked: string | null };
type PracticeSessionAction =
  | { type: 'select'; index: number; choiceId: string; correctChoiceId: string }
  | { type: 'advance'; index: number }
  | { type: 'restart' };

export const initialPracticeSession: PracticeSessionState = { index: 0, score: 0, picked: null };

/** Ignore repeated taps and events from a question that has already advanced. */
export function practiceSessionReducer(state: PracticeSessionState, action: PracticeSessionAction): PracticeSessionState {
  if (action.type === 'restart') return initialPracticeSession;
  if (action.index !== state.index) return state;
  if (action.type === 'advance') return { ...state, index: state.index + 1, picked: null };
  if (state.picked !== null) return state;
  return { ...state, picked: action.choiceId, score: state.score + Number(action.choiceId === action.correctChoiceId) };
}

const formats: Record<VocabularyQuestionType, Format> = {
  eng_thai: { prompt: 'english', answer: 'thai' },
  thai_eng: { prompt: 'thai', answer: 'english' },
  audio_eng: { prompt: 'audio', answer: 'english' },
  audio_thai: { prompt: 'audio', answer: 'thai' },
  audio_img: { prompt: 'audio', answer: 'image' },
  eng_img: { prompt: 'english', answer: 'image' },
  img_eng: { prompt: 'image', answer: 'english' },
  audio_sentence_eng: { prompt: 'audio', answer: 'english' },
};

function shuffled<T>(items: readonly T[]) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function imageKey(value: string) {
  return /^\[img:([^\s\[\]]+)\]$/.exec(value)?.[1] ?? '';
}

function makeQuestion(source: VocabularyQuestion, target: VocabularyWord, pool: VocabularyWord[]): Question | null {
  if (!Object.hasOwn(formats, source.question_type)) return null;
  const format = formats[source.question_type];
  if (!Array.isArray(source.options) || source.options.length !== 4
      || source.options.some(o => !o || typeof o.label !== 'string' || typeof o.value !== 'string' || !o.value.trim())
      || source.options.map(o => o.label).sort().join('') !== 'ABCD'
      || new Set(source.options.map(o => o.value.trim().toLowerCase())).size !== 4
      || !source.options.some(o => o.label === source.answer)) return null;
  const audioUrl = format.prompt === 'audio' ? source.prompt_audio_url
    : format.prompt === 'english' ? source.prompt_audio_url
      ?? target.word_variants?.find(v => v.text.toLowerCase() === source.prompt.toLowerCase())?.audio_url
      ?? (source.prompt.toLowerCase() === target.word_en.toLowerCase() ? target.word_audio_url : undefined) : undefined;
  const promptImageKey = format.prompt === 'image' ? imageKey(source.prompt) : '';
  if (format.prompt === 'audio' && !audioUrl || format.prompt === 'image' && !promptImageKey) return null;
  const choices = source.options.map(option => {
    const key = format.answer === 'image' ? imageKey(option.value) : '';
    return { id: option.label, value: option.value, image_key: key,
      word_en: key ? pool.find(word => word.image_key === key)?.word_en ?? '' : option.value };
  });
  if (format.answer === 'image' && choices.some(choice => !choice.image_key)) return null;
  return { ...format, id: source.id, type: source.question_type, target,
    choices: shuffled(choices), correctChoiceId: source.answer,
    promptText: source.prompt, promptImageKey, audioUrl };
}

/** Select distinct target words and balance the authored formats across the set. */
export function buildPractice(targets: VocabularyWord[], bank: VocabularyQuestion[], pool: VocabularyWord[] = targets, limit = 10) {
  if (limit <= 0) return [];
  const questions: Question[] = [];
  const byEntry = new Map<string, VocabularyQuestion[]>();
  for (const source of bank) {
    const sources = byEntry.get(source.vocabulary_entry_id) ?? [];
    sources.push(source);
    byEntry.set(source.vocabulary_entry_id, sources);
  }
  const usage = new Map<VocabularyQuestionType, number>();
  const seen = new Set<string>();
  for (const target of shuffled(targets)) {
    if (seen.has(target.id)) continue;
    seen.add(target.id);
    const ordered = shuffled(byEntry.get(target.id) ?? []).sort((a, b) =>
      (usage.get(a.question_type) ?? 0) - (usage.get(b.question_type) ?? 0));
    for (const source of ordered) {
      const question = makeQuestion(source, target, pool);
      if (!question) continue;
      questions.push(question);
      usage.set(source.question_type, (usage.get(source.question_type) ?? 0) + 1);
      break;
    }
    if (questions.length === limit) break;
  }
  return questions;
}

/** Continue through unpracticed words; start a fresh cycle when the bank is exhausted. */
export function buildNextPracticeSet(targets: VocabularyWord[], bank: VocabularyQuestion[], pool: VocabularyWord[],
  completedIds: readonly string[], current: readonly Question[]) {
  const completed = new Set([...completedIds, ...current.map(q => q.target.id)]);
  const questions = buildPractice(targets.filter(word => !completed.has(word.id)), bank, pool);
  return questions.length ? { questions, completedIds: [...completed] }
    : { questions: buildPractice(targets, bank, pool), completedIds: [] as string[] };
}
