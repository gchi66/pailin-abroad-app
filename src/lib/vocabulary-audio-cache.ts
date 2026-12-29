import { Asset } from 'expo-asset';

export function createVocabularyAudioCache(download: (url: string) => Promise<string>, limit = 64) {
  const pending = new Map<string, Promise<string>>();
  const ready = new Map<string, string>();

  function load(url: string): Promise<string> {
    const local = ready.get(url);
    if (local) {
      ready.delete(url);
      ready.set(url, local);
      return Promise.resolve(local);
    }
    const existing = pending.get(url);
    if (existing) return existing;
    const request = Promise.resolve().then(() => download(url)).then(localUri => {
      ready.set(url, localUri);
      while (ready.size > limit) ready.delete(ready.keys().next().value!);
      return localUri;
    }).finally(() => pending.delete(url));
    pending.set(url, request);
    return request;
  }

  // Fetch one clip at a time, and stop scheduling when the viewport changes.
  function preload(urls: string[]) {
    let cancelled = false;
    void (async () => {
      for (const url of new Set(urls.filter(Boolean))) {
        if (cancelled) break;
        try { await load(url); } catch { /* Playback retries failed downloads. */ }
      }
    })();
    return () => { cancelled = true; };
  }

  return { load, preload };
}

export const vocabularyAudioCache = createVocabularyAudioCache(async url => {
  const asset = await Asset.fromURI(url).downloadAsync();
  return asset.localUri ?? asset.uri;
});
