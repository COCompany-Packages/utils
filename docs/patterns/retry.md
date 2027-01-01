> **Language:** **English** | [Español](./retry.es.md) · [All Patterns](../../src/patterns/README.md)

# Retry (`@co-company/utils/patterns`)

Resilient retry primitives with capped exponential backoff, equal jitter (to prevent retry storms), cooperative `AbortSignal` cancellation, selective error filtering (`shouldRetry`), structured `@co-company/logger`-compatible notifications, non-throwing `Result` wrapping (`retryResult`), and a cross-file `RetryPolicyRegistry` for centralized reusable policies.

```ts
import {
    retry,
    retryResult,
    createRetryPolicyRegistry,
    type RetryLoggerLike,
    type RetryOptions,
    type CreateRetryPolicyRegistryOptions,
    type RetryPolicyRegistry,
} from "@co-company/utils/patterns";
```

---

## 1. Purpose & When to Use It

Transient infrastructure faults — momentary network blips, HTTP `429`/`503` responses, database lock timeouts, or cold-start upstream resets — are inevitable in distributed systems. The **Retry** pattern encapsulates safe backoff math, jitter, cancellation, and observability so callers never write fragile ad-hoc retry loops.

### Backoff & Jitter Formula

Before retry number `attempt + 1` (where `attempt` is the 0-based index of the failed call: `0`, `1`, `2`, ...):

$$\text{exp} = \min(\text{maxDelayMs},\ \text{baseDelayMs} \times 2^{\text{attempt}})$$

- When `jitter` is `true` *(default)*: $\text{delayMs} = \operatorname{round}(\text{exp} \times (0.5 + 0.5 \times r))$, where $r \in [0, 1)$ (equal jitter in `[50%, 100%]` of `exp`).
- When `jitter` is `false`: $\text{delayMs} = \text{exp}$.

### Key Semantics

- **Attempt numbering:** `operation(attempt)` and `shouldRetry(error, attempt)` receive a **0-based** `attempt` (`0` = initial call, `1` = first retry, ..., `maxRetries` = final retry — up to `maxRetries + 1` total executions). In contrast, `onRetry({ attempt, delayMs, error })` and `logger.warn(...)` report the **1-based** retry number (`1` for the first retry, `2` for the second, etc.).
- **Immediate cancellation:** `options.signal` is checked before every execution, before scheduling a retry, and *during* the sleep timer (cleaning up timers immediately on abort and rejecting with `signal.reason ?? new Error("Retry aborted")`).
- **Frozen policies:** `createRetryPolicyRegistry` shallow-copies and freezes every registered policy (`Object.freeze({ ...policy })`) so per-call overrides never mutate shared configuration.

### When to Use It

- **Idempotent external calls:** HTTP `GET`/idempotent `POST` requests, webhook deliveries, S3/object-storage uploads, and queue publishes.
- **Transient database contention:** Serialization conflicts or connection pool hiccups filtered via `shouldRetry`.
- **Standardized service-wide policies:** Define `"http-read"`, `"webhook"`, or `"db-write"` policies once in `createRetryPolicyRegistry` and allow callers to override `signal`, `logger`, or `mapError` per call.

### When Not to Use It

- Do **not** blindly retry non-idempotent side effects (e.g., charging a payment without an idempotency key).
- Do **not** retry deterministic client errors (`400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `422 Unprocessable Entity`); always exclude them via `shouldRetry`.

---

## 2. Complete API Reference

### Interfaces

#### `RetryLoggerLike`

Minimal structured logger contract compatible with `@co-company/logger`.

| Method | Signature | Description |
| :--- | :--- | :--- |
| `warn` | `warn?(message: string, context?: Record<string, unknown>): void` | Optional warning method called before each retry sleep with message `"Retrying failed operation"` and context `{ attempt, maxRetries, delayMs, error }`. |

#### `RetryOptions`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `maxRetries` | `number \| undefined` | `3` | Maximum retry attempts after the initial call (clamped to `>= 0`). `0` runs the operation once with no retries. |
| `baseDelayMs` | `number \| undefined` | `100` | Base delay in milliseconds for exponential backoff (clamped to `>= 0`). |
| `maxDelayMs` | `number \| undefined` | `5000` | Upper cap in milliseconds for backoff delay (clamped to `>= baseDelayMs`). |
| `jitter` | `boolean \| undefined` | `true` | Applies equal jitter `[50%, 100%]` to exponential delay to avoid synchronized retry storms. |
| `signal` | `AbortSignal \| undefined` | `undefined` | Optional cancellation signal aborting immediately before attempts or while sleeping (`signal.reason ?? new Error("Retry aborted")`). |
| `shouldRetry` | `((error: unknown, attempt: number) => boolean) \| undefined` | `() => true` | Predicate deciding whether a failure is retryable; receives the thrown `error` and 0-based failed `attempt`. |
| `onRetry` | `((info: { readonly attempt: number; readonly delayMs: number; readonly error: unknown }) => void) \| undefined` | `undefined` | Callback invoked before sleeping for each retry (`info.attempt` is 1-based retry count). |
| `logger` | `RetryLoggerLike \| undefined` | `undefined` | Optional structured logger receiving `warn("Retrying failed operation", { attempt, maxRetries, delayMs, error })`. |

#### `CreateRetryPolicyRegistryOptions`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `allowOverwrite` | `boolean \| undefined` | `true` | When `false`, registering a policy for an existing key throws `Error('Retry policy "<key>" is already registered')`. |

#### `RetryPolicyRegistry<TKey extends string>`

Cross-file registry of immutable named retry policies with per-call override support.

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `register` | `key: TKey`, `policy: RetryOptions` | `RetryPolicyRegistry<TKey>` | Stores `Object.freeze({ ...policy })` under `key`. Returns the registry for chaining. Throws if `allowOverwrite === false` and `key` already exists. |
| `unregister` | `key: TKey` | `boolean` | Removes `key` from the registry. Returns `true` if deleted, `false` otherwise. |
| `has` | `key: string` | `key is TKey` | Type guard verifying whether `key` is registered. |
| `keys` | *(none)* | `readonly TKey[]` | Returns a snapshot array of registered policy keys. |
| `get` | `key: TKey` | `Readonly<RetryOptions>` | Returns the frozen policy for `key`. Throws `Error('No retry policy registered for key "<key>"')` if missing. |
| `run` | `key: TKey`, `operation: (attempt: number) => Promise<T> \| T`, `overrides?: RetryOptions` | `Promise<T>` | Executes `retry(operation, { ...registry.get(key), ...overrides })`. |
| `runResult` | `key: TKey`, `operation: (attempt: number) => Promise<T> \| T`, `overrides?: RetryOptions & { readonly mapError?: (error: unknown) => E }` | `Promise<Result<T, E>>` | Executes `retryResult(operation, { ...registry.get(key), ...overrides })`. |
| `clear` | *(none)* | `void` | Removes all registered policies. |

---

### Functions

| Function | Signature | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `retry` | `retry<T>(operation: (attempt: number) => Promise<T> \| T, options?: RetryOptions)` | `options = {}` (`maxRetries = 3`, `baseDelayMs = 100`, `maxDelayMs = 5000`, `jitter = true`) | `Promise<T>` | Executes `operation(attempt)` with capped exponential backoff, jitter, `AbortSignal`, `shouldRetry`, `onRetry`, and optional `logger`. Rethrows the last error once retries are exhausted, rejected by `shouldRetry`, or aborted. |
| `retryResult` | `retryResult<T, E = unknown>(operation: (attempt: number) => Promise<T> \| T, options?: RetryOptions & { readonly mapError?: (error: unknown) => E })` | `E = unknown`, `options = {}`, `mapError = undefined` | `Promise<Result<T, E>>` | Same retry lifecycle as `retry`, returning `ok(value)` on success or `err(mapError ? mapError(error) : (error as E))` on final failure or abort. |
| `createRetryPolicyRegistry` | `createRetryPolicyRegistry<TKey extends string>(initial?: Partial<Record<TKey, RetryOptions>>, options?: CreateRetryPolicyRegistryOptions)` | `initial = {}`, `options = {}` (`allowOverwrite = true`) | `RetryPolicyRegistry<TKey>` | Creates a cross-file registry of frozen named retry policies. Undefined entries in `initial` are ignored. |

---

## 3. Standalone Usage Example

Retry an idempotent HTTP fetch with selective error filtering (`shouldRetry`), timeout cancellation via `AbortSignal.timeout`, and structured warning logs.

```ts
import { AppError } from "@co-company/utils/errors";
import { retry, type RetryLoggerLike } from "@co-company/utils/patterns";

const logger: RetryLoggerLike = {
    warn(message, context) {
        console.warn(`[${Temporal.Now.instant().toString()}] ${message}`, context);
    },
};

interface ExchangeRatesResponse {
    readonly base: string;
    readonly rates: Record<string, number>;
}

const rates = await retry<ExchangeRatesResponse>(
    async (attempt) => {
        const response = await fetch("https://fx.co-company.com/v1/rates?base=USD", {
            headers: { "X-Retry-Attempt": String(attempt) },
        });
        if (response.status >= 400 && response.status < 500 && response.status !== 429) {
            throw AppError.badRequest(`Non-retryable client error: HTTP ${response.status}`);
        }
        if (!response.ok) {
            throw AppError.serviceUnavailable(`Upstream error: HTTP ${response.status}`);
        }
        return (await response.json()) as ExchangeRatesResponse;
    },
    {
        maxRetries: 4,
        baseDelayMs: 150,
        maxDelayMs: 2_500,
        jitter: true,
        signal: AbortSignal.timeout(10_000),
        shouldRetry: (error) => !(error instanceof AppError && error.statusCode === 400),
        onRetry: ({ attempt, delayMs }) => {
            console.info(`Scheduled retry #${attempt} after ${delayMs}ms`);
        },
        logger,
    },
);
```

---

## 4. Multi-File Registration & Access Example

Define shared retry policies once in `registry.ts`, register service-specific policies in `feature-a.ts`, and consume them with per-request `AbortSignal` and `mapError` overrides in `feature-b.ts`.

### `registry.ts`

```ts
import {
    createRegistry,
    createRetryPolicyRegistry,
    createToken,
    type RetryPolicyRegistry,
} from "@co-company/utils/patterns";

export type RetryPolicyKey = "http-read" | "webhook-delivery" | "db-write";

// Shared retry policy registry pre-seeded with a baseline read policy
export const retryPolicies = createRetryPolicyRegistry<RetryPolicyKey>(
    {
        "http-read": {
            maxRetries: 3,
            baseDelayMs: 100,
            maxDelayMs: 2_000,
            jitter: true,
        },
    },
    { allowOverwrite: false },
);

// Optional DI token for container-managed access
export const RETRY_POLICIES_TOKEN = createToken<RetryPolicyRegistry<RetryPolicyKey>>(
    "resilience.retryPolicies",
);

export const appPatternRegistry = createRegistry().register(RETRY_POLICIES_TOKEN, retryPolicies);
```

### `feature-a.ts` (Registering)

```ts
import { AppError } from "@co-company/utils/errors";
import { retryPolicies } from "./registry.js";

// Webhook module registers a longer-backoff policy for external partner endpoints
retryPolicies.register("webhook-delivery", {
    maxRetries: 5,
    baseDelayMs: 500,
    maxDelayMs: 15_000,
    jitter: true,
    shouldRetry: (error) => {
        if (error instanceof AppError) {
            return error.statusCode === 429 || error.statusCode >= 500;
        }
        return true;
    },
});
```

### `feature-b.ts` (Consuming)

```ts
import { AppError } from "@co-company/utils/errors";
import { match } from "@co-company/utils/patterns";
import { appPatternRegistry, RETRY_POLICIES_TOKEN } from "./registry.js";

export async function deliverPartnerWebhook(
    url: string,
    payload: Record<string, unknown>,
    signal: AbortSignal,
) {
    const policies = appPatternRegistry.resolve(RETRY_POLICIES_TOKEN);

    // Executes using the frozen "webhook-delivery" policy plus per-call signal & error mapper
    const outcome = await policies.runResult(
        "webhook-delivery",
        async (attempt) => {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-Delivery-Attempt": String(attempt + 1),
                    "X-Sent-At": Temporal.Now.instant().toString(),
                },
                body: JSON.stringify(payload),
                signal,
            });
            if (!response.ok) {
                throw new AppError(
                    response.status === 429 ? "TOO_MANY_REQUESTS" : "SERVICE_UNAVAILABLE",
                    `Webhook target responded HTTP ${response.status}`,
                    response.status,
                );
            }
            return { deliveredAt: Temporal.Now.instant().toString(), status: response.status };
        },
        {
            signal,
            mapError: (error) =>
                error instanceof AppError
                    ? error
                    : AppError.serviceUnavailable(
                          error instanceof Error ? error.message : String(error),
                      ),
        },
    );

    return match(outcome, {
        ok: (receipt) => ({ delivered: true as const, ...receipt }),
        err: (error) => ({ delivered: false as const, code: error.code, message: error.message }),
    });
}
```

---

## 5. Advanced Usage: `retryResult` + `RetryPolicyRegistry` + `ResultPipeline`

Combine `retryResult` (or `retryPolicies.runResult`) inside a [`ResultPipeline`](./pipeline.md) so transient network failures are retried automatically and terminal failures flow cleanly along the `Err` rail without throwing exceptions.

```ts
import { AppError } from "@co-company/utils/errors";
import {
    createResultPipeline,
    createRetryPolicyRegistry,
    ok,
    retryResult,
} from "@co-company/utils/patterns";

const servicePolicies = createRetryPolicyRegistry<"inventory-sync">({
    "inventory-sync": {
        maxRetries: 2,
        baseDelayMs: 100,
        maxDelayMs: 1_000,
        jitter: false, // Deterministic delays useful in tests and predictable workers
    },
});

const syncOrderPipeline = createResultPipeline<{ readonly sku: string; readonly qty: number }, AppError>()
    .pipe(async (input) =>
        // Standalone `retryResult` returning `Result<T, AppError>` directly
        retryResult(
            async () => ({
                ...input,
                reservedAt: Temporal.Now.instant().toString(),
            }),
            {
                maxRetries: 2,
                baseDelayMs: 50,
                mapError: (reason) =>
                    AppError.serviceUnavailable(
                        `Reservation failed for ${input.sku}: ${String(reason)}`,
                    ),
            },
        ),
    )
    .pipe(async (reserved) =>
        // Policy-driven `runResult` with per-call `onRetry` telemetry override
        servicePolicies.runResult(
            "inventory-sync",
            async () => ({
                ...reserved,
                synced: true,
            }),
            {
                onRetry: ({ attempt, delayMs }) => {
                    console.warn(`Inventory sync retry #${attempt} in ${delayMs}ms`);
                },
                mapError: (reason) =>
                    AppError.serviceUnavailable(`Sync failed: ${String(reason)}`),
            },
        ),
    )
    .pipe((synced) => ok(synced));

const finalResult = await syncOrderPipeline.execute({ sku: "SKU-404", qty: 3 });
```
