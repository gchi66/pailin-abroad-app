// Drain pending session changes before another owner starts recording.
export function createAudioPlaybackGate() {
  let generation = 0;
  let pending: Promise<void> = Promise.resolve();
  return {
    run(task: (isCurrent: () => boolean) => Promise<void>) {
      const request = ++generation;
      const isCurrent = () => request === generation;
      const result = pending.then(async () => {
        if (isCurrent()) await task(isCurrent);
      });
      pending = result.catch(() => undefined);
      return result;
    },
    stop() {
      generation += 1;
      return pending;
    },
  };
}
