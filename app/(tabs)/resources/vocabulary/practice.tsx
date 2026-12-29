import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import React, { memo, useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { VocabularyWord } from '@/src/api/vocabulary';
import { VocabularyImage } from '@/src/components/resources/VocabularyImage';
import { LanguageToggle } from '@/src/components/ui/LanguageToggle';
import { AppText } from '@/src/components/ui/AppText';
import { useVocabularyList } from '@/src/components/vocabulary/Catalog';
import { VocabularyResult } from '@/src/components/vocabulary/VocabularyResult';
import { Action, blue, green, LoadState, Page, Play, s, useClip, useCopy, useExit } from '@/src/components/vocabulary/controls';
import { answerValue, buildPractice } from '@/src/lib/vocabulary-practice';
import { vocabularyAudioCache } from '@/src/lib/vocabulary-audio-cache';
import { theme } from '@/src/theme/theme';

const listeningIllustration = require('@/assets/images/characters/pailin/vocabulary-pailin.webp');
const ListeningIllustration = memo(function ListeningIllustration() {
  return <Image source={listeningIllustration} style={p.listeningIllustration} contentFit="contain" contentPosition="bottom" transition={0} accessible={false} />;
});
const SpeechBubble = memo(function SpeechBubble() {
  return <Svg width="100%" height="100%" viewBox="0 0 110 90" style={p.bubbleOutline} pointerEvents="none">
    <Path d="M 38 3 H 72 C 94 3 107 17 107 36 C 107 56 94 69 73 69 H 44 L 22 86 L 24 66 C 10 62 3 51 3 36 C 3 17 16 3 38 3 Z"
      fill="#FFFFFF" stroke="#252525" strokeWidth={2} strokeLinejoin="round" />
  </Svg>;
});

export default function VocabularyPractice() {
  const list = useVocabularyList(true);
  return list.loading || list.failed ? <PracticePage><LoadState failed={list.failed} retry={list.retry} /></PracticePage>
    : <Session targets={list.targets} pool={list.pool} />;
}

function PracticePage({ children }: React.PropsWithChildren) {
  const t = useCopy();
  const exit = useExit();
  return <Page>
    <View style={[s.row, { justifyContent: 'space-between' }]}>
      <View style={[s.row, { flex: 1 }]}><MaterialIcons name="track-changes" size={24} /><AppText style={s.title}>{t('Vocabulary', 'คำศัพท์')}</AppText></View>
      <LanguageToggle />
      <Pressable onPress={exit} accessibilityRole="button" accessibilityLabel={t('Close practice', 'ปิดแบบฝึกหัด')} hitSlop={10}><MaterialIcons name="close" size={26} /></Pressable>
    </View>
    {children}</Page>;
}

function Session({ targets, pool }: { targets: VocabularyWord[]; pool: VocabularyWord[] }) {
  const t = useCopy();
  const exit = useExit();
  const { play, stop, activeUrl, state } = useClip();
  const [questions, setQuestions] = useState(() => buildPractice(targets, pool));
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());
  const imageFailed = useCallback((key: string) => {
    setFailedImages(prev => prev.has(key) ? prev : new Set([...prev, key]));
  }, []);
  const q = questions[index];
  const promptAudio = q && (q.prompt === 'english' || q.prompt === 'audio') ? q.target.word_audio_url : undefined;
  const playbackState = activeUrl === promptAudio ? state : 'idle';
  useFocusEffect(useCallback(() => {
    const cancel = promptAudio ? vocabularyAudioCache.preload([promptAudio]) : undefined;
    return () => { cancel?.(); stop(); };
  }, [promptAudio, stop]));
  function advance() {
    stop();
    setIndex(index + 1);
    setPicked(null);
    setChecked(false);
  }
  function restart() {
    setQuestions(buildPractice(targets, pool));
    setIndex(0); setScore(0); setPicked(null); setChecked(false); setFailedImages(new Set());
  }
  const unusable = q && (q.prompt === 'image' && failedImages.has(q.target.image_key) ||
    q.answer === 'image' && q.choices.some(word => failedImages.has(word.image_key)));
  if (!q && questions.length) return <VocabularyResult score={score} total={questions.length} onRestart={restart} onExit={exit} />;
  return <PracticePage>
    {q ? <>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: questions.length, now: index + 1 }} style={p.track}>
        <View style={{ width: `${(index + 1) / questions.length * 100}%`, flex: 1, backgroundColor: blue }} />
      </View>
      <ScrollView contentContainerStyle={{ gap: 16, paddingVertical: 12 }}>
        <AppText variant="caption">{q.answer === 'image' ? t('Choose the matching picture.', 'เลือกรูปภาพที่ตรงกับคำศัพท์') :
          q.answer === 'thai' ? t('Choose the Thai meaning.', 'เลือกความหมายภาษาไทย') : t('Choose the English word.', 'เลือกคำศัพท์ภาษาอังกฤษ')}</AppText>
        {q.prompt === 'audio' ? <View style={[p.audioPrompt, unusable && { marginBottom: 0 }]}>
          <ListeningIllustration />
          <View style={p.bubble}>
            <SpeechBubble />
            <Play label={t('Play the word', 'ฟังคำศัพท์')} state={playbackState} size={35}
              onPress={() => play(q.target.word_audio_url)} style={p.bubblePlay} />
          </View>
        </View> : q.prompt === 'image' ? <VocabularyImage imageKey={q.target.image_key} style={{ width: '100%', height: 170 }}
          onError={() => imageFailed(q.target.image_key)} /> :
          <View style={[s.card, s.row, { backgroundColor: '#DEF5FF', minHeight: 66 }]}>
            {q.prompt === 'english' && <Play label={t('Play the word', 'ฟังคำศัพท์')} state={playbackState} onPress={() => play(q.target.word_audio_url)} />}
            <AppText style={[s.title, { flexShrink: 1 }]}>{q.prompt === 'english'
              ? q.target.word_en.charAt(0).toUpperCase() + q.target.word_en.slice(1)
              : answerValue(q.target, q.prompt)}
            </AppText>
          </View>}
        {unusable && <AppText accessibilityRole="alert">{t('Picture unavailable. Skip to the next question.', 'โหลดรูปไม่ได้ ข้ามไปยังข้อถัดไป')}</AppText>}
        <View style={[q.answer === 'image' ? s.grid : { gap: 8 }, { paddingRight: 5 }]}>{q.choices.map((word, i) => {
          const correct = checked && word.id === q.target.id;
          const wrong = checked && word.id === picked && !correct;
          const selected = word.id === picked;
          return <View key={word.id} style={[p.choiceFrame, q.answer === 'image' && p.imageFrame]}>
            {(correct || wrong) && <View pointerEvents="none" style={[p.outcomeShadow, { backgroundColor: correct ? green : '#FF6969' }]} />}
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: checked || !!unusable }}
            accessibilityLabel={q.answer === 'image' ? t(`Picture ${i + 1}: ${word.word_en}`, `รูปที่ ${i + 1}: ${word.word_en}`) : answerValue(word, q.answer)}
            disabled={checked || !!unusable} onPress={() => setPicked(word.id)}
            style={[s.card, p.choice, q.answer === 'image' && p.imageChoice,
              selected && { borderColor: blue, backgroundColor: '#EBF5FF' },
              (correct || wrong) && p.outcome]}>
            {q.answer === 'image' ? <VocabularyImage imageKey={word.image_key} style={{ width: '100%', height: '100%' }}
              onError={() => imageFailed(word.image_key)} /> : <AppText style={s.bold}>{answerValue(word, q.answer)}</AppText>}
            {(correct || wrong) && <View pointerEvents="none" style={[p.mark, q.answer === 'image' && p.imageMark]}>
              <MaterialIcons name={correct ? 'check-circle' : 'cancel'} color={correct ? '#447600' : '#B21B24'} size={21} />
            </View>}
          </Pressable></View>;
        })}</View>
      </ScrollView>
      <View style={p.footer}>
        <Pressable accessibilityRole="button" disabled={!picked || !!unusable}
          style={({ pressed }) => [p.checkButton, checked && p.nextButton,
            (!picked || unusable) && p.checkButtonDisabled, pressed && { opacity: 0.9 }]}
          onPress={() => {
            if (checked) return advance();
            setChecked(true);
            if (picked === q.target.id) setScore(n => n + 1);
          }}>
          <AppText variant="caption" style={[p.checkButtonText, checked && { color: theme.colors.text }, (!picked || unusable) && p.checkButtonTextDisabled]}>
            {checked ? t('Continue', 'ต่อไป') : t('Check answer', 'ตรวจคำตอบ')}
          </AppText>
        </Pressable>
        <View style={p.skipSlot}>
          {!checked && <Pressable accessibilityRole="button" onPress={advance} style={p.skip}>
            <AppText variant="caption" style={p.skipText}>{t('Skip', 'ข้าม')}</AppText>
          </Pressable>}
        </View>
      </View>
    </> : <View style={s.center}>
      <MaterialIcons name="flag" size={44} color={blue} />
      <AppText style={s.title}>{t('More words needed', 'ต้องมีคำศัพท์เพิ่ม')}</AppText>
      <AppText>{t('This collection needs more distinct choices for practice.', 'ยังมีตัวเลือกไม่เพียงพอสำหรับฝึกชุดนี้')}</AppText>
      <Action title={t('Back to words', 'กลับไปหน้าคำศัพท์')} onPress={exit} />
    </View>}
  </PracticePage>;
}

const p = StyleSheet.create({
  listeningIllustration: { width: 140, height: 146 },
  audioPrompt: { flexDirection: 'row', alignItems: 'flex-end', paddingLeft: 14, gap: 8, marginBottom: -18 },
  track: { height: 10, borderWidth: 1, borderRadius: 10, overflow: 'hidden', marginVertical: 12, backgroundColor: 'white' },
  bubble: { width: 110, height: 90, alignSelf: 'center', marginBottom: 18 },
  bubbleOutline: { position: 'absolute', top: 0, left: 0 },
  bubblePlay: { width: '100%', height: 70 },
  choice: { minHeight: 54, borderColor: '#ABB2BA', justifyContent: 'center', paddingRight: 30 },
  choiceFrame: { position: 'relative', marginBottom: 5 },
  imageFrame: { width: '49%', aspectRatio: 1 },
  imageChoice: { flex: 1, padding: 13, paddingRight: 13 },
  outcome: { borderColor: '#252525', borderWidth: 1.5, backgroundColor: '#FFFFFF' },
  outcomeShadow: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, transform: [{ translateX: 4 }, { translateY: 5 }],
    borderWidth: 1.5, borderColor: '#252525', borderRadius: 11 },
  mark: { position: 'absolute', right: 6, top: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', width: 21 },
  imageMark: { top: 8, right: 8, bottom: 'auto', height: 21 },
  footer: { width: '100%', paddingTop: 12, gap: 8 },
  checkButton: { minHeight: 42, width: '100%', borderRadius: 25, borderWidth: 1.5,
    borderColor: theme.colors.border, backgroundColor: '#2862E8', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 10, paddingVertical: 5, boxShadow: `3px 3px 0px ${theme.colors.shadow}` },
  nextButton: { backgroundColor: '#C8F0FF' },
  checkButtonDisabled: { backgroundColor: '#E6E6E6', boxShadow: 'none' },
  checkButtonText: { color: '#FFFFFF', fontSize: 12, lineHeight: 16, fontWeight: '600', textTransform: 'uppercase' },
  checkButtonTextDisabled: { color: '#909090' },
  skipSlot: { height: 23, alignItems: 'center' },
  skip: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 4 },
  skipText: { color: '#666666', fontSize: 11, lineHeight: 15, textDecorationLine: 'underline', textTransform: 'uppercase' },
});
