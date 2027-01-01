> **Language:** **English** | [Español](./errors.es.md) · [Package README](../../README.md)

# Application Errors

```ts
import {
    AppError,
    isAppError,
    type BaseErrorCode,
    type AppErrorOptions,
} from "@co-company/utils/errors";
```

## Overview & When to Use

`@co-company/utils/errors` provides `AppError`, a unified HTTP-aware `Error` subclass that pairs a typed machine-readable `code`, an HTTP `statusCode`, optional structured `details`, and native `Error.cause` chaining. It also exports `isAppError` for safe narrowing in `catch` blocks and error-handling middleware.

Use this subpath when you want to:

- Throw consistent, serializable domain and HTTP errors from services, validators, and API handlers.
- Distinguish expected client errors (`4xx`) from unexpected server failures (`5xx`) without coupling business logic to a specific HTTP framework.
- Preserve original low-level exceptions via `cause` when wrapping infrastructure errors.
- Narrow `unknown` caught values cleanly with `isAppError`.

---

## API Reference

### Types & Interfaces

#### `BaseErrorCode`

```ts
export type BaseErrorCode =
    | "BAD_REQUEST"
    | "VALIDATION_ERROR"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "CONFLICT"
    | "UNPROCESSABLE_ENTITY"
    | "PAYLOAD_TOO_LARGE"
    | "TOO_MANY_REQUESTS"
    | "SERVICE_UNAVAILABLE"
    | "INTERNAL_ERROR"
    | (string & {});
```

Provides autocomplete for standard HTTP-aligned error codes while still allowing arbitrary domain-specific string codes (e.g., `"QUOTA_EXCEEDED"`).

#### `AppErrorOptions`

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `readonly details` | `unknown` | No | Optional structured metadata (e.g., field validation issues). Assigned to `this.details` only when `details !== undefined`. |
| `readonly cause` | `unknown` | No | Optional underlying error passed to `super(message, { cause })` when `cause !== undefined`. |

---

### `AppError<TCode extends string = BaseErrorCode>`

Extends the built-in `Error` class and sets `this.name = "AppError"`.

#### Constructor

```ts
new AppError<TCode extends string = BaseErrorCode>(
    code: TCode,
    message: string,
    statusCode = 400,
    optionsOrDetails?: AppErrorOptions | unknown,
)
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `code` | `TCode` | — | Machine-readable error code. |
| `message` | `string` | — | Human-readable error message passed to `super(message, ...)`. |
| `statusCode` | `number` | `400` | Associated HTTP status code. |
| `optionsOrDetails` | `AppErrorOptions \| unknown` | `undefined` | Either an options object containing only `"cause"` and/or `"details"` keys, or any arbitrary value stored directly in `this.details`. |

> **Options detection rule:** `optionsOrDetails` is interpreted as `AppErrorOptions` when **all** of the following hold: it is a plain object (`Object.prototype` or `null` prototype, not an array), it has an own `"cause"` or `"details"` property, and **every** own enumerable key is `"cause"` or `"details"`. Otherwise, the entire value is assigned to `this.details` (if not `undefined`) and `cause` is left `undefined`.
>
> **Caveat:** If your custom details payload is a plain object whose *only* keys are `"details"` and/or `"cause"`, wrap it as `{ details: payload }` so it is not unwrapped as `AppErrorOptions`.

#### Instance Properties

| Property | Type | Description |
| :--- | :--- | :--- |
| `readonly name` | `string` | Always `"AppError"`. |
| `readonly message` | `string` | Inherited error message. |
| `readonly code` | `TCode` | Machine-readable error code. |
| `readonly statusCode` | `number` | HTTP status code associated with the error. |
| `readonly details` | `unknown` | Optional structured details (present on the instance only when resolved `details !== undefined`). |
| `readonly cause` | `unknown` | Inherited standard `Error.cause` (present only when resolved `cause !== undefined`). |

#### Static Factory Methods

| Method | Signature | HTTP Status | Code | Default Message |
| :--- | :--- | :---: | :--- | :--- |
| `AppError.badRequest` | `(message: string, details?: unknown) => AppError<"BAD_REQUEST">` | `400` | `"BAD_REQUEST"` | *(required)* |
| `AppError.validation` | `(message: string, details?: unknown) => AppError<"VALIDATION_ERROR">` | `400` | `"VALIDATION_ERROR"` | *(required)* |
| `AppError.unauthorized` | `(message?: string) => AppError<"UNAUTHORIZED">` | `401` | `"UNAUTHORIZED"` | `"Authentication required"` |
| `AppError.forbidden` | `(message?: string) => AppError<"FORBIDDEN">` | `403` | `"FORBIDDEN"` | `"Forbidden"` |
| `AppError.notFound` | `(message?: string) => AppError<"NOT_FOUND">` | `404` | `"NOT_FOUND"` | `"Resource not found"` |
| `AppError.conflict` | `(message: string, details?: unknown) => AppError<"CONFLICT">` | `409` | `"CONFLICT"` | *(required)* |
| `AppError.unprocessable` | `(message: string, details?: unknown) => AppError<"UNPROCESSABLE_ENTITY">` | `422` | `"UNPROCESSABLE_ENTITY"` | *(required)* |
| `AppError.payloadTooLarge` | `(message?: string) => AppError<"PAYLOAD_TOO_LARGE">` | `413` | `"PAYLOAD_TOO_LARGE"` | `"Payload too large"` |
| `AppError.tooManyRequests` | `(message?: string) => AppError<"TOO_MANY_REQUESTS">` | `429` | `"TOO_MANY_REQUESTS"` | `"Too many requests"` |
| `AppError.serviceUnavailable` | `(message?: string) => AppError<"SERVICE_UNAVAILABLE">` | `503` | `"SERVICE_UNAVAILABLE"` | `"Service unavailable"` |
| `AppError.internal` | `(message?: string, cause?: unknown) => AppError<"INTERNAL_ERROR">` | `500` | `"INTERNAL_ERROR"` | `"Internal server error"` |

---

### Functions

#### `isAppError`

```ts
export function isAppError(value: unknown): value is AppError
```

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `value` | `unknown` | Any value (typically from a `catch` block). |

**Returns:** `boolean` — `true` if `value instanceof AppError`, narrowing the type to `AppError`.

---

## Examples

### Quick Start: Throwing Errors with Static Factories

```ts
import { AppError } from "@co-company/utils/errors";

interface UserRecord {
    readonly id: string;
    readonly role: "admin" | "member";
}

export function assertCanDeleteProject(user: UserRecord | null, projectExists: boolean): void {
    if (!user) {
        throw AppError.unauthorized();
    }
    if (user.role !== "admin") {
        throw AppError.forbidden("Only workspace admins can delete projects.");
    }
    if (!projectExists) {
        throw AppError.notFound("Project was not found.");
    }
}
```

### Converting Caught Errors to `ErrorResponse`

```ts
import { AppError, isAppError } from "@co-company/utils/errors";
import type { ErrorResponse } from "@co-company/utils/types";

export function serializeError(
    error: unknown,
    correlationId: string,
): { statusCode: number; body: ErrorResponse } {
    if (isAppError(error)) {
        return {
            statusCode: error.statusCode,
            body: {
                error: error.code,
                message: error.message,
                ...(error.details !== undefined ? { details: error.details } : {}),
                correlationId,
            },
        };
    }

    const wrapped = AppError.internal("Unexpected server error", error);
    return {
        statusCode: wrapped.statusCode,
        body: {
            error: wrapped.code,
            message: wrapped.message,
            correlationId,
        },
    };
}
```

### Custom Domain Codes, `details`, and `cause` Chaining

```ts
import { AppError } from "@co-company/utils/errors";

type BillingErrorCode = "QUOTA_EXCEEDED" | "PAYMENT_PROVIDER_DOWN";

export function throwQuotaExceeded(usedBytes: number, limitBytes: number): never {
    // Plain object without only "cause"/"details" keys is stored directly in `err.details`.
    throw new AppError<BillingErrorCode>(
        "QUOTA_EXCEEDED",
        "Storage quota exceeded for this workspace.",
        402,
        { usedBytes, limitBytes },
    );
}

export function wrapProviderFailure(originalError: unknown): AppError<BillingErrorCode> {
    return new AppError<BillingErrorCode>(
        "PAYMENT_PROVIDER_DOWN",
        "Could not reach the payment gateway.",
        503,
        {
            details: { retryAfterSeconds: 30 },
            cause: originalError,
        },
    );
}
```

### Validation Details & Handling `parsePositiveInt` Errors

```ts
import { AppError, isAppError } from "@co-company/utils/errors";
import { parsePositiveInt } from "@co-company/utils/number";

export function readPaginationParams(query: Record<string, unknown>): { page: number; pageSize: number } {
    try {
        const page = parsePositiveInt(query["page"], "page", 1);
        const pageSize = parsePositiveInt(query["pageSize"], "pageSize", 20);
        if (pageSize > 100) {
            throw AppError.validation("Invalid pagination parameters.", {
                field: "pageSize",
                max: 100,
                received: pageSize,
            });
        }
        return { page, pageSize };
    } catch (error) {
        if (isAppError(error) && error.statusCode === 400) {
            // Re-throw or map directly to a 400 HTTP response
            throw error;
        }
        throw AppError.internal("Failed to parse pagination parameters.", error);
    }
}
```

### Runtime Notes (SSR, Edge & Multiple Realms)

- `AppError` relies only on standard ES features (`Error`, `Object.hasOwn`, `Object.keys`, `Object.getPrototypeOf`) and has zero Node.js dependencies, so it works identically in browsers, SSR, edge workers, and Node.js.
- `isAppError` uses `value instanceof AppError`. If errors are serialized across worker/VM boundaries or duplicated package versions exist in `node_modules`, `instanceof` will return `false`. Ensure a single `@co-company/utils` instance in monorepo dependency trees.
