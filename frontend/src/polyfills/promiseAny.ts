/*
What it is:
Promise.any runs multiple promises in parallel and resolves as soon as the FIRST promise SUCCEEDS.
It only rejects (with an AggregateError) if EVERY single promise fails.

How the code works:
1. If the input is empty, reject immediately with `AggregateError`.
2. For each item:
   - On success: call `resolve(value)` right away (first success wins).
   - On failure: save the error at `errors[index]` and increment `rejectedCount`.
3. Only when `rejectedCount === items.length` (all failed), reject with `new AggregateError(errors, ...)`.
*/

export function promiseAny<T>(promises: Iterable<T | PromiseLike<T>>): Promise<T> {
  return new Promise((resolve, reject) => {
    const items = Array.from(promises);
    if (items.length === 0) {
      reject(new AggregateError([], "All promises were rejected"));
      return;
    }

    const errors: unknown[] = new Array(items.length);
    let rejectedCount = 0;

    items.forEach((item, index) => {
      Promise.resolve(item).then(
        (value) => {
          resolve(value);
        },
        (reason) => {
          errors[index] = reason;
          rejectedCount += 1;
          if (rejectedCount === items.length) {
            reject(new AggregateError(errors, "All promises were rejected"));
          }
        }
      );
    });
  });
}

// --- Runnable Example ---
const a1 = Promise.reject("err 1");
const a2 = new Promise<string>((res) => setTimeout(() => res("winner"), 200));

promiseAny([a1, a2])
  .then((res) => console.log("promiseAny result:", res))
  .catch((err) => console.error("promiseAny error:", err));
