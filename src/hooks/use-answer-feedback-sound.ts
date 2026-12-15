import { useCallback, useEffect, useMemo } from 'react';
import { useAudioPlayer } from 'expo-audio';

import correctFeedbackSound from '@/assets/audio/correct-sound-effect.mp3';
import incorrectFeedbackSound from '@/assets/audio/wrong-sound-effect.mp3';
import { activatePlaybackAudioSession } from '@/src/lib/audio-session';
import { createAudioPlaybackGate } from '@/src/lib/audio-playback-gate';

export function useAnswerFeedbackSound() {
  const gate = useMemo(() => createAudioPlaybackGate(), []);
  const correctPlayer = useAudioPlayer(correctFeedbackSound, {
    downloadFirst: true,
    keepAudioSessionActive: true,
  });
  const incorrectPlayer = useAudioPlayer(incorrectFeedbackSound, {
    downloadFirst: true,
    keepAudioSessionActive: true,
  });

  useEffect(() => () => { void gate.stop(); }, [gate]);

  const play = useCallback((isCorrect: boolean) => gate.run(async (isCurrent) => {
    const player = isCorrect ? correctPlayer : incorrectPlayer;
    try {
      await activatePlaybackAudioSession();
      if (!isCurrent()) return;
      const loadStartedAt = Date.now();
      while (!player.isLoaded && Date.now() - loadStartedAt < 1500) {
        await new Promise((resolve) => setTimeout(resolve, 25));
        if (!isCurrent()) return;
      }
      if (!player.isLoaded) {
        console.warn('[Answer Feedback] Sound did not finish loading', { isCorrect });
        return;
      }
      player.volume = 1;
      await player.seekTo(0);
      if (!isCurrent()) return;
      player.play();
    } catch (error) {
      console.warn('[Answer Feedback] Could not play sound', error);
    }
  }), [correctPlayer, incorrectPlayer, gate]);

  const stop = useCallback(async () => {
    const drained = gate.stop();
    correctPlayer.pause();
    incorrectPlayer.pause();
    await drained;
  }, [correctPlayer, incorrectPlayer, gate]);

  return useMemo(() => Object.assign(play, { stop }), [play, stop]);
}
