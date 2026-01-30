# CLAUDE.md

This is a TypeScript project using Bun as runtime. Plugins are written in TypeScript and follow the opencode plugin API.

## Project Structure

- `plugins/` — OpenCode plugins (TypeScript)
- `vendors/opencode/` — OpenCode source (read-only reference)
- `specs/` — Task specifications
- `logs/` — Generated conversation logs (gitignored)

## Build & Run

```bash
# No build step; Bun runs TypeScript directly
bun run plugins/log-conversation.ts
```

## Style Guide

### Immutability

Prefer `const` over `let`. Use ternaries, early returns, or IIFE to avoid `let`.

```ts
// good
const value = condition ? 1 : 2

// good — IIFE for complex initialization
const result = (() => {
  if (a) return x
  if (b) return y
  return z
})()

// bad
let value
if (condition) value = 1
else value = 2
```

### Control Flow

Prefer early returns. Avoid `else` blocks entirely.

```ts
// good
function process(input: string) {
  if (!input) return undefined
  return input.trim()
}

// bad
function process(input: string) {
  if (!input) return undefined
  else return input.trim()
}
```

### Naming

Prefer single-word names. Multi-word only when truly necessary.

```ts
// good
const session = getSession(id)
const tokens = count(input)

// bad
const currentSession = getCurrentSession(sessionId)
const tokenCount = countTokens(userInput)
```

### Destructuring

Avoid unnecessary destructuring. Preserve context by accessing properties directly.

```ts
// good
const name = session.name
const id = session.id

// bad
const { name, id } = session
```

### Type Annotations

Rely on type inference. Only annotate when needed for exports, function signatures, or clarity.

```ts
// good — inferred
const sessions = new Map<string, SessionState>()
const count = 0

// good — explicit for function signatures
function getSession(id: string): SessionState | undefined {
  return sessions.get(id)
}

// bad — redundant annotation
const count: number = 0
const name: string = "hello"
```

### Type Imports

Always use `import type` for type-only imports. Keep them separate from value imports.

```ts
// good
import type { Plugin, Event } from "@opencode-ai/plugin"
import { z } from "zod"

// bad
import { Plugin, Event } from "@opencode-ai/plugin"
```

### No `any`

Never use `any`. Use `unknown` for truly unknown types, then narrow with type guards.

```ts
// good
function parse(input: unknown): string {
  if (typeof input !== "string") throw new Error("expected string")
  return input
}

// bad
function parse(input: any): string {
  return input
}
```

### Type Suppression

Never suppress type errors. No `as any`, `@ts-ignore`, `@ts-expect-error`.

If the type system is fighting you, the design is wrong — fix the types, not the errors.

### Discriminated Unions

Prefer discriminated unions over optional fields for variant types.

```ts
// good
type Result =
  | { type: "success"; data: string }
  | { type: "error"; message: string }

// bad
type Result = {
  type: string
  data?: string
  message?: string
}
```

### Error Handling

Avoid `try`/`catch` where possible. Prefer result types or let errors propagate naturally.

```ts
// good — let it propagate
async function read(path: string) {
  const content = await Bun.file(path).text()
  return content
}

// good — result type when recovery is needed
function parse(input: string): { ok: true; data: Config } | { ok: false; error: string } {
  const result = schema.safeParse(JSON.parse(input))
  if (!result.success) return { ok: false, error: result.error.message }
  return { ok: true, data: result.data }
}

// bad — catch-and-rethrow is noise
async function read(path: string) {
  try {
    return await Bun.file(path).text()
  } catch (e) {
    throw new Error(`Failed to read: ${path}`, { cause: e })
  }
}
```

### Functions

Keep things in one function unless the extracted piece is composable or reusable. Small focused utility functions are fine.

```ts
// good — utility is reusable
function lazy<T>(fn: () => T) {
  let value: T | undefined
  let loaded = false
  return (): T => {
    if (loaded) return value as T
    loaded = true
    value = fn()
    return value
  }
}

// bad — extracting one-off logic just for "clean code"
function validateAndTransformName(name: string) { ... }
function validateAndTransformEmail(email: string) { ... }
// when they're only called once and differ significantly
```

### Runtime Validation

Use Zod for runtime data validation at boundaries (user input, API responses, config files).

```ts
import { z } from "zod"

const Config = z.object({
  port: z.number().default(3000),
  host: z.string().default("localhost"),
})

type Config = z.infer<typeof Config>
```

### Module Organization

One concept per file. Re-export from `index.ts` when building a package.

```ts
// util/lazy.ts — single concept
export function lazy<T>(fn: () => T) { ... }

// util/index.ts — re-export
export { lazy } from "./lazy"
export { iife } from "./iife"
```

### Bun APIs

Prefer Bun-native APIs over Node.js equivalents when available.

```ts
// good
const content = await Bun.file("config.json").text()
const data = await Bun.file("data.json").json()

// avoid when Bun alternative exists
import { readFile } from "fs/promises"
const content = await readFile("config.json", "utf-8")
```

### Interfaces vs Types

Prefer `type` for data shapes. Use `interface` only when declaration merging or `extends` is needed.

```ts
// good
type SessionState = {
  id: string
  tokens: number
}

// good — interface when extending
interface Hooks {
  event?: (input: { event: Event }) => Promise<void>
}
```

### Readonly

Use `readonly` for properties that should not be mutated after construction.

```ts
// good
class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly data: unknown,
  ) {
    super(code)
  }
}
```

### Async / Promises

Prefer `async`/`await` over raw Promise chains. Never mix `.then()` and `await`.

```ts
// good
async function load() {
  const config = await readConfig()
  const data = await fetchData(config.url)
  return data
}

// bad
function load() {
  return readConfig().then((config) => {
    return fetchData(config.url).then((data) => data)
  })
}
```

### Nullish Handling

Prefer nullish coalescing (`??`) and optional chaining (`?.`) over manual checks.

```ts
// good
const port = config.port ?? 3000
const name = user?.profile?.name

// bad
const port = config.port !== null && config.port !== undefined ? config.port : 3000
const name = user && user.profile && user.profile.name
```

## Testing

- Avoid mocks. Test actual implementations.
- Do not duplicate logic into tests — test behavior, not internals.
- Use `bun test` as the test runner.
