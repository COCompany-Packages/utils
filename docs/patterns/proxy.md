# Proxy Pattern (`proxy.ts`)

> **Language:** **English** | [Español](./proxy.es.md) · [All Patterns](../../src/patterns/README.md)

Native JavaScript `Proxy`-based structural wrappers for **virtual lazy initialization** (`createLazyProxy`), **protection & auditing access control** (`createAccessProxy`), **TC39 `Temporal` TTL method caching** (`createCachingProxy`), and a **cross-file composable wrapper registry** (`createProxyRegistry`).

---

## Purpose & When to Use

The Proxy pattern provides a transparent surrogate for another object so you can control initialization, enforce access policies, audit mutations, or cache expensive method calls without changing the target's interface or consumer code.

`proxy.ts` provides four composable primitives:
1. **Virtual Proxy (`createLazyProxy`)** — Defers `factory()` execution until the very first property read, write, method call, `in` check, key enumeration, or prototype inspection, while preserving method `this` binding.
2. **Protection / Audit Proxy (`createAccessProxy`)** — Enforces `readOnly` mode, per-property `canRead` / `canWrite` guards, and `onRead` / `onWrite` audit hooks.
3. **Caching Proxy (`createCachingProxy`)** — Memoizes synchronous and `Promise`-returning methods with optional `methods` allow-list, TC39 `Temporal.Now.instant()` TTL expiration (`ttlMs`), manual invalidation (`.invalidate()`, `.clearCache()`), and automatic eviction of rejected promises.
4. **Proxy Wrapper Registry (`createProxyRegistry`)** — Shared cross-file catalog of reusable `ProxyWrapper` layers composed in order via `.wrap(target, ["audit", "readOnly"])`.

**Use this pattern when:**
- Consumers expect a plain object interface `T` directly (not `.get()`), yet construction should remain lazy.
- You need fine-grained read/write/delete guards or field-level audit logging on configuration or domain objects.
- You want transparent method-level caching with TTL expiration and rejected-promise safety on repositories or API clients.

**Avoid or combine with alternatives when:**
- You only need to wrap standalone functions (not whole objects) — use [`Decorator`](./decorator.md).
- You need explicit lifecycle reset/disposal (`onDispose`, `.reset()`) rather than transparent property forwarding — use [`Singleton`](./singleton.md).

---

## Import

```ts
import {
    createLazyProxy,
    createAccessProxy,
    createCachingProxy,
    createProxyRegistry,
    type AccessProxyOptions,
    type CachingProxyOptions,
    type CachingProxyHandle,
    type ProxyWrapper,
    type CreateProxyRegistryOptions,
    type ProxyRegistry,
} from "@co-company/utils/patterns";
```

---

## API Reference

### Exported Types & Interfaces

| Symbol | Properties / Signature | Default | Description |
| :--- | :--- | :--- | :--- |
| `AccessProxyOptions<T>` | `{ readonly readOnly?: boolean; readonly canRead?: (prop, target) => boolean; readonly canWrite?: (prop, value, target) => boolean; readonly onRead?: (prop, value) => void; readonly onWrite?: (prop, value) => void }` | `{}` (all guards/hooks `undefined`, `readOnly = false`) | Policy and audit configuration for `createAccessProxy`. |
| `CachingProxyOptions<T>` | `{ readonly methods?: readonly (keyof T & string)[]; readonly ttlMs?: number; readonly keyOf?: (method: string, args: readonly unknown[]) => string }` | `{}` (all methods cached, no TTL, `stableSerialize` key) | Cache behavior configuration for `createCachingProxy`. |
| `CachingProxyHandle<T>` | `{ readonly proxy: T; invalidate(method?: keyof T & string): void; clearCache(): void; readonly cacheSize: number }` | — | Returned handle exposing the caching proxy alongside cache management controls. |
| `ProxyWrapper<T = object>` | `(target: T) => T` | — | Function that wraps a target object in a proxy returning the same interface `T`. |
| `CreateProxyRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined }` | `{}` (`allowOverwrite = true`) | Registry configuration controlling duplicate wrapper key handling. |
| `ProxyRegistry<TKey>` | Cross-file registry of named `ProxyWrapper` functions | — | Registers, resolves, and composes proxy layers onto target objects via `.wrap()`. |

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createLazyProxy<T extends object>(factory)` | `factory: () => T` | *(required)* | `T` | Returns a transparent proxy around an initially uncreated target. Calls `factory()` once upon the first trap (`get`, `set`, `has`, `deleteProperty`, `ownKeys`, `getOwnPropertyDescriptor`, `getPrototypeOf`). Binds returned methods to the real target instance. |
| `createAccessProxy<T extends object>(target, options?)` | `target: T`<br>`options?: AccessProxyOptions<T>` | `options = {}` (`readOnly = false`) | `T` | Wraps `target` with read/write/delete enforcement and audit hooks:<br>• `canRead` returning `false` throws `Error('Read access denied for property "<prop>"')`.<br>• `readOnly: true` throws `TypeError` on `set` and `deleteProperty`.<br>• `canWrite` returning `false` throws `Error('Write access denied for property "<prop>"')` on `set` or `Error('Delete access denied for property "<prop>"')` on `deleteProperty` (passed `value = undefined`).<br>• `onRead` runs after allowed reads; `onWrite` runs after `Reflect.set` succeeds.<br>• Bound methods preserve `this = target`. |
| `createCachingProxy<T extends object>(target, options?)` | `target: T`<br>`options?: CachingProxyOptions<T>` | `options = {}` (`methods = undefined` [all methods], `ttlMs = undefined`, ``keyOf = (m, args) => `${m}:${stableSerialize(args)}` ``) | `CachingProxyHandle<T>` | Memoizes sync and async method calls on `target`. Non-function properties pass straight through. When `ttlMs` is finite and `> 0`, expiration is tracked via TC39 `Temporal.Now.instant().epochMilliseconds`. Rejected promises automatically evict themselves if still stored under that key. |
| `createProxyRegistry<TKey>(initial?, options?)` | `initial?: Partial<Record<TKey, ProxyWrapper>>`<br>`options?: CreateProxyRegistryOptions` | `initial = {}`<br>`options = {}` (`allowOverwrite = true`) | `ProxyRegistry<TKey>` | Creates a named cross-file registry of reusable `ProxyWrapper` layers. |

### `CachingProxyHandle<T>` Members

| Member | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `proxy` *(readonly)* | — | — | `T` | The proxied object whose configured methods are cached. |
| `invalidate(method?)` | `method?: keyof T & string` | `method = undefined` | `void` | Removes all cached entries belonging to `method`, or clears the entire cache when `method` is omitted. |
| `clearCache()` | *(none)* | — | `void` | Removes every entry from the internal cache. |
| `cacheSize` *(getter)* | — | — | `number` | Current number of stored cache records (expired records are evicted lazily on next access or via `invalidate`/`clearCache`). |

### `ProxyRegistry<TKey>` Methods

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `register(key, wrapper)` | `key: TKey`<br>`wrapper: ProxyWrapper<T>` | `ProxyRegistry<TKey>` | Registers a named wrapper and returns the registry for chaining. Throws `Error('Proxy wrapper "<key>" is already registered')` if `allowOverwrite` is `false` and `key` exists. |
| `unregister(key)` | `key: TKey` | `boolean` | Removes `key` from the registry. Returns `true` if removed, `false` otherwise. |
| `has(key)` | `key: string` | `key is TKey` | Type guard checking whether `key` is registered. |
| `keys()` | *(none)* | `readonly TKey[]` | Returns registered wrapper keys in insertion order. |
| `wrap(target, keyOrKeys)` | `target: T`<br>`keyOrKeys: TKey \| readonly TKey[]` | `T` | Applies one wrapper or an ordered array of wrappers (`["a", "b"]` produces `b(a(target))`, so the last wrapper is outermost). Throws `Error('No proxy wrapper registered for key "<key>"')` if any key is missing. |
| `clear()` | *(none)* | `void` | Removes all registered proxy wrappers. |

---

## Standalone Usage Example

```ts
import {
    createAccessProxy,
    createCachingProxy,
    createLazyProxy,
} from "@co-company/utils/patterns";

// 1. Virtual Lazy Proxy: Expensive client is NOT constructed until first property/method use
let constructed = false;
const searchIndex = createLazyProxy(() => {
    constructed = true;
    return {
        initializedAt: Temporal.Now.instant().toString(),
        search(term: string) {
            return [`doc:${term}:1`, `doc:${term}:2`];
        },
    };
});

console.log(constructed); // false
const hits = searchIndex.search("temporal"); // Triggers factory() lazily now
console.log(constructed, hits.length); // true, 2

// 2. Protection / Audit Access Proxy
const auditLog: string[] = [];
const protectedConfig = createAccessProxy(
    { region: "us-east-1", apiKey: "secret_live_key", timeoutMs: 5_000 },
    {
        canRead: (prop) => prop !== "apiKey", // Block direct reads of secrets
        canWrite: (prop, value) => prop === "timeoutMs" && typeof value === "number" && value >= 500,
        onRead: (prop) => auditLog.push(`READ:${String(prop)}@${Temporal.Now.instant().toString()}`),
        onWrite: (prop, value) => auditLog.push(`WRITE:${String(prop)}=${String(value)}`),
    },
);

console.log(protectedConfig.region); // "us-east-1" (logged)
protectedConfig.timeoutMs = 8_000; // Allowed & logged
// protectedConfig.apiKey -> throws Error('Read access denied for property "apiKey"')

// 3. Caching Proxy with Temporal TTL
let upstreamCalls = 0;
const pricingHandle = createCachingProxy(
    {
        async getPlanPrice(planId: string): Promise<number> {
            upstreamCalls += 1;
            return planId === "enterprise" ? 499 : 49;
        },
        describe(): string {
            return "PricingService";
        },
    },
    {
        methods: ["getPlanPrice"], // Cache only getPlanPrice; describe() stays uncached
        ttlMs: 30_000, // 30-second TTL evaluated via TC39 Temporal.Now.instant()
    },
);

await pricingHandle.proxy.getPlanPrice("enterprise"); // upstreamCalls === 1
await pricingHandle.proxy.getPlanPrice("enterprise"); // upstreamCalls === 1 (cache hit)
pricingHandle.invalidate("getPlanPrice"); // Manual eviction
```

---

## Multi-File Registration & Access Example

Register reusable proxy layers (auditing, read-only guards, caching) once in a shared `ProxyRegistry` so any feature module can compose standard protection stacks around its objects.

### `registry.ts`

```ts
import { createProxyRegistry } from "@co-company/utils/patterns";

export type ProxyLayerKey = "audit" | "readOnly" | "hideSecrets";

// Shared cross-file registry of reusable ProxyWrapper layers
export const proxyLayers = createProxyRegistry<ProxyLayerKey>();
```

### `feature-a.ts`

```ts
import { createAccessProxy } from "@co-company/utils/patterns";
import { proxyLayers } from "./registry.js";

/** Registers enterprise security and audit proxy wrappers during bootstrap. */
export function registerSecurityProxyLayers(
    recordAudit: (entry: { readonly prop: string; readonly at: string }) => void,
): void {
    proxyLayers
        .register("hideSecrets", (target) =>
            createAccessProxy(target, {
                canRead: (prop) => !String(prop).toLowerCase().includes("secret"),
            }),
        )
        .register("readOnly", (target) =>
            createAccessProxy(target, {
                readOnly: true,
            }),
        )
        .register("audit", (target) =>
            createAccessProxy(target, {
                onRead: (prop) => {
                    recordAudit({
                        prop: String(prop),
                        at: Temporal.Now.instant().toString(),
                    });
                },
            }),
        );
}
```

### `feature-b.ts`

```ts
import { proxyLayers } from "./registry.js";

export interface TenantSettings {
    readonly tenantId: string;
    readonly locale: string;
    readonly webhookSecret: string;
}

/** Wraps tenant settings using registered proxy layers without importing feature-a. */
export function createSafeTenantView(raw: TenantSettings): TenantSettings {
    // Layers apply left-to-right: hideSecrets -> readOnly -> audit (outermost)
    return proxyLayers.wrap(raw, ["hideSecrets", "readOnly", "audit"]);
}
```

---

## Advanced / Variant Usage

### Rejected-Promise Auto-Eviction, Strict Registry (`allowOverwrite: false`), `unregister` & `createRegistry`

```ts
import {
    createCachingProxy,
    createLazyProxy,
    createProxyRegistry,
    createRegistry,
    createToken,
    type ProxyRegistry,
} from "@co-company/utils/patterns";

// 1. Caching Proxy automatically evicts rejected Promises so transient errors are never stuck in cache
let attempts = 0;
const { proxy: remoteCatalog, cacheSize, clearCache } = createCachingProxy(
    {
        async loadSku(sku: string): Promise<{ sku: string; fetchedAt: string }> {
            attempts += 1;
            if (attempts === 1) {
                throw new Error("Transient upstream 503");
            }
            return { sku, fetchedAt: Temporal.Now.instant().toString() };
        },
    },
    {
        ttlMs: 60_000,
        keyOf: (method, args) => `${method}::${String(args[0])}`,
    },
);

await remoteCatalog.loadSku("SKU-100").catch(() => undefined); // Failed promise auto-evicted
const recovered = await remoteCatalog.loadSku("SKU-100"); // Succeeds on retry (attempts === 2)
console.log(recovered.sku, cacheSize);
clearCache();

// 2. Strict ProxyRegistry (allowOverwrite: false) + unregister + PatternRegistry integration
type StrictLayer = "frozenView" | "metrics";
const strictProxies = createProxyRegistry<StrictLayer>({}, { allowOverwrite: false });

strictProxies.register("frozenView", (target) =>
    createLazyProxy(() => target),
);

// Throws: Error('Proxy wrapper "frozenView" is already registered')
// strictProxies.register("frozenView", (target) => target);

strictProxies.unregister("frozenView"); // Explicit removal before re-registration
strictProxies.register("frozenView", (target) => target);

// 3. Combining createLazyProxy + createRegistry for zero-cost lazy service injection
interface AnalyticsClient {
    track(name: string): void;
}

const AnalyticsToken = createToken<AnalyticsClient>("AnalyticsClient");
const ProxyLayersToken = createToken<ProxyRegistry<StrictLayer>>("StrictProxyLayers");

const container = createRegistry({ allowOverwrite: false });
container.register(ProxyLayersToken, strictProxies);

// Register a lazy proxy so consumers get an AnalyticsClient immediately without eager init
container.registerFactory(AnalyticsToken, () =>
    createLazyProxy<AnalyticsClient>(() => ({
        track(name) {
            console.log(`[analytics] ${name} @ ${Temporal.Now.instant().toString()}`);
        },
    })),
);

const analytics = container.resolve(AnalyticsToken);
analytics.track("checkout.completed");
```
