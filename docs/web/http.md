> **Language:** **English** | [Español](./http.es.md) · [Package README](../../README.md)

# HTTP Utilities (`@co-company/utils/http`)

Zero-dependency, runtime-agnostic HTTP helpers for parsing `Authorization` headers (`Bearer` and `Basic`), safely reading and redacting query parameters, detecting loopback addresses, resolving client IPs behind reverse proxies, and executing resilient `fetch` calls with per-attempt `AbortSignal.timeout` and configurable retry backoff.

```ts
import {
    extractBearerToken,
    parseBasicAuth,
    parseSafeQueryParams,
    getQueryParamInsensitive,
    toSafeQueryKeys,
    isLoopbackIp,
    extractClientIp,
    fetchWithRetry,
    type BasicAuthCredentials,
    type HeaderReadableRequest,
    type FetchWithRetryOptions,
} from "@co-company/utils/http";
```

---

## Overview & When to Use It

Services, API gateways, and frontend clients repeatedly solve the same small HTTP edge cases: extracting tokens without tripping over casing or whitespace, decoding Basic Auth credentials containing colons or UTF-8 characters, logging query parameter names without leaking secrets, deriving the originating client IP across Express/Fastify/Web request shapes, and wrapping `fetch` with timeouts and retries.

`@co-company/utils/http` contains zero `node:*` imports. It runs identically in Node.js (using `Buffer` when present for base64 decoding), browsers, Edge runtimes, and SSR environments (falling back to `atob` + `TextDecoder("utf-8")`).

### When to Use It

- **Auth middleware & guards:** Parse `Authorization: Bearer <token>` or `Authorization: Basic <base64>` headers safely without throwing on malformed input.
- **Structured request logging:** Record query parameter names via `toSafeQueryKeys` without leaking tokens, signatures, or PII carried in values.
- **Proxy-aware rate limiting & auditing:** Resolve the client IP consistently across `x-real-ip`, `x-forwarded-for`, and `req.ip`, and identify exact loopback traffic with `isLoopbackIp`.
- **Resilient outbound requests:** Use `fetchWithRetry` for idempotent HTTP calls that need per-attempt timeouts, caller `AbortSignal` composition, and optional status-code retries.

### When Not to Use It

- For **full exponential backoff with jitter, logger hooks, `Result` wrapping, or shared policy registries**, use `retry` / `retryResult` / `createRetryPolicyRegistry` from `@co-company/utils/patterns`.
- For **broad production host validation** (including `127.0.0.0/8`, `0.0.0.0`, `*.local`, `*.test`, and `example.com`), use `isLocalOrExampleHost` from `@co-company/utils/env` rather than `isLoopbackIp`.

---

## API Reference

### Summary

| Export | Kind | Purpose |
| :--- | :--- | :--- |
| `BasicAuthCredentials` | `interface` | Decoded `username` and `password` returned by `parseBasicAuth`. |
| `HeaderReadableRequest` | `interface` | Structural request contract accepted by `extractClientIp`. |
| `FetchWithRetryOptions` | `interface` | Timeout, retry, custom `fetch`, and response-retry configuration for `fetchWithRetry`. |
| `extractBearerToken` | `function` | Extracts a trimmed Bearer token from an `Authorization` header (case-insensitive scheme). |
| `parseBasicAuth` | `function` | Decodes a UTF-8 `Basic` authorization header into `{ username, password }`. |
| `parseSafeQueryParams` | `function` | Safely parses any raw query input into a `URLSearchParams` instance. |
| `getQueryParamInsensitive` | `function` | Looks up the first non-empty query parameter matching a list of candidate names (case-insensitive). |
| `toSafeQueryKeys` | `function` | Extracts unique query parameter key names without exposing parameter values. |
| `isLoopbackIp` | `function` | Checks whether an IP or host string equals a standard loopback literal. |
| `extractClientIp` | `function` | Resolves client IP using override → `x-real-ip` → first `x-forwarded-for` hop → `req.ip`. |
| `fetchWithRetry` | `function` | Runs `fetch` with per-attempt `AbortSignal.timeout` and linear retry backoff. |

---

### Interfaces

#### `BasicAuthCredentials`

Decoded credentials returned by `parseBasicAuth`.

| Property | Type | Readonly | Description |
| :--- | :--- | :--- | :--- |
| `username` | `string` | Yes | Substring before the first `:` character in the decoded payload. |
| `password` | `string` | Yes | Substring after the first `:` character (preserves additional colons). |

#### `HeaderReadableRequest`

Minimal structural contract compatible with Express, Fastify, NestJS, Node `http.IncomingMessage`, and plain mock objects.

| Property / Method | Type | Readonly | Optional | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ip` | `string \| undefined` | Yes | Yes | Fallback request IP when no proxy header or explicit override is present. |
| `headers` | `Readonly<Record<string, string \| string[] \| undefined>>` | Yes | Yes | Raw header map inspected case-insensitively when `header()` is not provided. |
| `header` | `(name: string) => string \| undefined` | — | Yes | Optional accessor method (e.g., Express `req.header(name)`). Preferred over `headers` when present. |

#### `FetchWithRetryOptions`

Options accepted as the third argument to `fetchWithRetry`.

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `timeoutMs` | `number \| undefined` | `5000` | Per-attempt timeout in milliseconds passed to `AbortSignal.timeout`. Non-finite or `<= 0` values fall back to `5000`. |
| `maxRetries` | `number \| undefined` | `1` | Number of retries *after* the initial attempt (`maxRetries + 1` total attempts). Normalized to a finite non-negative integer; `0` disables retries. |
| `retryDelayMs` | `number \| undefined` | `150` | Base delay in milliseconds. Wait time after 0-based failed `attempt` is `retryDelayMs * (attempt + 1)` (linear backoff: e.g., 150 ms, 300 ms, 450 ms). Negative or non-finite values fall back to `150` (negative finite numbers clamp to `0`). |
| `fetchImpl` | `typeof fetch \| undefined` | `globalThis.fetch` | Custom `fetch` implementation for dependency injection, testing, or instrumentation. |
| `shouldRetryResponse` | `((response: Response) => boolean) \| undefined` | `undefined` | Predicate evaluated on resolved `Response` objects. Returning `true` cancels the body and retries if attempts remain and `init.signal` is not aborted. |

---

### Functions

#### `extractBearerToken(authHeader)`

```ts
function extractBearerToken(authHeader: string | undefined | null): string | undefined
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `authHeader` | `string \| undefined \| null` | — | Raw `Authorization` header value. |

- **Returns:** `string | undefined` — The trimmed token string, or `undefined` if `authHeader` is not a string, does not match `/^Bearer\s+(.+)$/i`, or contains only whitespace after the scheme.
- **Throws:** Never.
- **Notes:** Scheme matching is case-insensitive (`bearer`, `Bearer`, `BEARER`), while token casing is preserved verbatim.

#### `parseBasicAuth(authHeader)`

```ts
function parseBasicAuth(authHeader: string | undefined | null): BasicAuthCredentials | undefined
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `authHeader` | `string \| undefined \| null` | — | Raw `Authorization` header value. |

- **Returns:** `BasicAuthCredentials | undefined` — `{ username, password }`, or `undefined` when the input is not a string, does not match `/^Basic\s+(.+)$/i`, fails base64/UTF-8 decoding, or decodes to a string without `:`.
- **Throws:** Never (decoding errors are caught internally and yield `undefined`).
- **Notes:** Splits on the *first* colon (`indexOf(":")`), so passwords containing `:` are preserved. Uses UTF-8 decoding in both Node.js (`Buffer`) and browsers (`atob` + `TextDecoder("utf-8")`).

#### `parseSafeQueryParams(rawQuery)`

```ts
function parseSafeQueryParams(rawQuery: unknown): URLSearchParams
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `rawQuery` | `unknown` | — | Raw query string (with or without a leading `?`) or any unknown value. |

- **Returns:** `URLSearchParams` — Empty `URLSearchParams` if `rawQuery` is not a string or is empty/whitespace after removing a single leading `?`; otherwise `new URLSearchParams(clean)`.
- **Throws:** Never for non-string inputs.

#### `getQueryParamInsensitive(params, candidateNames)`

```ts
function getQueryParamInsensitive(
    params: URLSearchParams,
    candidateNames: readonly string[],
): string | undefined
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `params` | `URLSearchParams` | — | Parsed query parameters. |
| `candidateNames` | `readonly string[]` | — | Ordered list of parameter names to look up (highest priority first). |

- **Returns:** `string | undefined` — The first trimmed, non-empty value whose key matches any candidate name case-insensitively, or `undefined` if none match.
- **Throws:** Never.
- **Notes:** Blank or whitespace-only values are skipped so lookup continues to later matching keys or subsequent candidate names.

#### `toSafeQueryKeys(rawQuery)`

```ts
function toSafeQueryKeys(rawQuery: unknown): string[]
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `rawQuery` | `unknown` | — | Raw query string (with or without a leading `?`) or unknown input. |

- **Returns:** `string[]` — Deduplicated array of parameter key names with values stripped. If a malformed key contains `=`, everything from `=` onward is removed from that key name.
- **Throws:** Never.

#### `isLoopbackIp(ip)`

```ts
function isLoopbackIp(ip: string | undefined | null): boolean
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `ip` | `string \| undefined \| null` | — | Candidate IP address or hostname string. |

- **Returns:** `boolean` — `true` only if the trimmed, lowercased string equals `"127.0.0.1"`, `"::1"`, `"::ffff:127.0.0.1"`, or `"localhost"`; `false` otherwise (including `undefined`, `null`, or `""`).
- **Throws:** Never.
- **Notes:** Performs exact literal matching only. It does **not** match other addresses in `127.0.0.0/8` (e.g., `127.0.0.2`). Use `isLocalOrExampleHost` from `@co-company/utils/env` for CIDR/domain checks.

#### `extractClientIp(req, explicitIp?)`

```ts
function extractClientIp(
    req: HeaderReadableRequest,
    explicitIp?: string,
): string | undefined
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `req` | `HeaderReadableRequest` | — | Incoming request object exposing `header()`, `headers`, and/or `ip`. |
| `explicitIp` | `string \| undefined` | `undefined` | Optional explicit IP override (highest priority when non-empty after trimming). |

- **Returns:** `string | undefined` — The first non-empty trimmed IP found in priority order:
  1. `explicitIp`
  2. `x-real-ip` header
  3. First comma-separated entry in `x-forwarded-for`
  4. `req.ip`
- **Throws:** Never.
- **Notes:** When `req.header` is a function, it is called directly instead of reading `req.headers`. When reading `req.headers`, lookup checks exact lowercase with `Object.hasOwn(headers, lower)` first and then scans `Object.keys(headers)` case-insensitively. For array-valued headers (`string[]`), only the first element (`raw[0]`) is inspected.

#### `fetchWithRetry(url, init?, options?)`

```ts
async function fetchWithRetry(
    url: string | URL,
    init: RequestInit = {},
    options: FetchWithRetryOptions = {},
): Promise<Response>
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `url` | `string \| URL` | — | Target request URL. |
| `init` | `RequestInit` | `{}` | Standard `fetch` init options (`method`, `headers`, `body`, `signal`, etc.). |
| `options` | `FetchWithRetryOptions` | `{}` | Timeout, retry count, linear delay, custom `fetchImpl`, and `shouldRetryResponse` predicate. |

- **Returns:** `Promise<Response>` — The resolved `Response` object on the first successful attempt that does not trigger `shouldRetryResponse`, or on the final attempt even if `shouldRetryResponse` would have returned `true`.
- **Throws:**
  - Immediately rethrows the underlying error if `init.signal?.aborted` is `true` (no further retries).
  - Throws `lastError` (the last rejected error, such as a `TimeoutError` `DOMException` or network `TypeError`) once `maxRetries` retries are exhausted.
- **Notes:**
  - Each attempt creates a fresh `AbortSignal.timeout(timeoutMs)` and composes it with `init.signal` via `AbortSignal.any([init.signal, timeoutSignal])` when provided.
  - When `shouldRetryResponse(response)` returns `true` and retries remain, the body is canceled via `response.body?.cancel().catch(() => undefined)` before sleeping to avoid leaking open connections.
  - Retry backoff is **linear**: `retryDelayMs * (attempt + 1)`. It does not apply jitter.

---

## Examples

### 1. Quick Start — Authenticating & Logging an Incoming Request

```ts
import {
    extractBearerToken,
    parseBasicAuth,
    extractClientIp,
    isLoopbackIp,
    toSafeQueryKeys,
    type HeaderReadableRequest,
} from "@co-company/utils/http";

export function inspectRequest(req: HeaderReadableRequest, rawQuery: string) {
    const authHeader =
        typeof req.header === "function"
            ? req.header("authorization")
            : Array.isArray(req.headers?.["authorization"])
              ? req.headers["authorization"][0]
              : req.headers?.["authorization"];

    const bearer = extractBearerToken(authHeader);
    const basic = bearer ? undefined : parseBasicAuth(authHeader);
    const clientIp = extractClientIp(req);

    return {
        timestamp: Temporal.Now.instant().toString(),
        authScheme: bearer ? "bearer" : basic ? "basic" : "none",
        userHint: basic?.username,
        clientIp: clientIp ?? "unknown",
        internalLoopback: isLoopbackIp(clientIp),
        // Safe for structured logs: omits secret values like ?token=...&code=...
        queryKeys: toSafeQueryKeys(rawQuery),
    };
}
```

### 2. Case-Insensitive Query Parameter Lookup with Fallbacks

```ts
import {
    parseSafeQueryParams,
    getQueryParamInsensitive,
} from "@co-company/utils/http";

export function resolveWebhookRequestMeta(rawQuery: unknown) {
    const params = parseSafeQueryParams(rawQuery);

    // Priority order: X-Correlation-Id/correlationId first, then request_id, then reqId
    const correlationId = getQueryParamInsensitive(params, [
        "correlationId",
        "request_id",
        "reqId",
    ]);

    const tenantSlug = getQueryParamInsensitive(params, ["tenant", "org"]);

    return {
        receivedAt: Temporal.Now.instant().toString(),
        correlationId,
        tenantSlug,
    };
}

// "?CorrelationID=%20%20&REQUEST_ID=req-92&TENANT=acme"
// -> { receivedAt: "...", correlationId: "req-92", tenantSlug: "acme" }
```

### 3. Resilient `fetchWithRetry` with Status Predicates & Cancellation

```ts
import { fetchWithRetry } from "@co-company/utils/http";

export interface InvoiceSummary {
    readonly id: string;
    readonly totalCents: number;
    readonly issuedDate: string;
}

export async function fetchInvoiceSummary(
    invoiceId: string,
    callerSignal?: AbortSignal,
): Promise<InvoiceSummary> {
    const startedAt = Temporal.Now.instant();

    const response = await fetchWithRetry(
        `https://api.example.org/v1/invoices/${encodeURIComponent(invoiceId)}`,
        {
            method: "GET",
            headers: { accept: "application/json" },
            signal: callerSignal,
        },
        {
            timeoutMs: 3_000,
            maxRetries: 2,        // Up to 3 total attempts (initial + 2 retries)
            retryDelayMs: 200,    // Linear waits: 200 ms, then 400 ms
            shouldRetryResponse: (res) => res.status === 429 || res.status >= 500,
        },
    );

    if (!response.ok) {
        const elapsedMs = startedAt.until(Temporal.Now.instant()).total("milliseconds");
        throw new Error(
            `Invoice fetch failed with HTTP ${response.status} after ${Math.round(elapsedMs)} ms`,
        );
    }

    return (await response.json()) as InvoiceSummary;
}
```

### 4. Deterministic Unit Testing with Custom `fetchImpl` & Proxy Header Resolution

```ts
import {
    fetchWithRetry,
    extractClientIp,
    type HeaderReadableRequest,
} from "@co-company/utils/http";

// Injecting a fake fetchImpl avoids network I/O in unit tests
let attempts = 0;
const fakeFetch: typeof fetch = async () => {
    attempts += 1;
    if (attempts === 1) {
        return new Response("busy", { status: 503 });
    }
    return new Response(
        JSON.stringify({ ok: true, checkedOn: Temporal.Now.plainDateISO().toString() }),
        { status: 200, headers: { "content-type": "application/json" } },
    );
};

const res = await fetchWithRetry(
    "https://service.internal/health",
    {},
    {
        maxRetries: 2,
        retryDelayMs: 10,
        fetchImpl: fakeFetch,
        shouldRetryResponse: (r) => r.status === 503,
    },
);

// Works with Express-like req.header() or raw Node/Fastify req.headers
const rawReq: HeaderReadableRequest = {
    ip: "10.0.0.12",
    headers: {
        "X-Forwarded-For": "203.0.113.45, 198.51.100.2",
    },
};

const clientIp = extractClientIp(rawReq); // "203.0.113.45"
const overridden = extractClientIp(rawReq, "192.0.2.99"); // "192.0.2.99"
```

---

## Runtime & SSR Notes

- Requires `AbortSignal.timeout` and `AbortSignal.any` when executing `fetchWithRetry` (supported in Node.js 20+, modern Chromium/Firefox/Safari, and Deno/Bun).
- `parseBasicAuth` uses `Buffer` when available (Node.js) and falls back to `atob` + `TextDecoder("utf-8")` in browsers and edge workers.
- None of the exports read `window`, `document`, or `process` at import time.
