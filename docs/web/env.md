> **Language:** **English** | [Español](./env.es.md) · [Package README](../../README.md)

# Environment & Origin Utilities (`@co-company/utils/env`)

Fail-fast environment variable parsers, URL/origin normalizers, loopback and RFC 2606 host validators, CORS origin derivation helpers, and a lightweight SSR-safe configuration store.

```ts
import {
    normalizeOptional,
    normalizeBaseUrl,
    parsePort,
    parseOptionalPort,
    parseNodeEnv,
    parseBoolean,
    parseIntEnv,
    parseEnumEnv,
    parseCsvSet,
    toOrigin,
    isLocalOrExampleHost,
    deriveAllowedOrigins,
    createConfigStore,
    type NodeEnv,
    type DeriveOriginsOptions,
    type ConfigStore,
} from "@co-company/utils/env";
```

---

## Overview & When to Use It

Misconfigured environment variables are one of the most common sources of runtime outages: invalid ports silently turning into `NaN`, trailing slashes breaking webhook URLs, wildcard CORS origins leaking into production, or `localhost`/`example.com` placeholders slipping past staging checks.

`@co-company/utils/env` provides strict, zero-dependency parsers that fail immediately with clear contextual error messages for numeric/enum variables, while keeping safe fallbacks for optional strings and booleans. All helpers are pure except `createConfigStore`, which safely defaults to `process.env` only when `typeof process !== "undefined"`.

### When to Use It

- **Service startup validation:** Parse `PORT`, `NODE_ENV`, pool sizes, timeouts, and enum flags once during bootstrap and crash early on invalid values.
- **CORS & origin security:** Build deduplicated allowed-origin lists from service URLs plus comma-separated overrides using `deriveAllowedOrigins`, and reject wildcards or reserved/local hosts in production with `isLocalOrExampleHost`.
- **Testable configuration access:** Wrap `process.env` (or a mock map) with `createConfigStore` to read typed string keys and cache parsed runtime objects.

### When Not to Use It

- For **exact loopback-only checks** on a single IP header value (`127.0.0.1`, `::1`, `::ffff:127.0.0.1`, `localhost`), use `isLoopbackIp` from `@co-company/utils/http`.
- For **complex nested JSON/YAML schema validation**, pair this module with a dedicated schema validator and use `createConfigStore.setObject` / `getObject` to share the validated object.

---

## API Reference

### Summary

| Export | Kind | Purpose |
| :--- | :--- | :--- |
| `NodeEnv` | `type` | Union of supported runtime environment names. |
| `DeriveOriginsOptions` | `interface` | Wildcard behavior options for `deriveAllowedOrigins`. |
| `ConfigStore<TKey>` | `interface` | Typed environment variable and runtime object store interface. |
| `normalizeOptional` | `function` | Trims a string and returns `undefined` when empty. |
| `normalizeBaseUrl` | `function` | Trims a URL string and strips trailing `/` characters. |
| `parsePort` | `function` | Parses a TCP port integer (`0`–`65535`) or throws a descriptive `Error`. |
| `parseOptionalPort` | `function` | Like `parsePort`, returning `undefined` when unset or blank. |
| `parseNodeEnv` | `function` | Parses and validates `NODE_ENV` against `NodeEnv` values. |
| `parseBoolean` | `function` | Parses `true`/`1`/`yes` and `false`/`0`/`no` with a fallback. |
| `parseIntEnv` | `function` | Parses a bounded integer environment variable or throws. |
| `parseEnumEnv` | `function` | Case-insensitively validates an enum string environment variable. |
| `parseCsvSet` | `function` | Splits a comma-separated string into a trimmed `ReadonlySet<string>`. |
| `toOrigin` | `function` | Extracts `scheme://host[:port]` from a valid URL, or `null`. |
| `isLocalOrExampleHost` | `function` | Detects wildcards, loopback/unspecified IPs, `*.local`, `*.test`, and RFC 2606 example domains. |
| `deriveAllowedOrigins` | `function` | Builds a deduplicated array of normalized HTTP origins. |
| `createConfigStore` | `function` | Creates an SSR-safe `ConfigStore` backed by an env record and internal `Map`. |

---

### Types & Interfaces

#### `NodeEnv`

```ts
export type NodeEnv = "development" | "test" | "staging" | "production";
```

#### `DeriveOriginsOptions`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `allowWildcard` | `boolean \| undefined` | `false` | When `true`, preserves an explicit `"*"` wildcard entry (e.g., non-production environments) and returns `["*"]`. |

#### `ConfigStore<TKey extends string = string>`

| Method | Signature | Description |
| :--- | :--- | :--- |
| `getEnv` | `getEnv(key: TKey, fallback?: string): string` | Reads `envSource[key]`. Returns `fallback` (default `""`) only when the value is `undefined` (preserves an explicitly set `""`). |
| `getObject` | `getObject<T extends object>(key: string, fallback: T): T` | Retrieves a previously stored object by `key`, or returns `fallback` when absent. |
| `setObject` | `setObject<T extends object>(key: string, value: T): T` | Stores `value` under `key` in the internal `Map` and returns `value`. |

---

### Functions

#### `normalizeOptional(raw)`

```ts
function normalizeOptional(raw: string | undefined): string | undefined
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Raw string value. |

- **Returns:** `string | undefined` — Trimmed non-empty string, or `undefined` when `raw` is `undefined` or whitespace-only.
- **Throws:** Never.

#### `normalizeBaseUrl(raw)`

```ts
function normalizeBaseUrl(raw: string | undefined): string | undefined
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Raw base URL string. |

- **Returns:** `string | undefined` — Trimmed value with all trailing `/` characters removed (`replace(/\/+$/, "")`), or `undefined` if empty.
- **Throws:** Never.

#### `parsePort(raw, fallback?, name?)`

```ts
function parsePort(raw: string | undefined, fallback = 3000, name = "PORT"): number
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Raw port environment variable value. |
| `fallback` | `number` | `3000` | Returned when `raw` is `undefined` or whitespace-only. |
| `name` | `string` | `"PORT"` | Variable name interpolated into the error message. |

- **Returns:** `number` — Valid integer between `0` and `65535` inclusive (or `fallback` when unset/blank).
- **Throws:** `Error`: ``Invalid ${name} environment variable: "${raw}". Expected an integer between 0 and 65535.``

#### `parseOptionalPort(raw, name?)`

```ts
function parseOptionalPort(raw: string | undefined, name = "PORT"): number | undefined
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Raw optional port value. |
| `name` | `string` | `"PORT"` | Variable name interpolated into the error message. |

- **Returns:** `number | undefined` — `undefined` when `raw` is `undefined` or whitespace-only; otherwise delegates to `parsePort(raw, 0, name)`.
- **Throws:** Same `Error` as `parsePort` when non-empty and invalid.

#### `parseNodeEnv(raw, fallback?)`

```ts
function parseNodeEnv(raw: string | undefined, fallback: NodeEnv = "development"): NodeEnv
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Raw `NODE_ENV` value (trimmed and lowercased before checking). |
| `fallback` | `NodeEnv` | `"development"` | Returned when `raw` is `undefined` or empty after trimming. |

- **Returns:** `NodeEnv` — `"development" | "test" | "staging" | "production"`.
- **Throws:** `Error`: ``Invalid NODE_ENV: "${value}". Expected development, test, staging, or production.`` (where `value` is the trimmed, lowercased string).

#### `parseBoolean(raw, fallback)`

```ts
function parseBoolean(raw: string | undefined, fallback: boolean): boolean
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Raw boolean string (trimmed and lowercased). |
| `fallback` | `boolean` | — | Returned when `raw` is unset, blank, or does not match a recognized literal. |

- **Returns:** `boolean` — `true` for `"true"`, `"1"`, `"yes"`; `false` for `"false"`, `"0"`, `"no"`; otherwise `fallback`.
- **Throws:** Never.

#### `parseIntEnv(raw, name, options)`

```ts
function parseIntEnv(
    raw: string | undefined,
    name: string,
    options: { readonly fallback: number; readonly min?: number; readonly max?: number },
): number
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Raw integer string. |
| `name` | `string` | — | Environment variable name used in error messages. |
| `options.fallback` | `number` | — | Returned when `raw` is `undefined` or whitespace-only. |
| `options.min` | `number \| undefined` | `Number.MIN_SAFE_INTEGER` | Minimum inclusive valid integer. |
| `options.max` | `number \| undefined` | `Number.MAX_SAFE_INTEGER` | Maximum inclusive valid integer. |

- **Returns:** `number` — Parsed integer satisfying `min <= parsed <= max`.
- **Throws:** `Error`: ``Invalid ${name} environment variable: "${raw}". Expected an integer between ${min} and ${max}.``

#### `parseEnumEnv(raw, name, allowed, fallback)`

```ts
function parseEnumEnv<T extends string>(
    raw: string | undefined,
    name: string,
    allowed: readonly T[],
    fallback: T,
): T
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Raw string value (matched case-insensitively after trimming). |
| `name` | `string` | — | Environment variable name used in error messages. |
| `allowed` | `readonly T[]` | — | Allowed canonical string values. |
| `fallback` | `T` | — | Returned when `raw` is `undefined` or whitespace-only. |

- **Returns:** `T` — The matching canonical element from `allowed` (preserving `allowed`'s original casing).
- **Throws:** `Error`: ``Invalid ${name} environment variable: "${raw}". Expected one of: ${allowed.join(", ")}.``

#### `parseCsvSet(raw)`

```ts
function parseCsvSet(raw: string | undefined): ReadonlySet<string>
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Comma-separated list of values. |

- **Returns:** `ReadonlySet<string>` — Deduplicated set of trimmed non-empty items (empty set when `raw` is `undefined` or empty).
- **Throws:** Never.

#### `toOrigin(raw)`

```ts
function toOrigin(raw: string | undefined | null): string | null
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined \| null` | — | Candidate URL string. |

- **Returns:** `string | null` — Normalized `scheme://host[:port]` origin via `new URL(trimmed).origin`, or `null` when empty, invalid, or when WHATWG URL yields the opaque `"null"` origin (e.g., `data:` or `file:` URLs).
- **Throws:** Never.

#### `isLocalOrExampleHost(raw)`

```ts
function isLocalOrExampleHost(raw: string | undefined | null): boolean
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined \| null` | — | URL, origin, hostname, or `"*"` wildcard. |

- **Returns:** `boolean` — `true` when the normalized value matches any of:
  - Wildcard `"*"`
  - `localhost`, `*.localhost`
  - IPv4 loopback `127.0.0.0/8` (valid octets `0`–`255`) and unspecified `0.0.0.0`
  - IPv6 loopback/unspecified `::1`, `::`, `0:0:0:0:0:0:0:1`
  - IPv4-mapped loopback `::ffff:127.0.0.0/8` (both dotted-quad and WHATWG hex form `::ffff:7fxx:yyzz`)
  - Reserved local/test domains `*.local`, `*.test`
  - RFC 2606 example domains `example.com`, `*.example.com`, `example.org`, `*.example.org`, `example.net`, `*.example.net`
  Returns `false` for `undefined`, `null`, or empty/whitespace strings.
- **Throws:** Never.
- **Notes:** Handles full URLs (via `new URL`), bracketed IPv6 literals (with or without ports), single-colon `host:port`, paths, and trailing DNS dots.

#### `deriveAllowedOrigins(urls, extraCsv?, options?)`

```ts
function deriveAllowedOrigins(
    urls: readonly (string | undefined | null)[],
    extraCsv?: string,
    options: DeriveOriginsOptions = {},
): string[]
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `urls` | `readonly (string \| undefined \| null)[]` | — | Primary service URLs whose origins should be allowed. |
| `extraCsv` | `string \| undefined` | `undefined` | Optional comma-separated list of extra origins or `"*"`. |
| `options` | `DeriveOriginsOptions` | `{}` | Controls wildcard handling (`allowWildcard` defaults to `false`). |

- **Returns:** `string[]` — Deduplicated list of valid origins, or `["*"]` when `options.allowWildcard` is `true` and `extraCsv` is `"*"` (either alone or as an item in the CSV list). Invalid URLs and opaque origins are silently ignored. When `allowWildcard` is `false`, `"*"` entries are skipped.
- **Throws:** Never.

#### `createConfigStore(envSource?)`

```ts
function createConfigStore<TKey extends string = string>(
    envSource?: Readonly<Record<string, string | undefined>>,
): ConfigStore<TKey>
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `envSource` | `Readonly<Record<string, string \| undefined>>` | `typeof process !== "undefined" ? process.env : {}` | Backing key/value environment record. |

- **Returns:** `ConfigStore<TKey>` — Store exposing `getEnv`, `getObject`, and `setObject`.
- **Throws:** Never.

---

## Examples

### 1. Quick Start — Fail-Fast Service Bootstrap Configuration

```ts
import {
    parseNodeEnv,
    parsePort,
    parseOptionalPort,
    parseBoolean,
    parseIntEnv,
    parseEnumEnv,
    normalizeBaseUrl,
    normalizeOptional,
} from "@co-company/utils/env";

const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;

export function loadAppConfig(env: Readonly<Record<string, string | undefined>>) {
    const nodeEnv = parseNodeEnv(env["NODE_ENV"], "development");
    const port = parsePort(env["PORT"], 3000);
    const metricsPort = parseOptionalPort(env["METRICS_PORT"], "METRICS_PORT");
    const enableSwagger = parseBoolean(env["ENABLE_SWAGGER"], nodeEnv !== "production");
    const dbPoolMax = parseIntEnv(env["DB_POOL_MAX"], "DB_POOL_MAX", {
        fallback: 10,
        min: 1,
        max: 100,
    });
    const logLevel = parseEnumEnv(env["LOG_LEVEL"], "LOG_LEVEL", LOG_LEVELS, "info");
    const publicBaseUrl = normalizeBaseUrl(env["PUBLIC_BASE_URL"]);
    const sentryDsn = normalizeOptional(env["SENTRY_DSN"]);

    return {
        nodeEnv,
        port,
        metricsPort,
        enableSwagger,
        dbPoolMax,
        logLevel,
        publicBaseUrl,
        sentryDsn,
        loadedAt: Temporal.Now.instant().toString(),
    };
}
```

### 2. Production Guardrails — Deriving CORS Origins & Blocking Local Hosts

```ts
import {
    deriveAllowedOrigins,
    isLocalOrExampleHost,
    parseCsvSet,
    parseNodeEnv,
    toOrigin,
} from "@co-company/utils/env";

export function buildCorsConfig(env: Readonly<Record<string, string | undefined>>) {
    const nodeEnv = parseNodeEnv(env["NODE_ENV"], "development");
    const isProd = nodeEnv === "production";

    const allowedOrigins = deriveAllowedOrigins(
        [env["WEB_APP_URL"], env["ADMIN_APP_URL"]],
        env["EXTRA_CORS_ORIGINS"],
        { allowWildcard: !isProd },
    );

    if (isProd) {
        const unsafe = allowedOrigins.filter((origin) => isLocalOrExampleHost(origin));
        if (unsafe.length > 0) {
            throw new Error(
                `Refusing to start in production with unsafe CORS origins: ${unsafe.join(", ")}`,
            );
        }
    }

    const apiOrigin = toOrigin(env["PUBLIC_API_URL"]);
    const trustedProxies = parseCsvSet(env["TRUSTED_PROXIES"]);

    return {
        allowedOrigins,
        apiOrigin,
        trustedProxies,
        validatedOn: Temporal.Now.plainDateISO().toString(),
    };
}
```

### 3. Cross-File Typed `ConfigStore` for Runtime Caching & Testing

```ts
import { createConfigStore, parseIntEnv, type ConfigStore } from "@co-company/utils/env";

type AppEnvKey = "API_BASE_URL" | "REQUEST_TIMEOUT_MS" | "FEATURE_FLAGS";

interface CachedFeatureState {
    readonly flags: ReadonlySet<string>;
    readonly loadedAt: string;
}

export function createAppConfigStore(
    envOverride?: Readonly<Record<string, string | undefined>>,
): ConfigStore<AppEnvKey> {
    return createConfigStore<AppEnvKey>(envOverride);
}

// Usage across modules
const store = createAppConfigStore({
    API_BASE_URL: "https://api.cocompany.dev",
    REQUEST_TIMEOUT_MS: "4500",
    FEATURE_FLAGS: "billing-v2,dark-mode",
});

const timeoutMs = parseIntEnv(
    store.getEnv("REQUEST_TIMEOUT_MS"),
    "REQUEST_TIMEOUT_MS",
    { fallback: 5000, min: 100, max: 30000 },
);

const initialState: CachedFeatureState = {
    flags: new Set(store.getEnv("FEATURE_FLAGS").split(",").filter(Boolean)),
    loadedAt: Temporal.Now.instant().toString(),
};

store.setObject("featureState", initialState);
const current = store.getObject<CachedFeatureState>("featureState", initialState);
```

### 4. Handling Validation Errors Gracefully

```ts
import { parsePort, parseEnumEnv, parseBoolean } from "@co-company/utils/env";

const MODES = ["strict", "lenient"] as const;

try {
    const port = parsePort("99999", 3000, "ADMIN_PORT");
    const mode = parseEnumEnv("STRICT", "VALIDATION_MODE", MODES, "strict");
    const dryRun = parseBoolean("maybe", false); // Unknown value -> returns fallback `false`
    console.log({ port, mode, dryRun });
} catch (error) {
    // Error: Invalid ADMIN_PORT environment variable: "99999". Expected an integer between 0 and 65535.
    console.error("Configuration error:", error instanceof Error ? error.message : error);
}
```

---

## Runtime & SSR Notes

- Safe to import in browser and SSR bundles; `createConfigStore()` guards `typeof process !== "undefined"` before referencing `process.env`.
- All parsers accept `string | undefined`, matching TypeScript's `noUncheckedIndexedAccess` and Node's `NodeJS.ProcessEnv` typings.
