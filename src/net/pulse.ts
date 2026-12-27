/**
 * Calls `beat` every `ms`, also while the tab is hidden or covered by another window. Browsers stop drawing there and slow
 * down the timers of the page, but not those of a worker. Returns the way to stop it.
 */
export function pulse(ms: number, beat: () => void): () => void {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: "text/javascript" }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = beat;
    return () => worker.terminate();
  } catch {
    const timer = setInterval(beat, ms);
    return () => clearInterval(timer);
  }
}
