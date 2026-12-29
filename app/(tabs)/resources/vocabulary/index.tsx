import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/src/components/ui/AppText';
import { NeoShadowPressable } from '@/src/components/ui/NeoShadowPressable';
import { useCatalog } from '@/src/components/vocabulary/Catalog';
import { VocabularyHeader, green, LoadState, Page, s, useCopy } from '@/src/components/vocabulary/controls';

export default function VocabularyLibrary() {
  const router = useRouter();
  const t = useCopy();
  const { topics, saved, ready, failed, retry } = useCatalog();
  const count = (n: number) => t(`${n} ${n === 1 ? 'word' : 'words'}`, `${n} คำ`);
  const open = (topic?: string) => router.push({ pathname: '/(tabs)/resources/vocabulary/review', params: topic ? { topic } : {} });
  return <Page>
    <VocabularyHeader title={t('Vocabulary', 'คำศัพท์')}
      subtitle={t('Explore vocabulary by topic or practice your saved words.', 'เลือกหัวข้อคำศัพท์หรือฝึกคำที่บันทึกไว้')} />
    {!ready || failed ? <LoadState failed={failed} retry={retry} /> :
      <ScrollView contentContainerStyle={{ padding: 4, paddingTop: 18, paddingBottom: 24 }}>
        <NeoShadowPressable style={[s.tile, s.row]} accessibilityRole="button" onPress={() => open()}>
          <MaterialIcons name="bookmark" color={green} size={34} />
          <View><AppText style={s.bold}>{t('My Saved Words', 'คำศัพท์ที่บันทึกไว้')}</AppText>
            <AppText variant="caption">{count(Object.keys(saved).length)}</AppText></View>
        </NeoShadowPressable>
        <AppText style={[s.label, { marginTop: 26 }]}>{t('VOCABULARY LISTS', 'รายการคำศัพท์')} ({topics.length})</AppText>
        <View style={s.grid}>{topics.map(topic => <NeoShadowPressable key={topic.id} accessibilityRole="button"
          onPress={() => open(topic.source_key)} style={[s.tile, { width: '48%', minHeight: 116 }]}>
          <MaterialIcons name="auto-awesome" size={26} color="#C88E18" />
          <AppText style={[s.bold, { marginTop: 8 }]}>{t(topic.title_en, topic.title_th)}</AppText>
          <AppText variant="caption">{count(topic.word_count)}</AppText>
        </NeoShadowPressable>)}</View>
      </ScrollView>}
  </Page>;
}
