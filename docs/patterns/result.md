> **Language:** **English** | [Español](./result.es.md) · [All Patterns](../../src/patterns/README.md)

# Result (`@co-company/utils/patterns`)

Railway-Oriented Programming (`Result<T, E = AppError>`) representing expected success (`OkResult<T>`) and typed failure (`ErrResult<E>`) as plain discriminated-union values without throwing exceptions, paired with a cross-file `ErrorMapperRegistry` for normalizing boundary exceptions (`"http"`, `"db"`, `"validation"`, etc.).

```ts
import {
    ok,
    err,
    Ok,
    Err,
    isOk,
    isErr,
    unwrapOr,
    map,
    flatMap,
    mapErr,
    match,
    fromPromise,
    tryCatch,
    all,
    createErrorMapperRegistry,
    type OkResult,
    type ErrResult,
    type Result,
    type ErrorMapperFn,
    type CreateErrorMapperRegistryOptions,
    type ErrorMapperRegistry,
} from "@co-company/utils/patterns";
```

---

## 1. Purpose & When to Use It

In TypeScript, thrown exceptions are untyped (`catch (error: unknown)`), invisible in function signatures, and easy to miss across module boundaries. The **Result** pattern makes recoverable errors explicit in return types (`Result<T, E>`), forcing callers to handle both outcomes cleanly via combinators (`map`, `flatMap`, `mapErr`, `match`, `unwrapOr`) or discriminated narrowing (`result.ok`).

By default, the error type parameter defaults to `AppError` from `@co-company/utils/errors`, keeping HTTP status codes, domain error codes, and causes consistent across services.

### When to Use It

- **Domain validation & business rules:** Parse inputs, verify invariants, and chain fallible steps (`flatMap`, `all`) without control-flow exceptions.
- **IO boundaries (HTTP, database, filesystem, third-party SDKs):** Wrap throwing sync functions (`tryCatch`) or promises (`fromPromise`) into typed `Result<T, E>` values.
- **Consistent cross-file error mapping:** Register boundary-specific error normalizers once in `createErrorMapperRegistry` so every service converts raw driver/network errors into domain `AppError` instances uniformly.
- **Multi-stage async workflows:** Combine directly with [`ResultPipeline`](./pipeline.md) and [`retryResult`](./retry.md).

### When Not to Use It

- Do not catch programmer bugs or fatal startup misconfigurations (e.g., missing required environment variables at boot) in a `Result` if the process should fail fast.
- For simple boolean checks with no error payload, a boolean or `T | undefined` is lighter.

---

## 2. Complete API Reference

### Interfaces & Types

#### `OkResult<T>`

| Property | Type | Description |
| :--- | :--- | :--- |
| `ok` | `readonly true` | Discriminant indicating success. |
| `value` | `readonly T` | The wrapped success value. |

#### `ErrResult<E>`

| Property | Type | Description |
| :--- | :--- | :--- |
| `ok` | `readonly false` | Discriminant indicating failure. |
| `error` | `readonly E` | The wrapped typed error value. |

#### `Result<T, E = AppError>`

```ts
export type Result<T, E = AppError> = OkResult<T> | ErrResult<E>;
```

#### `ErrorMapperFn<E>`

```ts
export type ErrorMapperFn<E> = (reason: unknown) => E;
```

#### `CreateErrorMapperRegistryOptions<E>`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `fallback` | `ErrorMapperFn<E> \| undefined` | `undefined` | Fallback mapper returned by `resolve()` (and used by `map`, `tryCatch`, `fromPromise`) when a key is not registered. When omitted, resolving an unregistered key throws. |
| `allowOverwrite` | `boolean \| undefined` | `true` | When `false`, registering a key that already exists throws `Error('Error mapper "<key>" is already registered')`. |

#### `ErrorMapperRegistry<TKey extends string, E = AppError>`

Cross-file registry of named error mappers for normalizing exceptions into typed `Result<T, E>` errors.

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `register` | `key: TKey`, `mapper: ErrorMapperFn<E>` | `ErrorMapperRegistry<TKey, E>` | Registers a mapper under `key`. Returns the registry for chaining. Throws if `allowOverwrite === false` and `key` already exists. |
| `unregister` | `key: TKey` | `boolean` | Deletes the mapper for `key`. Returns `true` if deleted, `false` otherwise. |
| `has` | `key: string` | `key is TKey` | Type guard returning `true` when `key` has an explicitly registered mapper (does not count `fallback`). |
| `keys` | *(none)* | `readonly TKey[]` | Returns a snapshot array of registered mapper keys. |
| `resolve` | `key: TKey` | `ErrorMapperFn<E>` | Returns the mapper registered for `key`, else `options.fallback`. Throws `Error('No error mapper registered for key "<key>"')` if neither exists. |
| `map` | `key: TKey`, `reason: unknown` | `E` | Resolves the mapper for `key` and invokes it on `reason`. |
| `tryCatch` | `key: TKey`, `fn: () => T` | `Result<T, E>` | Executes synchronous `fn` and maps any thrown exception using `registry.resolve(key)`. |
| `fromPromise` | `key: TKey`, `promise: Promise<T>` | `Promise<Result<T, E>>` | Awaits `promise` and maps any rejection into `ErrResult<E>` using `registry.resolve(key)`. |
| `clear` | *(none)* | `void` | Removes all registered mappers. |

---

### Constants & Functions

| Symbol | Kind | Signature | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ok` | `function` | `ok<T>(value: T)` | *(required)* | `OkResult<T>` | Constructs `{ ok: true, value }`. |
| `err` | `function` | `err<E>(error: E)` | *(required)* | `ErrResult<E>` | Constructs `{ ok: false, error }`. |
| `Ok` | `const` | `const Ok: typeof ok` | — | `OkResult<T>` | PascalCase factory alias referencing `ok`. |
| `Err` | `const` | `const Err: typeof err` | — | `ErrResult<E>` | PascalCase factory alias referencing `err`. |
| `isOk` | `function` | `isOk<T, E>(result: Result<T, E>)` | *(required)* | `result is OkResult<T>` | Type guard returning `result.ok`. |
| `isErr` | `function` | `isErr<T, E>(result: Result<T, E>)` | *(required)* | `result is ErrResult<E>` | Type guard returning `!result.ok`. |
| `unwrapOr` | `function` | `unwrapOr<T, E>(result: Result<T, E>, fallback: T)` | *(required)* | `T` | Returns `result.value` when `ok`, otherwise `fallback`. |
| `map` | `function` | `map<T, U, E>(result: Result<T, E>, fn: (value: T) => U)` | *(required)* | `Result<U, E>` | Applies `fn` to `Ok` value; passes `Err` through unchanged. |
| `flatMap` | `function` | `flatMap<T, U, E, E2 = E>(result: Result<T, E>, fn: (value: T) => Result<U, E2>)` | `E2 = E` | `Result<U, E \| E2>` | Chains a `Result`-returning step; short-circuits on `Err` and widens error union to `E \| E2`. |
| `mapErr` | `function` | `mapErr<T, E, F>(result: Result<T, E>, fn: (error: E) => F)` | *(required)* | `Result<T, F>` | Transforms `Err` error via `fn`; passes `Ok` through unchanged. |
| `match` | `function` | `match<T, E, R>(result: Result<T, E>, handlers: { readonly ok: (value: T) => R; readonly err: (error: E) => R })` | *(required)* | `R` | Exhaustively folds both `Ok` and `Err` branches into a single value `R`. |
| `fromPromise` | `function` | `fromPromise<T, E = unknown>(promise: Promise<T>, mapError?: (reason: unknown) => E)` | `E = unknown`, `mapError = undefined` | `Promise<Result<T, E>>` | Resolves `promise` into `Ok<T>` or catches rejections into `Err<E>` (applying `mapError` if given, otherwise `reason as E`). |
| `tryCatch` | `function` | `tryCatch<T, E = unknown>(fn: () => T, mapError?: (reason: unknown) => E)` | `E = unknown`, `mapError = undefined` | `Result<T, E>` | Executes synchronous `fn`, wrapping exceptions into `Err<E>` (applying `mapError` if given, otherwise `reason as E`). |
| `all` | `function` | `all<const TResults extends readonly Result<unknown, unknown>[]>(results: TResults)` | *(required)* | `Result<MappedTupleValues, UnionOfErrors>` | Combines a tuple or array of `Result` values preserving positional tuple types; short-circuits and returns the first `Err`. |
| `createErrorMapperRegistry` | `function` | `createErrorMapperRegistry<TKey extends string, E = AppError>(initial?: Partial<Record<TKey, ErrorMapperFn<E>>>, options?: CreateErrorMapperRegistryOptions<E>)` | `E = AppError`, `initial = {}`, `options = {}` (`allowOverwrite = true`, `fallback = undefined`) | `ErrorMapperRegistry<TKey, E>` | Creates a cross-file error mapper registry. Undefined entries in `initial` are ignored. |

---

## 3. Standalone Usage Example

Parse and validate a scheduled coupon window using `tryCatch`, `flatMap`, `map`, `all`, and `match` with TC39 `Temporal.PlainDate`.

```ts
import { AppError } from "@co-company/utils/errors";
import {
    all,
    err,
    flatMap,
    map,
    match,
    ok,
    tryCatch,
    type Result,
} from "@co-company/utils/patterns";

function parsePlainDate(raw: string): Result<Temporal.PlainDate, AppError> {
    return tryCatch(
        () => Temporal.PlainDate.from(raw),
        (reason) => AppError.validation(`Invalid ISO date "${raw}"`, { cause: reason }),
    );
}

function parsePercent(raw: number): Result<number, AppError> {
    if (!Number.isFinite(raw) || raw <= 0 || raw > 90) {
        return err(AppError.validation("Discount percent must be between 1 and 90"));
    }
    return ok(raw);
}

const validatedInputs = all([
    parsePlainDate("2026-06-01"),
    parsePlainDate("2026-06-30"),
    parsePercent(25),
]);

const couponResult = flatMap(validatedInputs, ([startsOn, endsOn, discountPercent]) => {
    if (Temporal.PlainDate.compare(endsOn, startsOn) < 0) {
        return err(AppError.badRequest("End date must be on or after start date"));
    }
    return map(ok({ startsOn, endsOn, discountPercent }), (coupon) => ({
        ...coupon,
        durationDays: coupon.startsOn.until(coupon.endsOn).days + 1,
    }));
});

const responseText = match(couponResult, {
    ok: (coupon) =>
        `Coupon active for ${coupon.durationDays} days (${coupon.discountPercent}% off)`,
    err: (error) => `[${error.statusCode} ${error.code}] ${error.message}`,
});
```

---

## 4. Multi-File Registration & Access Example

Centralize boundary error normalizers with `createErrorMapperRegistry` so HTTP adapters, database repositories, and parsers map raw exceptions into consistent `AppError` instances across files.

### `registry.ts`

```ts
import { AppError, isAppError } from "@co-company/utils/errors";
import {
    createErrorMapperRegistry,
    createRegistry,
    createToken,
    type ErrorMapperRegistry,
} from "@co-company/utils/patterns";

export type BoundaryKey = "db" | "http" | "json";

// Shared error mapper registry with a safe default fallback for unmapped boundaries
export const errorMappers = createErrorMapperRegistry<BoundaryKey, AppError>(
    {},
    {
        allowOverwrite: false,
        fallback: (reason) =>
            isAppError(reason)
                ? reason
                : AppError.internal(
                      reason instanceof Error ? reason.message : "Unexpected boundary failure",
                      reason,
                  ),
    },
);

// Optional DI token if your application shares registries via PatternRegistry
export const ERROR_MAPPERS_TOKEN = createToken<ErrorMapperRegistry<BoundaryKey, AppError>>(
    "core.errorMappers",
);

export const appPatternRegistry = createRegistry().register(ERROR_MAPPERS_TOKEN, errorMappers);
```

### `feature-a.ts` (Registering)

```ts
import { AppError, isAppError } from "@co-company/utils/errors";
import { errorMappers } from "./registry.js";

// Infrastructure module registers specialized error mappers for each boundary
errorMappers
    .register("db", (reason) => {
        if (isAppError(reason)) return reason;
        const code = (reason as { code?: string } | null)?.code;
        if (code === "23505") {
            return AppError.conflict("Duplicate database record", { pgCode: code });
        }
        return AppError.serviceUnavailable("Database operation failed");
    })
    .register("json", (reason) =>
        AppError.badRequest("Malformed JSON payload", {
            cause: reason instanceof Error ? reason.message : String(reason),
        }),
    );
```

### `feature-b.ts` (Consuming)

```ts
import { isErr, unwrapOr } from "@co-company/utils/patterns";
import { appPatternRegistry, ERROR_MAPPERS_TOKEN } from "./registry.js";

interface UserPreferences {
    readonly theme: "light" | "dark";
}

export async function loadPreferences(
    rawJson: string,
    saveToDb: (prefs: UserPreferences) => Promise<void>,
) {
    const mappers = appPatternRegistry.resolve(ERROR_MAPPERS_TOKEN);

    // Synchronous boundary wrapped with the registered "json" mapper
    const parsed = mappers.tryCatch("json", () => JSON.parse(rawJson) as UserPreferences);
    const prefs = unwrapOr(parsed, { theme: "light" });

    // Async boundary wrapped with the registered "db" mapper
    const saved = await mappers.fromPromise("db", saveToDb(prefs));
    if (isErr(saved)) {
        // `saved.error` is strongly typed as `AppError`
        return { saved: false, code: saved.error.code, statusCode: saved.error.statusCode };
    }

    return { saved: true, prefs };
}
```

---

## 5. Advanced Usage: `fromPromise`, `mapErr`, `isOk`, `Ok`/`Err` Aliases, & `ErrorMapperRegistry`

Normalize heterogeneous async failures into a single domain error union using `fromPromise`, `mapErr`, and a standalone `ErrorMapperRegistry`.

```ts
import { AppError } from "@co-company/utils/errors";
import {
    Err,
    Ok,
    createErrorMapperRegistry,
    flatMap,
    fromPromise,
    isOk,
    mapErr,
    type Result,
} from "@co-company/utils/patterns";

const remoteMappers = createErrorMapperRegistry<"upstream" | "parse", AppError>({
    upstream: (reason) =>
        AppError.serviceUnavailable(
            reason instanceof Error ? reason.message : "Upstream transport error",
        ),
    parse: () => AppError.unprocessable("Upstream returned invalid payload"),
});

interface PricingQuote {
    readonly sku: string;
    readonly priceCents: number;
    readonly fetchedAt: string;
}

async function fetchQuote(sku: string): Promise<Result<PricingQuote, AppError>> {
    const responseResult = await fromPromise(
        fetch(`https://pricing.co-company.com/quotes/${encodeURIComponent(sku)}`),
        (reason) => remoteMappers.map("upstream", reason),
    );

    if (!isOk(responseResult)) {
        return responseResult;
    }

    if (!responseResult.value.ok) {
        return Err(
            AppError.serviceUnavailable(`Pricing API returned HTTP ${responseResult.value.status}`),
        );
    }

    const bodyResult = await remoteMappers.fromPromise(
        "parse",
        responseResult.value.json() as Promise<{ priceCents?: unknown }>,
    );

    // Enrich error details via `mapErr` and validate value via `flatMap`
    const annotated = mapErr(bodyResult, (appErr) =>
        AppError.unprocessable(`${appErr.message} (sku=${sku})`),
    );

    return flatMap(annotated, (body) =>
        typeof body.priceCents === "number" && body.priceCents > 0
            ? Ok({
                  sku,
                  priceCents: body.priceCents,
                  fetchedAt: Temporal.Now.instant().toString(),
              })
            : Err(AppError.validation(`Missing positive priceCents for ${sku}`)),
    );
}
```
