/*
What it is:
Promise.all runs multiple promises in parallel and waits until ALL of them succeed.
- If all succeed: returns an array of results in the SAME order as the input array.
- If ANY one fails: rejects immediately with that first error.

How the code works:
1. Convert the iterable into an array (`items`). If empty, resolve `[]` right away.
2. Pre-allocate `results` with the same length so we can store each result at its original `index` (preserving order even if a later promise finishes faster).
3. Track `completed` count. Once `completed === items.length`, resolve with `results`.
4. If any promise rejects, call `reject(reason)` immediately.
*/

export function promiseAll<T>(promises: Iterable<T | PromiseLike<T>>): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const items = Array.from(promises);
    if (items.length === 0) {
      resolve([]);
      return;
    }

    const results: T[] = new Array(items.length);
    let completed = 0;

    items.forEach((item, index) => {
      Promise.resolve(item).then(
        (value) => {
          results[index] = value;
          completed += 1;
          if (completed === items.length) {
            resolve(results);
          }
        },
        (reason) => {
          reject(reason);
        }
      );
    });
  });
}

// --- Runnable Example ---
const p1 = Promise.resolve(1);
const p2 = new Promise<number>((res) => setTimeout(() => res(2), 300));
const p3 = Promise.resolve(3);

promiseAll([p1, p2, p3])
  .then((res) => console.log("promiseAll result:", res))
  .catch((err) => console.error("promiseAll error:", err));
