> **Idioma:** [English](./nestjs.md) | **Español** · [README del paquete](../../README.es.md)

# Adaptadores para NestJS (`@co-company/utils/nestjs`)

Helpers ligeros y desacoplados en tiempo de ejecución que conectan `@co-company/utils` (`AppError`, `parsePaginationQuery`) con filtros de excepciones y *pipes* de parámetros de NestJS, con **cero dependencias en runtime** de `@nestjs/common`.

> **Compatibilidad:** `@nestjs/common` está declarado como dependencia opcional (*peer dependency*) `>=10.0.0 <12.0.0`. Ambas exportaciones cumplen estructuralmente con las interfaces `ExceptionFilter` y `PipeTransform` de NestJS y pueden probarse de forma aislada sin levantar el contenedor de NestJS.

```ts
import {
    mapAppErrorToNestResponse,
    PaginationQueryPipe,
    type NestHttpErrorBody,
} from "@co-company/utils/nestjs";
```

---

## 1. Descripción General y Cuándo Usarlo

Los servicios desarrollados con NestJS suelen compartir lógica de dominio, errores tipados (`AppError`) y parsers de paginación con workers o scripts independientes. `@co-company/utils/nestjs` mantiene esa frontera mínima:

- **`mapAppErrorToNestResponse`** convierte cualquier `AppError` (o valor desconocido lanzado) en un cuerpo JSON normalizado (`NestHttpErrorBody`) listo para enviar desde un filtro global `@Catch()`, agregando opcionalmente `correlationId` y ocultando mensajes internos inesperados por defecto.
- **`PaginationQueryPipe`** implementa el contrato estructural `transform(value: unknown): PaginationParams` de `PipeTransform`, validando objetos de consulta y calculando `page`/`limit`/`offset` mediante `parsePaginationQuery`.

### Cuándo usarlo

- Estandarizar respuestas JSON de error en microservicios NestJS que lanzan `AppError` (incluidos los errores lanzados por `@co-company/utils/oidc`).
- Analizar y acotar parámetros `?page=...&limit=...` de forma declarativa en controladores NestJS con `@Query(new PaginationQueryPipe(...))`.
- Probar la lógica de mapeo de errores y paginación en Vitest sin módulos de prueba de NestJS.

---

## 2. Referencia Completa de la API

### Interfaces

#### `NestHttpErrorBody`

| Propiedad | Tipo | Opcional | Descripción |
| :--- | :--- | :--- | :--- |
| `statusCode` | `readonly number` | No | Código de estado HTTP (`error.statusCode` para `AppError`, o `500` para errores desconocidos). |
| `error` | `readonly string` | No | Código de error legible por máquina (`error.code` para `AppError`, o `"INTERNAL_ERROR"` para errores desconocidos). |
| `message` | `readonly string` | No | Mensaje descriptivo (`"Internal server error"` para errores desconocidos salvo que `exposeUnknown` sea `true`). |
| `details` | `readonly unknown` | Sí | Se incluye solo cuando `error` es `AppError` y `error.details !== undefined`. |
| `correlationId` | `readonly string` | Sí | Se incluye solo cuando `options.correlationId` es una cadena no vacía (*truthy*). |

### Funciones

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

| Parámetro / Opción | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `error` | `unknown` | Requerido | Valor capturado (evaluado con `isAppError(error)` de `@co-company/utils/errors`). |
| `options.correlationId` | `readonly string` | `undefined` | Identificador de correlación/traza adjuntado al cuerpo si es *truthy*. |
| `options.exposeUnknown` | `readonly boolean` | `false` (falsy) | Si es `true` y `error` es una instancia de `Error` con `error.message` no vacío, expone dicho mensaje en lugar de `"Internal server error"`. |

**Valor de retorno:** `NestHttpErrorBody`. Nunca lanza excepciones.

### Clases

#### `PaginationQueryPipe`

Clase estructuralmente compatible con `PipeTransform` de NestJS.

```ts
export class PaginationQueryPipe {
    constructor(options?: ParsePaginationOptions);
    transform(value: unknown): PaginationParams;
}
```

Tipos relacionados de `@co-company/utils/pagination`:

```ts
interface ParsePaginationOptions {
    readonly defaultLimit?: number; // por defecto: 20
    readonly maxLimit?: number;     // por defecto: 100
}

interface PaginationParams {
    readonly page: number;   // base 1
    readonly limit: number;  // acotado a maxLimit
    readonly offset: number; // (page - 1) * limit
}
```

| Miembro | Firma | Valor(es) por defecto | Tipo de retorno | Errores lanzados |
| :--- | :--- | :--- | :--- | :--- |
| `constructor` | `(options?: ParsePaginationOptions)` | `options = {}` (`defaultLimit = 20`, `maxLimit = 100`) | `PaginationQueryPipe` | — |
| `transform` | `(value: unknown)` | — | `PaginationParams` | Lanza `AppError.badRequest("Query parameters must be a plain object.")` (HTTP `400`, código `"BAD_REQUEST"`) si `value` no es un objeto no nulo y distinto de arreglo. Delega `page`/`limit` a `parsePaginationQuery` (vía `parsePositiveInt`), que lanza `AppError.badRequest(...)` con: `` `Invalid ${fieldName}: expected a positive integer.` `` o `` `Invalid ${fieldName}: "${raw}". Expected a positive integer.` `` ante valores inválidos. |

---

## 3. Ejemplos

### Inicio rápido: Mapear `AppError` y parsear consultas de paginación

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

### Variante 1: Integración con un `ExceptionFilter` global de NestJS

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

### Variante 2: Controlador NestJS con `PaginationQueryPipe`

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
        // Enteros seguros garantizados: page >= 1, 1 <= limit <= 50, offset = (page - 1) * limit
        return {
            pagination,
            fetchedAt: Temporal.Now.instant().toString(),
            items: [],
        };
    }
}
```

### Variante 3: Manejo de errores combinando `PaginationQueryPipe` y `mapAppErrorToNestResponse`

```ts
import { mapAppErrorToNestResponse, PaginationQueryPipe } from "@co-company/utils/nestjs";

const pipe = new PaginationQueryPipe({ defaultLimit: 10, maxLimit: 50 });

function handleRawQuery(rawQuery: unknown, correlationId?: string) {
    try {
        return { ok: true as const, data: pipe.transform(rawQuery) };
    } catch (error) {
        // Formas inválidas (null, arreglos) y enteros no positivos se mapean limpiamente a HTTP 400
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
// { ok: true, data: { page: 1, limit: 50, offset: 0 } }  (acotado a maxLimit: 50)
```
