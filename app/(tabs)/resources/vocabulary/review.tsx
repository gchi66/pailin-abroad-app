import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View, type ViewToken } from 'react-native';
import type { VocabularyWord } from '@/src/api/vocabulary';
import { vocabularyAudioCache } from '@/src/lib/vocabulary-audio-cache';
import { AppText } from '@/src/components/ui/AppText';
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
    const urls = viewableItems.map(({ item }) => item.word_audio_url).filter(Boolean);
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
    <VocabularyHeader backLabel={t('All vocabulary', 'คำศัพท์ทั้งหมด')} title={list.topic ? [list.title?.title_en, list.title?.title_th].join(' ') : t('My Saved Words', 'คำศัพท์ที่บันทึกไว้')} />
    {list.loading || list.failed ? <LoadState failed={list.failed} retry={list.retry} /> : <>
      <AppText style={s.label}>{t('WORDS', 'คำศัพท์')} ({list.targets.length})</AppText>
      <FlatList data={list.targets} keyExtractor={word => word.id} contentContainerStyle={{ gap: 8, paddingBottom: 16 }}
        viewabilityConfig={viewabilityConfig} onViewableItemsChanged={onViewableItemsChanged}
        ListEmptyComponent={<AppText>{list.topic ? t('No words yet.', 'ยังไม่มีคำศัพท์') :
          t('Tap the bookmark beside a word to save it here.', 'แตะที่คั่นข้างคำศัพท์เพื่อบันทึกไว้ที่นี่')}</AppText>}
        renderItem={({ item }) => {
          const open = expanded === item.id;
          const marked = !!saved[item.id];
          return <View style={[s.card, { paddingVertical: 12 }]}>
            <View style={s.row}>
              <Play state={activeUrl === item.word_audio_url ? state : 'idle'} label={t('Play word', 'ฟังคำศัพท์') + ' ' + item.word_en} onPress={() => play(item.word_audio_url)} />
              {!!item.image_key && <VocabularyImage imageKey={item.image_key} style={styles.thumbnail} accessible={false} />}
              <View style={{ flex: 1, paddingVertical: 5 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 4 }}>
                  <AppText style={s.bold}>{item.word_en}</AppText>
                </View>
                <AppText variant="caption">{item.meaning_th}</AppText>
              </View>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setExpanded(open ? null : item.id)} style={styles.exampleToggle}>
                <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={16} />
                <AppText variant="caption" style={styles.exampleLabel}>{open ? t('Hide', 'ซ่อน') : t('Example', 'ตัวอย่าง')}</AppText>
              </Pressable>
              <Pressable accessibilityRole="togglebutton" accessibilityState={{ checked: marked }}
                accessibilityLabel={t('Bookmark', 'บันทึกคำศัพท์') + ' ' + item.word_en} hitSlop={5}
                onPress={() => toggle(item.id, list.topic ?? saved[item.id]).catch(() => Alert.alert(t('Could not save change', 'บันทึกไม่สำเร็จ')))}>
                <MaterialIcons name={marked ? 'bookmark' : 'bookmark-border'} size={26} color={marked ? green : '#73777D'} />
              </Pressable>
            </View>
            {open && <View style={[s.row, { alignItems: 'flex-start', marginTop: 14 }]}>
              <Play state={activeUrl === item.example_audio_url ? state : 'idle'} label={t('Play example', 'ฟังประโยคตัวอย่าง')} onPress={() => play(item.example_audio_url)} />
              <View style={{ flex: 1 }}><Example sentence={item.example_en} word={item.word_en} />
                <AppText variant="muted" style={styles.exampleTranslation}>{item.example_th}</AppText></View>
            </View>}
          </View>;
        }} />
      {list.targets.length > 0 && <Action title={t('TEST YOUR VOCABULARY', 'ทดสอบคำศัพท์')} onPress={start} />}
    </>}
  </Page>;
}

const styles = StyleSheet.create({
  exampleSentence: {
    fontSize: 14,
    lineHeight: 20,
  },
  exampleTranslation: {
    fontSize: 13,
    lineHeight: 18,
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
    textDecorationLine: 'underline',
  },
});
