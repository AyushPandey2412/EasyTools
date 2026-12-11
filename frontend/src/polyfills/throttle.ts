/*
What it is:
Throttle ensures a function runs AT MOST once every `limitMs` milliseconds, no matter how many times it is triggered.
Common use case: scroll or resize listeners.

How the code works:
1. Keep an `inThrottle` boolean flag in a closure.
2. If `inThrottle` is `true`, ignore the call (`return`).
3. Otherwise, run `fn(...args)` immediately, set `inThrottle = true`, and reset it back to `false` after `limitMs`.
*/

export function throttle<T extends (...args: never[]) => void>(
  fn: T,
  limitMs: number
): (...args: Parameters<T>) => void {
  let inThrottle = false;

  return (...args: Parameters<T>) => {
    if (inThrottle) return;

    fn(...args);
    inThrottle = true;

    setTimeout(() => {
      inThrottle = false;
    }, limitMs);
  };
}

// --- Runnable Example ---
const logScroll = throttle((pos: number) => {
  console.log("Scroll position:", pos);
}, 500);

logScroll(10); // Runs immediately
logScroll(20); // Ignored (within 500ms)
logScroll(30); // Ignored (within 500ms)
