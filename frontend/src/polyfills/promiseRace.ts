/*
What it is:
Promise.race runs multiple promises in parallel and settles as soon as the FIRST promise settles (whether it resolves OR rejects).

How the code works:
1. Loop through every item in `promises`.
2. Wrap each item in `Promise.resolve(item)` and attach `.then(resolve, reject)`.
3. A Promise can only settle once, so whichever promise finishes first wins and determines the outcome; all later ones are ignored.
*/

export function promiseRace<T>(promises: Iterable<T | PromiseLike<T>>): Promise<T> {
  return new Promise((resolve, reject) => {
    for (const item of promises) {
      Promise.resolve(item).then(resolve, reject);
    }
  });
}

// --- Runnable Example ---
const r1 = new Promise<string>((res) => setTimeout(() => res("slow"), 500));
const r2 = new Promise<string>((res) => setTimeout(() => res("fast"), 100));

promiseRace([r1, r2])
  .then((res) => console.log("promiseRace result:", res))
  .catch((err) => console.error("promiseRace error:", err));
