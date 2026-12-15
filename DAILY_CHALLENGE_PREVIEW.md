# Daily Challenge preview testing

Sign in as an admin, open **Profile → Daily Challenge Preview**, select a first-time or returning learner, then tap **Begin**. Expand **Preview · Test controls** above the questions.

- **Restart** runs five sample questions: vocabulary, one multiple-choice and one correct/incorrect grammar question, vocabulary, and speaking. Answers are graded locally.
- **Vocabulary**, **MC grammar**, **Correct/incorrect**, **Incorrect + rewrite**, **Listening**, **Conversation**, **Pronunciation**, and **Translation** jump to that question format and clear the previous run. Earlier questions remain unanswered. Use Restart to test a full five-question score.
- Vocabulary and listening use actual lesson audio. Speaking loads a real Speaking Coach question for the selected format, including its prompt audio when available. In simulated mode, pronunciation uses the clip for “nervous.”
- Speaking follows the normal Speaking Coach flow: record, stop, review/listen back or record again, **Submit answer**, evaluation loader, feedback, and **Try again** or **Continue**. It uses the same evaluator and instructional attempt policy. A retry result allows the second attempt; unclear audio can be retried up to the normal limit.
- **Real** evaluation is the default and uses normal speaking usage limits. Other evaluation options are explicit simulated overrides (**pass**, **retry**, **incorrect**, **unclear**, **error**) for testing feedback and recovery. Real preview evaluation uploads the recording for assessment but does not create lesson or challenge progress. It does not automatically mark a stopped recording correct.
- Test **Skip** to replace the speaking question with vocabulary.
- **Results** opens the live completion component in preview mode. Select scores 0–5 and completed streaks of 1, 7, or 30 days. The result-design links also open the separate first-time and returning design previews.
- Collapse the controls to inspect the question layout. Question switching is disabled during recording and audio transitions; stop recording first.

Preview answers and streak scenarios do not create challenge sessions, save lesson/challenge progress, or record streak check-ins. Real speaking evaluation uploads the recording and consumes normal speaking usage. Simulated overrides do not upload recordings. Real audio needs a working connection to the lesson catalog and storage. Following a lesson link leaves the preview and opens the actual lesson flow.

This tests the UI and device audio. Daily Challenge question selection, progress persistence, and server deadlines still require a live challenge test. The backend must include the admin preview speaking endpoints; missing endpoints produce an error rather than a simulated pass.

## Physical iPhone checks

1. Play vocabulary audio, answer, and continue through the grammar questions to speaking. Record immediately after the preceding answer sound.
2. Jump to Pronunciation. Play the prompt, then record, stop, and play back your recording.
3. Repeat recording after selecting the simulated error outcome, then change to pass and retry.
4. Deny microphone permission and verify a clear message. Enable permission and retry.
5. Switch between questions, restart, and inspect every result score. Confirm the real My Pathway challenge and streak have not changed.

Automated checks:

```sh
node --test scripts/daily-challenge-preview.test.cjs scripts/daily-challenge-recording.test.cjs scripts/streak-week.test.cjs scripts/pending-daily-challenge-return.test.cjs scripts/placement-starting-level.test.cjs
npx tsc --noEmit
```
