> **Language:** **English** | [Español](./types.es.md) · [Package README](../../README.md)

# Core Types & Infrastructure Contracts

```ts
import type {
    UUID,
    ISODateString,
    TimeFormat,
    DataResponse,
    MessageResponse,
    ErrorResponse,
    ServiceHealthStatus,
    CacheClient,
    QueryResultRow,
    DbQueryResult,
    IQueryExecutor,
    IDatabaseClient,
    IUnitOfWork,
    SaveFileInput,
    StoredFileResult,
    IFileStorage,
    RateLimitResult,
    IRateLimitStore,
    IdempotencyRecordStatus,
    IdempotencyRecord,
    IIdempotencyStore,
    EmailAttachment,
    EmailMessage,
    IEmailService,
} from "@co-company/utils/types";
```

## Overview & When to Use

`@co-company/utils/types` defines the shared, zero-runtime TypeScript types and infrastructure port interfaces used across backend services, workers, and frontend clients. Because this subpath contains **only type declarations** (no runtime JavaScript exports), importing from it with `import type` adds zero bundle weight and works safely in Node.js, browsers, edge runtimes, and SSR builds.

Use this subpath when you want to:

- Share canonical API response envelopes (`DataResponse`, `MessageResponse`, `ErrorResponse`) and health check payloads (`ServiceHealthStatus`) between server handlers and UI clients.
- Decouple domain logic from concrete infrastructure drivers via ports/interfaces for caching (`CacheClient`), SQL databases (`IQueryExecutor`, `IDatabaseClient`, `IUnitOfWork`), file storage (`IFileStorage`), rate limiting (`IRateLimitStore`), idempotency (`IIdempotencyStore`), and email delivery (`IEmailService`).
- Standardize primitive domain aliases (`UUID`, `ISODateString`, `TimeFormat`).

---

## API Reference

### Primitive Type Aliases

| Symbol | Definition | Description |
| :--- | :--- | :--- |
| `UUID` | `string` | Semantic alias for a UUID string (not branded at runtime). Validate with `isUuid` from `@co-company/utils/string`. |
| `ISODateString` | `string` | Semantic alias for an ISO 8601 date/timestamp string (e.g., from `Temporal.Now.instant().toString()` or `Temporal.PlainDate.toString()`). |
| `TimeFormat` | `"12h" \| "24h"` | Union literal representing clock display preference. |

### API Response & Health Interfaces

#### `DataResponse<T>`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly data` | `T` | Yes | Response payload wrapped in a standard `data` envelope. |

#### `MessageResponse`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly message` | `string` | Yes | Human-readable confirmation or status message. |

#### `ErrorResponse`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly error` | `string` | Yes | Machine-readable error code (commonly aligned with `AppError.code`). |
| `readonly message` | `string` | Yes | Human-readable error message. |
| `readonly details` | `unknown` | No | Optional structured validation or diagnostic payload. |
| `readonly correlationId` | `string` | No | Optional request correlation/trace identifier for log lookup. |

#### `ServiceHealthStatus`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly status` | `"ok" \| "unreachable"` | Yes | Reachability state of a dependent service. |
| `readonly latencyMs` | `number` | Yes | Measured round-trip health-check latency in milliseconds. |

---

### Cache Contract

#### `CacheClient`

| Method | Signature | Description |
| :--- | :--- | :--- |
| `initialize` | `initialize(): Promise<void>` | Establishes connections or prepares the underlying cache client. |
| `setData` | `setData<T>(key: string, data: T, ttlSeconds?: number): Promise<T>` | Stores `data` under `key` with an optional TTL in seconds and returns the stored value. |
| `getData` | `getData<T>(key: string): Promise<T \| null>` | Reads the cached value for `key`, or `null` on a cache miss. |
| `updateData` | `updateData<T>(key: string, data: T, ttlSeconds?: number): Promise<T>` | Replaces the cached value for `key` with an optional TTL in seconds and returns the updated value. |
| `deleteKey` | `deleteKey(key: string): Promise<boolean>` | Deletes `key` and returns `true` if a record was removed. |
| `existKey` | `existKey(key: string): Promise<boolean>` | Checks whether `key` currently exists in the cache. |
| `close` | `close(): Promise<void>` | Gracefully closes connections and releases resources. |

---

### Database Contracts

#### `QueryResultRow`

| Symbol | Definition | Description |
| :--- | :--- | :--- |
| `QueryResultRow` | `Record<string, unknown>` | Base constraint for a single SQL result row object. |

#### `DbQueryResult<T extends QueryResultRow = QueryResultRow>`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly rows` | `readonly T[]` | Yes | Immutable array of returned row objects. |
| `readonly rowCount` | `number` | Yes | Number of rows returned or affected by the query. |

#### `IQueryExecutor`

| Method | Signature | Description |
| :--- | :--- | :--- |
| `query` | `query<T extends QueryResultRow = QueryResultRow>(sql: string, params?: readonly unknown[]): Promise<DbQueryResult<T>>` | Executes a parameterized SQL statement and resolves with typed rows and `rowCount`. |

#### `IDatabaseClient`

Extends `IQueryExecutor` with lifecycle, transaction, and health-check operations.

| Method | Signature | Description |
| :--- | :--- | :--- |
| `query` | *(inherited from `IQueryExecutor`)* | Executes a parameterized SQL statement outside an explicit transaction. |
| `initialize` | `initialize(): Promise<void>` | Initializes the connection pool or database client. |
| `transaction` | `transaction<T>(work: (tx: IQueryExecutor) => Promise<T>): Promise<T>` | Runs `work` inside a transaction scope, committing on success and rolling back on rejection. |
| `healthCheck` | `healthCheck(): Promise<boolean>` | Returns `true` if the database is reachable and healthy. |
| `close` | `close(): Promise<void>` | Gracefully drains and closes database connections. |

#### `IUnitOfWork<TRepos>`

| Method | Signature | Description |
| :--- | :--- | :--- |
| `execute` | `execute<T>(work: (repos: TRepos) => Promise<T>): Promise<T>` | Executes a multi-repository unit of work with transactional repository instances (`repos`). |

---

### Storage Contracts

#### `SaveFileInput<TCategory extends string = string>`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly category` | `TCategory` | Yes | Logical storage bucket/category (defaults to `string`; narrow with a string literal union). |
| `readonly originalName` | `string` | Yes | Original filename supplied by the uploader or caller. |
| `readonly mimeType` | `string` | Yes | Media/MIME type of the file content (e.g., `"image/webp"`). |
| `readonly buffer` | `Uint8Array` | Yes | Raw file bytes (runtime-agnostic; works in Node.js and Web APIs). |

#### `StoredFileResult`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly storageKey` | `string` | Yes | Internal canonical storage key identifying the saved object. |
| `readonly sizeBytes` | `number` | Yes | Stored payload length in bytes. |
| `readonly sha256` | `string` | Yes | SHA-256 content digest string. |
| `readonly publicUrl` | `string \| null` | Yes | Publicly accessible URL if available, otherwise `null` for private objects. |

#### `IFileStorage<TCategory extends string = string>`

| Method | Signature | Description |
| :--- | :--- | :--- |
| `save` | `save(input: SaveFileInput<TCategory>): Promise<StoredFileResult>` | Persists a file and returns storage metadata. |
| `read` | `read(storageKey: string): Promise<Uint8Array \| null>` | Reads raw bytes for `storageKey`, or `null` if not found. |
| `exists` | `exists(storageKey: string): Promise<boolean>` | Checks whether an object exists at `storageKey`. |
| `delete` | `delete(storageKey: string): Promise<boolean>` | Removes the object at `storageKey` and returns `true` if deleted. |
| `extractStorageKeyFromPublicUrl` | `extractStorageKeyFromPublicUrl(url: string): string \| null` | Parses a public URL back to its `storageKey`, or `null` if the URL does not belong to this storage adapter. |

---

### Rate Limit Contracts

#### `RateLimitResult`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly allowed` | `boolean` | Yes | Whether the request is permitted under the quota. |
| `readonly count` | `number` | Yes | Current request count recorded in the active window. |
| `readonly limit` | `number` | Yes | Maximum allowed requests for the window. |
| `readonly remaining` | `number` | Yes | Remaining requests before throttling begins. |
| `readonly resetAtMs` | `number` | Yes | Epoch timestamp in milliseconds when the current window resets (e.g., `Temporal.Now.instant().epochMilliseconds`). |

#### `IRateLimitStore`

| Method | Signature | Description |
| :--- | :--- | :--- |
| `consume` | `consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>` | Atomically increments the counter for `key` within a `windowSeconds` window against `limit`. |

---

### Idempotency Contracts

#### `IdempotencyRecordStatus`

| Symbol | Definition | Description |
| :--- | :--- | :--- |
| `IdempotencyRecordStatus` | `"processing" \| "completed" \| "failed"` | Lifecycle state of an idempotency record. |

#### `IdempotencyRecord<TResponse = unknown>`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly key` | `string` | Yes | Client-supplied idempotency key (often scoped by tenant/route). |
| `readonly requestHash` | `string` | Yes | Deterministic fingerprint of the request payload (e.g., hash of `stableSerialize` output). |
| `readonly status` | `IdempotencyRecordStatus` | Yes | Current execution status (`"processing"`, `"completed"`, or `"failed"`). |
| `readonly statusCode` | `number` | No | Optional HTTP status code captured when completed or failed. |
| `readonly responseBody` | `TResponse` | No | Optional cached response payload returned on replay. |
| `readonly createdAtMs` | `number` | Yes | Creation epoch timestamp in milliseconds. |
| `readonly expiresAtMs` | `number` | Yes | Expiration epoch timestamp in milliseconds. |

#### `IIdempotencyStore`

| Method | Signature | Description |
| :--- | :--- | :--- |
| `get` | `get<T = unknown>(key: string): Promise<IdempotencyRecord<T> \| null>` | Fetches an existing idempotency record by key, or `null` if absent. |
| `createIfNotExists` | `createIfNotExists(record: IdempotencyRecord, ttlSeconds?: number): Promise<boolean>` | Atomically inserts `record` only if `key` does not exist; returns `true` if inserted. |
| `update` | `update<T = unknown>(record: IdempotencyRecord<T>, ttlSeconds?: number): Promise<void>` | Updates an existing record (e.g., transitioning from `"processing"` to `"completed"`). |
| `delete` | `delete(key: string): Promise<void>` | Removes an idempotency record (e.g., after a transient failure to permit retry). |

---

### Email Contracts

#### `EmailAttachment`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly filename` | `string` | Yes | Display filename for the recipient's email client. |
| `readonly contentType` | `string` | Yes | MIME type of the attachment (e.g., `"application/pdf"`). |
| `readonly content` | `Uint8Array` | No | Inline attachment bytes (mutually interchangeable with `storageKey` depending on adapter). |
| `readonly storageKey` | `string` | No | Reference to a file stored in an `IFileStorage` adapter. |

#### `EmailMessage`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly to` | `string \| readonly string[]` | Yes | Primary recipient address or list of addresses. |
| `readonly subject` | `string` | Yes | Email subject line. |
| `readonly text` | `string` | No | Plain-text message body. |
| `readonly html` | `string` | No | HTML message body. |
| `readonly cc` | `string \| readonly string[]` | No | Carbon-copy recipient(s). |
| `readonly bcc` | `string \| readonly string[]` | No | Blind carbon-copy recipient(s). |
| `readonly replyTo` | `string` | No | Reply-To email address. |
| `readonly attachments` | `readonly EmailAttachment[]` | No | Optional list of inline or storage-backed attachments. |

#### `IEmailService`

| Method | Signature | Description |
| :--- | :--- | :--- |
| `send` | `send(message: EmailMessage): Promise<void>` | Dispatches the email message via the configured transport adapter. |

---

## Examples

### Quick Start: Typed API Envelopes & Health Check

```ts
import type {
    DataResponse,
    ErrorResponse,
    ISODateString,
    ServiceHealthStatus,
    UUID,
} from "@co-company/utils/types";

interface InvoiceSummary {
    readonly id: UUID;
    readonly issuedAt: ISODateString;
    readonly totalCents: number;
}

export function buildInvoiceResponse(invoiceId: UUID, totalCents: number): DataResponse<InvoiceSummary> {
    return {
        data: {
            id: invoiceId,
            issuedAt: Temporal.Now.instant().toString(),
            totalCents,
        },
    };
}

export function buildHealthPayload(latencyMs: number, isHealthy: boolean): ServiceHealthStatus {
    return {
        status: isHealthy ? "ok" : "unreachable",
        latencyMs,
    };
}

export function toErrorEnvelope(code: string, message: string, correlationId?: string): ErrorResponse {
    return {
        error: code,
        message,
        ...(correlationId ? { correlationId } : {}),
    };
}
```

### Implementing an In-Memory `IRateLimitStore` & `CacheClient`

```ts
import type { CacheClient, IRateLimitStore, RateLimitResult } from "@co-company/utils/types";

export class MemoryRateLimitStore implements IRateLimitStore {
    private readonly windows = new Map<string, { count: number; resetAtMs: number }>();

    async consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
        const nowMs = Temporal.Now.instant().epochMilliseconds;
        const existing = this.windows.get(key);
        const windowMs = windowSeconds * 1000;

        if (!existing || nowMs >= existing.resetAtMs) {
            const resetAtMs = nowMs + windowMs;
            this.windows.set(key, { count: 1, resetAtMs });
            return { allowed: 1 <= limit, count: 1, limit, remaining: Math.max(0, limit - 1), resetAtMs };
        }

        const nextCount = existing.count + 1;
        this.windows.set(key, { count: nextCount, resetAtMs: existing.resetAtMs });
        return {
            allowed: nextCount <= limit,
            count: nextCount,
            limit,
            remaining: Math.max(0, limit - nextCount),
            resetAtMs: existing.resetAtMs,
        };
    }
}

export async function getOrLoadCached<T>(
    cache: CacheClient,
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
): Promise<T> {
    const cached = await cache.getData<T>(key);
    if (cached !== null) {
        return cached;
    }
    const fresh = await loader();
    return cache.setData(key, fresh, ttlSeconds);
}
```

### Composing Contracts: File Upload + Database Unit of Work + Email

```ts
import type {
    IEmailService,
    IFileStorage,
    IUnitOfWork,
    QueryResultRow,
    UUID,
} from "@co-company/utils/types";

type AssetCategory = "avatars" | "invoices" | "contracts";

interface InvoiceRow extends QueryResultRow {
    readonly id: UUID;
    readonly storage_key: string;
}

interface BillingRepos {
    readonly invoices: {
        insert(storageKey: string, recipient: string): Promise<InvoiceRow>;
    };
}

export async function storeAndSendInvoice(deps: {
    readonly storage: IFileStorage<AssetCategory>;
    readonly uow: IUnitOfWork<BillingRepos>;
    readonly email: IEmailService;
    readonly pdfBytes: Uint8Array;
    readonly recipient: string;
    readonly invoiceNumber: string;
}): Promise<InvoiceRow> {
    const stored = await deps.storage.save({
        category: "invoices",
        originalName: `invoice-${deps.invoiceNumber}.pdf`,
        mimeType: "application/pdf",
        buffer: deps.pdfBytes,
    });

    const row = await deps.uow.execute((repos) =>
        repos.invoices.insert(stored.storageKey, deps.recipient),
    );

    await deps.email.send({
        to: deps.recipient,
        subject: `Invoice ${deps.invoiceNumber}`,
        text: `Your invoice ${deps.invoiceNumber} is attached.`,
        attachments: [
            {
                filename: `invoice-${deps.invoiceNumber}.pdf`,
                contentType: "application/pdf",
                storageKey: stored.storageKey,
            },
        ],
    });

    return row;
}
```

### Idempotency Lifecycle with `IIdempotencyStore`

```ts
import type { IdempotencyRecord, IIdempotencyStore } from "@co-company/utils/types";

export async function runIdempotent<TResponse>(
    store: IIdempotencyStore,
    key: string,
    requestHash: string,
    ttlSeconds: number,
    execute: () => Promise<{ statusCode: number; body: TResponse }>,
): Promise<{ replayed: boolean; statusCode: number; body: TResponse }> {
    const now = Temporal.Now.instant();
    const pending: IdempotencyRecord<TResponse> = {
        key,
        requestHash,
        status: "processing",
        createdAtMs: now.epochMilliseconds,
        expiresAtMs: now.add({ seconds: ttlSeconds }).epochMilliseconds,
    };

    const acquired = await store.createIfNotExists(pending, ttlSeconds);
    if (!acquired) {
        const existing = await store.get<TResponse>(key);
        if (existing?.status === "completed" && existing.responseBody !== undefined) {
            return {
                replayed: true,
                statusCode: existing.statusCode ?? 200,
                body: existing.responseBody,
            };
        }
        throw new Error(`Idempotency key "${key}" is already in state "${existing?.status ?? "unknown"}".`);
    }

    try {
        const result = await execute();
        await store.update<TResponse>(
            {
                ...pending,
                status: "completed",
                statusCode: result.statusCode,
                responseBody: result.body,
            },
            ttlSeconds,
        );
        return { replayed: false, statusCode: result.statusCode, body: result.body };
    } catch (error) {
        await store.delete(key);
        throw error;
    }
}
```
