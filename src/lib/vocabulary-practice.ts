import type { VocabularyWord } from '../api/vocabulary';

type Prompt = 'english' | 'thai' | 'audio' | 'image';
type Answer = Exclude<Prompt, 'audio'>;
type Format = { prompt: Prompt; answer: Answer };
export type Question = Format & { target: VocabularyWord; choices: VocabularyWord[] };

const formats: Format[] = [
  { prompt: 'english', answer: 'thai' }, { prompt: 'thai', answer: 'english' },
  { prompt: 'audio', answer: 'english' }, { prompt: 'audio', answer: 'thai' },
  { prompt: 'audio', answer: 'image' }, { prompt: 'english', answer: 'image' },
  { prompt: 'image', answer: 'english' },
];

function shuffled<T>(items: readonly T[]) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function answerValue(word: VocabularyWord, answer: Answer) {
  if (answer === 'image') return word.image_key;
  return answer === 'english' ? word.word_en : word.meaning_th;
}

function values(word: VocabularyWord, type: Answer) {
  const value = answerValue(word, type).trim().toLowerCase();
  return type === 'thai' ? value.split(/[,;]/).map(part => part.trim()).filter(Boolean) : [value];
}

function makeQuestion(target: VocabularyWord, pool: VocabularyWord[], format: Format): Question | null {
  const { prompt, answer } = format;
  if ((prompt === 'audio' && !target.word_audio_url) ||
      ((prompt === 'image' || answer === 'image') && !target.image_url)) return null;
  const seen = new Set(values(target, answer));
  const promptType = prompt === 'audio' ? 'english' : prompt;
  const promptValues = new Set(values(target, promptType));
  const choices = [target];
  const required = answer === 'image' ? 4 : 3;
  for (const word of pool) {
    const labels = values(word, answer);
    if (!labels.length || !labels[0] || labels.some(v => seen.has(v))) continue;
    if (values(word, promptType).some(v => promptValues.has(v))) continue;
    if (answer === 'image' && !word.image_url) continue;
    choices.push(word);
    labels.forEach(value => seen.add(value));
    if (choices.length === required) return { ...format, target, choices: shuffled(choices) };
  }
  return null;
}

export function buildPractice(targets: VocabularyWord[], pool: VocabularyWord[], limit = 10) {
  const questions: Question[] = [];
  const usage = new Map<Format, number>();
  for (const target of shuffled(targets)) {
    const ordered = shuffled(formats).sort((a, b) => (usage.get(a) ?? 0) - (usage.get(b) ?? 0));
    const distractors = shuffled(pool);
    for (const format of ordered) {
      const question = makeQuestion(target, distractors, format);
      if (!question) continue;
      questions.push(question);
      usage.set(format, (usage.get(format) ?? 0) + 1);
      break;
    }
    if (questions.length === limit) break;
  }
  return questions;
}
