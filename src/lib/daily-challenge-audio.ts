import type { AudioPlayer } from 'expo-audio';

import { waitForAudioLoaded } from '@/src/lib/audio-playback';

export const DAILY_CHALLENGE_AUDIO_TIMEOUT_MS = 60_000;
type AudioState = 'idle' | 'loading' | 'playing';
type ResolveAudio = (signal: AbortSignal) => Promise<string>;

/** One prepared clip per question; preloading never activates playback. */
export function createDailyChallengeAudio({ createPlayer, activate, onState, timeoutMs = DAILY_CHALLENGE_AUDIO_TIMEOUT_MS }: {
  createPlayer: (url: string) => AudioPlayer;
  activate: () => Promise<void>;
  onState: (state: AudioState) => void;
  timeoutMs?: number;
}) {
  let generation = 0;
  let playRequest = 0;
  let resolveAudio: ResolveAudio | null = null;
  let preparation: Promise<AudioPlayer | null> | null = null;
  let controller: AbortController | null = null;
  let cancelPreparation: (() => void) | null = null;
  let player: AudioPlayer | null = null;
  let subscription: { remove: () => void } | null = null;
  let state: AudioState = 'idle';
  let finished = false;
  const setState = (value: AudioState) => { state = value; onState(value); };

  const pause = () => {
    playRequest += 1;
    player?.pause();
    setState('idle');
  };
  const clear = () => {
    generation += 1;
    pause();
    cancelPreparation?.(); cancelPreparation = null;
    controller?.abort(); controller = null;
    subscription?.remove(); subscription = null;
    player?.remove(); player = null;
    preparation = null;
    resolveAudio = null;
    finished = false;
  };
  const prepare = () => {
    if (preparation) return preparation;
    if (!resolveAudio) return Promise.resolve(null);
    const resolve = resolveAudio;
    const currentGeneration = generation;
    const abort = new AbortController();
    controller = abort;
    const isCurrent = () => generation === currentGeneration && !abort.signal.aborted;
    let ownedPlayer: AudioPlayer | null = null;
    let timer: ReturnType<typeof setTimeout>;
    const cancelled = new Promise<null>((resolve) => { cancelPreparation = () => resolve(null); });
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        abort.abort();
        reject(new Error('Audio is taking too long to load. Check your connection and tap play to try again.'));
      }, timeoutMs);
    });
    const load = async () => {
      const url = await resolve(abort.signal);
      if (!isCurrent()) return null;
      ownedPlayer = createPlayer(url);
      player = ownedPlayer;
      const ready = ownedPlayer;
      subscription = ready.addListener('playbackStatusUpdate', (status) => {
        if (isCurrent() && player === ready && status.didJustFinish) {
          finished = true;
          setState('idle');
        }
      });
      if (!await waitForAudioLoaded(ready, isCurrent, timeoutMs)) return null;
      return isCurrent() ? ready : null;
    };
    preparation = Promise.race([load(), deadline, cancelled]).catch((error) => {
      if (generation !== currentGeneration) return null;
      abort.abort();
      subscription?.remove(); subscription = null;
      ownedPlayer?.remove(); player = null;
      preparation = null;
      throw error;
    }).finally(() => clearTimeout(timer));
    return preparation;
  };

  return {
    setSource(resolve: ResolveAudio) {
      clear();
      resolveAudio = resolve;
      // A failed preload stays silent; tapping play retries it.
      void prepare().catch(() => undefined);
    },
    async toggle() {
      if (state === 'playing') { pause(); return; }
      if (state === 'loading') return;
      const request = ++playRequest;
      setState('loading');
      try {
        const ready = await prepare();
        if (!ready || request !== playRequest) return;
        await activate();
        if (request !== playRequest) return;
        if (finished) { await ready.seekTo(0); finished = false; }
        if (request !== playRequest) return;
        ready.play();
        setState('playing');
      } catch (error) {
        if (request !== playRequest) return;
        setState('idle');
        throw error;
      }
    },
    pause,
    clear,
  };
}
