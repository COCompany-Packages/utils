> **Language:** **English** | [Español](./object.es.md) · [Package README](../../README.md)

# Object Utilities (`@co-company/utils/object`)

Isomorphic runtime guards, safe record coercion, fault-tolerant JSON record parsing, and deterministic canonical serialization for request fingerprinting and idempotency hashing.

```ts
import {
    isPlainObject,
    asRecord,
    parseJsonRecord,
    stableSerialize,
} from "@co-company/utils/object";
```

> These utilities are also re-exported from the root `@co-company/utils` entrypoint. Import from `@co-company/utils/object` for the smallest bundle footprint.

## Overview & When to Use

Use `@co-company/utils/object` when handling untrusted `unknown` payloads (HTTP bodies, JSON columns, webhook payloads, query metadata, or cache entries) where TypeScript types alone cannot guarantee runtime shape:

- **`isPlainObject`** narrows `unknown` values to `Record<string, unknown>` while rejecting `null`, arrays, primitives, and class or built-in instances (such as `Map`, `Set`, `RegExp`, or `Temporal.Instant`).
- **`asRecord`** safely converts any `unknown` value into a plain object record, falling back to `{}` instead of throwing or propagating arrays/`null`.
- **`parseJsonRecord`** accepts either a raw JSON string or an already-parsed plain object and always returns a plain object record (never throws).
- **`stableSerialize`** produces a deterministic JSON string with keys sorted lexicographically at every nesting depth — ideal for idempotency keys, SHA-256 request hashes, and cache-key fingerprinting.

Because the module has zero Node.js or DOM dependencies, it is safe in browsers, SSR environments, edge runtimes, and Node.js (`>=26.0.0`).

## API Reference

### Summary

| Symbol | Kind | Signature | Description |
| :--- | :--- | :--- | :--- |
| `isPlainObject` | Function | `(value: unknown) => value is Record<string, unknown>` | Type guard checking whether `value` is a plain object (`Object.prototype` or `null` prototype). |
| `asRecord` | Function | `(value: unknown) => Record<string, unknown>` | Returns `value` if it is a plain object; otherwise returns `{}`. |
| `parseJsonRecord` | Function | `(value: unknown) => Record<string, unknown>` | Returns an existing plain object or parses a JSON string into a plain object; otherwise returns `{}`. |
| `stableSerialize` | Function | `(value: unknown) => string` | Deterministically serializes a value to canonical JSON with lexicographically sorted keys. |

---

### `isPlainObject(value)`

```ts
function isPlainObject(value: unknown): value is Record<string, unknown>;
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | — | Value to test at runtime. |

- **Returns:** `boolean` (type predicate narrowing `value` to `Record<string, unknown>`).
- **Throws:** Never.
- **Behavior details:**
  - Returns `false` when `typeof value !== "object"`, `value === null`, or `Array.isArray(value)`.
  - Inspects `Object.getPrototypeOf(value)` and returns `true` only when the prototype is strictly `Object.prototype` or `null` (so `Object.create(null)` passes, while class instances, `Map`, `Set`, `RegExp`, and `Temporal.*` objects return `false`).

---

### `asRecord(value)`

```ts
function asRecord(value: unknown): Record<string, unknown>;
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | — | Untrusted value to coerce into a plain object record. |

- **Returns:** `Record<string, unknown>` — returns the original `value` reference when `isPlainObject(value)` is `true`, otherwise returns a new empty object `{}`.
- **Throws:** Never.

---

### `parseJsonRecord(value)`

```ts
function parseJsonRecord(value: unknown): Record<string, unknown>;
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | — | Existing plain object, JSON string, or any other unknown value. |

- **Returns:** `Record<string, unknown>` — falls back to `{}` when parsing fails or the result is not a plain object.
- **Throws:** Never (syntax errors from `JSON.parse` are caught internally).
- **Behavior details:**
  - If `isPlainObject(value)` is `true`, returns `value` directly without re-serializing or cloning.
  - If `typeof value !== "string"` or `value.trim().length === 0`, returns `{}`.
  - Parses the string with `JSON.parse(value)` and returns the parsed object only if `isPlainObject(parsed)` is `true` (JSON arrays like `"[1,2]"`, primitives like `"42"`, `"true"`, or `"null"` fall back to `{}`).

---

### `stableSerialize(value)`

```ts
function stableSerialize(value: unknown): string;
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | — | Value to serialize deterministically. |

- **Returns:** `string` — canonical JSON string with object keys sorted at every depth.
- **Throws:** `TypeError("Converting circular structure to JSON")` when a circular object reference is encountered.
- **Serialization rules:**
  - **Object keys:** Own enumerable string keys from `Object.keys(record)` are sorted via `.sort()` (standard UTF-16 code unit lexicographical order) at every depth.
  - **Omitted values in objects:** Properties whose serialized value is `undefined` (such as `undefined`, functions, or symbols without a `toJSON` method) are omitted.
  - **Arrays:** Element order is preserved; elements whose serialized value is `undefined` (`undefined`, functions, symbols) become `"null"`.
  - **`bigint`:** Serialized as a quoted decimal string (`JSON.stringify(value.toString())`, e.g. `42n` → `"\"42\""`).
  - **Custom `toJSON`:** If an object defines a `toJSON` method (`typeof value.toJSON === "function"`), `toJSON()` is invoked and its return value is recursively canonicalized. This provides built-in support for TC39 `Temporal` objects (e.g. `Temporal.Instant` serializes to its ISO 8601 string) and custom domain classes.
  - **Shared (non-cyclic) references:** Tracked with a `WeakSet<object>` and removed inside a `finally` block, so DAGs (the same object referenced in multiple sibling fields) serialize cleanly without throwing.
  - **Circular references:** Throw `TypeError("Converting circular structure to JSON")`.
  - **Top-level `undefined` / function / symbol:** At runtime, the underlying serializer returns `undefined` (matching `JSON.stringify` semantics), even though the TypeScript signature is typed as `string`. Guard untrusted top-level values if they may be non-JSON-representable.

## Examples

### Quick Start: Narrowing, Coercing, and Canonicalizing

```ts
import {
    isPlainObject,
    asRecord,
    parseJsonRecord,
    stableSerialize,
} from "@co-company/utils/object";

// 1. Runtime type guard
const maybeConfig: unknown = { retries: 3, timeoutMs: 5000 };
if (isPlainObject(maybeConfig)) {
    console.log(maybeConfig["retries"]); // 3
}
console.log(isPlainObject([1, 2, 3])); // false
console.log(isPlainObject(Object.create(null))); // true

// 2. Safe record coercion (never returns arrays, null, or primitives)
const meta = asRecord(JSON.parse("[1, 2, 3]")); // {}

// 3. Fault-tolerant JSON parsing
const payload = parseJsonRecord('{"b":2,"a":1}'); // { b: 2, a: 1 }
const invalid = parseJsonRecord("{not valid json"); // {}

// 4. Deterministic key ordering regardless of insertion order
const a = stableSerialize({ user: "ana", filters: { z: true, a: false } });
const b = stableSerialize({ filters: { a: false, z: true }, user: "ana" });
console.log(a === b); // true -> '{"filters":{"a":false,"z":true},"user":"ana"}'
```

### Handling Errors: Circular References & Mixed Values in `stableSerialize`

```ts
import { stableSerialize } from "@co-company/utils/object";

// Shared (non-cyclic) object references succeed
const sharedAddress = { zip: "10001", city: "New York" };
const orderJson = stableSerialize({
    billing: sharedAddress,
    shipping: sharedAddress,
    amountCents: 4999n,
    createdAt: Temporal.Instant.from("2026-06-15T14:30:00Z"),
    ignored: undefined,
    tags: ["vip", undefined, () => "noop", Symbol("local")],
});
console.log(orderJson);
// '{"amountCents":"4999","billing":{"city":"New York","zip":"10001"},"createdAt":"2026-06-15T14:30:00Z","shipping":{"city":"New York","zip":"10001"},"tags":["vip",null,null,null]}'

// Circular structures throw TypeError
const cyclic: Record<string, unknown> = { name: "root" };
cyclic["self"] = cyclic;

try {
    stableSerialize(cyclic);
} catch (error) {
    if (error instanceof TypeError) {
        console.error(error.message); // "Converting circular structure to JSON"
    }
}
```

### Composition: Safe Metadata Merging from Untrusted Webhook Input

```ts
import { asRecord, parseJsonRecord, stableSerialize } from "@co-company/utils/object";

interface WebhookEnvelope {
    readonly eventId: string;
    readonly metadata?: unknown;
}

function normalizeWebhookMetadata(envelope: WebhookEnvelope): {
    readonly metadata: Record<string, unknown>;
    readonly fingerprint: string;
} {
    // Accepts either a JSON-encoded string column or an already-parsed object
    const metadata = parseJsonRecord(envelope.metadata);
    const customer = asRecord(metadata["customer"]);

    const normalized = {
        eventId: envelope.eventId,
        customerId: typeof customer["id"] === "string" ? customer["id"] : "anonymous",
        receivedAt: Temporal.Now.instant(),
        raw: metadata,
    };

    // Temporal.Instant implements toJSON(), so stableSerialize canonicalizes it cleanly
    return {
        metadata: normalized,
        fingerprint: stableSerialize(normalized),
    };
}
```

### Cross-File Integration: Idempotency Request Fingerprinting

```ts
// request-fingerprint.ts
import { createHash } from "node:crypto";
import { stableSerialize } from "@co-company/utils/object";
import { nowEpochMs } from "@co-company/utils/temporal";
import type { IdempotencyRecord } from "@co-company/utils/types";

export function buildIdempotencyRecord(
    key: string,
    method: string,
    path: string,
    body: unknown,
    ttlMs = 3_600_000,
): IdempotencyRecord {
    const canonical = stableSerialize({ method, path, body });
    const requestHash = createHash("sha256").update(canonical).digest("hex");
    const createdAtMs = nowEpochMs();

    return {
        key,
        requestHash,
        status: "processing",
        createdAtMs,
        expiresAtMs: createdAtMs + ttlMs,
    };
}
```

## Runtime & SSR Notes

- Zero external dependencies and zero platform-specific globals — works identically in Node.js (`>=26.0.0`), browsers, SSR workers, and edge runtimes.
- `parseJsonRecord` returns the original object reference when passed a plain object; clone explicitly if callers mutate the returned record.
- `stableSerialize` calls `value.toJSON()` on objects that define it; pass TC39 `Temporal` instances directly instead of converting them manually.
