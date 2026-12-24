/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const context = { exports: {} };
const source = readFileSync(join(__dirname, '../src/lib/speaking-practice.ts'), 'utf8');
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
const { speakingPracticeQuestions, speakingQuestionIndex, speakingPracticeScore } = context.exports;
const questions = speakingPracticeQuestions({ practice_sets: [
  { practice_type: 'pronunciation', questions: [{ id: 10 }, { id: 11 }] },
  { practice_type: 'open', questions: [{ id: 50 }] },
  { practice_type: 'translation', questions: [{ id: 20 }] },
] });

test('continuing or resuming at a new exercise type uses the combined question order', () => {
  assert.equal(speakingQuestionIndex(questions, { current_question_id: 50 }), 2);
  assert.equal(speakingQuestionIndex(questions, { current_question_id: 20 }), 3);
  assert.equal(speakingQuestionIndex(questions, { current_question_id: null }), null);
  assert.throws(() => speakingQuestionIndex(questions, { current_question_id: 404 }));
});

test('final score counts each passed question once and includes skipped questions in the total', () => {
  const session = { correct_question_ids: [10], skipped_question_ids: [11, 50, 20] };
  const result = speakingPracticeScore(questions, session, [10, 10]);
  assert.equal(result.correct, 1);
  assert.equal(result.total, 4);
  assert.equal(result.lowScore, true);
  assert.equal(speakingPracticeScore(questions, { correct_question_ids: [] }, []).lowScore, true);
  assert.equal(speakingPracticeScore(questions, { correct_question_ids: [10] }, [50]).lowScore, false);
});
