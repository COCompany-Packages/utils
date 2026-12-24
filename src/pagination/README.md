# `@co-company/utils/pagination`

Utilidades completas para paginación clásica por página/offset (`parsePaginationQuery`, `buildPaginationMeta`, `paginateArray`), búsqueda multicampo insensible a mayúsculas (`matchesSearch`) y paginación determinista basada en cursor opaco `base64url` con precisión `Temporal.Instant` y soporte incremental `updatedSince` (`encodeCursor`, `decodeCursor`, `paginateWithCursor`).

## Importación

```ts
import {
    parsePaginationQuery,
    buildPaginationMeta,
    paginateArray,
    matchesSearch,
    encodeCursor,
    decodeCursor,
    paginateWithCursor,
    type SortOrder,
    type PaginationParams,
    type PaginationMeta,
    type CursorPayload,
    type CursorPaginationOptions,
    type CursorPaginationResult,
    type PaginatedResult,
    type ParsePaginationOptions,
} from "@co-company/utils/pagination";
```

---

## Tipos exportados

### `SortOrder`

Dirección de ordenación: `"asc" | "desc"`.

### `PaginationParams`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `page` | `number` | *(obligatorio)* | Número de página actual (base 1). |
| `limit` | `number` | *(obligatorio)* | Cantidad máxima de elementos por página. |
| `offset` | `number` | *(obligatorio)* | Desplazamiento calculado `(page - 1) * limit` para consultas SQL o cortes de arreglo. |

### `PaginationMeta`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `total` | `number` | *(obligatorio)* | Cantidad total de elementos disponibles (`>= 0`). |
| `page` | `number` | *(obligatorio)* | Página actual. |
| `limit` | `number` | *(obligatorio)* | Tamaño de página aplicado. |
| `totalPages` | `number` | *(obligatorio)* | Total de páginas (`0` si `total === 0`, o `Math.ceil(total / limit)`). |
| `hasNext` | `boolean` | *(obligatorio)* | Indica si existen más elementos en páginas siguientes. |
| `hasPrev` | `boolean` | *(obligatorio)* | Indica si existen elementos previos. |
| `nextCursor` | `string \| null` | `undefined` | Cursor opaco `base64url` para solicitar la siguiente página (presente en `paginateWithCursor`, `null` si no hay más páginas). |

### `PaginatedResult<T>` y `CursorPaginationResult<T>`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `items` | `readonly T[]` | *(obligatorio)* | Subconjunto de elementos correspondientes a la página solicitada. |
| `pagination` | `PaginationMeta` | *(obligatorio)* | Metadatos de paginación calculados. |

### `ParsePaginationOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `defaultLimit` | `number` | `20` | Tamaño de página utilizado cuando `query.limit` no está presente. |
| `maxLimit` | `number` | `100` | Límite máximo permitido por página; valores mayores se acotan silenciosamente a este tope. |

### `CursorPayload`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `ts` | `string` | *(obligatorio)* | Representación ISO 8601 del `Temporal.Instant` del registro ancla. |
| `id` | `string` | *(obligatorio)* | Identificador de desempate del registro ancla. |

### `CursorPaginationOptions<T>`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `cursor` | `string \| undefined` | `undefined` | Cursor opaco `base64url` devuelto por la página anterior (`nextCursor`). Si es inválido o ausente, comienza desde el principio. |
| `updatedSince` | `Temporal.Instant \| string \| undefined` | `undefined` | Filtra incrementalmente los elementos cuya marca temporal sea mayor o igual (`>=`) a este instante. |
| `order` | `SortOrder \| undefined` | `"desc"` | Orden cronológico de resultados (`"desc"` más recientes primero, `"asc"` más antiguos primero). |
| `limit` | `number \| undefined` | `defaultLimit` (`25`) | Número deseado de elementos en esta página (acotado al intervalo `[1, maxLimit]`). |
| `defaultLimit` | `number \| undefined` | `25` | Límite por defecto si `limit` no se especifica. |
| `maxLimit` | `number \| undefined` | `200` | Techo máximo de elementos por página. |
| `getTimestamp` | `(item: T) => Temporal.Instant \| string` | *(obligatorio)* | Extractor que obtiene la marca temporal del elemento para ordenar y generar cursores. |
| `getId` | `(item: T) => string` | *(obligatorio)* | Extractor que obtiene el ID único del elemento para desempate determinista cuando dos elementos comparten el mismo milisegundo. |

---

## Funciones exportadas

### `parsePaginationQuery(query, options?)`

Analiza los parámetros `page` y `limit` de un objeto *query* usando `parsePositiveInt` (lanza `AppError(400)` si alguno no es un entero positivo válido), aplica el techo `maxLimit` y calcula `offset`.

**Valor de retorno:** `PaginationParams`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `query` | `Readonly<Record<string, unknown>>` | *(obligatorio)* | Objeto de parámetros *query* (espera claves opcionales `page` y `limit`). |
| `options` | `ParsePaginationOptions` | `{}` | Configura `defaultLimit` (20) y `maxLimit` (100). |

#### Ejemplo práctico

```ts
import { parsePaginationQuery } from "@co-company/utils/pagination";

const params = parsePaginationQuery(
    { page: "2", limit: "250" }, // Query entrante del controlador HTTP
    {
        defaultLimit: 25, // Tamaño de página si `limit` falta
        maxLimit: 100, // Acota "250" a 100 automáticamente
    },
);
// -> { page: 2, limit: 100, offset: 100 }
```

---

### `buildPaginationMeta(total, page, limit)`

Construye el objeto `PaginationMeta` a partir del conteo total de registros, la página actual y el límite aplicado.

**Valor de retorno:** `PaginationMeta`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `total` | `number` | *(obligatorio)* | Número total de elementos (si es negativo se normaliza a `0`). |
| `page` | `number` | *(obligatorio)* | Número de página actual (base 1). |
| `limit` | `number` | *(obligatorio)* | Cantidad máxima de elementos por página. |

#### Ejemplo práctico

```ts
import { buildPaginationMeta } from "@co-company/utils/pagination";

const meta = buildPaginationMeta(
    95, // Total de registros encontrados en base de datos
    2, // Página actual
    20, // Elementos por página
);
// -> { total: 95, page: 2, limit: 20, totalPages: 5, hasNext: true, hasPrev: true }
```

---

### `paginateArray(items, pagination)`

Recorta un arreglo en memoria según `pagination.offset` y `pagination.limit`, devolviendo `items` junto con `pagination` generado por `buildPaginationMeta`.

**Valor de retorno:** `PaginatedResult<T>`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `items` | `readonly T[]` | *(obligatorio)* | Colección completa de elementos en memoria. |
| `pagination` | `PaginationParams` | *(obligatorio)* | Parámetros de página, límite y desplazamiento. |

#### Ejemplo práctico

```ts
import { paginateArray, parsePaginationQuery } from "@co-company/utils/pagination";

const users = ["Ana", "Bruno", "Carla", "Diego", "Elena"];
const params = parsePaginationQuery({ page: "2", limit: "2" });

const page2 = paginateArray(
    users, // Lista completa en memoria
    params, // { page: 2, limit: 2, offset: 2 } -> items: ["Carla", "Diego"]
);
```

---

### `matchesSearch(search, fields)`

Evalúa si el texto `search` (recortado y en minúsculas) está contenido como subcadena en al menos uno de los campos de `fields`. Si `search` es nulo, indefinido o vacío, devuelve `true`.

**Valor de retorno:** `boolean`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `search` | `string \| null \| undefined` | *(obligatorio)* | Término de búsqueda introducido por el usuario. |
| `fields` | `readonly (string \| number \| null \| undefined)[]` | *(obligatorio)* | Campos del registro contra los que se busca la coincidencia (ignora valores `null`/`undefined`). |

#### Ejemplo práctico

```ts
import { matchesSearch } from "@co-company/utils/pagination";

const invoice = { number: "FAC-2026-019", customer: "Acme Colombia", total: 4500 };
const matched = matchesSearch(
    "acme", // Término buscado sin distinguir mayúsculas
    [invoice.number, invoice.customer, invoice.total], // Campos evaluados -> true
);
```

---

### `encodeCursor(timestamp, id)`

Codifica un cursor opaco `base64url` (compatible con Node.js y navegador) a partir de una marca temporal (`Temporal.Instant` o cadena ISO) y un identificador de registro `id`.

**Valor de retorno:** `string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `timestamp` | `Temporal.Instant \| string` | *(obligatorio)* | Instante del elemento que actúa como marca de posición. |
| `id` | `string` | *(obligatorio)* | Identificador único del elemento para desempate estable. |

#### Ejemplo práctico

```ts
import { encodeCursor } from "@co-company/utils/pagination";

const cursor = encodeCursor(
    Temporal.Instant.from("2026-12-24T15:30:00Z"), // Instante del último registro de la página
    "evt_0042", // ID de desempate
);
```

---

### `decodeCursor(cursor)`

Decodifica un cursor generado por `encodeCursor` validando que su marca temporal sea un `Temporal.Instant` válido. Devuelve `null` si el cursor es nulo, vacío o está mal formado.

**Valor de retorno:** `CursorPayload | null`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `cursor` | `string \| undefined \| null` | *(obligatorio)* | Cadena opaca `base64url` recibida del cliente. |

#### Ejemplo práctico

```ts
import { decodeCursor, encodeCursor } from "@co-company/utils/pagination";

const encoded = encodeCursor(Temporal.Now.instant(), "evt_0042");
const decoded = decodeCursor(encoded); // -> { ts: "2026-...", id: "evt_0042" }
const bad = decodeCursor("cursor-corrupto"); // -> null
```

---

### `paginateWithCursor(items, options)`

Ordena y pagina determinísticamente una colección usando cursores `(timestamp, id)` con precisión de milisegundos de `Temporal.Instant`, permitiendo filtrado incremental con `updatedSince` y orden ascendente o descendente.

**Valor de retorno:** `CursorPaginationResult<T>`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `items` | `readonly T[]` | *(obligatorio)* | Elementos a filtrar, ordenar y paginar. |
| `options` | `CursorPaginationOptions<T>` | *(obligatorio)* | Configuración de cursor, `updatedSince`, orden, límites y extractores `getTimestamp`/`getId` (ver tabla `CursorPaginationOptions`). |

#### Ejemplo práctico

```ts
import { paginateWithCursor } from "@co-company/utils/pagination";

interface AuditEntry {
    readonly id: string;
    readonly updatedAt: Temporal.Instant;
    readonly action: string;
}

const entries: AuditEntry[] = [
    { id: "a1", updatedAt: Temporal.Instant.from("2026-12-24T10:00:00Z"), action: "CREATE" },
    { id: "a2", updatedAt: Temporal.Instant.from("2026-12-24T11:00:00Z"), action: "UPDATE" },
    { id: "a3", updatedAt: Temporal.Instant.from("2026-12-24T12:00:00Z"), action: "APPROVE" },
];

const firstPage = paginateWithCursor(entries, {
    order: "desc", // Más recientes primero (a3, a2, a1)
    limit: 2, // Devuelve máximo 2 elementos por página
    defaultLimit: 25, // Límite por defecto si `limit` se omite
    maxLimit: 100, // Tope máximo permitido
    updatedSince: Temporal.Instant.from("2026-12-24T09:00:00Z"), // Solo registros desde las 09:00Z
    getTimestamp: (item) => item.updatedAt, // Extractor de instante Temporal
    getId: (item) => item.id, // Extractor de ID para desempate determinista
});

// Solicita la página siguiente pasando el cursor devuelto
const secondPage = paginateWithCursor(entries, {
    cursor: firstPage.pagination.nextCursor ?? undefined, // Continúa exactamente después del último elemento
    order: "desc",
    limit: 2,
    getTimestamp: (item) => item.updatedAt,
    getId: (item) => item.id,
});
```
