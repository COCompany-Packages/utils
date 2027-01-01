# Flyweight Pattern (`flyweight.ts`)

> **Language:** **English** | [Español](./flyweight.es.md) · [All Patterns](../../src/patterns/README.md)

Strongly-typed Flyweight instance pool (`createFlyweightPool`) that shares immutable intrinsic state across callers by canonical key, with optional bounded LRU eviction (`maxSize`), automatic `Object.freeze` protection (`freeze`), disposal hooks (`onEvict`), and hit/miss/eviction metrics (`stats`).

---

## Purpose & When to Use

When an application creates thousands of logically identical objects—such as `Intl.NumberFormat` / `Intl.DateTimeFormat` formatters, parsed regexes, map tiles, typography styles, permission descriptors, or tax-rate tables—duplicating identical intrinsic state wastes memory and CPU cycles.

`createFlyweightPool` separates **intrinsic state** (shared, immutable, pooled by key) from **extrinsic state** (context-specific values passed when using the flyweight):
- Uses deterministic sorted-key serialization (`stableSerialize`) by default so `{ locale: "en-US", currency: "USD" }` and `{ currency: "USD", locale: "en-US" }` share the exact same instance.
- Freezes newly created object instances by default (`freeze: true`) to prevent accidental mutation of shared state.
- Supports optional bounded LRU caching (`maxSize`) so memory stays capped under high-cardinality inputs.
- Exposes real-time cache effectiveness telemetry via `.stats` (`size`, `hits`, `misses`, `evictions`).

**Use this pattern when:**
- Many parts of your application repeatedly request identical, expensive-to-create, immutable objects keyed by configuration or intrinsic attributes.
- You need bounded memory usage (LRU eviction) and observable hit/miss ratios.

**Avoid or combine with alternatives when:**
- There is only a single shared instance with no key parameter — use [`createSingleton`](./singleton.md).
- You need time-based TTL expiration on arbitrary object method calls rather than intrinsic value pooling — use [`createCachingProxy`](./proxy.md).

---

## Import

```ts
import {
    createFlyweightPool,
    type FlyweightPoolStats,
    type CreateFlyweightPoolOptions,
    type FlyweightPool,
} from "@co-company/utils/patterns";
```

---

## API Reference

### Exported Types & Interfaces

| Symbol | Properties | Default | Description |
| :--- | :--- | :--- | :--- |
| `FlyweightPoolStats` | `{ readonly size: number; readonly hits: number; readonly misses: number; readonly evictions: number }` | — | Point-in-time telemetry snapshot returned by `pool.stats`. |
| `CreateFlyweightPoolOptions<TState, TInstance>` | `{ readonly keyOf?: (state: TState) => string; readonly maxSize?: number; readonly freeze?: boolean; readonly onEvict?: (instance: TInstance, key: string) => void }` | `{}` (see option defaults below) | Configuration options for `createFlyweightPool`. |
| `FlyweightPool<TState, TInstance>` | `{ get(state); has(state); delete(state); clear(); keys(); readonly size; readonly stats }` | — | Strongly-typed flyweight pool handle. |

### `CreateFlyweightPoolOptions<TState, TInstance>` Details

| Option | Type | Default | Behavior |
| :--- | :--- | :--- | :--- |
| `keyOf` | `(state: TState) => string` | `(state) => stableSerialize(state)` | Computes the canonical pool key for `state`. Default uses deterministic lexicographically sorted JSON serialization. |
| `maxSize` | `number \| undefined` | `undefined` *(unbounded)* | Optional LRU capacity cap. When provided, normalized to an integer `>= 1` (non-finite values fall back to `Number.MAX_SAFE_INTEGER`). When inserting a new entry causes `pool.size > maxSize`, the least-recently-used entry is evicted, `evictions` increments by `1`, and `onEvict` is called. |
| `freeze` | `boolean \| undefined` | `true` | When `true`, calls `Object.freeze(created)` on non-null object instances returned by `factory` to protect shared intrinsic state. |
| `onEvict` | `(instance: TInstance, key: string) => void` | `undefined` | Optional cleanup callback invoked whenever an entry is evicted due to `maxSize` overflow, explicitly deleted via `.delete()`, or cleared via `.clear()`. |

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createFlyweightPool<TState, TInstance>(factory, options?)` | `factory: (state: TState) => TInstance`<br>`options?: CreateFlyweightPoolOptions<TState, TInstance>` | `options = {}` | `FlyweightPool<TState, TInstance>` | Creates a new flyweight pool backed by a `Map<string, TInstance>` maintaining LRU recency order. |

### `FlyweightPool<TState, TInstance>` Methods & Properties

| Member | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `get(state)` | `state: TState` | `TInstance` | Computes `key = keyOf(state)`. **On hit:** increments `hits`, moves the entry to most-recently-used position, and returns the cached instance. **On miss:** increments `misses`, invokes `factory(state)`, freezes the result if `freeze` is `true` and result is a non-null object, stores it, and evicts the oldest entry if `maxSize` is exceeded. |
| `has(state)` | `state: TState` | `boolean` | Returns `true` if an entry for `keyOf(state)` is currently pooled. Does **not** refresh LRU recency or mutate `hits`/`misses`. |
| `delete(state)` | `state: TState` | `boolean` | Removes the entry for `keyOf(state)`. If present, calls `onEvict?.(instance, key)` and returns `true` (does **not** increment `stats.evictions`). Returns `false` if absent. |
| `clear()` | *(none)* | `void` | Calls `onEvict(instance, key)` for every pooled entry (if provided) and removes all entries from the pool (does **not** increment `stats.evictions` or reset cumulative `hits`/`misses`). |
| `keys()` | *(none)* | `readonly string[]` | Returns canonical keys currently stored in LRU order (least-recently-used first, most-recently-used last). |
| `size` *(getter)* | — | `number` | Current number of instances stored in the pool. |
| `stats` *(getter)* | — | `FlyweightPoolStats` | Returns a fresh `{ size, hits, misses, evictions }` snapshot. |

---

## Standalone Usage Example

```ts
import { createFlyweightPool } from "@co-company/utils/patterns";

interface MoneyFormatSpec {
    readonly locale: string;
    readonly currency: "USD" | "EUR" | "COP";
    readonly fractionDigits: number;
}

interface MoneyFormatterFlyweight {
    readonly spec: MoneyFormatSpec;
    readonly createdAt: Temporal.Instant;
    format(amount: number): string;
}

// Intrinsic state (locale + currency + precision) is shared;
// Extrinsic state (the monetary amount) is passed at call time.
const formatterPool = createFlyweightPool<MoneyFormatSpec, MoneyFormatterFlyweight>(
    (spec) => {
        const intl = new Intl.NumberFormat(spec.locale, {
            style: "currency",
            currency: spec.currency,
            minimumFractionDigits: spec.fractionDigits,
            maximumFractionDigits: spec.fractionDigits,
        });

        return {
            spec,
            createdAt: Temporal.Now.instant(),
            format: (amount) => intl.format(amount),
        };
    },
);

// Key order differs, yet stableSerialize maps both calls to the exact same flyweight
const usdA = formatterPool.get({ locale: "en-US", currency: "USD", fractionDigits: 2 });
const usdB = formatterPool.get({ fractionDigits: 2, currency: "USD", locale: "en-US" });

console.log(usdA === usdB); // true (shared frozen instance)
console.log(Object.isFrozen(usdA)); // true
console.log(usdA.format(1499.5)); // "$1,499.50"
console.log(formatterPool.stats); // { size: 1, hits: 1, misses: 1, evictions: 0 }
```

---

## Multi-File Registration & Access Example

Because `flyweight.ts` focuses purely on the pool primitive, pair `createFlyweightPool` with `createRegistry` and `createToken` from `@co-company/utils/patterns` to share pools safely across modules with automatic disposal.

### `registry.ts`

```ts
import {
    createRegistry,
    createToken,
    type FlyweightPool,
} from "@co-company/utils/patterns";

export interface BadgeStyleSpec {
    readonly variant: "info" | "warning" | "danger" | "success";
    readonly compact: boolean;
}

export interface BadgeStyle {
    readonly className: string;
    readonly iconName: string;
    readonly ariaRole: "status" | "alert";
}

export const BadgeStylePoolToken = createToken<FlyweightPool<BadgeStyleSpec, BadgeStyle>>(
    "BadgeStylePool",
);

// Shared cross-file PatternRegistry
export const uiRegistry = createRegistry({ allowOverwrite: false });
```

### `feature-a.ts`

```ts
import { createFlyweightPool } from "@co-company/utils/patterns";
import {
    BadgeStylePoolToken,
    uiRegistry,
    type BadgeStyle,
    type BadgeStyleSpec,
} from "./registry.js";

/** Registers the shared badge-style flyweight pool during UI initialization. */
export function registerDesignSystemPools(): void {
    const pool = createFlyweightPool<BadgeStyleSpec, BadgeStyle>(
        ({ variant, compact }) => ({
            className: `badge badge--${variant}${compact ? " badge--compact" : ""}`,
            iconName: variant === "danger" ? "octagon-alert" : `badge-${variant}`,
            ariaRole: variant === "danger" || variant === "warning" ? "alert" : "status",
        }),
        { maxSize: 32, freeze: true },
    );

    uiRegistry.register(BadgeStylePoolToken, pool, {
        onDispose: (registeredPool) => registeredPool.clear(),
    });
}
```

### `feature-b.ts`

```ts
import { BadgeStylePoolToken, uiRegistry } from "./registry.js";

/** Resolves shared immutable badge styles without allocating duplicate style objects per row. */
export function renderAlertBadges(items: ReadonlyArray<{ id: string; severity: "info" | "warning" | "danger" }>) {
    const badgePool = uiRegistry.resolve(BadgeStylePoolToken);

    return items.map((item) => {
        const style = badgePool.get({ variant: item.severity, compact: true });
        return {
            id: item.id,
            renderedAt: Temporal.Now.instant().toString(),
            ...style,
        };
    });
}
```

---

## Advanced / Variant Usage

### Bounded LRU Eviction (`maxSize`), `onEvict`, Custom `keyOf`, `freeze: false` & Scoped Isolation

```ts
import {
    createFlyweightPool,
    createRegistry,
    createToken,
    type FlyweightPool,
} from "@co-company/utils/patterns";

// 1. Bounded LRU pool with custom keyOf, onEvict resource cleanup, and stats tracking
interface TemplateKey {
    readonly tenantId: string;
    readonly templateId: string;
    readonly version: number;
}

interface CompiledTemplate {
    readonly id: string;
    readonly compiledAt: Temporal.Instant;
    renderCount: number; // Mutable counter -> requires freeze: false
    render(vars: Record<string, string>): string;
    release(): void;
}

const evictedKeys: string[] = [];

const templatePool = createFlyweightPool<TemplateKey, CompiledTemplate>(
    ({ tenantId, templateId, version }) => ({
        id: `${tenantId}/${templateId}@v${version}`,
        compiledAt: Temporal.Now.instant(),
        renderCount: 0,
        render(vars) {
            this.renderCount += 1;
            return `[${this.id}] ${JSON.stringify(vars)}`;
        },
        release() {
            // Release any external buffers or compiled AST references
        },
    }),
    {
        // Fast, explicit key format instead of stableSerialize
        keyOf: ({ tenantId, templateId, version }) => `${tenantId}:${templateId}:v${version}`,
        maxSize: 2, // Keep only the 2 most recently used templates
        freeze: false, // Allow internal renderCount mutation on pooled instances
        onEvict: (instance, key) => {
            instance.release();
            evictedKeys.push(key);
        },
    },
);

const t1 = templatePool.get({ tenantId: "acme", templateId: "welcome", version: 1 }); // miss
const t2 = templatePool.get({ tenantId: "acme", templateId: "receipt", version: 1 }); // miss
templatePool.get({ tenantId: "acme", templateId: "welcome", version: 1 }); // hit -> refreshes t1 as MRU

// Inserting a 3rd entry evicts the LRU entry ("acme:receipt:v1"), NOT "welcome"
const t3 = templatePool.get({ tenantId: "acme", templateId: "reset", version: 2 }); // miss + eviction

t1.render({ user: "ana" });
console.log(templatePool.keys()); // ["acme:welcome:v1", "acme:reset:v2"]
console.log(evictedKeys); // ["acme:receipt:v1"]
console.log(templatePool.stats); // { size: 2, hits: 1, misses: 3, evictions: 1 }

// Manual delete calls onEvict without incrementing stats.evictions
templatePool.delete({ tenantId: "acme", templateId: "reset", version: 2 }); // true
console.log(t2.id, t3.id);

// 2. Per-tenant pool isolation via PatternRegistry.createScope()
const TenantTemplatePoolToken = createToken<FlyweightPool<TemplateKey, CompiledTemplate>>(
    "TenantTemplatePool",
);

const rootRegistry = createRegistry();
const tenantScope = rootRegistry.createScope();
tenantScope.register(TenantTemplatePoolToken, templatePool, {
    onDispose: (pool) => pool.clear(),
});

// Disposing the tenant scope calls pool.clear() and triggers onEvict for all remaining entries
tenantScope.dispose();
```
