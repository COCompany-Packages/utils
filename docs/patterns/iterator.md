> **Language:** **English** | [Español](./iterator.es.md) · [All Patterns](../../src/patterns/README.md)

# Iterator (`@co-company/utils/patterns`)

Lazy `AsyncIterable` / `AsyncGenerator` combinators (`chunkAsync`, `mapAsync`, `filterAsync`, `takeAsync`, `collectAsync`), cursor-based pagination streaming (`paginateAsync` with `AbortSignal`), and a cross-file `AsyncIteratorRegistry` for sharing named streaming sources across modules.

```ts
import {
    chunkAsync,
    mapAsync,
    filterAsync,
    takeAsync,
    collectAsync,
    paginateAsync,
    createAsyncIteratorRegistry,
    type AsyncPageResult,
    type PaginateAsyncOptions,
    type AsyncIteratorFactory,
    type CreateAsyncIteratorRegistryOptions,
    type AsyncIteratorRegistry,
} from "@co-company/utils/patterns";
```

---

## 1. Purpose & When to Use It

The **Iterator** pattern provides uniform, sequential traversal over collections and streams without exposing their underlying storage or pagination protocol. In TypeScript and Node.js, combining `AsyncIterable` with lazy generator combinators lets you process arbitrarily large datasets with bounded memory and natural backpressure.

### Key Characteristics

- **Lazy evaluation:** `mapAsync`, `filterAsync`, `chunkAsync`, `takeAsync`, and `paginateAsync` only pull items from the upstream source as the consumer iterates (`for await (...)`).
- **Sync & async interop:** All combinators accept both `AsyncIterable<T>` and synchronous `Iterable<T>` (such as arrays, sets, or generators).
- **Safe input normalization:** `chunkAsync` normalizes `size` to a finite positive integer (`>= 1`, defaulting to `1` for invalid values); `takeAsync` normalizes `limit` to a finite non-negative integer (`>= 0`, returning immediately without pulling upstream when `0`); `paginateAsync` normalizes `maxPages` to a finite positive integer when provided.
- **Cooperative cancellation:** `paginateAsync` checks `AbortSignal` before every page fetch and before yielding each item, throwing `signal.reason ?? new Error("Async pagination aborted")`.
- **Clean upstream teardown:** Exiting early with `takeAsync` returns from the `for await` loop so upstream `AsyncGenerator` `finally` blocks run automatically.

### When to Use It

- **Cursor-paginated REST/GraphQL/SQL feeds:** Turn page-fetching functions into a clean item-by-item stream using `paginateAsync`.
- **Bulk ETL, CSV/NDJSON exports, and batch upserts:** Stream records through `filterAsync -> mapAsync -> chunkAsync` without loading millions of rows into memory.
- **Cross-module streaming registries:** Register named stream producers (e.g., `"orders"`, `"audit-logs"`) in `createAsyncIteratorRegistry` so background workers and export endpoints consume streams uniformly.

### When Not to Use It

- If all items are already in a small in-memory array and no async work is needed, standard `Array.prototype.map` / `.filter` is faster and simpler.
- If you need push-based multicasting to multiple simultaneous listeners, prefer `createObservable` or `createEventEmitter`.

---

## 2. Complete API Reference

### Interfaces & Types

#### `AsyncPageResult<TItem, TCursor>`

Shape returned by the `fetchPage` callback passed to `paginateAsync`.

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `items` | `readonly TItem[]` | *(required)* | Items retrieved in the current page; yielded one by one in order. |
| `nextCursor` | `TCursor \| null \| undefined` | `undefined` | Cursor/token for the next page. Pagination stops as soon as `nextCursor` is `undefined` or `null`. |

#### `PaginateAsyncOptions<TCursor>`

Options accepted by `paginateAsync`.

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `initialCursor` | `TCursor \| undefined` | `undefined` | Cursor passed into the very first `fetchPage(cursor)` call. |
| `maxPages` | `number \| undefined` | `Number.MAX_SAFE_INTEGER` | Upper limit on pages fetched. When provided, normalized to a finite integer `>= 1` (non-finite falls back to `Number.MAX_SAFE_INTEGER`). |
| `signal` | `AbortSignal \| undefined` | `undefined` | Optional cancellation signal checked before each `fetchPage` call and before yielding each item. Throws `signal.reason ?? new Error("Async pagination aborted")` when aborted. |

#### `AsyncIteratorFactory<TArgs extends readonly unknown[], TItem>`

```ts
export type AsyncIteratorFactory<TArgs extends readonly unknown[], TItem> = (
    ...args: TArgs
) => AsyncIterable<TItem>;
```

#### `CreateAsyncIteratorRegistryOptions`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `allowOverwrite` | `boolean \| undefined` | `true` | When `false`, registering an already-registered key throws `Error('Async iterator "<key>" is already registered')`. |

#### `AsyncIteratorRegistry<TKey extends string, TArgs extends readonly unknown[], TItem>`

Cross-file registry of named `AsyncIterable` factories.

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `register` | `key: TKey`, `factory: AsyncIteratorFactory<TArgs, TItem>` | `AsyncIteratorRegistry<TKey, TArgs, TItem>` | Registers a stream factory under `key`. Returns the registry for chaining. Throws when `allowOverwrite === false` and `key` already exists. |
| `unregister` | `key: TKey` | `boolean` | Removes `key` from the registry. Returns `true` if deleted, `false` otherwise. |
| `has` | `key: string` | `key is TKey` | Type guard verifying whether `key` is registered. |
| `keys` | *(none)* | `readonly TKey[]` | Returns a snapshot array of registered keys in insertion order. |
| `iterate` | `key: TKey`, `...args: TArgs` | `AsyncIterable<TItem>` | Looks up the factory for `key` and invokes `factory(...args)`. Throws `Error('No async iterator registered for key "<key>"')` if missing. |
| `clear` | *(none)* | `void` | Removes all registered iterator factories. |

---

### Functions

| Function | Signature | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `chunkAsync` | `chunkAsync<T>(source: AsyncIterable<T> \| Iterable<T>, size: number)` | *(required)*; `size` clamped to finite int `>= 1` (fallback `1`) | `AsyncGenerator<T[], void, undefined>` | Lazily batches items into arrays of length `size`; yields a final partial batch if leftover items remain. |
| `mapAsync` | `mapAsync<T, U>(source: AsyncIterable<T> \| Iterable<T>, project: (item: T, index: number) => Promise<U> \| U)` | *(required)* | `AsyncGenerator<U, void, undefined>` | Lazily transforms each item sequentially, passing its 0-based `index` and awaiting `project`. |
| `filterAsync` | `filterAsync<T>(source: AsyncIterable<T> \| Iterable<T>, predicate: (item: T, index: number) => Promise<boolean> \| boolean)` | *(required)* | `AsyncGenerator<T, void, undefined>` | Lazily yields items for which `await predicate(item, index)` is `true`. `index` increments for every upstream item. |
| `takeAsync` | `takeAsync<T>(source: AsyncIterable<T> \| Iterable<T>, limit: number)` | *(required)*; `limit` clamped to finite int `>= 0` (fallback `0`) | `AsyncGenerator<T, void, undefined>` | Yields at most `limit` items and closes the upstream iterator cleanly. Returns immediately without pulling from `source` when `limit <= 0` or non-finite. |
| `collectAsync` | `collectAsync<T>(source: AsyncIterable<T> \| Iterable<T>)` | *(required)* | `Promise<T[]>` | Materializes all emitted items from `source` into a single array. |
| `paginateAsync` | `paginateAsync<TItem, TCursor = string>(fetchPage: (cursor: TCursor \| undefined) => Promise<AsyncPageResult<TItem, TCursor>>, options?: PaginateAsyncOptions<TCursor>)` | `TCursor = string`, `options = {}` (`initialCursor = undefined`, `maxPages = Number.MAX_SAFE_INTEGER`, `signal = undefined`) | `AsyncGenerator<TItem, void, undefined>` | Turns any cursor/token paginated fetcher into a lazy item-by-item `AsyncGenerator`. Stops when `nextCursor` is `null`/`undefined` or `maxPages` is reached. |
| `createAsyncIteratorRegistry` | `createAsyncIteratorRegistry<TKey extends string, TArgs extends readonly unknown[], TItem>(initial?: Partial<Record<TKey, AsyncIteratorFactory<TArgs, TItem>>>, options?: CreateAsyncIteratorRegistryOptions)` | `initial = {}`, `options = {}` (`allowOverwrite = true`) | `AsyncIteratorRegistry<TKey, TArgs, TItem>` | Creates a cross-file registry of named `AsyncIterable` factories. Undefined entries in `initial` are ignored. |

---

## 3. Standalone Usage Example

Filter active warehouse SKUs, enrich them asynchronously, group them into batches of 2 for bulk API writes, and materialize the batches.

```ts
import {
    chunkAsync,
    collectAsync,
    filterAsync,
    mapAsync,
    takeAsync,
} from "@co-company/utils/patterns";

interface InventoryRow {
    readonly sku: string;
    readonly quantity: number;
    readonly archived: boolean;
}

async function* streamWarehouseRows(): AsyncGenerator<InventoryRow> {
    const rows: InventoryRow[] = [
        { sku: "SKU-001", quantity: 14, archived: false },
        { sku: "SKU-002", quantity: 0, archived: true },
        { sku: "SKU-003", quantity: 8, archived: false },
        { sku: "SKU-004", quantity: 22, archived: false },
        { sku: "SKU-005", quantity: 5, archived: false },
    ];
    for (const row of rows) {
        yield row;
    }
}

// Compose lazy async operators: only items actually consumed are pulled upstream
const activeRows = filterAsync(streamWarehouseRows(), (row) => !row.archived && row.quantity > 0);
const topThree = takeAsync(activeRows, 3);
const enriched = mapAsync(topThree, async (row, index) => ({
    position: index,
    sku: row.sku,
    quantity: row.quantity,
    syncedAt: Temporal.Now.instant().toString(),
}));
const batches = chunkAsync(enriched, 2);

const materializedBatches = await collectAsync(batches);
// materializedBatches => [ [SKU-001, SKU-003], [SKU-004] ]
```

---

## 4. Multi-File Registration & Access Example

Expose a shared `AsyncIteratorRegistry` from `registry.ts` so domain modules register their own paginated or streaming feeds while export jobs consume any registered feed uniformly.

### `registry.ts`

```ts
import {
    createAsyncIteratorRegistry,
    createRegistry,
    createToken,
    type AsyncIteratorRegistry,
} from "@co-company/utils/patterns";

export type ExportFeedKey = "audit-events" | "customer-invoices";

export interface ExportFeedQuery {
    readonly tenantId: string;
    readonly since: Temporal.Instant;
    readonly signal?: AbortSignal;
}

export interface ExportRecord {
    readonly id: string;
    readonly kind: ExportFeedKey;
    readonly createdAt: string;
    readonly payload: Record<string, unknown>;
}

// Dedicated cross-file async iterator registry
export const exportFeedRegistry = createAsyncIteratorRegistry<
    ExportFeedKey,
    [query: ExportFeedQuery],
    ExportRecord
>({}, { allowOverwrite: false });

// Optional token for container-based access
export const EXPORT_FEEDS_TOKEN = createToken<
    AsyncIteratorRegistry<ExportFeedKey, [query: ExportFeedQuery], ExportRecord>
>("exports.feeds");

export const appPatternRegistry = createRegistry().register(
    EXPORT_FEEDS_TOKEN,
    exportFeedRegistry,
);
```

### `feature-a.ts` (Registering)

```ts
import { paginateAsync } from "@co-company/utils/patterns";
import { exportFeedRegistry, type ExportRecord } from "./registry.js";

exportFeedRegistry.register("audit-events", (query) =>
    paginateAsync<ExportRecord, string>(
        async (cursor) => {
            // Simulated cursor-paginated backend query
            if (cursor === undefined) {
                return {
                    items: [
                        {
                            id: "evt_001",
                            kind: "audit-events",
                            createdAt: query.since.toString(),
                            payload: { tenantId: query.tenantId, action: "user.login" },
                        },
                    ],
                    nextCursor: "page-2",
                };
            }
            return {
                items: [
                    {
                        id: "evt_002",
                        kind: "audit-events",
                        createdAt: Temporal.Now.instant().toString(),
                        payload: { tenantId: query.tenantId, action: "role.updated" },
                    },
                ],
                nextCursor: null,
            };
        },
        { signal: query.signal, maxPages: 50 },
    ),
);
```

### `feature-b.ts` (Consuming)

```ts
import { chunkAsync, mapAsync } from "@co-company/utils/patterns";
import { appPatternRegistry, EXPORT_FEEDS_TOKEN, type ExportFeedQuery } from "./registry.js";

export async function exportFeedAsNdjsonBatches(
    feedKey: string,
    query: ExportFeedQuery,
    batchSize = 100,
): Promise<string[]> {
    const registry = appPatternRegistry.resolve(EXPORT_FEEDS_TOKEN);
    if (!registry.has(feedKey)) {
        throw new Error(`Unknown export feed "${feedKey}". Registered: ${registry.keys().join(", ")}`);
    }

    const lines = mapAsync(registry.iterate(feedKey, query), (record) => JSON.stringify(record));
    const chunks: string[] = [];

    for await (const batch of chunkAsync(lines, batchSize)) {
        chunks.push(batch.join("\n"));
    }

    return chunks;
}
```

---

## 5. Advanced Usage: `paginateAsync` with `AbortSignal`, `initialCursor`, & `maxPages`

Combine `paginateAsync` with `AbortController` timeouts, `maxPages` safety caps, `initialCursor` resumption, and lazy downstream operators so you never fetch more pages than needed.

```ts
import {
    chunkAsync,
    filterAsync,
    paginateAsync,
    takeAsync,
} from "@co-company/utils/patterns";

interface ApiOrder {
    readonly id: string;
    readonly totalCents: number;
    readonly placedAt: string;
}

const controller = new AbortController();

// Resume pagination from a persisted bookmark cursor with strict page cap & abort support
const orderStream = paginateAsync<ApiOrder, string>(
    async (cursor) => {
        const params = new URLSearchParams({ limit: "50" });
        if (cursor) {
            params.set("cursor", cursor);
        }

        const response = await fetch(`https://api.co-company.com/orders?${params.toString()}`, {
            signal: controller.signal,
        });
        if (!response.ok) {
            throw new Error(`Orders API returned HTTP ${response.status}`);
        }

        const body = (await response.json()) as {
            items: ApiOrder[];
            nextCursor: string | null;
        };
        return { items: body.items, nextCursor: body.nextCursor };
    },
    {
        initialCursor: "cursor_2026_01_0001", // Resume from checkpoint
        maxPages: 10, // Safety cap to avoid runaway cursor loops
        signal: controller.signal, // Checked before each page fetch & each yielded item
    },
);

// Only fetch enough pages to collect 25 high-value orders, processed in batches of 5
const highValueOrders = filterAsync(orderStream, (order) => order.totalCents >= 50_000);
const cappedOrders = takeAsync(highValueOrders, 25);

for await (const batch of chunkAsync(cappedOrders, 5)) {
    console.log(
        `[${Temporal.Now.instant().toString()}] Syncing batch of ${batch.length} high-value orders`,
    );
}
```
