> **Idioma:** [English](./errors.md) | **Español** · [README del paquete](../../README.es.md)

# Errores de aplicación

```ts
import {
    AppError,
    isAppError,
    type BaseErrorCode,
    type AppErrorOptions,
} from "@co-company/utils/errors";
```

## Descripción general y cuándo usarlo

`@co-company/utils/errors` provee `AppError`, una subclase unificada de `Error` consciente de HTTP que combina un código `code` tipado y legible por máquina, un código de estado HTTP `statusCode`, detalles estructurados opcionales (`details`) y encadenamiento nativo `Error.cause`. También exporta `isAppError` para estrechar tipos de forma segura en bloques `catch` y middlewares de error.

Usa este subpaquete cuando necesites:

- Lanzar errores de dominio y HTTP consistentes y serializables desde servicios, validadores y handlers API.
- Diferenciar errores esperados del cliente (`4xx`) de fallos inesperados del servidor (`5xx`) sin acoplar la lógica de negocio a un framework HTTP concreto.
- Conservar la excepción original de bajo nivel mediante `cause` al envolver errores de infraestructura.
- Estrechar valores capturados de tipo `unknown` limpiamente con `isAppError`.

---

## Referencia de API

### Tipos e interfaces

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

Ofrece autocompletado para los códigos HTTP estándar sin impedir el uso de códigos de dominio personalizados (por ejemplo, `"QUOTA_EXCEEDED"`).

#### `AppErrorOptions`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly details` | `unknown` | No | Metadatos estructurados opcionales (por ejemplo, errores de validación por campo). Se asigna a `this.details` solo si `details !== undefined`. |
| `readonly cause` | `unknown` | No | Error subyacente opcional pasado a `super(message, { cause })` cuando `cause !== undefined`. |

---

### `AppError<TCode extends string = BaseErrorCode>`

Extiende la clase nativa `Error` y establece `this.name = "AppError"`.

#### Constructor

```ts
new AppError<TCode extends string = BaseErrorCode>(
    code: TCode,
    message: string,
    statusCode = 400,
    optionsOrDetails?: AppErrorOptions | unknown,
)
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `code` | `TCode` | — | Código de error legible por máquina. |
| `message` | `string` | — | Mensaje de error legible por humanos pasado a `super(message, ...)`. |
| `statusCode` | `number` | `400` | Código de estado HTTP asociado. |
| `optionsOrDetails` | `AppErrorOptions \| unknown` | `undefined` | Objeto de opciones que contiene únicamente claves `"cause"` y/o `"details"`, o cualquier valor arbitrario almacenado directamente en `this.details`. |

> **Regla de detección de opciones:** `optionsOrDetails` se interpreta como `AppErrorOptions` cuando se cumplen **todas** estas condiciones: es un objeto plano (prototipo `Object.prototype` o `null`, no un arreglo), tiene propiedad propia `"cause"` o `"details"`, y **todas** sus claves propias enumerables son `"cause"` o `"details"`. En caso contrario, el valor completo se asigna a `this.details` (si no es `undefined`) y `cause` queda en `undefined`.
>
> **Advertencia:** Si tu objeto de detalles personalizado tiene *únicamente* las claves `"details"` y/o `"cause"`, envuélvelo en `{ details: payload }` para evitar que sea desempaquetado como `AppErrorOptions`.

#### Propiedades de instancia

| Propiedad | Tipo | Descripción |
| :--- | :--- | :--- |
| `readonly name` | `string` | Siempre `"AppError"`. |
| `readonly message` | `string` | Mensaje heredado de `Error`. |
| `readonly code` | `TCode` | Código de error legible por máquina. |
| `readonly statusCode` | `number` | Código de estado HTTP asociado al error. |
| `readonly details` | `unknown` | Detalles estructurados opcionales (presente en la instancia solo si el valor resuelto `details !== undefined`). |
| `readonly cause` | `unknown` | Propiedad estándar heredada `Error.cause` (presente solo si el valor resuelto `cause !== undefined`). |

#### Métodos fábrica estáticos

| Método | Firma | Estado HTTP | Código | Mensaje por defecto |
| :--- | :--- | :---: | :--- | :--- |
| `AppError.badRequest` | `(message: string, details?: unknown) => AppError<"BAD_REQUEST">` | `400` | `"BAD_REQUEST"` | *(requerido)* |
| `AppError.validation` | `(message: string, details?: unknown) => AppError<"VALIDATION_ERROR">` | `400` | `"VALIDATION_ERROR"` | *(requerido)* |
| `AppError.unauthorized` | `(message?: string) => AppError<"UNAUTHORIZED">` | `401` | `"UNAUTHORIZED"` | `"Authentication required"` |
| `AppError.forbidden` | `(message?: string) => AppError<"FORBIDDEN">` | `403` | `"FORBIDDEN"` | `"Forbidden"` |
| `AppError.notFound` | `(message?: string) => AppError<"NOT_FOUND">` | `404` | `"NOT_FOUND"` | `"Resource not found"` |
| `AppError.conflict` | `(message: string, details?: unknown) => AppError<"CONFLICT">` | `409` | `"CONFLICT"` | *(requerido)* |
| `AppError.unprocessable` | `(message: string, details?: unknown) => AppError<"UNPROCESSABLE_ENTITY">` | `422` | `"UNPROCESSABLE_ENTITY"` | *(requerido)* |
| `AppError.payloadTooLarge` | `(message?: string) => AppError<"PAYLOAD_TOO_LARGE">` | `413` | `"PAYLOAD_TOO_LARGE"` | `"Payload too large"` |
| `AppError.tooManyRequests` | `(message?: string) => AppError<"TOO_MANY_REQUESTS">` | `429` | `"TOO_MANY_REQUESTS"` | `"Too many requests"` |
| `AppError.serviceUnavailable` | `(message?: string) => AppError<"SERVICE_UNAVAILABLE">` | `503` | `"SERVICE_UNAVAILABLE"` | `"Service unavailable"` |
| `AppError.internal` | `(message?: string, cause?: unknown) => AppError<"INTERNAL_ERROR">` | `500` | `"INTERNAL_ERROR"` | `"Internal server error"` |

---

### Funciones

#### `isAppError`

```ts
export function isAppError(value: unknown): value is AppError
```

| Parámetro | Tipo | Descripción |
| :--- | :--- | :--- |
| `value` | `unknown` | Cualquier valor (normalmente capturado en un bloque `catch`). |

**Retorna:** `boolean` — `true` si `value instanceof AppError`, estrechando el tipo a `AppError`.

---

## Ejemplos

### Inicio rápido: lanzar errores con fábricas estáticas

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
        throw AppError.forbidden("Solo los administradores del espacio de trabajo pueden eliminar proyectos.");
    }
    if (!projectExists) {
        throw AppError.notFound("Proyecto no encontrado.");
    }
}
```

### Conversión de errores capturados a `ErrorResponse`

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

    const wrapped = AppError.internal("Error inesperado del servidor", error);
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

### Códigos de dominio personalizados, `details` y encadenamiento `cause`

```ts
import { AppError } from "@co-company/utils/errors";

type BillingErrorCode = "QUOTA_EXCEEDED" | "PAYMENT_PROVIDER_DOWN";

export function throwQuotaExceeded(usedBytes: number, limitBytes: number): never {
    // Un objeto plano sin solo claves "cause"/"details" se guarda directamente en `err.details`.
    throw new AppError<BillingErrorCode>(
        "QUOTA_EXCEEDED",
        "Se excedió la cuota de almacenamiento para este espacio de trabajo.",
        402,
        { usedBytes, limitBytes },
    );
}

export function wrapProviderFailure(originalError: unknown): AppError<BillingErrorCode> {
    return new AppError<BillingErrorCode>(
        "PAYMENT_PROVIDER_DOWN",
        "No se pudo contactar la pasarela de pagos.",
        503,
        {
            details: { retryAfterSeconds: 30 },
            cause: originalError,
        },
    );
}
```

### Detalles de validación y manejo de errores de `parsePositiveInt`

```ts
import { AppError, isAppError } from "@co-company/utils/errors";
import { parsePositiveInt } from "@co-company/utils/number";

export function readPaginationParams(query: Record<string, unknown>): { page: number; pageSize: number } {
    try {
        const page = parsePositiveInt(query["page"], "page", 1);
        const pageSize = parsePositiveInt(query["pageSize"], "pageSize", 20);
        if (pageSize > 100) {
            throw AppError.validation("Parámetros de paginación inválidos.", {
                field: "pageSize",
                max: 100,
                received: pageSize,
            });
        }
        return { page, pageSize };
    } catch (error) {
        if (isAppError(error) && error.statusCode === 400) {
            // Relanza o mapea directamente a una respuesta HTTP 400
            throw error;
        }
        throw AppError.internal("No se pudieron procesar los parámetros de paginación.", error);
    }
}
```

### Notas de entorno (SSR, Edge y múltiples realms)

- `AppError` depende únicamente de características estándar de ECMAScript (`Error`, `Object.hasOwn`, `Object.keys`, `Object.getPrototypeOf`) y no tiene dependencias de Node.js, por lo que funciona igual en navegadores, SSR, edge workers y Node.js.
- `isAppError` usa `value instanceof AppError`. Si los errores se serializan entre límites de workers/VM o existen versiones duplicadas del paquete en `node_modules`, `instanceof` devolverá `false`. Asegúrate de mantener una única instancia de `@co-company/utils` en el monorepo.
