import React, { useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import pailin from '@/assets/images/daily-challenge/challenge-question-pailin-2.webp';
import { type DailyChallengeGrammarItem } from '@/src/api/daily-challenge';
import { PracticeJudgmentButtons, PracticeSectionLabel, PracticeSurface, SentenceTransformExampleDisclosure, practicePresentation } from '@/src/components/practice/PracticeExerciseUI';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable as Pressable } from '@/src/components/ui/MotionPressable';
import { ScriptAwareTextInput } from '@/src/components/ui/ScriptAwareTextInput';
import { theme } from '@/src/theme/theme';

export type GrammarAnswer = string | { marked_as_correct: boolean; rewrite: string };

export function DailyChallengeGrammarQuestion({
  item, answer, onChange, disabled, language, needsRewrite, correct,
}: {
  item: DailyChallengeGrammarItem;
  answer: GrammarAnswer;
  onChange: (answer: GrammarAnswer) => void;
  disabled: boolean;
  language: 'en' | 'th';
  needsRewrite: boolean;
  correct?: boolean;
}) {
  const type = item.exercise_type;
  const stem = item.content.stem || item.content.text || '';
  const thaiStem = item.content_th?.stem || item.content_th?.text;
  const isJudgment = type === 'sentence_transform' && /correct.*incorrect|incorrect.*correct/i.test(item.display_type);
  const selected = typeof answer === 'string' ? answer : '';
  const blankParts = stem.split(/(_{2,})/);
  const [rewriteIsWrapped, setRewriteIsWrapped] = useState(false);
  const [exampleExpanded, setExampleExpanded] = useState(false);
  const oneLineContentHeightRef = useRef<number | null>(null);
  const inputValueRef = useRef(typeof answer === 'object' ? answer.rewrite : '');

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <AppText language={language} variant="body" style={styles.instruction}>{language === 'th' && item.prompt_th ? item.prompt_th : item.prompt}</AppText>
      <View style={styles.questionTop}>
        <View style={styles.sectionLabel}><PracticeSectionLabel icon="◎" label={language === 'th' && item.display_type_th ? item.display_type_th : item.display_type} language={language} /></View>
        <Image source={pailin} style={styles.pailin} resizeMode="contain" />
      </View>
      {type === 'fill_blank' ? (
        <PracticeSurface style={styles.questionSurface}>
          <View style={styles.blankRow}>
            {blankParts.map((part, index) => /^_{2,}$/.test(part) ? (
              <ScriptAwareTextInput key={index} accessibilityLabel={language === 'th' ? 'พิมพ์คำตอบ' : 'Type answer'} value={selected} onChangeText={onChange} editable={!disabled} autoCapitalize="none" autoCorrect={false} style={styles.blankInput} />
            ) : <AppText key={index} language="en" variant="body" style={styles.stem}>{part}</AppText>)}
          </View>
          {language === 'th' && thaiStem ? <AppText language="th" variant="body" style={styles.translation}>{thaiStem}</AppText> : null}
        </PracticeSurface>
      ) : (
        <PracticeSurface style={styles.questionSurface}>
          {item.content.image_url ? <Image source={{ uri: item.content.image_url }} style={styles.questionImage} resizeMode="contain" /> : null}
          <AppText language="en" variant="body" style={styles.stem}>{stem}</AppText>
          {language === 'th' && thaiStem ? <AppText language="th" variant="body" style={styles.translation}>{thaiStem}</AppText> : null}
        </PracticeSurface>
      )}

      {type === 'multiple_choice' ? (
        <View style={styles.options}>
          {(item.content.options || []).map((option) => {
            const active = selected === option.label;
            return (
              <Pressable key={option.label} accessibilityRole="radio" accessibilityState={{ checked: active, disabled }} disabled={disabled} onPress={() => onChange(option.label)}
                style={[styles.option, active && (disabled ? correct ? styles.correctOption : styles.wrongOption : styles.selectedOption)]}>
                <AppText language="en" variant="body" style={styles.optionText}>{option.text}</AppText>
                {language === 'th' && item.content_th?.options?.find((candidate) => candidate.label === option.label)?.text ? (
                  <AppText language="th" variant="body" style={styles.optionTranslation}>{item.content_th.options.find((candidate) => candidate.label === option.label)?.text}</AppText>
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
          {item.example ? (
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
        </View>
      ) : type !== 'multiple_choice' && type !== 'fill_blank' ? (
        <ScriptAwareTextInput accessibilityLabel={language === 'th' ? 'พิมพ์คำตอบ' : 'Type answer'} editable={!disabled} multiline
          value={typeof answer === 'object' ? answer.rewrite : answer}
          onChangeText={(value) => onChange(typeof answer === 'object' ? { ...answer, rewrite: value } : value)}
          placeholder={language === 'th' ? 'พิมพ์คำตอบ' : 'Type your answer'}
          style={styles.textInput} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, marginHorizontal: -8 },
  content: { flexGrow: 1, paddingHorizontal: 8, paddingTop: 64, paddingBottom: 30 },
  instruction: { fontSize: 14, lineHeight: 21, fontWeight: '700', minHeight: 35 },
  questionTop: { height: 72, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  sectionLabel: { paddingBottom: 12 },
  pailin: { width: 86, height: 86, marginRight: 16, marginBottom: -1 },
  questionSurface: { minHeight: 70, backgroundColor: '#D9F4FF', paddingHorizontal: 16, paddingVertical: 16, justifyContent: 'center' },
  questionImage: { width: '100%', height: 140 },
  stem: { ...practicePresentation.prompt, fontSize: 20, lineHeight: 29 },
  translation: { ...practicePresentation.translation, marginTop: 6 },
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
  textInput: { minHeight: 58, borderWidth: 1.5, borderColor: theme.colors.text, borderRadius: 11, backgroundColor: '#FFF', paddingHorizontal: 14, paddingVertical: 12, marginTop: 16, textAlignVertical: 'top', fontSize: 16 },
  rewriteGroup: { gap: 14, marginTop: 16 },
  rewriteInputShell: { minHeight: 52, width: '100%', justifyContent: 'center', borderWidth: 1.5, borderColor: theme.colors.border, borderRadius: 11, backgroundColor: theme.colors.surface, paddingHorizontal: 14, paddingVertical: 8, boxShadow: '2px 2px 0px #1E1E1E' },
  rewriteInputShellTwoLine: { minHeight: 58 },
  rewriteInput: { width: '100%', minHeight: 22, padding: 0, borderWidth: 0, backgroundColor: 'transparent', ...practicePresentation.responseInput, textAlignVertical: 'top', includeFontPadding: false },
  rewriteInputTwoLine: { minHeight: 44 },
});
