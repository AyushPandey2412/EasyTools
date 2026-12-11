/*
Interview Question: Implement deepClone

Requirements:
- Write a function `deepClone<T>(value: T): T` that creates a deep copy of any JavaScript value.
- Do NOT use `structuredClone()` or `JSON.parse(JSON.stringify(...))`.
- Must handle:
  - Primitives (number, string, boolean, null, undefined)
  - Nested objects
  - Nested arrays
- Bonus: Handle circular references without infinite recursion (using a WeakMap).

Examples:
- Mutating a nested property on the cloned object must NOT affect the original object.
*/

export function deepClone<T>(value: T): T {
  // Write your implementation here
  return value;
}

// --- Test Cases ---
const original = {
  name: "EasyTools",
  tags: ["react", "nextjs"],
  meta: { version: 1, nested: { active: true } },
};

const cloned = deepClone(original);
cloned.tags.push("typescript");
cloned.meta.nested.active = false;

console.log("Original:", original); // Should NOT have "typescript" or active: false
console.log("Cloned:", cloned);
