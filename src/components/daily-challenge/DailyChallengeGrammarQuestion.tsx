import React, { useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import pailin from '@/assets/images/daily-challenge/challenge-question-pailin-2.webp';
import { LessonSnippetAudioButton } from '@/src/components/lesson/LessonSnippetAudioButton';
import { type DailyChallengeGrammarItem } from '@/src/api/daily-challenge';
import { extractChallengeThaiTranslation } from '@/src/lib/daily-challenge-localization';
import { env } from '@/src/config/env';
import { PracticeJudgmentButtons, PracticeSectionLabel, PracticeSurface, SentenceTransformExampleDisclosure, practiceColors, practicePresentation } from '@/src/components/practice/PracticeExerciseUI';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { ScriptAwareTextInput } from '@/src/components/ui/ScriptAwareTextInput';
import { theme } from '@/src/theme/theme';

export type GrammarAnswer = string | { marked_as_correct: boolean; rewrite: string };

const PROMPT_IMAGE_RE = /\[img:([^\]]+)\](?:[ \t]*ALT-TEXT:[ \t]*([^\r\n]*))?/gi;
const LESSON_IMAGE_PATH = '/storage/v1/object/public/lesson-images/';

const lessonImageUrl = (value: string) => {
  const raw = value.trim();
  const markerIndex = raw.toLowerCase().indexOf(LESSON_IMAGE_PATH);
  if (markerIndex < 0 && /^https?:\/\//i.test(raw)) return raw;
  const path = (markerIndex >= 0 ? raw.slice(markerIndex + LESSON_IMAGE_PATH.length) : raw.replace(/^lesson-images\//i, ''))
    .split(/[?#]/)[0].replace(/^\/+/, '');
  const filename = /\.[a-z0-9]+$/i.test(path) ? path : `${path}.webp`;
  return env.supabaseUrl ? `${env.supabaseUrl.replace(/\/+$/, '')}${LESSON_IMAGE_PATH}${filename}` : raw;
};

export function DailyChallengeGrammarQuestion({
  item, answer, onChange, disabled, language, needsRewrite, correct, correctOption, audioPlaying, audioLoading = false, onAudio,
}: {
  item: DailyChallengeGrammarItem;
  answer: GrammarAnswer;
  onChange: (answer: GrammarAnswer) => void;
  disabled: boolean;
  language: 'en' | 'th';
  needsRewrite: boolean;
  correct?: boolean;
  correctOption?: string | null;
  audioPlaying: boolean;
  audioLoading?: boolean;
  onAudio: () => void;
}) {
  const type = item.exercise_type;
  const stem = item.content.stem || item.content.text || '';
  const thaiStem = extractChallengeThaiTranslation(item.content_th?.stem || item.content_th?.text);
  const isJudgment = type === 'sentence_transform' && /correct.*incorrect|incorrect.*correct/i.test(item.display_type);
  const selected = typeof answer === 'string' ? answer : '';
  const blankParts = stem.split(/(_{2,})/);
  const [rewriteIsWrapped, setRewriteIsWrapped] = useState(false);
  const [exampleExpanded, setExampleExpanded] = useState(false);
  const [openInputHeight, setOpenInputHeight] = useState(24);
  const oneLineContentHeightRef = useRef<number | null>(null);
  const inputValueRef = useRef(typeof answer === 'object' ? answer.rewrite : '');
  const markerImages = [...(item.prompt || '').matchAll(PROMPT_IMAGE_RE), ...(item.prompt_th || '').matchAll(PROMPT_IMAGE_RE)];
  const promptImages = new Map((item.prompt_images || []).map((image) => [image.image_key, image]));
  for (const match of markerImages) {
    const key = match[1].trim();
    if (!key || promptImages.has(key)) continue;
    promptImages.set(key, { image_key: key, url: lessonImageUrl(key), alt_text: match[2]?.trim() || '' });
  }
  const th = language === 'th';
  const englishPrompt = item.prompt?.replace(PROMPT_IMAGE_RE, '').trim();
  const thaiPrompt = th ? item.prompt_th?.replace(PROMPT_IMAGE_RE, '').trim() : '';
  const prompt = item.show_prompt && (thaiPrompt || englishPrompt);
  const sectionLabel = type === 'multiple_choice' ? (th ? 'เลือกคำตอบ' : 'CHOOSE THE ANSWER')
    : isJudgment ? (needsRewrite ? (th ? 'แก้ไขประโยค' : 'FIX IT!') : (th ? 'ประโยคนี้ถูกต้องไหม' : 'IS THIS CORRECT?'))
    : type === 'fill_blank' ? (th ? 'เติมคำในช่องว่าง' : 'FILL IN THE BLANK')
    : type === 'sentence_transform' ? (th ? 'เขียนประโยคใหม่' : 'REWRITE THIS')
    : (th ? 'ตอบคำถาม' : 'RESPOND TO THE PROMPT');
  const sectionIcon = type === 'multiple_choice' ? '◎' : isJudgment ? '⌘' : type === 'fill_blank' ? '🧩' : '✎';
  const questionImageUrl = item.content.image_url ? lessonImageUrl(item.content.image_url) : null;
  const audioOnly = type === 'fill_blank' && Boolean(item.content.audio_key) && !stem.trim() && !questionImageUrl;
  const minBlankLength = Math.max(1, item.content.blanks?.[0]?.min_len ?? 5);
  // Use the lesson renderer's blank-width estimate and focused input dimensions.
  const audioBlankWidth = Math.round(Math.max(14.5 * 4.2, Math.min(220, (minBlankLength + 1) * 14.5 * 0.56 + 24)));
  const audioRow = item.content.audio_key ? <LessonSnippetAudioButton size={44} hitSlop={8}
    accessibilityLabel={language === 'th' ? audioPlaying ? 'หยุดเสียงแบบฝึกหัด' : 'เล่นเสียงแบบฝึกหัด' : audioPlaying ? 'Pause practice audio' : 'Play practice audio'}
    isLoading={audioLoading} disabled={audioLoading} isPlaying={audioPlaying} onPress={onAudio} /> : null;


  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {[...promptImages.values()].map((image) => (
        <View key={image.image_key} style={styles.promptImageWrap}>
          <Image source={{ uri: lessonImageUrl(image.url) }} style={styles.promptImage} resizeMode="contain"
            accessibilityLabel={image.alt_text || (language === 'th' ? 'ภาพประกอบคำถาม' : 'Question image')} />
        </View>
      ))}
      <View style={styles.questionTop}>
        <View style={styles.sectionLabel}><PracticeSectionLabel icon={sectionIcon} label={sectionLabel} language={language} /></View>
        <Image source={pailin} style={styles.pailin} resizeMode="contain" />
      </View>
      {prompt ? (
        <AppText language={thaiPrompt ? 'th' : 'en'} variant="body" style={styles.instruction}>{prompt}</AppText>
      ) : null}
      {audioOnly ? (
        <PracticeSurface style={[styles.questionSurface, styles.lessonFillBlankSurface]}>
          <View style={styles.lessonFillBlankContent}>
            {audioRow}
            <View style={[styles.lessonBlankShell, { width: audioBlankWidth }]}>
              <ScriptAwareTextInput accessibilityLabel={language === 'th' ? 'พิมพ์คำตอบ' : 'Type answer'} value={selected} onChangeText={onChange}
                editable={!disabled} autoCapitalize="none" autoCorrect={false} numberOfLines={1} style={styles.lessonBlankInput} />
            </View>
          </View>
        </PracticeSurface>
      ) : type === 'fill_blank' ? (
        <PracticeSurface style={styles.questionSurface}>
          {questionImageUrl ? <Image source={{ uri: questionImageUrl }} style={styles.questionImage} resizeMode="contain" /> : null}
          {audioRow}
          <View style={styles.blankRow}>
            {blankParts.map((part, index) => /^_{2,}$/.test(part) ? (
              <ScriptAwareTextInput key={index} accessibilityLabel={language === 'th' ? 'พิมพ์คำตอบ' : 'Type answer'} value={selected} onChangeText={onChange} editable={!disabled} autoCapitalize="none" autoCorrect={false} style={styles.blankInput} />
            ) : <AppText key={index} language="en" variant="body" style={styles.stem}>{part}</AppText>)}
            {!/_{2,}/.test(stem) ? <ScriptAwareTextInput accessibilityLabel={language === 'th' ? 'พิมพ์คำตอบ' : 'Type answer'} value={selected} onChangeText={onChange} editable={!disabled} autoCapitalize="none" autoCorrect={false} style={styles.blankInput} /> : null}
          </View>
          {language === 'th' && thaiStem && thaiStem !== stem.trim() ? <AppText language="th" variant="body" style={styles.translation}>{thaiStem}</AppText> : null}
        </PracticeSurface>
      ) : (
        <PracticeSurface style={styles.questionSurface}>
          {questionImageUrl ? <Image source={{ uri: questionImageUrl }} style={styles.questionImage} resizeMode="contain" /> : null}
          {audioRow}
          {stem.trim() ? <AppText language="en" variant="body" style={styles.stem}>{stem}</AppText> : null}
          {language === 'th' && thaiStem && thaiStem !== stem.trim() ? <AppText language="th" variant="body" style={styles.translation}>{thaiStem}</AppText> : null}
        </PracticeSurface>
      )}

      {type === 'multiple_choice' ? (
        <View style={styles.options}>
          {(item.content.options || []).map((option) => {
            const active = selected === option.label;
            const isCorrectOption = correctOption === option.label;
            const translation = extractChallengeThaiTranslation(item.content_th?.options?.find((candidate) => candidate.label === option.label)?.text);
            return (
              <Pressable key={option.label} accessibilityRole="radio" accessibilityState={{ checked: active, disabled }} disabled={disabled} onPress={() => onChange(option.label)}
                style={[styles.option, active && !disabled && styles.selectedOption, disabled && isCorrectOption && styles.correctOption, disabled && active && correct === false && !isCorrectOption && styles.wrongOption]}>
                <AppText language="en" variant="body" style={styles.optionText}>{option.text}</AppText>
                {language === 'th' && translation && translation !== option.text.trim() ? (
                  <AppText language="th" variant="body" style={styles.optionTranslation}>{translation}</AppText>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : isJudgment && !needsRewrite ? (
        <View style={styles.inputArea}>
          <PracticeJudgmentButtons language={language} value={typeof answer === 'object' ? answer.marked_as_correct : undefined} disabled={disabled}
            correctLabel={language === 'th' ? 'ถูกต้อง' : 'IT’S CORRECT'} incorrectLabel={language === 'th' ? 'ไม่ถูกต้อง' : 'IT’S INCORRECT'}
            onChange={(value) => onChange({ marked_as_correct: value, rewrite: '' })} />
        </View>
      ) : isJudgment && needsRewrite ? (
        <View style={styles.rewriteGroup}>
          <View style={[styles.rewriteInputShell, rewriteIsWrapped && styles.rewriteInputShellTwoLine]}>
            <ScriptAwareTextInput
              accessibilityLabel={language === 'th' ? 'เขียนประโยคที่ถูกต้อง' : 'Rewrite the sentence'}
              editable={!disabled}
              multiline
              placeholder={language === 'th' ? 'เขียนประโยคที่ถูกต้อง' : 'Write the correct sentence'}
              placeholderTextColor={theme.colors.mutedText}
              style={[styles.rewriteInput, rewriteIsWrapped && styles.rewriteInputTwoLine,
                { fontFamily: language === 'th' ? theme.typography.fontFaces.th.regular : theme.typography.fontFaces.en.regular }]}
              value={typeof answer === 'object' ? answer.rewrite : ''}
              onContentSizeChange={(event) => {
                const height = event.nativeEvent.contentSize.height;
                const value = inputValueRef.current;
                if (!value) oneLineContentHeightRef.current = height;
                setRewriteIsWrapped(value.includes('\n') || (value.length > 0 && height > (oneLineContentHeightRef.current ?? 21) + 10));
              }}
              onChangeText={(value) => {
                inputValueRef.current = value;
                if (!value) setRewriteIsWrapped(false);
                onChange({ marked_as_correct: false, rewrite: value });
              }}
            />
          </View>

        </View>
      ) : type !== 'multiple_choice' && type !== 'fill_blank' ? (
        <View style={styles.textInputShell}>
          <ScriptAwareTextInput accessibilityLabel={language === 'th' ? 'พิมพ์คำตอบ' : 'Type answer'} editable={!disabled} multiline
            value={typeof answer === 'object' ? answer.rewrite : answer}
            onChangeText={(value) => { if (!value) setOpenInputHeight(24); onChange(typeof answer === 'object' ? { ...answer, rewrite: value } : value); }}
            onContentSizeChange={(event) => {
              const value = typeof answer === 'object' ? answer.rewrite : answer;
              if (value) setOpenInputHeight(Math.max(24, Math.min(120, Math.ceil(event.nativeEvent.contentSize.height))));
            }}
            placeholder={language === 'th' ? 'พิมพ์คำตอบ' : 'Type your answer'}
            style={[styles.textInput, { height: openInputHeight }]} />
        </View>
      ) : null}
      {isJudgment && needsRewrite && item.example ? (
        <SentenceTransformExampleDisclosure
          correctedSentence={item.example.example_answer || undefined}
          expanded={exampleExpanded}
          isJudgment
          label={language === 'th' ? 'ตัวอย่าง' : 'Example'}
          language={language}
          sentence={item.example.stem || item.example.text || ''}
          sentenceInlines={item.example.stem_runs}
          sourceIsCorrect={item.example.example_is_correct === true}
          onToggle={() => setExampleExpanded((value) => !value)}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, marginHorizontal: -8 },
  content: { flexGrow: 1, paddingHorizontal: 8, paddingTop: 36, paddingBottom: 30 },
  promptImageWrap: { width: '100%', alignItems: 'center', marginBottom: 16 },
  promptImage: { width: '100%', maxWidth: 320, height: 220 },
  questionTop: { height: 72, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  instruction: { fontSize: 15, lineHeight: 22, marginVertical: 8 },
  sectionLabel: { paddingBottom: 12 },
  pailin: { width: 86, height: 86, marginRight: 16, marginBottom: -1 },
  questionSurface: { minHeight: 70, backgroundColor: '#D9F4FF', paddingHorizontal: 16, paddingVertical: 16, justifyContent: 'center' },
  questionImage: { width: '100%', height: 140 },
  stem: { ...practicePresentation.prompt, fontSize: 20, lineHeight: 29 },
  translation: { ...practicePresentation.translation, marginTop: practicePresentation.multipleChoiceTranslationGap },
  lessonFillBlankSurface: { backgroundColor: practiceColors.question, justifyContent: 'flex-start' },
  lessonFillBlankContent: { flexDirection: 'row', alignItems: 'center', paddingLeft: 4, paddingRight: theme.spacing.sm, gap: 12 },
  lessonBlankShell: { height: 40, minHeight: 40, maxWidth: '100%', flexShrink: 1, borderWidth: 1.1, borderColor: '#000000', borderRadius: 12, paddingHorizontal: theme.spacing.sm, backgroundColor: theme.colors.surface, justifyContent: 'center' },
  lessonBlankInput: { width: '100%', minWidth: 0, flex: 1, minHeight: 0, fontFamily: theme.typography.fontFaces.en.regular, fontSize: 18, color: theme.colors.text, paddingHorizontal: 0, paddingVertical: 0, borderWidth: 0, backgroundColor: 'transparent', textAlignVertical: 'center' },
  blankRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  blankInput: { width: 115, height: 42, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 10, backgroundColor: '#FFF', paddingHorizontal: 10, fontSize: 17 },
  options: { gap: 10, marginTop: 16 },
  option: { minHeight: 52, borderWidth: 1.5, borderColor: '#C1C1C1', borderRadius: 15, backgroundColor: '#FFF', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8 },
  selectedOption: { backgroundColor: '#FFFAE0', borderColor: '#F3C63F' },
  correctOption: { backgroundColor: '#F1FFD9', borderColor: '#99C64F' },
  wrongOption: { backgroundColor: '#FFF0F1', borderColor: '#FF5858' },
  optionText: { ...practicePresentation.option, fontWeight: '600' },
  optionTranslation: { ...practicePresentation.optionTranslation },
  inputArea: { marginTop: 16 },
  textInputShell: { minHeight: 58, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 11, backgroundColor: '#FFF', paddingHorizontal: 14, paddingVertical: 10, marginTop: 16, justifyContent: 'center' },
  textInput: { width: '100%', minHeight: 24, padding: 0, fontSize: 16, textAlignVertical: 'center', transform: [{ translateY: 2 }] },
  rewriteGroup: { gap: 14, marginTop: 16, marginBottom: 16 },
  rewriteInputShell: { minHeight: 52, width: '100%', justifyContent: 'center', borderWidth: 1.5, borderColor: theme.colors.border, borderRadius: 11, backgroundColor: theme.colors.surface, paddingHorizontal: 14, paddingVertical: 8, boxShadow: '2px 2px 0px #1E1E1E' },
  rewriteInputShellTwoLine: { minHeight: 58 },
  rewriteInput: { width: '100%', minHeight: 22, padding: 0, borderWidth: 0, backgroundColor: 'transparent', ...practicePresentation.responseInput, textAlignVertical: 'top', includeFontPadding: false },
  rewriteInputTwoLine: { minHeight: 44 },
});
