/*
What it is:
A Sliding Window Rate Limiter restricts an action to at most `maxRequests` within any `windowMs` time window.
Common use case: protecting APIs from too many requests per second.

How the code works:
1. Store the `Date.now()` timestamp of each allowed request in `timestamps`.
2. On each new call, remove old timestamps from the front (`timestamps.shift()`) that are older than `windowMs`.
3. If `timestamps.length < maxRequests`, record `now` and return `true` (allowed); otherwise return `false` (rate limited).
*/

export function createRateLimiter(maxRequests: number, windowMs: number) {
  const timestamps: number[] = [];

  return function allowRequest(): boolean {
    const now = Date.now();

    // Drop timestamps outside the current sliding window
    while (timestamps.length > 0 && now - timestamps[0] >= windowMs) {
      timestamps.shift();
    }

    if (timestamps.length < maxRequests) {
      timestamps.push(now);
      return true;
    }

    return false;
  };
}

// --- Runnable Example ---
const allowApiCall = createRateLimiter(3, 1000); // Max 3 calls per 1000ms

console.log("Call 1:", allowApiCall()); // true
console.log("Call 2:", allowApiCall()); // true
console.log("Call 3:", allowApiCall()); // true
console.log("Call 4:", allowApiCall()); // false (rate limited)
