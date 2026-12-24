# `@co-company/utils/errors`

Sistema unificado de errores de aplicación conscientes de HTTP (`AppError`) con códigos tipados, códigos de estado HTTP, detalles estructurados, encadenamiento de causa nativa (`Error.cause`), fábricas estáticas por estado HTTP y *type guard* `isAppError`.

## Importación

```ts
import {
    AppError,
    isAppError,
    type BaseErrorCode,
    type AppErrorOptions,
} from "@co-company/utils/errors";
```

---

## Tipos exportados

### `BaseErrorCode`

Unión de códigos de error estándar HTTP extensibles con cualquier cadena personalizada (`string & {}`) conservando el autocompletado del IDE:
`"BAD_REQUEST" | "VALIDATION_ERROR" | "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "UNPROCESSABLE_ENTITY" | "PAYLOAD_TOO_LARGE" | "TOO_MANY_REQUESTS" | "SERVICE_UNAVAILABLE" | "INTERNAL_ERROR" | (string & {})`.

### `AppErrorOptions`

Objeto de configuración opcional para adjuntar metadatos y la causa original al construir un `AppError`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `details` | `unknown` | `undefined` | Información adicional estructurada sobre el error (por ejemplo, errores de validación por campo). |
| `cause` | `unknown` | `undefined` | Error original o causa raíz que se pasa al constructor estándar `super(message, { cause })`. |

---

## Clases exportadas

### `AppError<TCode extends string = BaseErrorCode>`

Extiende la clase nativa `Error` agregando `code`, `statusCode` y `details`. Permite pasar tanto un objeto `AppErrorOptions` (`{ details?, cause? }`) como directamente un valor arbitrario de detalles en el cuarto parámetro del constructor.

#### Propiedades de instancia

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `code` | `TCode` | *(obligatorio)* | Código de error legible por máquina (ej. `"NOT_FOUND"` o `"BILLING_QUOTA_EXCEEDED"`). |
| `statusCode` | `number` | `400` | Código de estado HTTP asociado al error. |
| `details` | `unknown` | `undefined` | Metadatos opcionales del error; solo se asigna si no es `undefined`. |
| `name` | `string` | `"AppError"` | Nombre de la clase de error. |

#### Constructor: `new AppError(code, message, statusCode?, optionsOrDetails?)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `code` | `TCode` | *(obligatorio)* | Identificador semántico del error. |
| `message` | `string` | *(obligatorio)* | Mensaje descriptivo del error para registros o respuestas. |
| `statusCode` | `number` | `400` | Código HTTP numérico correspondiente. |
| `optionsOrDetails` | `AppErrorOptions \| unknown` | `undefined` | Si es un objeto cuyas únicas claves son `cause` y/o `details`, se interpreta como `AppErrorOptions`; en cualquier otro caso, se almacena íntegramente en `this.details`. |

#### Métodos estáticos de fábrica

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `AppError.badRequest(message, details?)` | `(message: string, details?: unknown) => AppError<"BAD_REQUEST">` | `details = undefined` | Crea un error `400` con código `"BAD_REQUEST"`. |
| `AppError.validation(message, details?)` | `(message: string, details?: unknown) => AppError<"VALIDATION_ERROR">` | `details = undefined` | Crea un error `400` con código `"VALIDATION_ERROR"`. |
| `AppError.unauthorized(message?)` | `(message?: string) => AppError<"UNAUTHORIZED">` | `message = "Authentication required"` | Crea un error `401` con código `"UNAUTHORIZED"`. |
| `AppError.forbidden(message?)` | `(message?: string) => AppError<"FORBIDDEN">` | `message = "Forbidden"` | Crea un error `403` con código `"FORBIDDEN"`. |
| `AppError.notFound(message?)` | `(message?: string) => AppError<"NOT_FOUND">` | `message = "Resource not found"` | Crea un error `404` con código `"NOT_FOUND"`. |
| `AppError.conflict(message, details?)` | `(message: string, details?: unknown) => AppError<"CONFLICT">` | `details = undefined` | Crea un error `409` con código `"CONFLICT"`. |
| `AppError.unprocessable(message, details?)` | `(message: string, details?: unknown) => AppError<"UNPROCESSABLE_ENTITY">` | `details = undefined` | Crea un error `422` con código `"UNPROCESSABLE_ENTITY"`. |
| `AppError.payloadTooLarge(message?)` | `(message?: string) => AppError<"PAYLOAD_TOO_LARGE">` | `message = "Payload too large"` | Crea un error `413` con código `"PAYLOAD_TOO_LARGE"`. |
| `AppError.tooManyRequests(message?)` | `(message?: string) => AppError<"TOO_MANY_REQUESTS">` | `message = "Too many requests"` | Crea un error `429` con código `"TOO_MANY_REQUESTS"`. |
| `AppError.serviceUnavailable(message?)` | `(message?: string) => AppError<"SERVICE_UNAVAILABLE">` | `message = "Service unavailable"` | Crea un error `503` con código `"SERVICE_UNAVAILABLE"`. |
| `AppError.internal(message?, cause?)` | `(message?: string, cause?: unknown) => AppError<"INTERNAL_ERROR">` | `message = "Internal server error"`, `cause = undefined` | Crea un error `500` con código `"INTERNAL_ERROR"` preservando la causa original en `error.cause`. |

#### Ejemplo práctico

```ts
import { AppError } from "@co-company/utils/errors";

// 1. Error personalizado usando el constructor con opciones (details + cause)
const dbError = new Error("connection refused");
const customError = new AppError(
    "STORAGE_QUOTA_EXCEEDED", // Código específico del dominio
    "El espacio de almacenamiento del inquilino está lleno.", // Mensaje legible
    422, // Estado HTTP
    {
        details: {
            checkedAt: Temporal.Now.instant().toString(), // Marca temporal con Temporal API
            usedMb: 1024,
            limitMb: 1024,
        }, // Metadatos estructurados del error
        cause: dbError, // Causa raíz encadenada en Error.cause
    },
);

// 2. Uso de fábricas estáticas para estados HTTP comunes
const validationErr = AppError.validation(
    "Los datos de registro no son válidos.", // Mensaje general
    { email: "Formato inválido" }, // Detalles por campo
);
const notFoundErr = AppError.notFound("La factura solicitada no existe."); // 404 NOT_FOUND
const rateLimitErr = AppError.tooManyRequests(); // 429 con mensaje por defecto "Too many requests"
const internalErr = AppError.internal("Error al procesar pago", dbError); // 500 con cause
```

---

## Funciones exportadas

### `isAppError(value)`

*Type guard* que comprueba si un valor desconocido capturado en un bloque `catch` es una instancia de `AppError`.

**Valor de retorno:** `value is AppError`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | *(obligatorio)* | Valor arbitrario (normalmente el argumento de un `catch`) a verificar mediante `instanceof AppError`. |

#### Ejemplo práctico

```ts
import { AppError, isAppError } from "@co-company/utils/errors";

function handleOperationError(caught: unknown): { status: number; code: string; message: string } {
    if (isAppError(caught)) { // Comprueba de forma segura si es instancia de AppError
        return {
            status: caught.statusCode,
            code: caught.code,
            message: caught.message,
        };
    }
    return {
        status: 500,
        code: "INTERNAL_ERROR",
        message: "Error inesperado",
    };
}
```
