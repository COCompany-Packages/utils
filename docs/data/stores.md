> **Language:** **English** | [Español](./stores.es.md) · [Package README](../../README.md)

# In-Memory Stores (`@co-company/utils/stores`)

```ts
import {
    InMemoryCacheClient,
    InMemoryRateLimitStore,
    InMemoryIdempotencyStore,
    type InMemoryStoreOptions,
} from "@co-company/utils/stores";
```

## Overview

The `@co-company/utils/stores` subpath provides lightweight, bounded, zero-dependency in-memory implementations of three core infrastructure contracts defined in `@co-company/utils/types`:

- `InMemoryCacheClient` implements `CacheClient` (JSON-serialized TTL cache).
- `InMemoryRateLimitStore` implements `IRateLimitStore` (fixed-window rate limiter).
- `InMemoryIdempotencyStore` implements `IIdempotencyStore` (TTL-expiring idempotency registry).

All three stores track expiration using `Temporal.Now.instant().epochMilliseconds` (zero legacy `Date` usage) and enforce a configurable `maxEntries` cap (default `10_000`) by pruning expired entries first and then evicting the oldest inserted keys (FIFO `Map` insertion order).

### When to use it

- **Unit & integration tests**: Swap Redis or database-backed stores for deterministic, fast in-memory doubles without external services.
- **Local development & single-process apps**: Run caching, rate limiting, and idempotency checks with zero infrastructure setup.
- **Bounded fallback stores**: Protect a single Node.js worker or serverless isolate from unbounded memory growth with `maxEntries`.

> **Single-process & runtime note:** These stores live in process memory and are not shared across multiple replicas/workers. Because they call `Temporal.Now.instant().epochMilliseconds`, the runtime must expose the TC39 `Temporal` global (Node.js `>=26.0.0` or a compatible polyfill).

---

## Exported Symbols Summary

| Kind | Count | Symbols |
| --- | --- | --- |
| Interfaces | 1 | `InMemoryStoreOptions` |
| Classes | 3 | `InMemoryCacheClient`, `InMemoryRateLimitStore`, `InMemoryIdempotencyStore` |

---

## API Reference — Interfaces

### `InMemoryStoreOptions`

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `maxEntries` | `readonly number \| undefined` | `10_000` | Maximum number of live entries retained before pruning expired items and evicting oldest keys. Normalized to a finite integer `>= 1` via `toFinitePositiveInt`. |

---

## API Reference — Classes

### `InMemoryCacheClient`

In-memory JSON-serialized TTL cache implementing `CacheClient` (from `@co-company/utils/types`).

**Constructor:**

```ts
new InMemoryCacheClient(options?: InMemoryStoreOptions)
```

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `options` | `InMemoryStoreOptions` | `{}` | Optional capacity configuration (`maxEntries`, default `10_000`). |

**Methods:**

| Method | Signature | Description & Behavior | Thrown Errors |
| --- | --- | --- | --- |
| `initialize` | `initialize(): Promise<void>` | Lifecycle no-op for contract compatibility. | None. |
| `setData` | `setData<T>(key: string, data: T, ttlSeconds?: number): Promise<T>` | JSON-serializes `data`, stores it with optional TTL (`nowMs + ttlSeconds * 1000`, or no expiration when `ttlSeconds` is `undefined`), enforces `maxEntries`, and returns `data`. | `TypeError("Cache value cannot be undefined.")`, `RangeError("Invalid ttlSeconds: expected a finite non-negative number.")`, `TypeError("Cache value must be JSON-serializable.")` (plus native `TypeError` from `JSON.stringify` for circular refs/`BigInt`). |
| `getData` | `getData<T>(key: string): Promise<T \| null>` | Lazily deletes expired entries (`nowMs >= expiresAtMs`). Returns parsed JSON copy or `null` if missing/expired. | None (assumes stored JSON is valid). |
| `updateData` | `updateData<T>(key: string, data: T, ttlSeconds?: number): Promise<T>` | Verifies `key` exists and is live, then overwrites the serialized value and optional TTL. Does not reorder `Map` insertion position. | `Error(\`Cannot update: key "${key}" does not exist\`)`, plus all errors thrown by `setData`. |
| `deleteKey` | `deleteKey(key: string): Promise<boolean>` | Removes `key` from the internal map. Returns `true` if present, `false` otherwise. | None. |
| `existKey` | `existKey(key: string): Promise<boolean>` | Checks whether `key` exists and has not expired (lazily removes it if expired). | None. |
| `close` | `close(): Promise<void>` | Clears all stored entries. | None. |

**Expiration & eviction notes:**
- `ttlSeconds = 0` is permitted by `assertValidTtlSeconds` (`>= 0`) and causes `expiresAtMs = nowMs`, so subsequent reads immediately consider the entry expired.
- Values are cloned via `JSON.stringify` / `JSON.parse`, preventing accidental mutation of cached objects across callers.
- Eviction only triggers when inserting a **new** key while `map.size >= maxEntries`: expired entries are purged first, and if still full, oldest inserted keys are evicted FIFO.

---

### `InMemoryRateLimitStore`

In-memory fixed-window rate-limit store implementing `IRateLimitStore` (from `@co-company/utils/types`).

**Constructor:**

```ts
new InMemoryRateLimitStore(options?: InMemoryStoreOptions)
```

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `options` | `InMemoryStoreOptions` | `{}` | Optional capacity configuration (`maxEntries`, default `10_000`). |

**Methods:**

| Method | Signature | Description & Behavior | Thrown Errors |
| --- | --- | --- | --- |
| `consume` | `consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>` | Increments the fixed-window bucket for `key` (creating/resetting it if missing or `now >= resetAtMs`). Returns `{ allowed, count, limit, remaining, resetAtMs }`. | `RangeError("Invalid limit: expected a finite non-negative number.")` when `!Number.isFinite(limit) \|\| limit < 0`; `RangeError("Invalid windowSeconds: expected a finite positive number.")` when `!Number.isFinite(windowSeconds) \|\| windowSeconds <= 0`. |
| `clear` | `clear(): void` | Clears all rate-limit buckets synchronously. | None. |

**`RateLimitResult` fields (from `@co-company/utils/types`):**

| Property | Type | Description |
| --- | --- | --- |
| `allowed` | `readonly boolean` | `bucket.count <= limit`. |
| `count` | `readonly number` | Hit count inside the current window (including this call). |
| `limit` | `readonly number` | Configured maximum hits allowed per window. |
| `remaining` | `readonly number` | `Math.max(0, limit - bucket.count)`. |
| `resetAtMs` | `readonly number` | Epoch milliseconds when the window resets (`now + windowSeconds * 1000`). |

---

### `InMemoryIdempotencyStore`

In-memory TTL-expiring idempotency store implementing `IIdempotencyStore` (from `@co-company/utils/types`).

**Constructor:**

```ts
new InMemoryIdempotencyStore(options?: InMemoryStoreOptions)
```

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `options` | `InMemoryStoreOptions` | `{}` | Optional capacity configuration (`maxEntries`, default `10_000`). |

**Methods:**

| Method | Signature | Description & Behavior | Thrown Errors |
| --- | --- | --- | --- |
| `get` | `get<T = unknown>(key: string): Promise<IdempotencyRecord<T> \| null>` | Returns the live record for `key`, or `null` if absent or expired (lazily deleting expired records). | None. |
| `createIfNotExists` | `createIfNotExists(record: IdempotencyRecord, ttlSeconds?: number): Promise<boolean>` | Performs a synchronous check-and-set (atomic within a single JS event-loop turn). Returns `false` if a live record with `record.key` already exists; otherwise stores it and returns `true`. When `ttlSeconds` is provided, overrides `expiresAtMs` on a shallow copy `{ ...record, expiresAtMs }`. | `RangeError("Invalid ttlSeconds: expected a finite non-negative number.")`; `RangeError("Invalid expiresAtMs: expected a finite timestamp.")`. |
| `update` | `update<T = unknown>(record: IdempotencyRecord<T>, ttlSeconds?: number): Promise<void>` | Upserts `record` under `record.key` (applies `ttlSeconds` override if provided) and enforces `maxEntries`. | `RangeError("Invalid ttlSeconds: expected a finite non-negative number.")`; `RangeError("Invalid expiresAtMs: expected a finite timestamp.")`. |
| `delete` | `delete(key: string): Promise<void>` | Deletes the record for `key`. | None. |
| `clear` | `clear(): void` | Clears all idempotency records synchronously. | None. |

**`IdempotencyRecord<TResponse>` fields (from `@co-company/utils/types`):**

| Property | Type | Description |
| --- | --- | --- |
| `key` | `readonly string` | Unique idempotency key. |
| `requestHash` | `readonly string` | Hash of the incoming request payload. |
| `status` | `readonly IdempotencyRecordStatus` | `"processing" \| "completed" \| "failed"`. |
| `statusCode` | `readonly number \| undefined` | Optional HTTP status code of the recorded response. |
| `responseBody` | `readonly TResponse \| undefined` | Optional cached response payload. |
| `createdAtMs` | `readonly number` | Creation timestamp in epoch milliseconds. |
| `expiresAtMs` | `readonly number` | Expiration timestamp in epoch milliseconds (must be finite). |

---

## Examples

### 1. Quick start: TTL caching with `InMemoryCacheClient`

```ts
import { InMemoryCacheClient } from "@co-company/utils/stores";

interface TenantProfile {
    readonly id: string;
    readonly plan: "starter" | "pro";
    readonly fetchedAt: string;
}

const cache = new InMemoryCacheClient({ maxEntries: 500 });
await cache.initialize();

const profile: TenantProfile = {
    id: "ten_01",
    plan: "pro",
    fetchedAt: Temporal.Now.instant().toString(),
};

// Store with a 60-second TTL
await cache.setData("tenant:ten_01", profile, 60);

const cached = await cache.getData<TenantProfile>("tenant:ten_01");
// Update existing entry (throws if missing or already expired)
await cache.updateData("tenant:ten_01", { ...profile, plan: "starter" }, 120);

const exists = await cache.existKey("tenant:ten_01"); // true
await cache.deleteKey("tenant:ten_01");              // true
await cache.close();
```

### 2. Fixed-window rate limiting with `InMemoryRateLimitStore`

```ts
import { InMemoryRateLimitStore } from "@co-company/utils/stores";

const rateLimiter = new InMemoryRateLimitStore({ maxEntries: 5_000 });

export async function checkApiQuota(clientIp: string) {
    const result = await rateLimiter.consume(`ip:${clientIp}`, 100, 60);
    const resetAt = Temporal.Instant.fromEpochMilliseconds(result.resetAtMs);

    if (!result.allowed) {
        return {
            status: 429,
            headers: {
                "X-RateLimit-Limit": String(result.limit),
                "X-RateLimit-Remaining": String(result.remaining),
                "X-RateLimit-Reset": resetAt.toString(),
            },
        };
    }

    return {
        status: 200,
        remaining: result.remaining,
        resetAt,
    };
}
```

### 3. Atomic idempotent command handling with `InMemoryIdempotencyStore`

```ts
import { InMemoryIdempotencyStore } from "@co-company/utils/stores";
import type { IdempotencyRecord } from "@co-company/utils/types";

interface ChargeResponse {
    readonly chargeId: string;
    readonly amountCents: number;
}

const idempotencyStore = new InMemoryIdempotencyStore({ maxEntries: 2_000 });

export async function processChargeOnce(
    idempotencyKey: string,
    requestHash: string,
    executeCharge: () => Promise<ChargeResponse>,
) {
    const nowMs = Temporal.Now.instant().epochMilliseconds;
    const ttlSeconds = 300;

    const initialRecord: IdempotencyRecord<ChargeResponse> = {
        key: idempotencyKey,
        requestHash,
        status: "processing",
        createdAtMs: nowMs,
        expiresAtMs: nowMs + ttlSeconds * 1000,
    };

    const acquired = await idempotencyStore.createIfNotExists(initialRecord, ttlSeconds);
    if (!acquired) {
        const existing = await idempotencyStore.get<ChargeResponse>(idempotencyKey);
        return { replayed: true as const, record: existing };
    }

    try {
        const body = await executeCharge();
        await idempotencyStore.update(
            {
                ...initialRecord,
                status: "completed",
                statusCode: 201,
                responseBody: body,
            },
            ttlSeconds,
        );
        return { replayed: false as const, body };
    } catch (error) {
        await idempotencyStore.update({ ...initialRecord, status: "failed" }, 60);
        throw error;
    }
}
```

### 4. Error handling and validation guardrails

```ts
import {
    InMemoryCacheClient,
    InMemoryRateLimitStore,
    InMemoryIdempotencyStore,
} from "@co-company/utils/stores";

const cache = new InMemoryCacheClient();
const limiter = new InMemoryRateLimitStore();
const idem = new InMemoryIdempotencyStore();

// Cache rejects undefined, non-serializable values, negative TTL, or updating missing keys
await cache.setData("bad", undefined).catch((err: TypeError) => err.message);
// -> "Cache value cannot be undefined."

await cache.updateData("missing", { ok: true }).catch((err: Error) => err.message);
// -> 'Cannot update: key "missing" does not exist'

// Rate limiter validates limit (>= 0) and windowSeconds (> 0)
await limiter.consume("u:1", -1, 60).catch((err: RangeError) => err.message);
// -> "Invalid limit: expected a finite non-negative number."

// Idempotency store rejects non-finite expiresAtMs or negative ttlSeconds
const nowMs = Temporal.Now.instant().epochMilliseconds;
await idem
    .createIfNotExists({
        key: "k1",
        requestHash: "abc",
        status: "processing",
        createdAtMs: nowMs,
        expiresAtMs: Number.POSITIVE_INFINITY,
    })
    .catch((err: RangeError) => err.message);
// -> "Invalid expiresAtMs: expected a finite timestamp."
```
