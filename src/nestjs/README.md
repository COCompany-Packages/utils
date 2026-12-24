# `@co-company/utils/nestjs`

Adaptadores desacoplados compatibles estructuralmente con **NestJS** (`ExceptionFilter` y `PipeTransform`) sin requerir `@nestjs/common` en tiempo de ejecución. Permiten mapear `AppError` a respuestas HTTP uniformes y validar parámetros de paginación mediante un pipe reutilizable.

## Importación

```ts
import {
    mapAppErrorToNestResponse,
    PaginationQueryPipe,
    type NestHttpErrorBody,
} from "@co-company/utils/nestjs";
```

---

## Tipos exportados

### `NestHttpErrorBody`

Estructura del cuerpo JSON de error compatible con respuestas de `HttpException` en NestJS.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `statusCode` | `number` | *(obligatorio)* | Código de estado HTTP de la respuesta (ej. `400`, `404`, `500`). |
| `error` | `string` | *(obligatorio)* | Código semántico del error (ej. `error.code` o `"INTERNAL_ERROR"`). |
| `message` | `string` | *(obligatorio)* | Mensaje descriptivo del fallo. |
| `details` | `unknown` | `undefined` | Metadatos adicionales del `AppError`; solo se incluye si está definido. |
| `correlationId` | `string` | `undefined` | Identificador de trazabilidad de la petición; solo se incluye si se proporciona. |

---

## Funciones exportadas

### `mapAppErrorToNestResponse(error, options?)`

Convierte un `AppError` (o cualquier error desconocido) en un objeto `NestHttpErrorBody` listo para enviarse desde un `ExceptionFilter` de NestJS. Para errores que no son `AppError`, oculta el mensaje interno devolviendo `"Internal server error"` salvo que `options.exposeUnknown` sea `true`.

**Valor de retorno:** `NestHttpErrorBody`

#### Parámetros y configuración

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `error` | `unknown` | *(obligatorio)* | Excepción capturada en el filtro o controlador. |
| `options` | `{ readonly correlationId?: string; readonly exposeUnknown?: boolean }` | `{}` | Configuración opcional de trazabilidad y exposición de errores desconocidos. |
| `options.correlationId` | `string` | `undefined` | Si es una cadena no vacía, se incluye en la respuesta como `correlationId`. |
| `options.exposeUnknown` | `boolean` | `false` | Si es `true` y `error` es una instancia de `Error` con mensaje no vacío, expone `error.message` en lugar de `"Internal server error"`. |

#### Ejemplo práctico

```ts
import { AppError } from "@co-company/utils/errors";
import { mapAppErrorToNestResponse } from "@co-company/utils/nestjs";

// Dentro de un ExceptionFilter de NestJS
function buildHttpErrorPayload(exception: unknown, requestId: string, isDev: boolean) {
    const body = mapAppErrorToNestResponse(
        exception, // Puede ser AppError o cualquier Error/valor desconocido
        {
            correlationId: requestId, // Adjunta el ID de correlación para trazabilidad en logs
            exposeUnknown: isDev, // Solo expone mensajes internos en desarrollo
        },
    );
    return {
        ...body,
        timestamp: Temporal.Now.instant().toString(), // Marca temporal con Temporal API
    };
}

const payload = buildHttpErrorPayload(
    AppError.conflict("El correo ya está registrado", { field: "email" }),
    "req-98765",
    false,
);
```

---

## Clases exportadas

### `PaginationQueryPipe`

Pipe estructuralmente compatible con `PipeTransform` de NestJS que valida que la entrada sea un objeto plano y delega el análisis a `parsePaginationQuery` de `@co-company/utils/pagination`. Si la entrada no es un objeto plano (por ejemplo `null`, primitivo o arreglo), lanza `AppError.badRequest("Query parameters must be a plain object.")`.

#### Constructor: `new PaginationQueryPipe(options?)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `options` | `ParsePaginationOptions` | `{}` | Opciones de paginación pasadas a `parsePaginationQuery`. |
| `options.defaultLimit` | `number` | `20` | Límite de elementos por página cuando `query.limit` no se especifica. |
| `options.maxLimit` | `number` | `100` | Límite máximo permitido por página; cualquier valor superior se acota a este tope. |

#### Método: `transform(value)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | *(obligatorio)* | Objeto `query` entrante de la petición HTTP (por ejemplo `{ page: "2", limit: "50" }`). |

**Valor de retorno:** `PaginationParams` (`{ page: number; limit: number; offset: number }`)

#### Ejemplo práctico

```ts
import { PaginationQueryPipe } from "@co-company/utils/nestjs";

// Instanciación reutilizable (p. ej. @Query(new PaginationQueryPipe({ ... })) en NestJS)
const pipe = new PaginationQueryPipe({
    defaultLimit: 25, // Usa 25 elementos por página si el cliente no envía `limit`
    maxLimit: 100, // Impide solicitar más de 100 registros por petición
});

const params = pipe.transform({
    page: "3", // Página solicitada -> 3
    limit: "150", // Supera maxLimit -> se acota automáticamente a 100
});
// Resultado: { page: 3, limit: 100, offset: 200 }
```
