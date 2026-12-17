import type { AudioPlayer } from 'expo-audio';

/** Wait for a clip to be ready before starting it, especially short downloaded clips. */
export async function waitForAudioLoaded(player: AudioPlayer, isCurrent: () => boolean = () => true, timeoutMs = 15000) {
  const startedAt = Date.now();
  while (isCurrent() && !player.isLoaded) {
    if (Date.now() - startedAt >= timeoutMs) throw new Error('Audio could not finish loading. Please try again.');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return isCurrent();
}
