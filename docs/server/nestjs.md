> **Language:** **English** | [Español](./nestjs.es.md) · [Package README](../../README.md)

# NestJS Adapters (`@co-company/utils/nestjs`)

Lightweight, runtime-decoupled helpers that bridge `@co-company/utils` (`AppError`, `parsePaginationQuery`) with NestJS exception filters and parameter pipes — with **zero runtime dependency** on `@nestjs/common`.

> **Compatibility:** `@nestjs/common` is declared as an optional peer dependency (`>=10.0.0 <12.0.0`). Both exports work structurally with NestJS `ExceptionFilter` and `PipeTransform` interfaces and can also be unit-tested directly without instantiating a NestJS container.

```ts
import {
    mapAppErrorToNestResponse,
    PaginationQueryPipe,
    type NestHttpErrorBody,
} from "@co-company/utils/nestjs";
```

---

## 1. Overview & When to Use It

Services built with NestJS often share domain logic, error types (`AppError`), and pagination parsers with non-NestJS workers or scripts. `@co-company/utils/nestjs` keeps those boundaries thin:

- **`mapAppErrorToNestResponse`** converts any `AppError` (or unknown thrown value) into a normalized JSON error payload (`NestHttpErrorBody`) ready to send from a global `@Catch()` exception filter, optionally attaching a `correlationId` and hiding unexpected internal error messages by default.
- **`PaginationQueryPipe`** implements the structural `transform(value: unknown): PaginationParams` contract of NestJS `PipeTransform`, validating query objects and parsing `page`/`limit`/`offset` using `parsePaginationQuery`.

### When to Use It

- Standardizing HTTP error JSON bodies across NestJS microservices that throw `AppError` (including errors thrown by `@co-company/utils/oidc`).
- Parsing and bounding `?page=...&limit=...` query parameters declaratively on NestJS controller handlers with `@Query(new PaginationQueryPipe(...))`.
- Testing exception-mapping and query-parsing logic cleanly in Vitest without NestJS testing modules.

---

## 2. Complete API Reference

### Interfaces

#### `NestHttpErrorBody`

| Property | Type | Optional | Description |
| :--- | :--- | :--- | :--- |
| `statusCode` | `readonly number` | No | HTTP status code (`error.statusCode` for `AppError`, or `500` for unknown errors). |
| `error` | `readonly string` | No | Machine-readable error code (`error.code` for `AppError`, or `"INTERNAL_ERROR"` for unknown errors). |
| `message` | `readonly string` | No | Human-readable error message (`"Internal server error"` for unknown errors unless `exposeUnknown` is enabled). |
| `details` | `readonly unknown` | Yes | Included only when `error` is an `AppError` and `error.details !== undefined`. |
| `correlationId` | `readonly string` | Yes | Included only when `options.correlationId` is a non-empty (truthy) string. |

### Functions

#### `mapAppErrorToNestResponse`

```ts
export function mapAppErrorToNestResponse(
    error: unknown,
    options?: {
        readonly correlationId?: string;
        readonly exposeUnknown?: boolean;
    },
): NestHttpErrorBody;
```

| Parameter / Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `error` | `unknown` | Required | Caught value (checked via `isAppError(error)` from `@co-company/utils/errors`). |
| `options.correlationId` | `readonly string` | `undefined` | Request trace/correlation ID appended to the body when truthy. |
| `options.exposeUnknown` | `readonly boolean` | `false` (falsy) | When `true` and `error` is a standard `Error` with a non-empty `error.message`, exposes that message instead of `"Internal server error"`. |

**Return value:** `NestHttpErrorBody`. Never throws.

### Classes

#### `PaginationQueryPipe`

Structural NestJS `PipeTransform`-compatible class.

```ts
export class PaginationQueryPipe {
    constructor(options?: ParsePaginationOptions);
    transform(value: unknown): PaginationParams;
}
```

Related types from `@co-company/utils/pagination`:

```ts
interface ParsePaginationOptions {
    readonly defaultLimit?: number; // default: 20
    readonly maxLimit?: number;     // default: 100
}

interface PaginationParams {
    readonly page: number;   // 1-indexed
    readonly limit: number;  // capped at maxLimit
    readonly offset: number; // (page - 1) * limit
}
```

| Member | Signature | Default(s) | Return Type | Thrown Errors |
| :--- | :--- | :--- | :--- | :--- |
| `constructor` | `(options?: ParsePaginationOptions)` | `options = {}` (`defaultLimit = 20`, `maxLimit = 100`) | `PaginationQueryPipe` | — |
| `transform` | `(value: unknown)` | — | `PaginationParams` | Throws `AppError.badRequest("Query parameters must be a plain object.")` (HTTP `400`, code `"BAD_REQUEST"`) if `value` is not a non-null, non-array object. Delegates `page`/`limit` parsing to `parsePaginationQuery` (via `parsePositiveInt`), which throws `AppError.badRequest(...)` with: `` `Invalid ${fieldName}: expected a positive integer.` `` or `` `Invalid ${fieldName}: "${raw}". Expected a positive integer.` `` on invalid values. |

---

## 3. Examples

### Quick Start: Mapping `AppError` & Parsing Pagination Queries

```ts
import { AppError } from "@co-company/utils/errors";
import { mapAppErrorToNestResponse, PaginationQueryPipe } from "@co-company/utils/nestjs";

const pipe = new PaginationQueryPipe({ defaultLimit: 25, maxLimit: 100 });
const params = pipe.transform({ page: "2", limit: "50" });
// params -> { page: 2, limit: 50, offset: 50 }

const body = mapAppErrorToNestResponse(
    AppError.conflict("Email already registered", { field: "email" }),
    { correlationId: "req_01J9Y3Z8" },
);
// body -> {
//   statusCode: 409,
//   error: "CONFLICT",
//   message: "Email already registered",
//   details: { field: "email" },
//   correlationId: "req_01J9Y3Z8",
// }
```

### Variant 1: Global NestJS `ExceptionFilter` Integration

```ts
import {
    Catch,
    type ArgumentsHost,
    type ExceptionFilter,
} from "@nestjs/common";
import { mapAppErrorToNestResponse } from "@co-company/utils/nestjs";

@Catch()
export class AppErrorExceptionFilter implements ExceptionFilter {
    constructor(private readonly isProduction: boolean) {}

    catch(exception: unknown, host: ArgumentsHost): void {
        const ctx = host.switchToHttp();
        const request = ctx.getRequest<{ headers: Record<string, string | undefined> }>();
        const response = ctx.getResponse<{
            status(code: number): { json(body: unknown): void };
        }>();

        const correlationId = request.headers["x-correlation-id"];
        const body = mapAppErrorToNestResponse(exception, {
            correlationId,
            exposeUnknown: !this.isProduction,
        });

        response.status(body.statusCode).json({
            ...body,
            timestamp: Temporal.Now.instant().toString(),
        });
    }
}
```

### Variant 2: NestJS Controller Handler with `PaginationQueryPipe`

```ts
import { Controller, Get, Query } from "@nestjs/common";
import { PaginationQueryPipe } from "@co-company/utils/nestjs";
import type { PaginationParams } from "@co-company/utils/pagination";

@Controller("invoices")
export class InvoicesController {
    @Get()
    listInvoices(
        @Query(new PaginationQueryPipe({ defaultLimit: 20, maxLimit: 50 }))
        pagination: PaginationParams,
    ) {
        // Guaranteed safe integers: page >= 1, 1 <= limit <= 50, offset = (page - 1) * limit
        return {
            pagination,
            fetchedAt: Temporal.Now.instant().toString(),
            items: [],
        };
    }
}
```

### Variant 3: Error Handling & Combining `PaginationQueryPipe` with `mapAppErrorToNestResponse`

```ts
import { mapAppErrorToNestResponse, PaginationQueryPipe } from "@co-company/utils/nestjs";

const pipe = new PaginationQueryPipe({ defaultLimit: 10, maxLimit: 50 });

function handleRawQuery(rawQuery: unknown, correlationId?: string) {
    try {
        return { ok: true as const, data: pipe.transform(rawQuery) };
    } catch (error) {
        // Invalid shapes (null, arrays) and non-positive integers map cleanly to HTTP 400
        return {
            ok: false as const,
            response: mapAppErrorToNestResponse(error, { correlationId }),
        };
    }
}

console.log(handleRawQuery(["not", "an", "object"], "req_array"));
// { ok: false, response: { statusCode: 400, error: "BAD_REQUEST", message: "Query parameters must be a plain object.", correlationId: "req_array" } }

console.log(handleRawQuery({ page: "0", limit: "10" }, "req_bad_page"));
// { ok: false, response: { statusCode: 400, error: "BAD_REQUEST", message: 'Invalid page: "0". Expected a positive integer.', correlationId: "req_bad_page" } }

console.log(handleRawQuery({ page: "1", limit: "999" }));
// { ok: true, data: { page: 1, limit: 50, offset: 0 } }  (clamped to maxLimit: 50)
```
