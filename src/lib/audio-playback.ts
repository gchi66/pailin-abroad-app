import type { AudioPlayer } from 'expo-audio';

/** Wait for a clip to be ready before starting it, especially short downloaded clips. */
export async function waitForAudioLoaded(player: AudioPlayer, isCurrent: () => boolean = () => true) {
  const startedAt = Date.now();
  while (isCurrent() && !player.isLoaded) {
    if (Date.now() - startedAt >= 15000) throw new Error('Audio could not finish loading. Please try again.');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return isCurrent();
}
