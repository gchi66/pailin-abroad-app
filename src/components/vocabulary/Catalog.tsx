import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';

import { Collection, getVocabularyCollection, getVocabularyTopics, VocabularyTopic } from '@/src/api/vocabulary';
import { useAppSession } from '@/src/context/app-session-context';

type Saved = Record<string, string>; // Entry UUID to topic key.
type CatalogState = {
  topics: VocabularyTopic[]; saved: Saved; ready: boolean; failed: boolean; retry: () => void;
  collection: (key: string) => Promise<Collection>;
  toggle: (id: string, key: string) => Promise<void>;
};
const Catalog = createContext<CatalogState | null>(null);

function Store({ storageKey, children }: React.PropsWithChildren<{ storageKey: string }>) {
  const [topics, setTopics] = useState<VocabularyTopic[]>([]);
  const [saved, setSaved] = useState<Saved>({});
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, nextAttempt] = React.useReducer(n => n + 1, 0);
  const cache = useRef(new Map<string, Promise<Collection>>());
  const current = useRef<Saved>({});
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    Promise.all([getVocabularyTopics(), AsyncStorage.getItem(storageKey)]).then(([result, raw]) => {
      if (!active) return;
      const decoded = raw ? JSON.parse(raw) : {};
      current.current = decoded && typeof decoded === 'object'
        ? Object.fromEntries(Object.entries(decoded).filter((pair): pair is [string, string] => typeof pair[1] === 'string'))
        : {};
      setSaved(current.current);
      setTopics(result.topics);
      setReady(true);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [storageKey, attempt]);

  function retry() {
    setFailed(false);
    nextAttempt();
  }

  const collection = useCallback((key: string) => {
    const existing = cache.current.get(key);
    if (existing) return existing;
    const pending = getVocabularyCollection(key).catch(error => {
      cache.current.delete(key);
      throw error;
    });
    cache.current.set(key, pending);
    return pending;
  }, []);

  function toggle(id: string, key: string) {
    const change = writes.current.then(async () => {
      const next = { ...current.current };
      if (next[id]) delete next[id];
      else next[id] = key;
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
      current.current = next;
      setSaved(next);
    });
    writes.current = change.catch(() => {});
    return change;
  }
  return <Catalog.Provider value={{ topics, saved, ready, failed, retry, collection, toggle }}>{children}</Catalog.Provider>;
}

export function VocabularyProvider({ children }: React.PropsWithChildren) {
  const { user, isLoading } = useAppSession();
  if (isLoading) return null;
  const key = 'vocabulary:saved:v1:' + (user?.id ?? 'guest');
  return <Store key={key} storageKey={key}>{children}</Store>;
}

export function useCatalog() {
  const state = useContext(Catalog);
  if (!state) throw new Error('Missing vocabulary provider');
  return state;
}

export function useVocabularyList(practice = false) {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const catalog = useCatalog();
  const { ready, collection, saved, topics } = catalog;
  const keys = topic ? [topic] : [...new Set(Object.values(saved))].filter(key => topics.some(t => t.source_key === key));
  const keyList = JSON.stringify(keys.sort());
  const [result, setResult] = useState<{ request: string; data: Collection[]; failed: boolean }>();
  const [attempt, retry] = React.useReducer(n => n + 1, 0);
  const request = JSON.stringify([keyList, practice, attempt]);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    async function load() {
      const wanted: string[] = JSON.parse(keyList);
      const result = await Promise.all(wanted.map(collection));
      if (practice && result.length && result.flatMap(item => item.entries).length < 4) {
        for (const other of topics.filter(t => !wanted.includes(t.source_key))) {
          result.push(await collection(other.source_key));
          if (result.flatMap(item => item.entries).length >= 4) break;
        }
      }
      if (active) setResult({ request, data: result, failed: false });
    }
    load().catch(() => { if (active) setResult({ request, data: [], failed: true }); });
    return () => { active = false; };
  }, [keyList, ready, request, collection, topics, practice]);
  const settled = result?.request === request ? result : undefined;
  const data = settled?.data ?? [];
  const pool = data.flatMap(item => item.entries);
  const targets = topic ? data.find(item => item.topic.source_key === topic)?.entries ?? [] : pool.filter(e => saved[e.id]);
  return { topic, title: topics.find(t => t.source_key === topic), targets, pool,
    loading: !ready || !settled, failed: catalog.failed || !!settled?.failed, retry: catalog.failed ? catalog.retry : retry };
}
