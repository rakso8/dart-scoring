import { useEffect } from 'react';

/** Keeps the screen on while the component is shown, where the phone allows it. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let done = false;

    const request = async () => {
      if (done || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock?.request('screen');
        if (done) await next?.release();
        else lock = next ?? null;
      } catch {
        // Refused, for example at low battery. Tried again at the next tap.
      }
    };
    void request();
    // The phone drops it whenever the app is in the background.
    document.addEventListener('visibilitychange', request);
    document.addEventListener('pointerup', request);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', request);
      document.removeEventListener('pointerup', request);
      void lock?.release();
    };
  }, []);
}
