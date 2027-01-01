# Strategy (`strategy.ts`)

> **Language:** **English** | [Español](./strategy.es.md) · [All Patterns](../../src/patterns/README.md)

## Purpose & When to Use

The **Strategy** pattern encapsulates a family of interchangeable algorithms behind a single function signature (`StrategyFn<TInput, TOutput>`) and selects the active implementation at runtime via a strongly-typed `StrategyRegistry<TKey, TInput, TOutput>`.

Use this module when you need:

- **Eliminate sprawling `switch` / `if-else` chains**: replace conditional branching (pricing tiers, shipping calculators, tax rules, document exporters, sorting modes) with extensible, independently testable functions.
- **Open/Closed cross-file extensibility**: define the shared `StrategyRegistry` contract in one file and let feature modules register their own strategy keys without modifying core dispatch logic.
- **Graceful fallback handling**: configure an optional `fallback` strategy for unknown or optional keys instead of throwing at runtime.
- **Safe dynamic registration & type narrowing**: enforce duplicate protection via `allowOverwrite: false`, validate arbitrary external strings with the `has(key): key is TKey` type guard, and remove retired strategies with `unregister()`.

---

## API Reference

### Exported Types & Interfaces

| Export | Signature / Members | Default | Behavior / Description |
| :--- | :--- | :--- | :--- |
| `StrategyFn<TInput, TOutput>` | `(input: TInput) => TOutput` | — | Pure or effectful function representing a single interchangeable algorithm. (`TOutput` may be a `Promise<...>` for async strategies.) |
| `CreateStrategyRegistryOptions<TInput, TOutput>` | `{ readonly fallback?: StrategyFn<TInput, TOutput> \| undefined; readonly allowOverwrite?: boolean \| undefined }` | `fallback = undefined`, `allowOverwrite = true` | Configuration for `createStrategyRegistry`. `fallback` is returned by `resolve()` / invoked by `execute()` when a key is missing; if omitted, missing keys throw an `Error`. When `allowOverwrite` is `false`, calling `register()` for an already-registered key throws an `Error`. |
| `StrategyRegistry<TKey extends string, TInput, TOutput>` | `register(key: TKey, strategy: StrategyFn<TInput, TOutput>): StrategyRegistry<TKey, TInput, TOutput>`<br>`unregister(key: TKey): boolean`<br>`has(key: string): key is TKey`<br>`keys(): readonly TKey[]`<br>`resolve(key: TKey): StrategyFn<TInput, TOutput>`<br>`execute(key: TKey, input: TInput): TOutput`<br>`clear(): void` | — | Strongly-typed registry mapping string keys `TKey` to `StrategyFn<TInput, TOutput>` implementations. |

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createStrategyRegistry<TKey, TInput, TOutput>(initial?, options?)` | `initial?: Partial<Record<TKey, StrategyFn<TInput, TOutput>>>`, `options?: CreateStrategyRegistryOptions<TInput, TOutput>` | `initial = {}`, `options = {}` (`fallback = undefined`, `allowOverwrite = true`) | `StrategyRegistry<TKey, TInput, TOutput>` | Creates a functional strategy registry pre-populated with any defined entries from `initial` and configured with optional `fallback` and `allowOverwrite` behavior. |

### `StrategyRegistry` Method Details

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `register(key, strategy)` | `key: TKey`, `strategy: StrategyFn<TInput, TOutput>` | `StrategyRegistry<TKey, TInput, TOutput>` | Registers `strategy` under `key` and returns the registry for fluent chaining. Throws `Error` if `allowOverwrite` is `false` and `key` is already registered. |
| `unregister(key)` | `key: TKey` | `boolean` | Removes `key` from the registry. Returns `true` if `key` existed and was removed, `false` otherwise. |
| `has(key)` | `key: string` | `key is TKey` | TypeScript type predicate returning `true` when `key` is currently registered, narrowing arbitrary runtime strings to `TKey`. |
| `keys()` | — | `readonly TKey[]` | Returns an array of all currently registered strategy keys. |
| `resolve(key)` | `key: TKey` | `StrategyFn<TInput, TOutput>` | Returns the strategy registered under `key`, or `options.fallback` if provided. Throws `Error(\`No strategy registered for key "${key}"\`)` if neither exists. |
| `execute(key, input)` | `key: TKey`, `input: TInput` | `TOutput` | Resolves the strategy via `resolve(key)` and immediately invokes it with `input`. |
| `clear()` | — | `void` | Removes all registered strategies (leaving `options.fallback` intact if configured). |

---

## Standalone Usage Example

Selecting regional shipping calculators at runtime with a default fallback strategy:

```ts
import { createStrategyRegistry } from "@co-company/utils/patterns";

type ShippingTier = "standard" | "express" | "overnight" | "pickup";

interface ParcelQuoteInput {
    readonly weightKg: number;
    readonly distanceKm: number;
}

const shippingRates = createStrategyRegistry<ShippingTier, ParcelQuoteInput, number>(
    {
        standard: ({ weightKg, distanceKm }) => 5 + weightKg * 1.2 + distanceKm * 0.02,
        express: ({ weightKg, distanceKm }) => 12 + weightKg * 2.1 + distanceKm * 0.04,
        overnight: ({ weightKg }) => 29 + weightKg * 4.5,
    },
    {
        // Used for "pickup" or any unregistered tier instead of throwing
        fallback: () => 0,
    },
);

const expressCost = shippingRates.execute("express", { weightKg: 2.5, distanceKm: 300 });
const pickupCost = shippingRates.execute("pickup", { weightKg: 2.5, distanceKm: 300 });

console.log("Express:", expressCost.toFixed(2)); // "29.25"
console.log("Pickup (fallback):", pickupCost); // 0
console.log("Registered tiers:", shippingRates.keys()); // ["standard", "express", "overnight"]
```

---

## Multi-File Registration & Access Example

Expose a shared `StrategyRegistry` in one module, register plugin-style pricing strategies from feature modules, and execute them from checkout consumers without direct coupling.

### `registry.ts` — Shared Strategy Registry

```ts
import { createStrategyRegistry } from "@co-company/utils/patterns";

export type PricingStrategyKey = "standard" | "vip" | "enterprise" | "promo-black-friday";

export interface PricingContext {
    readonly subtotalCents: number;
    readonly seatCount: number;
    readonly evaluatedAt: Temporal.Instant;
}

export const pricingStrategies = createStrategyRegistry<PricingStrategyKey, PricingContext, number>(
    {
        standard: ({ subtotalCents }) => subtotalCents,
    },
    {
        allowOverwrite: false,
        fallback: ({ subtotalCents }) => subtotalCents,
    },
);
```

### `feature-a.ts` — Registering Feature Strategies

```ts
import { pricingStrategies } from "./registry.js";

export function registerLoyaltyStrategies(): void {
    pricingStrategies
        .register("vip", ({ subtotalCents }) => Math.round(subtotalCents * 0.85))
        .register("enterprise", ({ subtotalCents, seatCount }) => {
            const discountRate = seatCount >= 50 ? 0.7 : 0.8;
            return Math.round(subtotalCents * discountRate);
        });
}
```

### `feature-b.ts` — Validating Keys & Executing Strategies

```ts
import { pricingStrategies } from "./registry.js";

export function calculateCheckoutTotal(requestedTier: string, subtotalCents: number, seatCount: number): number {
    // Narrow an untrusted external string (e.g., HTTP query param) using the `has()` type guard
    const tier = pricingStrategies.has(requestedTier) ? requestedTier : "standard";

    return pricingStrategies.execute(tier, {
        subtotalCents,
        seatCount,
        evaluatedAt: Temporal.Now.instant(),
    });
}
```

---

## Variant / Advanced Usage Example

### Strict `allowOverwrite: false`, Fallback vs. Strict Throwing, `resolve()`, and Dynamic `unregister()`

Demonstrates enforcing single-owner registration, resolving a reusable function handle once for batch processing, retiring a seasonal strategy with `unregister()`, and contrasting fallback behavior with strict error throwing:

```ts
import { createStrategyRegistry } from "@co-company/utils/patterns";

type ExportFormat = "csv" | "json" | "legacy-xml";

interface ExportRow {
    readonly id: string;
    readonly total: number;
}

// 1. Strict registry: no fallback, no accidental overwrites
const exporters = createStrategyRegistry<ExportFormat, readonly ExportRow[], string>(
    {
        json: (rows) => JSON.stringify(rows),
    },
    { allowOverwrite: false },
);

exporters
    .register("csv", (rows) => ["id,total", ...rows.map((r) => `${r.id},${r.total}`)].join("\n"))
    .register("legacy-xml", (rows) => `<rows>${rows.map((r) => `<r id="${r.id}">${r.total}</r>`).join("")}</rows>`);

// Duplicate registration fails fast when `allowOverwrite: false`
try {
    exporters.register("csv", () => "");
} catch (error) {
    console.warn((error as Error).message); // Strategy "csv" is already registered
}

// 2. Resolve the strategy function once and reuse it across multiple batches
const csvFormatter = exporters.resolve("csv");
const batchOutput = csvFormatter([
    { id: "inv-1", total: 120 },
    { id: "inv-2", total: 340 },
]);
console.log(batchOutput);

// 3. Retire a deprecated strategy and confirm strict throwing without a fallback
const wasRemoved = exporters.unregister("legacy-xml");
console.log("Removed legacy-xml:", wasRemoved); // true

try {
    exporters.execute("legacy-xml", []);
} catch (error) {
    console.warn((error as Error).message); // No strategy registered for key "legacy-xml"
}

// 4. Clearing a registry with a configured fallback keeps the fallback operational
const resilient = createStrategyRegistry<"primary" | "backup", string, string>(
    { primary: (msg) => `[primary] ${msg}` },
    { fallback: (msg) => `[fallback] ${msg}` },
);
resilient.clear();
console.log(resilient.execute("primary", "ping")); // "[fallback] ping"
```
