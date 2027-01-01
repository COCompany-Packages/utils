# Decorator Pattern (`decorator.ts`)

> **Language:** **English** | [Español](./decorator.es.md) · [All Patterns](../../src/patterns/README.md)

Functional Decorator combinators (`decorate`, `withBeforeAfter`, `withMemoize`, `withTiming`), a cross-file named decorator registry (`createDecoratorRegistry`), and strict **TC39 Stage 3 Decorator** type helpers (`ClassDecoratorFn`, `MethodDecoratorFn`, `FieldDecoratorFn`, `GetterDecoratorFn`, `SetterDecoratorFn`, `AccessorDecoratorFn`, `DecoratorFactory`, `DecoratorMetadata`, `AnyDecoratorContext`).

---

## Purpose & When to Use

The Decorator pattern dynamically wraps functions or class members with cross-cutting behaviors—such as caching, timing, logging, auditing, and argument validation—without modifying the original implementation or introducing rigid inheritance hierarchies.

`decorator.ts` covers three layers:
1. **Functional Decorators (`decorate`, `withBeforeAfter`, `withMemoize`, `withTiming`)** — Pure higher-order function wrappers that preserve argument and return types, support synchronous and async (`Promise`) timing via TC39 `Temporal.Now.instant()`, and provide collision-safe memoization.
2. **Cross-File Decorator Registry (`createDecoratorRegistry`)** — Shared registry of named functional decorators that feature modules register independently and consumers compose via `.apply(fn, ["memoize", "timing"])`.
3. **TC39 Stage 3 Decorator Types** — Zero-runtime-cost TypeScript helper types aligned with the standard ECMAScript Stage 3 decorator contexts.

**Use this pattern when:**
- You want to layer reusable cross-cutting concerns (memoization, telemetry, auditing, metrics) around functions in a composable order.
- Multiple modules contribute reusable behavior wrappers to a shared catalog.
- You author standard TC39 Stage 3 class, method, field, getter, setter, or auto-accessor decorators and want concise strict signatures.

**Avoid or combine with alternatives when:**
- You need to intercept arbitrary property reads, writes, or `delete` operations on an entire object — use [`Proxy`](./proxy.md).
- Each step transforms data into a different output type — use `createPipeline` (`pipeline.ts`).

---

## Import

```ts
import {
    // Functional decorator combinators
    decorate,
    withBeforeAfter,
    withMemoize,
    withTiming,
    type FunctionDecorator,
    // Cross-file decorator registry
    createDecoratorRegistry,
    type AnyFunctionDecorator,
    type CreateDecoratorRegistryOptions,
    type DecoratorRegistry,
    // TC39 Stage 3 decorator type helpers
    type ClassDecoratorFn,
    type MethodDecoratorFn,
    type FieldDecoratorFn,
    type GetterDecoratorFn,
    type SetterDecoratorFn,
    type AccessorDecoratorFn,
    type DecoratorFactory,
    type DecoratorMetadata,
    type AnyDecoratorContext,
} from "@co-company/utils/patterns";
```

---

## API Reference

### Functional Decorator Types & Combinators

| Symbol | Parameters / Signature | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `FunctionDecorator<TArgs, TResult>` | `(fn: (...args: TArgs) => TResult) => (...args: TArgs) => TResult` | — | — | Higher-order function signature that wraps a function while preserving its arguments and return type. |
| `decorate<TArgs, TResult>(fn, ...decorators)` | `fn: (...args: TArgs) => TResult`<br>`...decorators: readonly FunctionDecorator<TArgs, TResult>[]` | *(empty decorators returns `fn`)* | `(...args: TArgs) => TResult` | Applies decorators left-to-right via `reduce`: `decorate(fn, d1, d2)` evaluates `d2(d1(fn))`, making the **last** decorator the outermost wrapper (runs first on call entry, last on return). |
| `withBeforeAfter<TArgs, TResult>(hooks)` | `hooks: { readonly before?: (...args: TArgs) => void; readonly after?: (result: TResult, ...args: TArgs) => void }` | `before = undefined`<br>`after = undefined` | `FunctionDecorator<TArgs, TResult>` | Runs `hooks.before?.(...args)` before calling `fn`, and `hooks.after?.(result, ...args)` synchronously after `fn` returns (skipped if `fn` throws; for async functions `result` is the returned `Promise`). |
| `withMemoize<TArgs, TResult>(keyOf?)` | `keyOf?: (...args: TArgs) => string` | Built-in structural + reference key serializer (`defaultMemoKey`) | `FunctionDecorator<TArgs, TResult>` | Caches return values in an internal `Map<string, TResult>`. The default key serializer safely handles `undefined`, `null`, `NaN`, `-0`, `±Infinity`, `bigint`, `symbol`, sorted plain objects, arrays, circular references, `.toJSON()` objects, functions, and class instances (by `WeakMap` identity). |
| `withTiming<TArgs, TResult>(onMeasured)` | `onMeasured: (durationMs: number, ...args: TArgs) => void` | *(required)* | `FunctionDecorator<TArgs, TResult>` | Measures execution duration in milliseconds using TC39 `Temporal.Now.instant().epochNanoseconds` (zero `Date`). Fires in `finally` for sync functions (even on throw) and attaches `.finally(...)` when `fn` returns a `Promise`, measuring full async settlement time. |

### TC39 Stage 3 Decorator Type Helpers

| Type | Generic Defaults | Signature | Purpose |
| :--- | :--- | :--- | :--- |
| `ClassDecoratorFn<T>` | `T extends abstract new (...args: never[]) => unknown` | `(target: T, context: ClassDecoratorContext<T>) => T \| void` | Type for Stage 3 class decorators. |
| `MethodDecoratorFn<This, Args, Return>` | `This = unknown`, `Args = unknown[]`, `Return = unknown` | `(target: (this: This, ...args: Args) => Return, context: ClassMethodDecoratorContext<...>) => ((this: This, ...args: Args) => Return) \| void` | Type for Stage 3 class method decorators. |
| `FieldDecoratorFn<This, Value>` | `This = unknown`, `Value = unknown` | `(target: undefined, context: ClassFieldDecoratorContext<This, Value>) => ((this: This, initialValue: Value) => Value) \| void` | Type for Stage 3 class field initializer decorators. |
| `GetterDecoratorFn<This, Value>` | `This = unknown`, `Value = unknown` | `(target: (this: This) => Value, context: ClassGetterDecoratorContext<This, Value>) => ((this: This) => Value) \| void` | Type for Stage 3 getter decorators. |
| `SetterDecoratorFn<This, Value>` | `This = unknown`, `Value = unknown` | `(target: (this: This, value: Value) => void, context: ClassSetterDecoratorContext<This, Value>) => ((this: This, value: Value) => void) \| void` | Type for Stage 3 setter decorators. |
| `AccessorDecoratorFn<This, Value>` | `This = unknown`, `Value = unknown` | `(target: ClassAccessorDecoratorTarget<This, Value>, context: ClassAccessorDecoratorContext<This, Value>) => ClassAccessorDecoratorResult<This, Value> \| void` | Type for Stage 3 auto-`accessor` decorators. |
| `DecoratorFactory<TArgs, TDecorator>` | *(required)* | `(...args: TArgs) => TDecorator` | Generic factory returning a configured decorator. |
| `DecoratorMetadata` | — | `Record<PropertyKey, unknown>` | Typed metadata map compatible with `context.metadata`. |
| `AnyDecoratorContext` | — | Union of all 6 Stage 3 `*DecoratorContext` interfaces | Context union for generic decorator utilities. |

### Cross-File Registry Types & Factory

| Symbol | Parameters / Properties | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `AnyFunctionDecorator` | `FunctionDecorator<readonly unknown[], unknown>` | — | — | Type-erased decorator alias stored inside `DecoratorRegistry`. |
| `CreateDecoratorRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined }` | `{}` (`allowOverwrite = true`) | — | Controls duplicate key handling in `createDecoratorRegistry`. |
| `createDecoratorRegistry<TKey>(initial?, options?)` | `initial?: Partial<Record<TKey, AnyFunctionDecorator>>`<br>`options?: CreateDecoratorRegistryOptions` | `initial = {}`<br>`options = {}` (`allowOverwrite = true`) | `DecoratorRegistry<TKey>` | Creates a named registry of functional decorators for cross-file composition. |

### `DecoratorRegistry<TKey>` Methods

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `register(key, decorator)` | `key: TKey`<br>`decorator: FunctionDecorator<TArgs, TResult>` | `DecoratorRegistry<TKey>` | Registers a decorator under `key` and returns the registry for chaining. Throws `Error('Decorator "<key>" is already registered')` if `allowOverwrite` is `false` and `key` already exists. |
| `unregister(key)` | `key: TKey` | `boolean` | Removes `key` from the registry. Returns `true` if removed, `false` otherwise. |
| `has(key)` | `key: string` | `key is TKey` | Type guard checking whether `key` is registered. |
| `keys()` | *(none)* | `readonly TKey[]` | Returns registered keys in insertion order. |
| `resolve(key)` | `key: TKey` | `AnyFunctionDecorator` | Returns the decorator for `key`. Throws `Error('No decorator registered for key "<key>"')` if missing. |
| `apply(fn, keys)` | `fn: (...args: TArgs) => TResult`<br>`keys: readonly TKey[]` | `(...args: TArgs) => TResult` | Resolves every key in `keys` (throwing if any is unregistered) and wraps `fn` via `decorate(fn, ...resolved)` (left-to-right, last key outermost). |
| `clear()` | *(none)* | `void` | Removes all registered decorators. |

---

## Standalone Usage Example

```ts
import {
    decorate,
    withBeforeAfter,
    withMemoize,
    withTiming,
} from "@co-company/utils/patterns";

interface ShippingQuoteInput {
    readonly originZip: string;
    readonly destinationZip: string;
    readonly weightGrams: number;
}

const auditEvents: string[] = [];

// Composition order: withMemoize (innermost) -> withBeforeAfter -> withTiming (outermost)
// Because withTiming is outermost, it measures both cache hits and cache misses.
const calculateShippingCents = decorate(
    (input: ShippingQuoteInput): number => {
        const zoneFactor = input.originZip.slice(0, 2) === input.destinationZip.slice(0, 2) ? 1 : 2;
        return 450 + Math.ceil(input.weightGrams / 100) * 75 * zoneFactor;
    },
    withMemoize((input) => `${input.originZip}->${input.destinationZip}:${input.weightGrams}`),
    withBeforeAfter({
        before: (input) => {
            auditEvents.push(`quote:start:${input.originZip}->${input.destinationZip}`);
        },
        after: (cents) => {
            auditEvents.push(`quote:done:${cents}c`);
        },
    }),
    withTiming((durationMs, input) => {
        auditEvents.push(
            `quote:timing:${input.weightGrams}g=${durationMs.toFixed(3)}ms@${Temporal.Now.instant().toString()}`,
        );
    }),
);

const firstCall = calculateShippingCents({
    originZip: "10001",
    destinationZip: "94107",
    weightGrams: 850,
}); // 1800 (computed)

const secondCall = calculateShippingCents({
    originZip: "10001",
    destinationZip: "94107",
    weightGrams: 850,
}); // 1800 (served from memoize cache)
```

---

## Multi-File Registration & Access Example

Centralize reusable decorators in a shared `DecoratorRegistry` so observability/caching modules register decorators once while feature modules apply named stacks to their functions.

### `registry.ts`

```ts
import { createDecoratorRegistry } from "@co-company/utils/patterns";

export type AppDecoratorKey = "memoize" | "timing" | "audit";

// Shared decorator registry imported across feature modules
export const appDecorators = createDecoratorRegistry<AppDecoratorKey>();
```

### `feature-a.ts`

```ts
import { withBeforeAfter, withMemoize, withTiming } from "@co-company/utils/patterns";
import { appDecorators } from "./registry.js";

/** Registers cross-cutting decorators during application startup. */
export function registerObservabilityDecorators(
    emitMetric: (metric: { readonly name: string; readonly durationMs: number; readonly at: string }) => void,
    logAudit: (message: string) => void,
): void {
    appDecorators
        .register("memoize", withMemoize())
        .register(
            "audit",
            withBeforeAfter({
                before: (...args) => logAudit(`invoke args=${args.length}`),
                after: () => logAudit("invoke completed"),
            }),
        )
        .register(
            "timing",
            withTiming((durationMs) => {
                emitMetric({
                    name: "decorated.fn.duration_ms",
                    durationMs,
                    at: Temporal.Now.instant().toString(),
                });
            }),
        );
}
```

### `feature-b.ts`

```ts
import { appDecorators } from "./registry.js";

interface ExchangeRateQuery {
    readonly base: string;
    readonly quote: string;
}

/** Applies registered decorators by name without coupling to their implementations. */
export function createExchangeRateLookup() {
    const rawLookup = async (query: ExchangeRateQuery): Promise<number> => {
        if (query.base === query.quote) return 1;
        return query.base === "USD" && query.quote === "EUR" ? 0.92 : 1.08;
    };

    // Applied left-to-right: memoize wraps rawLookup, audit wraps memoize, timing is outermost
    return appDecorators.apply(rawLookup, ["memoize", "audit", "timing"]);
}
```

---

## Advanced / Variant Usage

### Async Timing, Collision-Safe Default Memoization, Strict Registry & Stage 3 Decorators

```ts
import {
    createDecoratorRegistry,
    createRegistry,
    createToken,
    decorate,
    withMemoize,
    withTiming,
    type DecoratorFactory,
    type DecoratorRegistry,
    type MethodDecoratorFn,
} from "@co-company/utils/patterns";

// 1. Default withMemoize handles bigint, NaN, -0, plain objects (sorted keys), and circular refs
const computeWeight = decorate(
    (payload: { readonly id: bigint; readonly factor: number }) =>
        Number(payload.id) * (Number.isNaN(payload.factor) ? 0 : payload.factor),
    withMemoize(), // Safe even with bigint and NaN (no JSON.stringify TypeError!)
);

computeWeight({ id: 42n, factor: Number.NaN }); // 0
computeWeight({ factor: Number.NaN, id: 42n }); // 0 (cache hit: keys are sorted)

// 2. Async Promise timing: withTiming waits for Promise settlement via .finally()
const durations: number[] = [];
const fetchInventory = decorate(
    async (sku: string): Promise<{ sku: string; checkedAt: string }> => {
        await Promise.resolve();
        return { sku, checkedAt: Temporal.Now.instant().toString() };
    },
    withTiming((durationMs) => {
        durations.push(durationMs);
    }),
);
await fetchInventory("SKU-778");

// 3. Strict DecoratorRegistry (allowOverwrite: false) + unregister + PatternRegistry integration
type SecurityDecoratorKey = "trace" | "redact";
const securityDecorators = createDecoratorRegistry<SecurityDecoratorKey>(
    {},
    { allowOverwrite: false },
);

securityDecorators.register(
    "trace",
    withTiming((ms) => console.debug(`security call: ${ms.toFixed(2)}ms`)),
);

// Throws: Error('Decorator "trace" is already registered')
// securityDecorators.register("trace", withMemoize());

// Explicit replacement requires unregister() first
securityDecorators.unregister("trace");
securityDecorators.register("trace", withMemoize());

const SecurityDecoratorsToken = createToken<DecoratorRegistry<SecurityDecoratorKey>>(
    "SecurityDecorators",
);
const container = createRegistry();
container.register(SecurityDecoratorsToken, securityDecorators);

// 4. Typed TC39 Stage 3 Method Decorator using DecoratorFactory & MethodDecoratorFn
const measureMethod: DecoratorFactory<[label: string], MethodDecoratorFn> =
    (label) =>
    (target, context) => {
        const methodName = String(context.name);
        return function (this: unknown, ...args: unknown[]) {
            const start = Temporal.Now.instant().epochNanoseconds;
            try {
                return target.apply(this, args);
            } finally {
                const elapsedMs =
                    Number(Temporal.Now.instant().epochNanoseconds - start) / 1_000_000;
                console.debug(`[${label}] ${methodName}: ${elapsedMs.toFixed(3)}ms`);
            }
        };
    };
```
