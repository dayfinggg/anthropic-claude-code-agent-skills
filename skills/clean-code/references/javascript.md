# JavaScript

Read the runtime and its version from the `engines` field and `type` in `package.json`, or from `node --version`. Use the project's module system throughout, either `import` or `require`.

## Pitfalls

- Declare with `const`, or with `let` when the name is reassigned, in place of `var`.
- Compare with `===` and `!==`. The one useful loose comparison is `value == null`, which is true for both `null` and `undefined`.
- `||` replaces every falsy value, including `0` and `""`. Use `??` when only `null` and `undefined` should fall back, and `?.` to read through a value that may be missing.
- `for...in` walks the keys of an object, inherited ones included. Iterate arrays with `for...of` or the array methods.
- Throw `Error` objects, because a thrown string has no stack trace. When you catch and throw a new error, pass the original as `new Error(message, { cause: error })`.
- Await, return or `catch` every promise. Start independent operations together and await them with `Promise.all`, since an `await` inside a loop runs them one after another.
- Leave built-in prototypes unchanged. Copy with spread syntax, or with `structuredClone` for nested data.
- Call functions directly in place of `eval` or `new Function` on strings.
- Parse numbers with `Number()` or `Number.parseInt(text, 10)`, and check the result with `Number.isNaN`. `Number()` turns an empty or blank string into `0`, so reject blank input before you convert it.
- `sort()`, `reverse()` and `splice()` change the array in place. Use `toSorted()`, `toReversed()` and `toSpliced()` for a changed copy.
- Use named exports, so every importer uses the same name.

## Tools

When the project defines none, lint with `eslint` and a flat `eslint.config.js`, because ESLint 10 no longer reads `.eslintrc` files. Format with `prettier`, check that a file parses with `node --check`, and run the tests with the runner in the `scripts` of `package.json`, or with the built-in `node --test` when the project has no runner.
