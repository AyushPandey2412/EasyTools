/*
Interview Question: Implement Array.prototype.flat (myFlat)

Requirements:
- Write a function `myFlat(arr, depth = 1)` that flattens a nested array up to `depth` levels.
- Do NOT use the built-in `Array.prototype.flat()` or `flatMap()`.
- Default `depth` should be `1`.
- Support `Infinity` as `depth` to completely flatten deeply nested arrays.

Examples:
- myFlat([1, [2, 3], [4, [5]]])       -> [1, 2, 3, 4, [5]]
- myFlat([1, [2, 3], [4, [5]]], 2)    -> [1, 2, 3, 4, 5]
- myFlat([1, [2, [3, [4]]]], Infinity)-> [1, 2, 3, 4]
*/

// export function myFlat(arr: unknown[], depth = 1): unknown[] {


// const result: unknown[] = [];

// arr.forEach((item)=>{
//   if(Array.isArray(item)){
//   item.forEach((nested)=>{
// result.push(nested)
//   })
//   }
//   else {
//     result.push(item)
//   }
// })

// return result
// }


export function myFlat(arr: unknown[], depth = 1): unknown[] {
  const result: unknown[] = [];

  arr.forEach((item) => {
    if (Array.isArray(item) && depth > 0) {
      const flattened = myFlat(item, depth - 1);
      result.push(...flattened);
    } else {
      result.push(item);
    }
  });

  return result;
}



// --- Test Cases ---
console.log("Test 1:", myFlat([1, [2, 3], [4, [5]]],2));
console.log("Test 2:", myFlat([1, [2, 3], [4, [5]]], 2));
console.log("Test 3:", myFlat([1, [2, [3, [4]]]], Infinity));




