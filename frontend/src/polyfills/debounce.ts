/*
What it is:
Debounce delays running a function until `delayMs` milliseconds have passed WITHOUT any new calls.
Common use case: search input (wait until the user stops typing before calling the API).

How the code works:
1. Keep `timerId` in a closure so it persists between calls.
2. Every time the returned function is called, cancel the previous timer (`clearTimeout(timerId)`).
3. Start a new `setTimeout` for `delayMs`—so `fn(...args)` only runs after calls pause for `delayMs`.
*/

export function debounce<T extends (...args: never[]) => void>(
  fn: T,
  delayMs: number
): (...args: Parameters<T>) => void {
  let timerId: ReturnType<typeof setTimeout> | null = null;

  return (...args: Parameters<T>) => {
    if (timerId) {
      clearTimeout(timerId);
    }
    timerId = setTimeout(() => {
      fn(...args);
    }, delayMs);
  };
}

// --- Runnable Example ---
const logSearch = debounce((query: string) => {
  console.log("Searching for:", query);
}, 300);

logSearch("r");
logSearch("re");
logSearch("react"); // Only "react" runs after 300ms
