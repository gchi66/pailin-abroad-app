import type { SpeakingCoachLesson, SpeakingCoachSession } from '@/src/types/speaking-coach';

export function speakingPracticeQuestions(lesson: SpeakingCoachLesson) {
  return lesson.practice_sets.flatMap(practiceSet =>
    practiceSet.questions.map(question => ({ practiceSet, question }))
  );
}

type PracticeQuestions = ReturnType<typeof speakingPracticeQuestions>;

export function speakingQuestionIndex(questions: PracticeQuestions, session: SpeakingCoachSession) {
  if (session.current_question_id === null) return null;
  const index = questions.findIndex(({ question }) => question.id === session.current_question_id);
  if (index < 0) throw new Error('The next speaking question could not be found.');
  return index;
}

export function speakingPracticeScore(questions: PracticeQuestions, session: SpeakingCoachSession, localPasses: number[]) {
  const passed = new Set([...(session.correct_question_ids ?? []), ...localPasses]);
  const correct = questions.filter(({ question }) => passed.has(question.id)).length;
  const total = questions.length;
  return { correct, total, lowScore: total > 0 && correct * 4 <= total };
}
