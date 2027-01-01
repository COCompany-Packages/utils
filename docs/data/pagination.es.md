> **Idioma:** [English](./pagination.md) | **Español** · [README del paquete](../../README.es.md)

# Paginación (`@co-company/utils/pagination`)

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

## Descripción general

El subpaquete `@co-company/utils/pagination` ofrece utilidades sin dependencias externas y agnósticas al entorno de ejecución tanto para **paginación por desplazamiento (`offset`)** como para **paginación determinista por cursor** basada en `Temporal.Instant` con precisión de nanosegundos. También incluye un comparador de subcadenas insensible a mayúsculas/minúsculas para filtrado multicampo en memoria.

### Cuándo usarlo

- **Validación de parámetros HTTP / API**: Parsear `page` y `limit` de forma estricta (lanzando `AppError` HTTP 400 ante entradas inválidas) y acotar `limit` a un máximo seguro.
- **Paginación por `offset` en base de datos o en memoria**: Construir metadatos `PaginationMeta` consistentes (`total`, `page`, `limit`, `totalPages`, `hasNext`, `hasPrev`) o recortar arreglos directamente.
- **Sincronización incremental y scroll infinito**: Generar cursores opacos base64url con `{ ts, id }` usando `Temporal.Instant` y desempate determinista por unidades de código UTF-16 (independiente de la configuración regional), con filtro opcional `updatedSince`.
- **Búsqueda rápida en tablas**: Filtrar registros en memoria sobre campos `string` o `number` opcionales con `matchesSearch`.

> **Nota de entorno:** Dado que `encodeCursor`, `decodeCursor` y `paginateWithCursor` utilizan `Temporal.Instant`, el entorno debe proveer el global TC39 `Temporal` (Node.js `>=26.0.0` o un polyfill compatible en navegadores/SSR antiguos). No importa módulos `node:*`, por lo que funciona tanto en Node.js como en navegadores.

---

## Resumen de símbolos exportados

| Tipo | Cantidad | Símbolos |
| --- | --- | --- |
| Tipos e interfaces | 8 | `SortOrder`, `PaginationParams`, `PaginationMeta`, `CursorPayload`, `CursorPaginationOptions<T>`, `CursorPaginationResult<T>`, `PaginatedResult<T>`, `ParsePaginationOptions` |
| Funciones | 7 | `parsePaginationQuery`, `buildPaginationMeta`, `paginateArray`, `matchesSearch`, `encodeCursor`, `decodeCursor`, `paginateWithCursor` |

---

## Referencia de API — Tipos e interfaces

### `SortOrder`

```ts
export type SortOrder = "asc" | "desc";
```

Dirección de ordenamiento para la paginación por cursor.

### `PaginationParams`

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `page` | `readonly number` | Número de página basado en 1. |
| `limit` | `readonly number` | Cantidad de elementos por página (ya acotada a `maxLimit` cuando proviene de `parsePaginationQuery`). |
| `offset` | `readonly number` | Índice inicial basado en 0 calculado como `(page - 1) * limit`. |

### `PaginationMeta`

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `total` | `readonly number` | Cantidad total de registros coincidentes. |
| `page` | `readonly number` | Página actual basada en 1 (siempre `1` en modo cursor). |
| `limit` | `readonly number` | Tamaño de página empleado para el corte. |
| `totalPages` | `readonly number` | Total de páginas (`0` cuando `total === 0`, de lo contrario `Math.ceil(total / limit)`). |
| `hasNext` | `readonly boolean` | Indica si existe una página siguiente. |
| `hasPrev` | `readonly boolean` | Indica si existe una página anterior. |
| `nextCursor` | `readonly string \| null \| undefined` | Cursor opaco base64url opcional para la siguiente página (establecido por `paginateWithCursor`; omitido por `buildPaginationMeta` y `paginateArray`). |

### `CursorPayload`

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `ts` | `readonly string` | Cadena ISO-8601 válida de `Temporal.Instant` (p. ej., `"2026-12-31T18:00:00Z"`). |
| `id` | `readonly string` | Identificador del registro usado como desempate determinista cuando coinciden las marcas de tiempo. |

### `CursorPaginationOptions<T>`

| Propiedad | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `cursor` | `readonly string \| undefined` | `undefined` | Cursor opaco proveniente de un `nextCursor` previo. Los cursores vacíos o malformados se ignoran y se tratan como `null`. |
| `updatedSince` | `readonly Temporal.Instant \| string \| undefined` | `undefined` | Límite inferior inclusivo opcional (`entry >= updatedSince`). Las cadenas se convierten con `toInstant()`. |
| `order` | `readonly SortOrder \| undefined` | `"desc"` | Dirección de ordenamiento (`"asc"` o `"desc"`). |
| `limit` | `readonly number \| undefined` | `defaultLimit` | Tamaño de página solicitado (normalizado a entero `>= 1` y acotado a `maxLimit`). |
| `defaultLimit` | `readonly number \| undefined` | `25` | Tamaño de página por defecto cuando `limit` no se especifica o no es finito. |
| `maxLimit` | `readonly number \| undefined` | `200` | Límite superior aplicado a `limit` (normalizado a entero `>= 1`). |
| `getTimestamp` | `readonly (item: T) => Temporal.Instant \| string` | Requerido | Extrae la marca de tiempo del elemento como `Temporal.Instant` o cadena ISO-8601. |
| `getId` | `readonly (item: T) => string` | Requerido | Extrae el identificador de texto estable del elemento para el desempate determinista. |

### `CursorPaginationResult<T>`

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `items` | `readonly T[]` | Elementos correspondientes a la página solicitada. |
| `pagination` | `readonly PaginationMeta` | Metadatos de paginación incluyendo `nextCursor` (`string` si `hasNext` es `true`, de lo contrario `null`). |

### `PaginatedResult<T>`

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `items` | `readonly T[]` | Subconjunto de elementos correspondiente a la página por desplazamiento. |
| `pagination` | `readonly PaginationMeta` | Metadatos calculados por `buildPaginationMeta`. |

### `ParsePaginationOptions`

| Propiedad | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `defaultLimit` | `readonly number \| undefined` | `20` | `limit` por defecto cuando `query.limit` es `undefined`, `null` o `""`. |
| `maxLimit` | `readonly number \| undefined` | `100` | Límite máximo permitido para `limit`. Los valores superiores se acotan en lugar de lanzar error. |

---

## Referencia de API — Funciones

### `parsePaginationQuery(query, options?)`

Parsea y valida `page` y `limit` desde un objeto de consulta y devuelve `PaginationParams` normalizados.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `query` | `Readonly<Record<string, unknown>>` | Requerido | Objeto de parámetros (lee `query.page` y `query.limit`). `undefined`, `null` y `""` usan los valores por defecto. |
| `options` | `ParsePaginationOptions` | `{}` | Opciones `defaultLimit` (`20`) y `maxLimit` (`100`). |

**Retorna:** `PaginationParams` (`{ page, limit, offset }`)

**Comportamiento y normalización:**
- Usa `parsePositiveInt` de `@co-company/utils/number` con fallback `1` para `page` y `defaultLimit` para `limit`.
- Acepta enteros seguros positivos (`>= 1`) o cadenas que cumplan `/^\d+$/` tras `trim()` y sean enteros seguros positivos.
- Acota `limit` mediante `Math.min(rawLimit, maxLimit)`.
- Calcula `offset = (page - 1) * limit`.

**Errores lanzados:**
- `AppError<"BAD_REQUEST">` (HTTP `400`) vía `AppError.badRequest(...)`:
  - Número no entero seguro, menor que `1`, o valor que no sea `string` ni `number`:
    `Invalid ${fieldName}: expected a positive integer.`
  - Cadena que no cumple `/^\d+$/` o no representa un entero seguro `>= 1`:
    `Invalid ${fieldName}: "${raw}". Expected a positive integer.`

---

### `buildPaginationMeta(total, page, limit)`

Construye un objeto `PaginationMeta` seguro a partir del total de elementos, la página y el tamaño de página.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `total` | `number` | Requerido | Total de registros (normalizado a entero finito `>= 0`, fallback `0`). |
| `page` | `number` | Requerido | Página actual basada en 1 (normalizada a entero finito `>= 1`, fallback `1`). |
| `limit` | `number` | Requerido | Tamaño de página (normalizado a entero finito `>= 1`, fallback `1`). |

**Retorna:** `PaginationMeta` — `totalPages` es `0` cuando `total === 0`, o `Math.ceil(safeTotal / safeLimit)`. `hasNext` es `safePage < totalPages` y `hasPrev` es `safePage > 1 && totalPages > 0`.

**Errores lanzados:** Ninguno.

---

### `paginateArray(items, pagination)`

Recorta un arreglo en memoria usando `PaginationParams` y devuelve tanto el segmento como los metadatos calculados.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `items` | `readonly T[]` | Requerido | Arreglo completo de elementos. |
| `pagination` | `PaginationParams` | Requerido | Parámetros de paginación (`offset` normalizado a entero `>= 0`, `limit` a entero `>= 1`). |

**Retorna:** `PaginatedResult<T>` (`{ items: slice, pagination: buildPaginationMeta(items.length, pagination.page, safeLimit) }`).

**Errores lanzados:** Ninguno.

---

### `matchesSearch(search, fields)`

Realiza una búsqueda de subcadena insensible a mayúsculas y minúsculas en uno o varios campos.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `search` | `string \| null \| undefined` | Requerido | Texto de búsqueda. Se recorta y pasa a minúsculas; si queda vacío o es `null`/`undefined`, retorna `true`. |
| `fields` | `readonly (string \| number \| null \| undefined)[]` | Requerido | Campos candidatos. Los valores `null` y `undefined` se omiten; el resto se convierte con `String(field)`. |

**Retorna:** `boolean` — `true` si la búsqueda está vacía o al menos un campo contiene el término.

**Errores lanzados:** Ninguno.

---

### `encodeCursor(timestamp, id)`

Codifica un `Temporal.Instant` (o cadena ISO-8601) y un identificador en un cursor JSON base64url sin relleno (`padding`).

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `timestamp` | `Temporal.Instant \| string` | Requerido | Instante; las cadenas se parsean con `toInstant()` (`Temporal.Instant.from`). |
| `id` | `string` | Requerido | Identificador del registro para el ordenamiento determinista. |

**Retorna:** `string` — codificación base64url sin padding de `JSON.stringify({ ts: instant.toString(), id })`.

**Errores lanzados:**
- `RangeError` / `SyntaxError` (de `Temporal.Instant.from`) si `timestamp` es una cadena ISO-8601 inválida.

---

### `decodeCursor(cursor)`

Decodifica y valida un cursor opaco generado por `encodeCursor`.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `cursor` | `string \| undefined \| null` | Requerido | Cadena del cursor (se aplica `trim()` antes de decodificar). |

**Retorna:** `CursorPayload | null` — `{ ts, id }` cuando es válido, o `null` si está vacío, contiene base64url o JSON inválido, faltan `ts`/`id` de tipo `string`, o `ts` falla `toInstant()`.

**Errores lanzados:** Ninguno (todos los errores se capturan y devuelven `null`).

---

### `paginateWithCursor(items, options)`

Ejecuta paginación determinista por cursor sobre un arreglo con filtro incremental opcional `updatedSince` y ordenamiento por precisión de nanosegundos de `Temporal.Instant`.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `items` | `readonly T[]` | Requerido | Elementos de origen que se filtrarán, ordenarán y paginarán. |
| `options` | `CursorPaginationOptions<T>` | Requerido | `cursor`, `updatedSince`, `order` (`"desc"`), `limit` (`defaultLimit`), `defaultLimit` (`25`), `maxLimit` (`200`), `getTimestamp` y `getId`. |

**Retorna:** `CursorPaginationResult<T>`

**Comportamiento y detalles clave:**
- Filtra de forma inclusiva respecto a `updatedSince` (`Temporal.Instant.compare(entry.instant, updatedSinceInstant) >= 0`).
- Ordena primero por `Temporal.Instant.compare(a.instant, b.instant)` y luego por unidades de código UTF-16 (`compareCodeUnits(a.id, b.id)`). Invierte el signo cuando `order === "desc"`.
- Mantiene solo los elementos estrictamente posteriores al cursor decodificado (`>` para `"asc"`, `<` para `"desc"`).
- `pagination.total` refleja el total **después** de `updatedSince` y **antes** de aplicar `cursor`.
- `pagination.page` es siempre `1`; `pagination.totalPages` es `total === 0 ? 0 : Math.ceil(total / limit)`.
- `pagination.hasNext` es `afterCursor.length > limit`.
- `pagination.hasPrev` es `decodedCursor !== null && afterCursor.length < prepared.length`.
- `pagination.nextCursor` es `encodeCursor(lastEntry.instant, lastEntry.id)` cuando `hasNext` es `true`; de lo contrario, `null`.
- Un `cursor` malformado se trata silenciosamente como `null` (reinicia desde la primera página).

**Errores lanzados:**
- `RangeError` / `SyntaxError` (de `Temporal.Instant.from`) si `options.updatedSince` o algún valor devuelto por `options.getTimestamp(item)` es una cadena ISO-8601 inválida.

---

## Ejemplos

### 1. Inicio rápido: paginación por `offset` desde parámetros HTTP

```ts
import {
    parsePaginationQuery,
    paginateArray,
    matchesSearch,
} from "@co-company/utils/pagination";

interface Invoice {
    readonly id: string;
    readonly customer: string;
    readonly invoiceNumber: number;
    readonly issuedAt: Temporal.Instant;
}

const invoices: readonly Invoice[] = [
    {
        id: "inv-001",
        customer: "Acme Logistics",
        invoiceNumber: 1041,
        issuedAt: Temporal.Instant.from("2026-12-20T09:15:00Z"),
    },
    {
        id: "inv-002",
        customer: "Northwind Retail",
        invoiceNumber: 1042,
        issuedAt: Temporal.Instant.from("2026-12-22T14:30:00Z"),
    },
    {
        id: "inv-003",
        customer: "Acme Cloud Services",
        invoiceNumber: 1043,
        issuedAt: Temporal.Instant.from("2026-12-25T11:00:00Z"),
    },
];

// Validar parámetros HTTP con límites personalizados
const pagination = parsePaginationQuery(
    { page: "1", limit: "2" },
    { defaultLimit: 10, maxLimit: 50 },
);

// Combinar con búsqueda multicampo antes de recortar
const filtered = invoices.filter((inv) =>
    matchesSearch("acme", [inv.customer, inv.invoiceNumber, inv.id]),
);

const result = paginateArray(filtered, pagination);
// result.items -> [inv-001, inv-003]
// result.pagination -> { total: 2, page: 1, limit: 2, totalPages: 1, hasNext: false, hasPrev: false }
```

### 2. Manejo de errores al validar cadenas de consulta no confiables

```ts
import { isAppError } from "@co-company/utils/errors";
import { parsePaginationQuery } from "@co-company/utils/pagination";

function handleListRequest(query: Record<string, unknown>) {
    try {
        // limit=500 se acota a maxLimit (100) sin lanzar error,
        // mientras que page="abc" o limit=0 lanza AppError(400, "BAD_REQUEST").
        const params = parsePaginationQuery(query, { defaultLimit: 20, maxLimit: 100 });
        return { ok: true as const, params };
    } catch (error) {
        if (isAppError(error)) {
            return {
                ok: false as const,
                statusCode: error.statusCode, // 400
                code: error.code,             // "BAD_REQUEST"
                message: error.message,       // p. ej. 'Invalid page: "abc". Expected a positive integer.'
            };
        }
        throw error;
    }
}
```

### 3. Sincronización incremental por cursor con `Temporal.Instant` y `updatedSince`

```ts
import {
    paginateWithCursor,
    decodeCursor,
    type CursorPaginationResult,
} from "@co-company/utils/pagination";

interface AuditEvent {
    readonly id: string;
    readonly actor: string;
    readonly updatedAt: Temporal.Instant;
}

const events: readonly AuditEvent[] = [
    { id: "evt-a", actor: "alice", updatedAt: Temporal.Instant.from("2026-12-30T10:00:00.000000100Z") },
    { id: "evt-b", actor: "bob",   updatedAt: Temporal.Instant.from("2026-12-30T10:00:00.000000100Z") },
    { id: "evt-c", actor: "carol", updatedAt: Temporal.Instant.from("2026-12-31T08:00:00Z") },
    { id: "evt-d", actor: "dave",  updatedAt: Temporal.Instant.from("2026-12-31T12:00:00Z") },
];

const since = Temporal.Now.instant().subtract({ hours: 48 });

// Página 1 (orden ascendente para consumidores de sincronización)
const page1: CursorPaginationResult<AuditEvent> = paginateWithCursor(events, {
    order: "asc",
    limit: 2,
    updatedSince: since,
    getTimestamp: (e) => e.updatedAt,
    getId: (e) => e.id,
});

// Inspeccionar el cursor opaco de forma segura si es necesario
const payload = decodeCursor(page1.pagination.nextCursor);
// payload -> { ts: "2026-12-30T10:00:00.0000001Z", id: "evt-b" }

// La página 2 continúa estrictamente después de evt-b aunque comparta nanosegundo con evt-a
const page2 = paginateWithCursor(events, {
    cursor: page1.pagination.nextCursor ?? undefined,
    order: "asc",
    limit: 2,
    updatedSince: since,
    getTimestamp: (e) => e.updatedAt,
    getId: (e) => e.id,
});
// page2.items -> [evt-c, evt-d], page2.pagination.hasPrev === true, page2.pagination.hasNext === false
```

### 4. Integración con SQL/ORM usando `parsePaginationQuery`, `buildPaginationMeta` y `encodeCursor`

```ts
import {
    parsePaginationQuery,
    buildPaginationMeta,
    encodeCursor,
    decodeCursor,
    type PaginationMeta,
} from "@co-company/utils/pagination";

interface UserRow {
    readonly id: string;
    readonly email: string;
    readonly created_at: string;
}

interface UserRepository {
    findPage(limit: number, offset: number): Promise<{ rows: readonly UserRow[]; total: number }>;
    findAfter(
        cursor: { ts: string; id: string } | null,
        limit: number,
    ): Promise<readonly UserRow[]>;
}

// Endpoint basado en offset
export async function listUsersOffset(repo: UserRepository, query: Record<string, unknown>) {
    const { page, limit, offset } = parsePaginationQuery(query, { defaultLimit: 25, maxLimit: 100 });
    const { rows, total } = await repo.findPage(limit, offset);
    const pagination: PaginationMeta = buildPaginationMeta(total, page, limit);
    return { items: rows, pagination };
}

// Endpoint keyset / cursor usando encodeCursor y decodeCursor directamente con SQL
export async function listUsersKeyset(
    repo: UserRepository,
    cursorParam: string | undefined,
    limit = 25,
) {
    const decoded = decodeCursor(cursorParam);
    const rows = await repo.findAfter(decoded, limit + 1);
    const hasNext = rows.length > limit;
    const items = hasNext ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];

    return {
        items,
        nextCursor: hasNext && last ? encodeCursor(last.created_at, last.id) : null,
    };
}
```
