> **Language:** **English** | [Español](./pagination.es.md) · [Package README](../../README.md)

# Pagination (`@co-company/utils/pagination`)

```ts
import {
    parsePaginationQuery,
    buildPaginationMeta,
    paginateArray,
    matchesSearch,
    encodeCursor,
    decodeCursor,
    paginateWithCursor,
    type SortOrder,
    type PaginationParams,
    type PaginationMeta,
    type CursorPayload,
    type CursorPaginationOptions,
    type CursorPaginationResult,
    type PaginatedResult,
    type ParsePaginationOptions,
} from "@co-company/utils/pagination";
```

## Overview

The `@co-company/utils/pagination` subpath provides zero-dependency, runtime-agnostic helpers for both **offset-based pagination** and **deterministic cursor-based pagination** powered by TC39 `Temporal.Instant` nanosecond precision. It also includes a case-insensitive multi-field substring search matcher for in-memory filtering.

### When to use it

- **HTTP / API query parsing**: Validate `page` and `limit` query parameters strictly (returning HTTP 400 `AppError` on invalid input) and clamp `limit` against a safe maximum.
- **Database or in-memory offset pagination**: Compute consistent `PaginationMeta` envelopes (`total`, `page`, `limit`, `totalPages`, `hasNext`, `hasPrev`) or slice arrays directly.
- **Incremental sync & infinite scroll feeds**: Produce opaque base64url cursors encoding `{ ts, id }` with `Temporal.Instant` precision and locale-independent UTF-16 code-unit tie-breaking, optionally filtered by `updatedSince`.
- **Quick table search**: Filter records in memory across nullable string/number fields with `matchesSearch`.

> **Runtime note:** Because `encodeCursor`, `decodeCursor`, and `paginateWithCursor` use `Temporal.Instant`, the runtime must provide the TC39 `Temporal` global (Node.js `>=26.0.0` or a compatible polyfill in older browsers/SSR environments). All helpers avoid `node:*` imports and work in both Node.js and browser bundles.

---

## Exported Symbols Summary

| Kind | Count | Symbols |
| --- | --- | --- |
| Types & Interfaces | 8 | `SortOrder`, `PaginationParams`, `PaginationMeta`, `CursorPayload`, `CursorPaginationOptions<T>`, `CursorPaginationResult<T>`, `PaginatedResult<T>`, `ParsePaginationOptions` |
| Functions | 7 | `parsePaginationQuery`, `buildPaginationMeta`, `paginateArray`, `matchesSearch`, `encodeCursor`, `decodeCursor`, `paginateWithCursor` |

---

## API Reference — Types & Interfaces

### `SortOrder`

```ts
export type SortOrder = "asc" | "desc";
```

Sort direction for cursor-based pagination.

### `PaginationParams`

| Property | Type | Description |
| --- | --- | --- |
| `page` | `readonly number` | 1-based page number. |
| `limit` | `readonly number` | Number of items per page (already clamped to `maxLimit` when produced by `parsePaginationQuery`). |
| `offset` | `readonly number` | 0-based start index computed as `(page - 1) * limit`. |

### `PaginationMeta`

| Property | Type | Description |
| --- | --- | --- |
| `total` | `readonly number` | Total number of matching records. |
| `page` | `readonly number` | Current 1-based page number (always `1` in cursor mode). |
| `limit` | `readonly number` | Page size used to compute the slice. |
| `totalPages` | `readonly number` | Total pages (`0` when `total === 0`, otherwise `Math.ceil(total / limit)`). |
| `hasNext` | `readonly boolean` | Whether a subsequent page exists. |
| `hasPrev` | `readonly boolean` | Whether a preceding page exists. |
| `nextCursor` | `readonly string \| null \| undefined` | Optional opaque base64url cursor for the next page (populated by `paginateWithCursor`; omitted by `buildPaginationMeta` and `paginateArray`). |

### `CursorPayload`

| Property | Type | Description |
| --- | --- | --- |
| `ts` | `readonly string` | Validated ISO-8601 `Temporal.Instant` string representation (e.g., `"2026-12-31T18:00:00Z"`). |
| `id` | `readonly string` | Record identifier used as the deterministic tie-breaker when timestamps are equal. |

### `CursorPaginationOptions<T>`

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `cursor` | `readonly string \| undefined` | `undefined` | Opaque cursor from a previous `nextCursor`. Empty or malformed cursors are ignored and treated as `null`. |
| `updatedSince` | `readonly Temporal.Instant \| string \| undefined` | `undefined` | Optional inclusive lower bound timestamp (`entry >= updatedSince`). Strings are parsed via `toInstant()`. |
| `order` | `readonly SortOrder \| undefined` | `"desc"` | Sort direction (`"asc"` or `"desc"`). |
| `limit` | `readonly number \| undefined` | `defaultLimit` | Requested page size (normalized to integer `>= 1`, then clamped to `maxLimit`). |
| `defaultLimit` | `readonly number \| undefined` | `25` | Fallback page size when `limit` is omitted or non-finite. |
| `maxLimit` | `readonly number \| undefined` | `200` | Upper bound enforced on `limit` (normalized to integer `>= 1`). |
| `getTimestamp` | `readonly (item: T) => Temporal.Instant \| string` | Required | Extracts the item's timestamp as a `Temporal.Instant` or ISO-8601 instant string. |
| `getId` | `readonly (item: T) => string` | Required | Extracts the item's stable string ID for deterministic tie-breaking. |

### `CursorPaginationResult<T>`

| Property | Type | Description |
| --- | --- | --- |
| `items` | `readonly T[]` | Items belonging to the requested cursor page. |
| `pagination` | `readonly PaginationMeta` | Pagination metadata including `nextCursor` (`string` when `hasNext` is `true`, otherwise `null`). |

### `PaginatedResult<T>`

| Property | Type | Description |
| --- | --- | --- |
| `items` | `readonly T[]` | Sliced items for the requested offset page. |
| `pagination` | `readonly PaginationMeta` | Pagination metadata computed by `buildPaginationMeta`. |

### `ParsePaginationOptions`

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `defaultLimit` | `readonly number \| undefined` | `20` | Default `limit` when `query.limit` is `undefined`, `null`, or `""`. |
| `maxLimit` | `readonly number \| undefined` | `100` | Maximum allowed `limit`. Values above `maxLimit` are clamped down rather than throwing. |

---

## API Reference — Functions

### `parsePaginationQuery(query, options?)`

Parses and validates `page` and `limit` from a query-string record into normalized `PaginationParams`.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `query` | `Readonly<Record<string, unknown>>` | Required | Raw query object (reads `query.page` and `query.limit`). `undefined`, `null`, and `""` fall back to defaults. |
| `options` | `ParsePaginationOptions` | `{}` | Optional `defaultLimit` (`20`) and `maxLimit` (`100`). |

**Returns:** `PaginationParams` (`{ page, limit, offset }`)

**Behavior & normalization:**
- Uses `parsePositiveInt` from `@co-company/utils/number` with fallback `1` for `page` and `defaultLimit` for `limit`.
- Accepts positive safe integer numbers (`>= 1`) or trimmed strings matching `/^\d+$/` that parse to a positive safe integer.
- Clamps `limit` via `Math.min(rawLimit, maxLimit)`.
- Computes `offset = (page - 1) * limit`.

**Thrown errors:**
- `AppError<"BAD_REQUEST">` (HTTP `400`) via `AppError.badRequest(...)`:
  - Non-safe-integer number, number `< 1`, or non-string/non-number value:
    `Invalid ${fieldName}: expected a positive integer.`
  - String failing `/^\d+$/` or not parsing to a safe integer `>= 1`:
    `Invalid ${fieldName}: "${raw}". Expected a positive integer.`

---

### `buildPaginationMeta(total, page, limit)`

Builds a safe `PaginationMeta` object from total item count, page number, and page size.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `total` | `number` | Required | Total record count (floored to finite integer `>= 0`, fallback `0`). |
| `page` | `number` | Required | Current 1-based page number (floored to finite integer `>= 1`, fallback `1`). |
| `limit` | `number` | Required | Page size (floored to finite integer `>= 1`, fallback `1`). |

**Returns:** `PaginationMeta` — `totalPages` is `0` when `total === 0`, otherwise `Math.ceil(safeTotal / safeLimit)`. `hasNext` is `safePage < totalPages`, `hasPrev` is `safePage > 1 && totalPages > 0`.

**Thrown errors:** None.

---

### `paginateArray(items, pagination)`

Slices an in-memory array using `PaginationParams` and returns both the slice and computed metadata.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `items` | `readonly T[]` | Required | Full array of items to slice. |
| `pagination` | `PaginationParams` | Required | Pagination parameters (`offset` normalized to int `>= 0`, `limit` normalized to int `>= 1`). |

**Returns:** `PaginatedResult<T>` (`{ items: slice, pagination: buildPaginationMeta(items.length, pagination.page, safeLimit) }`).

**Thrown errors:** None.

---

### `matchesSearch(search, fields)`

Performs a case-insensitive substring check across one or more fields.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `search` | `string \| null \| undefined` | Required | Search query. Trimmed and lowercased; empty/whitespace/`null`/`undefined` returns `true`. |
| `fields` | `readonly (string \| number \| null \| undefined)[]` | Required | Candidate field values. `null` and `undefined` entries are skipped; others are coerced with `String(field)`. |

**Returns:** `boolean` — `true` if `search` is empty or at least one non-nullish field contains the needle.

**Thrown errors:** None.

---

### `encodeCursor(timestamp, id)`

Encodes a `Temporal.Instant` (or ISO-8601 instant string) and record ID into an unpadded base64url JSON cursor.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `timestamp` | `Temporal.Instant \| string` | Required | Instant value; strings are parsed with `toInstant()` (`Temporal.Instant.from`). |
| `id` | `string` | Required | Record identifier paired with the timestamp for deterministic ordering. |

**Returns:** `string` — unpadded base64url encoding of `JSON.stringify({ ts: instant.toString(), id })`.

**Thrown errors:**
- `RangeError` / `SyntaxError` (from `Temporal.Instant.from`) if `timestamp` is a string that is not a valid ISO-8601 instant.

---

### `decodeCursor(cursor)`

Decodes and validates an opaque cursor produced by `encodeCursor`.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `cursor` | `string \| undefined \| null` | Required | Cursor string to decode (trimmed before decoding). |

**Returns:** `CursorPayload | null` — `{ ts, id }` when valid, or `null` when empty, whitespace-only, invalid base64url, invalid JSON, missing string `ts`/`id`, or when `ts` fails `toInstant()`.

**Thrown errors:** None (all decoding/validation errors are caught and converted to `null`).

---

### `paginateWithCursor(items, options)`

Performs deterministic cursor-based pagination over an array of items with optional `updatedSince` incremental filtering and `Temporal.Instant` nanosecond ordering.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `items` | `readonly T[]` | Required | Source items to filter, sort, and paginate. |
| `options` | `CursorPaginationOptions<T>` | Required | Cursor, `updatedSince`, `order` (`"desc"`), `limit` (`defaultLimit`), `defaultLimit` (`25`), `maxLimit` (`200`), `getTimestamp`, and `getId`. |

**Returns:** `CursorPaginationResult<T>`

**Behavior & nuances:**
- Items are filtered inclusively against `updatedSince` (`Temporal.Instant.compare(entry.instant, updatedSinceInstant) >= 0`).
- Sorting uses `Temporal.Instant.compare(a.instant, b.instant)` first, then locale-independent UTF-16 code-unit comparison (`compareCodeUnits(a.id, b.id)`). The comparison is negated when `order === "desc"`.
- Items strictly after the decoded cursor (`>` for `"asc"`, `<` for `"desc"`) are kept.
- `pagination.total` reflects the total count **after** `updatedSince` filtering and **before** applying `cursor`.
- `pagination.page` is always `1`; `pagination.totalPages` is `total === 0 ? 0 : Math.ceil(total / limit)`.
- `pagination.hasNext` is `afterCursor.length > limit`.
- `pagination.hasPrev` is `decodedCursor !== null && afterCursor.length < prepared.length`.
- `pagination.nextCursor` is `encodeCursor(lastEntry.instant, lastEntry.id)` when `hasNext` is `true`, otherwise `null`.
- Malformed `cursor` values are silently treated as `null` (restarts from the first page).

**Thrown errors:**
- `RangeError` / `SyntaxError` (from `Temporal.Instant.from`) if `options.updatedSince` or any value returned by `options.getTimestamp(item)` is an invalid ISO-8601 instant string.

---

## Examples

### 1. Quick start: offset pagination from HTTP query params

```ts
import {
    parsePaginationQuery,
    paginateArray,
    matchesSearch,
} from "@co-company/utils/pagination";

interface Invoice {
    readonly id: string;
    readonly customer: string;
    readonly invoiceNumber: number;
    readonly issuedAt: Temporal.Instant;
}

const invoices: readonly Invoice[] = [
    {
        id: "inv-001",
        customer: "Acme Logistics",
        invoiceNumber: 1041,
        issuedAt: Temporal.Instant.from("2026-12-20T09:15:00Z"),
    },
    {
        id: "inv-002",
        customer: "Northwind Retail",
        invoiceNumber: 1042,
        issuedAt: Temporal.Instant.from("2026-12-22T14:30:00Z"),
    },
    {
        id: "inv-003",
        customer: "Acme Cloud Services",
        invoiceNumber: 1043,
        issuedAt: Temporal.Instant.from("2026-12-25T11:00:00Z"),
    },
];

// Parse HTTP query parameters with custom defaults
const pagination = parsePaginationQuery(
    { page: "1", limit: "2" },
    { defaultLimit: 10, maxLimit: 50 },
);

// Combine with multi-field substring search before slicing
const filtered = invoices.filter((inv) =>
    matchesSearch("acme", [inv.customer, inv.invoiceNumber, inv.id]),
);

const result = paginateArray(filtered, pagination);
// result.items -> [inv-001, inv-003]
// result.pagination -> { total: 2, page: 1, limit: 2, totalPages: 1, hasNext: false, hasPrev: false }
```

### 2. Error handling when validating untrusted query strings

```ts
import { isAppError } from "@co-company/utils/errors";
import { parsePaginationQuery } from "@co-company/utils/pagination";

function handleListRequest(query: Record<string, unknown>) {
    try {
        // limit=500 is clamped to maxLimit (100) without throwing,
        // while page="abc" or limit=0 throws AppError(400, "BAD_REQUEST").
        const params = parsePaginationQuery(query, { defaultLimit: 20, maxLimit: 100 });
        return { ok: true as const, params };
    } catch (error) {
        if (isAppError(error)) {
            return {
                ok: false as const,
                statusCode: error.statusCode, // 400
                code: error.code,             // "BAD_REQUEST"
                message: error.message,       // e.g. 'Invalid page: "abc". Expected a positive integer.'
            };
        }
        throw error;
    }
}
```

### 3. Cursor-based incremental sync with `Temporal.Instant` and `updatedSince`

```ts
import {
    paginateWithCursor,
    decodeCursor,
    type CursorPaginationResult,
} from "@co-company/utils/pagination";

interface AuditEvent {
    readonly id: string;
    readonly actor: string;
    readonly updatedAt: Temporal.Instant;
}

const events: readonly AuditEvent[] = [
    { id: "evt-a", actor: "alice", updatedAt: Temporal.Instant.from("2026-12-30T10:00:00.000000100Z") },
    { id: "evt-b", actor: "bob",   updatedAt: Temporal.Instant.from("2026-12-30T10:00:00.000000100Z") },
    { id: "evt-c", actor: "carol", updatedAt: Temporal.Instant.from("2026-12-31T08:00:00Z") },
    { id: "evt-d", actor: "dave",  updatedAt: Temporal.Instant.from("2026-12-31T12:00:00Z") },
];

const since = Temporal.Now.instant().subtract({ hours: 48 });

// Page 1 (ascending for sync consumers)
const page1: CursorPaginationResult<AuditEvent> = paginateWithCursor(events, {
    order: "asc",
    limit: 2,
    updatedSince: since,
    getTimestamp: (e) => e.updatedAt,
    getId: (e) => e.id,
});

// Inspect the opaque cursor safely on the server if needed
const payload = decodeCursor(page1.pagination.nextCursor);
// payload -> { ts: "2026-12-30T10:00:00.0000001Z", id: "evt-b" }

// Page 2 resumes strictly after (evt-b) even though evt-a and evt-b share the exact same nanosecond
const page2 = paginateWithCursor(events, {
    cursor: page1.pagination.nextCursor ?? undefined,
    order: "asc",
    limit: 2,
    updatedSince: since,
    getTimestamp: (e) => e.updatedAt,
    getId: (e) => e.id,
});
// page2.items -> [evt-c, evt-d], page2.pagination.hasPrev === true, page2.pagination.hasNext === false
```

### 4. SQL/ORM integration using `parsePaginationQuery`, `buildPaginationMeta`, and `encodeCursor`

```ts
import {
    parsePaginationQuery,
    buildPaginationMeta,
    encodeCursor,
    decodeCursor,
    type PaginationMeta,
} from "@co-company/utils/pagination";

interface UserRow {
    readonly id: string;
    readonly email: string;
    readonly created_at: string;
}

interface UserRepository {
    findPage(limit: number, offset: number): Promise<{ rows: readonly UserRow[]; total: number }>;
    findAfter(
        cursor: { ts: string; id: string } | null,
        limit: number,
    ): Promise<readonly UserRow[]>;
}

// Offset-based endpoint
export async function listUsersOffset(repo: UserRepository, query: Record<string, unknown>) {
    const { page, limit, offset } = parsePaginationQuery(query, { defaultLimit: 25, maxLimit: 100 });
    const { rows, total } = await repo.findPage(limit, offset);
    const pagination: PaginationMeta = buildPaginationMeta(total, page, limit);
    return { items: rows, pagination };
}

// Keyset / cursor-based endpoint using encodeCursor/decodeCursor directly with SQL
export async function listUsersKeyset(
    repo: UserRepository,
    cursorParam: string | undefined,
    limit = 25,
) {
    const decoded = decodeCursor(cursorParam);
    const rows = await repo.findAfter(decoded, limit + 1);
    const hasNext = rows.length > limit;
    const items = hasNext ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];

    return {
        items,
        nextCursor: hasNext && last ? encodeCursor(last.created_at, last.id) : null,
    };
}
```
