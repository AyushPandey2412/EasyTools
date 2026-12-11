/*
What it is:
Promise.allSettled runs multiple promises in parallel and waits until ALL of them finish (whether they succeed or fail). It NEVER rejects.

How the code works:
1. Convert the iterable into an array (`items`). If empty, resolve `[]` right away.
2. Pre-allocate `results` to preserve input order.
3. For each item:
   - On success: store `{ status: "fulfilled", value }` at `results[index]`.
   - On failure: store `{ status: "rejected", reason }` at `results[index]`.
4. Increment `settled` in both cases; once `settled === items.length`, resolve with `results`.
*/

export type SettledResult<T> =
  | { status: "fulfilled"; value: T }
  | { status: "rejected"; reason: unknown };

export function promiseAllSettled<T>(
  promises: Iterable<T | PromiseLike<T>>
): Promise<SettledResult<T>[]> {
  return new Promise((resolve) => {
    const items = Array.from(promises);
    if (items.length === 0) {
      resolve([]);
      return;
    }

    const results: SettledResult<T>[] = new Array(items.length);
    let settled = 0;

    items.forEach((item, index) => {
      Promise.resolve(item).then(
        (value) => {
          results[index] = { status: "fulfilled", value };
          settled += 1;
          if (settled === items.length) {
            resolve(results);
          }
        },
        (reason) => {
          results[index] = { status: "rejected", reason };
          settled += 1;
          if (settled === items.length) {
            resolve(results);
          }
        }
      );
    });
  });
}

// --- Runnable Example ---
const s1 = Promise.resolve("ok");
const s2 = Promise.reject("failed");

promiseAllSettled([s1, s2]).then((res) =>
  console.log("promiseAllSettled result:", res)
);
