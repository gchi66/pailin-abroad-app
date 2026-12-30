import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, StyleSheet, View, type ViewToken } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { VocabularyWord } from '@/src/api/vocabulary';
import { vocabularyAudioCache } from '@/src/lib/vocabulary-audio-cache';
import { AppText } from '@/src/components/ui/AppText';
import { MotionPressable } from '@/src/components/ui/MotionPressable';
import { VocabularyImage } from '@/src/components/resources/VocabularyImage';
import { useCatalog, useVocabularyList } from '@/src/components/vocabulary/Catalog';
import { Action, VocabularyHeader, blue, green, LoadState, Page, Play, s, useClip, useCopy } from '@/src/components/vocabulary/controls';

const viewabilityConfig = { itemVisiblePercentThreshold: 25 };

function Example({ sentence, word }: { sentence: string; word: string }) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = sentence.split(new RegExp(`(\\b${escaped}(?:es|s)?\\b)`, 'gi'));
  return <AppText style={styles.exampleSentence}>{parts.map((part, i) => i % 2 ?
    <AppText key={i} style={[styles.exampleSentence, { color: blue }]}>{part}</AppText> : part)}</AppText>;
}

export default function VocabularyReview() {
  const router = useRouter();
  const t = useCopy();
  const list = useVocabularyList();
  const { saved, toggle } = useCatalog();
  const { play, activeUrl, state } = useClip();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const [visibleAudio, setVisibleAudio] = useState<string[]>([]);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<VocabularyWord>[] }) => {
    const urls = viewableItems.flatMap(({ item }) => item.word_variants?.map(v => v.audio_url) ?? [item.word_audio_url]).filter(Boolean);
    setVisibleAudio(previous => previous.length === urls.length && previous.every((url, i) => url === urls[i]) ? previous : urls);
  }, []);
  useEffect(() => {
    if (focused) return vocabularyAudioCache.preload(visibleAudio);
  }, [focused, visibleAudio]);
  const exampleAudio = list.targets.find(word => word.id === expanded)?.example_audio_url;
  useEffect(() => {
    if (focused && exampleAudio) return vocabularyAudioCache.preload([exampleAudio]);
  }, [focused, exampleAudio]);
  const start = () => router.push({ pathname: '/(tabs)/resources/vocabulary/practice', params: list.topic ? { topic: list.topic } : {} });
  return <Page>
    <VocabularyHeader backLabel={t('All vocabulary', 'คำศัพท์ทั้งหมด')} title={list.topic ? [list.title?.title_en, list.title?.title_th].join(' ') : t('My Saved Words', 'คำศัพท์ที่บันทึกไว้')}
      wordCount={list.loading || list.failed ? undefined : list.targets.length} />
    {list.loading || list.failed ? <LoadState failed={list.failed} retry={list.retry} /> : <>
      <FlatList style={styles.wordList} data={list.targets} keyExtractor={word => word.id} contentContainerStyle={{ gap: 8, paddingBottom: 16 }}
        viewabilityConfig={viewabilityConfig} onViewableItemsChanged={onViewableItemsChanged}
        ListEmptyComponent={<AppText>{list.topic ? t('No words yet.', 'ยังไม่มีคำศัพท์') :
          t('Tap the bookmark beside a word to save it here.', 'แตะที่คั่นข้างคำศัพท์เพื่อบันทึกไว้ที่นี่')}</AppText>}
        renderItem={({ item }) => {
          const open = expanded === item.id;
          const marked = !!saved[item.id];
          const variants = item.word_variants ?? [{ text: item.word_en, audio_url: item.word_audio_url }];
          const images = item.images ?? (item.image_key ? [{ image_key: item.image_key }] : []);
          const examples = item.examples ?? [{ en: item.example_en, th: item.example_th, audio_url: item.example_audio_url }];
          return <View style={[s.card, { paddingVertical: 12 }]}>
            <View style={s.row}>
              <Play state={activeUrl === item.word_audio_url ? state : 'idle'} label={t('Play word', 'ฟังคำศัพท์') + ' ' + item.word_en} onPress={() => play(item.word_audio_url)} />
              {images.map(image => <VocabularyImage key={image.image_key} imageKey={image.image_key} style={styles.thumbnail} accessible={false} />)}
              <View style={{ flex: 1, paddingVertical: 5 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 4 }}>
                  {variants.map((variant, index) => <View key={variant.text} style={styles.wordVariant}>
                    {index > 0 && <Play size={20} style={styles.variantPlay} hitSlop={10}
                      state={activeUrl === variant.audio_url ? state : 'idle'}
                      label={t('Play word', 'ฟังคำศัพท์') + ' ' + variant.text} onPress={() => play(variant.audio_url)} />}
                    <AppText style={s.bold}>{variant.text}{index < variants.length - 1 ? ',' : ''}</AppText>
                  </View>)}
                </View>
                <AppText variant="caption" style={styles.translation}>{item.meaning_th}</AppText>
              </View>
              <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setExpanded(open ? null : item.id)} style={styles.exampleToggle}>
                <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={16} />
                <AppText variant="caption" style={styles.exampleLabel}>{open ? t('Hide', 'ซ่อน') : t('Example', 'ตัวอย่าง')}</AppText>
              </MotionPressable>
              <MotionPressable accessibilityRole="togglebutton" accessibilityState={{ checked: marked }}
                accessibilityLabel={t('Bookmark', 'บันทึกคำศัพท์') + ' ' + item.word_en} hitSlop={5}
                onPress={() => toggle(item.id, list.topic ?? saved[item.id]).catch(() => Alert.alert(t('Could not save change', 'บันทึกไม่สำเร็จ')))}>
                {marked ? <MaterialIcons name="bookmark" size={26} color={green} /> :
                  <Svg width={26} height={26} viewBox="0 0 24 24" accessible={false}>
                    <Path d="M6 3.5h12v17l-6-4-6 4z" fill="none" stroke="#73777D" strokeWidth={1} strokeLinejoin="round" />
                  </Svg>}
              </MotionPressable>
            </View>
            {open && examples.map(example => <View key={example.audio_url} style={[s.row, { alignItems: 'flex-start', marginTop: 14 }]}>
              <Play style={styles.examplePlay} hitSlop={12} state={activeUrl === example.audio_url ? state : 'idle'} label={t('Play example', 'ฟังประโยคตัวอย่าง')} onPress={() => play(example.audio_url)} />
              <View style={{ flex: 1 }}><Example sentence={example.en} word={item.word_en} />
                <AppText variant="muted" style={styles.exampleTranslation}>{example.th}</AppText></View>
            </View>)}
          </View>;
        }} />
      {list.targets.length > 0 && <Action title={t('TEST YOUR VOCABULARY', 'ทดสอบคำศัพท์')} onPress={start} />}
    </>}
  </Page>;
}

const styles = StyleSheet.create({
  wordList: { marginTop: 14 },
  wordVariant: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  variantPlay: { minWidth: 22, minHeight: 24 },
  translation: { color: '#676769' },
  examplePlay: { height: 22, minHeight: 22, alignSelf: 'flex-start' },
  exampleSentence: {
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '500',
  },
  exampleTranslation: {
    fontSize: 13,
    lineHeight: 20,
    color: '#676769',
    marginTop: 6,
  },
  thumbnail: {
    width: 40,
    height: 40,
    flexShrink: 0,
  },
  exampleToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    minHeight: 36,
  },
  exampleLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '400',
  },
});
