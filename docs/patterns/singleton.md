# Singleton Pattern (`singleton.ts`)

> **Language:** **English** | [Español](./singleton.es.md) · [All Patterns](../../src/patterns/README.md)

Lazy, re-entrancy-safe functional Singleton containers (`createSingleton`) and strongly-typed cross-file singleton registries (`createSingletonRegistry`) with deterministic lifecycle cleanup (`onDispose`, `.reset()`, `.unregister()`, `.clear()`) for clean test isolation and resource management.

---

## Purpose & When to Use

Classical class-based singletons with global static fields are eager, hard to reset between unit tests, vulnerable to circular initialization bugs, and difficult to dispose cleanly on shutdown.

This module replaces static singletons with explicit, lazy containers that:
- Defer construction until the first `.get()` call.
- Detect circular re-entrant calls inside `factory()` and fail fast with a descriptive `Error`.
- Allow non-destructive inspection via `.peek()` and `.isInitialized()` without triggering initialization.
- Support deterministic disposal via `onDispose` hooks when `.reset()`, `.unregister()`, `.clear()`, or overwrite occurs.
- Scale cleanly across modules via `createSingletonRegistry` with a typed `SingletonMap`.

**Use this pattern when:**
- You need a single shared client, connection pool, configuration snapshot, or telemetry sink created lazily on demand.
- Unit and integration tests require resetting shared instances between test cases without leaking open handles.
- Multiple feature modules need to register and resolve named singletons with compile-time type safety.

**Avoid or combine with alternatives when:**
- You need per-request / SSR scoped instances — prefer `createRegistry().createScope()` from `@co-company/utils/patterns`.
- You need multiple pooled instances keyed by intrinsic state — use [`createFlyweightPool`](./flyweight.md).

---

## Import

```ts
import {
    createSingleton,
    createSingletonRegistry,
    type SafeSingleton,
    type CreateSingletonOptions,
    type SingletonMap,
    type CreateSingletonRegistryOptions,
    type SingletonRegistry,
} from "@co-company/utils/patterns";
```

---

## API Reference

### Exported Types & Interfaces

| Symbol | Definition / Properties | Default | Description |
| :--- | :--- | :--- | :--- |
| `SafeSingleton<T>` | `{ get(): T; peek(): T \| undefined; isInitialized(): boolean; reset(): void }` | — | Handle returned by `createSingleton` managing a single lazy instance of `T`. |
| `CreateSingletonOptions<T>` | `{ readonly onDispose?: (instance: T) => void }` | `{}` (`onDispose = undefined`) | Lifecycle options for `createSingleton` and `SingletonRegistry.register`. |
| `SingletonMap<T>` | `{ readonly [K in keyof T]: unknown }` | — | Type constraint mapping string keys to singleton value types for `SingletonRegistry<TSingletons>`. |
| `CreateSingletonRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined }` | `{}` (`allowOverwrite = true`) | Registry configuration controlling duplicate key registration behavior. |
| `SingletonRegistry<TSingletons>` | Strongly-typed registry interface keyed by `keyof TSingletons & string` | — | Cross-file registry of named lazy `SafeSingleton` instances with centralized lifecycle management. |

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createSingleton<T>(factory, options?)` | `factory: () => T`<br>`options?: CreateSingletonOptions<T>` | `options = {}` | `SafeSingleton<T>` | Creates a lazy, re-entrancy-safe singleton container. `factory` runs once on first `.get()`. If `factory` throws, state remains uninitialized so a later `.get()` can retry. |
| `createSingletonRegistry<TSingletons>(options?)` | `options?: CreateSingletonRegistryOptions` | `options = {}` (`allowOverwrite = true`) | `SingletonRegistry<TSingletons>` | Creates a cross-file map of named `SafeSingleton` instances with centralized `.reset()`, `.unregister()`, and `.clear()`. |

### `SafeSingleton<T>` Methods

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `get()` | *(none)* | `T` | Returns the cached instance, invoking `factory()` lazily on the first call. Throws `Error("Circular re-entrant initialization detected in singleton factory")` if `get()` is called re-entrantly while `factory()` is still executing. |
| `peek()` | *(none)* | `T \| undefined` | Returns the cached instance if initialized, or `undefined` without invoking `factory()`. |
| `isInitialized()` | *(none)* | `boolean` | Returns `true` if the singleton is currently initialized, `false` otherwise (including after `.reset()`). |
| `reset()` | *(none)* | `void` | If currently initialized and `options.onDispose` was provided, invokes `onDispose(instance)`. Clears the cached instance and sets `isInitialized()` back to `false`. Safe no-op if not initialized. |

### `SingletonRegistry<TSingletons>` Methods

| Method | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, factory, options?)` | `key: K`<br>`factory: () => TSingletons[K]`<br>`options?: CreateSingletonOptions<TSingletons[K]>` | `options = undefined` | `SingletonRegistry<TSingletons>` | Registers a lazy singleton under `key` and returns the registry for chaining. If `key` already exists: throws `Error('Singleton "<key>" is already registered')` when `allowOverwrite` is `false`; otherwise calls `.reset()` (running `onDispose` if initialized) on the previous entry before replacing it. |
| `get(key)` | `key: K` | *(required)* | `TSingletons[K]` | Lazily initializes (if needed) and returns the singleton for `key`. Throws `Error('No singleton registered for key "<key>"')` if unregistered. |
| `peek(key)` | `key: K` | *(required)* | `TSingletons[K] \| undefined` | Returns the initialized instance for `key`, or `undefined` if unregistered or not yet initialized. |
| `isInitialized(key)` | `key: K` | *(required)* | `boolean` | Returns `true` if `key` is registered and initialized; `false` otherwise. |
| `has(key)` | `key: K` | *(required)* | `boolean` | Returns `true` if a factory is registered under `key`. |
| `keys()` | *(none)* | — | `readonly (keyof TSingletons & string)[]` | Returns all registered keys in insertion order. |
| `reset(key?)` | `key?: K` | `key = undefined` | `void` | Resets a single initialized entry (invoking its `onDispose`) when `key` is passed; resets **all** registered entries when omitted. Registrations remain intact for lazy re-creation. |
| `unregister(key)` | `key: K` | *(required)* | `boolean` | Resets the entry (invoking `onDispose` if initialized) and removes its registration. Returns `true` if removed, `false` if not found. |
| `clear()` | *(none)* | — | `void` | Resets every registered singleton (invoking `onDispose` on initialized ones) and removes all registrations. |

---

## Standalone Usage Example

```ts
import { createSingleton } from "@co-company/utils/patterns";

interface TelemetrySink {
    readonly startedAt: Temporal.Instant;
    readonly endpoint: string;
    track(event: string, metadata?: Record<string, unknown>): void;
    flushAndClose(): void;
}

const telemetrySingleton = createSingleton<TelemetrySink>(
    () => {
        const startedAt = Temporal.Now.instant();
        const buffer: Array<{ event: string; at: string; metadata?: Record<string, unknown> }> = [];

        return {
            startedAt,
            endpoint: "https://telemetry.co-company.internal/v1/ingest",
            track(event, metadata) {
                buffer.push({
                    event,
                    at: Temporal.Now.instant().toString(),
                    metadata,
                });
            },
            flushAndClose() {
                // Flush pending telemetry events before releasing resources
                buffer.length = 0;
            },
        };
    },
    {
        // Automatically called on reset() only if the singleton was initialized
        onDispose: (sink) => sink.flushAndClose(),
    },
);

console.log(telemetrySingleton.isInitialized()); // false
console.log(telemetrySingleton.peek()); // undefined (does NOT initialize)

const telemetry = telemetrySingleton.get(); // Initializes lazily once
telemetry.track("invoice.issued", { invoiceId: "inv_9042" });

console.log(telemetrySingleton.isInitialized()); // true
console.log(telemetrySingleton.get() === telemetry); // true (same instance)

// Clean test teardown or graceful shutdown
telemetrySingleton.reset(); // Invokes flushAndClose() via onDispose
console.log(telemetrySingleton.isInitialized()); // false
```

---

## Multi-File Registration & Access Example

Share a typed `SingletonRegistry` across feature modules so services register their own lazy factories while consumers resolve instances without coupling to concrete implementations.

### `registry.ts`

```ts
import {
    createSingletonRegistry,
    type SingletonMap,
} from "@co-company/utils/patterns";

export interface AppConfig {
    readonly region: string;
    readonly loadedAt: Temporal.Instant;
    readonly maxConnections: number;
}

export interface BillingClient {
    charge(accountId: string, amountCents: number): Promise<{ receiptId: string }>;
    close(): void;
}

export interface AppSingletons extends SingletonMap<AppSingletons> {
    readonly config: AppConfig;
    readonly billingClient: BillingClient;
}

// Shared cross-file singleton registry
export const appSingletons = createSingletonRegistry<AppSingletons>();
```

### `feature-a.ts`

```ts
import { appSingletons } from "./registry.js";

/** Registers lazy infrastructure singletons during application bootstrap. */
export function registerInfrastructureSingletons(): void {
    appSingletons
        .register("config", () => ({
            region: "us-east-1",
            loadedAt: Temporal.Now.instant(),
            maxConnections: 20,
        }))
        .register(
            "billingClient",
            () => {
                // Can safely resolve another singleton lazily inside the factory
                const { region } = appSingletons.get("config");
                let closed = false;

                return {
                    async charge(accountId, amountCents) {
                        if (closed) {
                            throw new Error("BillingClient is closed");
                        }
                        return {
                            receiptId: `rcpt_${region}_${accountId}_${amountCents}`,
                        };
                    },
                    close() {
                        closed = true;
                    },
                };
            },
            {
                onDispose: (client) => client.close(),
            },
        );
}
```

### `feature-b.ts`

```ts
import { appSingletons } from "./registry.js";

/** Consumes registered singletons lazily without importing concrete factory modules. */
export async function processSubscriptionRenewal(accountId: string, amountCents: number) {
    if (!appSingletons.has("billingClient")) {
        throw new Error("Infrastructure singletons were not bootstrapped");
    }

    // Lazily instantiates billingClient (and config on demand) on first call
    const billing = appSingletons.get("billingClient");
    const receipt = await billing.charge(accountId, amountCents);

    return {
        receiptId: receipt.receiptId,
        processedAt: Temporal.Now.instant().toString(),
    };
}
```

---

## Advanced / Variant Usage

### Strict Overwrite Protection, Unregistration & Re-Entrancy Safety

```ts
import {
    createRegistry,
    createSingleton,
    createSingletonRegistry,
    createToken,
    type SingletonMap,
} from "@co-company/utils/patterns";

// 1. Guard against accidental duplicate registrations with allowOverwrite: false
interface StrictServices extends SingletonMap<StrictServices> {
    readonly auditLog: { readonly entries: string[]; close(): void };
}

const strictRegistry = createSingletonRegistry<StrictServices>({
    allowOverwrite: false,
});

strictRegistry.register(
    "auditLog",
    () => ({ entries: [], close: () => undefined }),
    { onDispose: (log) => log.close() },
);

// Throws: Error('Singleton "auditLog" is already registered')
// strictRegistry.register("auditLog", () => ({ entries: [], close: () => undefined }));

// Explicit lifecycle replacement via unregister() (calls onDispose if initialized)
strictRegistry.get("auditLog").entries.push(`boot@${Temporal.Now.instant().toString()}`);
strictRegistry.unregister("auditLog"); // Disposes and removes registration
strictRegistry.register("auditLog", () => ({ entries: ["fresh"], close: () => undefined }));

// Reset a single key vs reset all keys in tests
strictRegistry.reset("auditLog"); // Disposes only "auditLog", keeps factory registered
strictRegistry.reset(); // Disposes all initialized singletons, keeps all factories registered

// 2. Re-entrancy protection: circular factory calls throw immediately
const selfReferencing = createSingleton<string>(() => selfReferencing.get());
// selfReferencing.get() -> throws Error("Circular re-entrant initialization detected in singleton factory")

// 3. Combining SafeSingleton with createRegistry + createToken for cross-cutting DI
interface CacheClient {
    get(key: string): string | undefined;
    set(key: string, value: string): void;
    close(): void;
}

const CacheSingletonToken = createToken<ReturnType<typeof createSingleton<CacheClient>>>(
    "CacheSingleton",
);

const container = createRegistry({ allowOverwrite: false });

const cacheHandle = createSingleton<CacheClient>(
    () => {
        const store = new Map<string, string>();
        return {
            get: (k) => store.get(k),
            set: (k, v) => {
                store.set(k, v);
            },
            close: () => store.clear(),
        };
    },
    { onDispose: (c) => c.close() },
);

container.register(CacheSingletonToken, cacheHandle, {
    // Disposing the root registry automatically resets and disposes the underlying singleton
    onDispose: (handle) => handle.reset(),
});

// Per-request child scope can resolve the shared singleton handle or override it cleanly
const requestScope = container.createScope();
requestScope.resolve(CacheSingletonToken).get().set("currency", "USD");

// Shutdown tears down both the container and the singleton resource
container.dispose();
```
