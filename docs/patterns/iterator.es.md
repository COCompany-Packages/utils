> **Idioma:** [English](./iterator.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

# Iterator (`@co-company/utils/patterns`)

Combinadores perezosos para `AsyncIterable` / `AsyncGenerator` (`chunkAsync`, `mapAsync`, `filterAsync`, `takeAsync`, `collectAsync`), paginación en *streaming* basada en cursores (`paginateAsync` con `AbortSignal`) y un `AsyncIteratorRegistry` entre archivos para compartir fuentes de datos con nombre entre módulos.

```ts
import {
    chunkAsync,
    mapAsync,
    filterAsync,
    takeAsync,
    collectAsync,
    paginateAsync,
    createAsyncIteratorRegistry,
    type AsyncPageResult,
    type PaginateAsyncOptions,
    type AsyncIteratorFactory,
    type CreateAsyncIteratorRegistryOptions,
    type AsyncIteratorRegistry,
} from "@co-company/utils/patterns";
```

---

## 1. Propósito y cuándo usarlo

El patrón **Iterator** ofrece un recorrido secuencial uniforme sobre colecciones y flujos de datos sin exponer su almacenamiento interno ni su protocolo de paginación. En TypeScript y Node.js, combinar `AsyncIterable` con generadores perezosos permite procesar volúmenes arbitrariamente grandes con memoria acotada y contrapresión (*backpressure*) natural.

### Características clave

- **Evaluación perezosa:** `mapAsync`, `filterAsync`, `chunkAsync`, `takeAsync` y `paginateAsync` solo solicitan elementos de la fuente conforme el consumidor itera (`for await (...)`).
- **Interoperabilidad síncrona y asíncrona:** Todos los combinadores aceptan tanto `AsyncIterable<T>` como `Iterable<T>` síncronos (arreglos, conjuntos o generadores).
- **Normalización segura de límites:** `chunkAsync` normaliza `size` a un entero finito positivo (`>= 1`, usando `1` si es inválido); `takeAsync` normaliza `limit` a un entero finito no negativo (`>= 0`, retornando de inmediato sin leer la fuente cuando es `0`); `paginateAsync` normaliza `maxPages` a un entero finito positivo cuando se especifica.
- **Cancelación cooperativa:** `paginateAsync` comprueba `AbortSignal` antes de cada página y antes de emitir cada elemento, lanzando `signal.reason ?? new Error("Async pagination aborted")`.
- **Cierre limpio del productor:** Terminar anticipadamente con `takeAsync` sale del bucle `for await`, ejecutando automáticamente los bloques `finally` del `AsyncGenerator` origen.

### Cuándo usarlo

- **APIs paginadas por cursor/token (REST, GraphQL, SQL):** Convierte funciones de carga de páginas en un flujo elemento a elemento mediante `paginateAsync`.
- **Procesos ETL, exportaciones CSV/NDJSON y cargas por lotes:** Encadena `filterAsync -> mapAsync -> chunkAsync` sin cargar millones de registros en memoria.
- **Registros de *streaming* entre módulos:** Registra fuentes nombradas (como `"orders"` o `"audit-logs"`) en `createAsyncIteratorRegistry` para que *workers* y controladores las consuman de forma uniforme.

### Cuándo no usarlo

- Si todos los datos ya están en un arreglo pequeño en memoria y no requieren trabajo asíncrono, `Array.prototype.map` / `.filter` resulta más simple y rápido.
- Si necesitas difusión *push* simultánea a múltiples suscriptores, prefiere `createObservable` o `createEventEmitter`.

---

## 2. Referencia completa de la API

### Interfaces y tipos

#### `AsyncPageResult<TItem, TCursor>`

Estructura que debe devolver la función `fetchPage` pasada a `paginateAsync`.

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `items` | `readonly TItem[]` | *(obligatorio)* | Elementos obtenidos en la página actual; se emiten uno a uno en orden. |
| `nextCursor` | `TCursor \| null \| undefined` | `undefined` | Cursor/token para la siguiente página. La paginación finaliza cuando `nextCursor` es `undefined` o `null`. |

#### `PaginateAsyncOptions<TCursor>`

Opciones aceptadas por `paginateAsync`.

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `initialCursor` | `TCursor \| undefined` | `undefined` | Cursor pasado en la primera llamada a `fetchPage(cursor)`. |
| `maxPages` | `number \| undefined` | `Number.MAX_SAFE_INTEGER` | Límite máximo de páginas a consultar. Si se indica, se normaliza a un entero finito `>= 1` (si no es finito, usa `Number.MAX_SAFE_INTEGER`). |
| `signal` | `AbortSignal \| undefined` | `undefined` | Señal opcional de cancelación evaluada antes de cada consulta de página y antes de emitir cada elemento. Lanza `signal.reason ?? new Error("Async pagination aborted")` al abortar. |

#### `AsyncIteratorFactory<TArgs extends readonly unknown[], TItem>`

```ts
export type AsyncIteratorFactory<TArgs extends readonly unknown[], TItem> = (
    ...args: TArgs
) => AsyncIterable<TItem>;
```

#### `CreateAsyncIteratorRegistryOptions`

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `allowOverwrite` | `boolean \| undefined` | `true` | Si es `false`, registrar una clave ya existente lanza `Error('Async iterator "<key>" is already registered')`. |

#### `AsyncIteratorRegistry<TKey extends string, TArgs extends readonly unknown[], TItem>`

Registro entre archivos de fábricas de `AsyncIterable`.

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `register` | `key: TKey`, `factory: AsyncIteratorFactory<TArgs, TItem>` | `AsyncIteratorRegistry<TKey, TArgs, TItem>` | Registra una fábrica bajo `key`. Retorna el registro para encadenamiento. Lanza error si `allowOverwrite === false` y `key` ya existe. |
| `unregister` | `key: TKey` | `boolean` | Elimina `key` del registro. Retorna `true` si se borró, `false` si no existía. |
| `has` | `key: string` | `key is TKey` | *Type guard* que verifica si `key` está registrada. |
| `keys` | *(ninguno)* | `readonly TKey[]` | Retorna un arreglo con las claves registradas en orden de inserción. |
| `iterate` | `key: TKey`, `...args: TArgs` | `AsyncIterable<TItem>` | Resuelve la fábrica de `key` e invoca `factory(...args)`. Lanza `Error('No async iterator registered for key "<key>"')` si no existe. |
| `clear` | *(ninguno)* | `void` | Elimina todas las fábricas registradas. |

---

### Funciones

| Función | Firma | Valores por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `chunkAsync` | `chunkAsync<T>(source: AsyncIterable<T> \| Iterable<T>, size: number)` | *(obligatorios)*; `size` se normaliza a entero finito `>= 1` (respaldo `1`) | `AsyncGenerator<T[], void, undefined>` | Agrupa perezosamente los elementos en lotes de longitud `size`; emite un lote parcial final si quedan elementos. |
| `mapAsync` | `mapAsync<T, U>(source: AsyncIterable<T> \| Iterable<T>, project: (item: T, index: number) => Promise<U> \| U)` | *(obligatorios)* | `AsyncGenerator<U, void, undefined>` | Transforma cada elemento de forma perezosa y secuencial pasando su índice `index` (base 0) y esperando `project`. |
| `filterAsync` | `filterAsync<T>(source: AsyncIterable<T> \| Iterable<T>, predicate: (item: T, index: number) => Promise<boolean> \| boolean)` | *(obligatorios)* | `AsyncGenerator<T, void, undefined>` | Emite perezosamente los elementos donde `await predicate(item, index)` sea verdadero. `index` avanza por cada elemento recibido. |
| `takeAsync` | `takeAsync<T>(source: AsyncIterable<T> \| Iterable<T>, limit: number)` | *(obligatorios)*; `limit` se normaliza a entero finito `>= 0` (respaldo `0`) | `AsyncGenerator<T, void, undefined>` | Emite como máximo `limit` elementos y cierra limpiamente el iterador origen. Si `limit <= 0` o no es finito, termina sin leer `source`. |
| `collectAsync` | `collectAsync<T>(source: AsyncIterable<T> \| Iterable<T>)` | *(obligatorio)* | `Promise<T[]>` | Materializa todos los elementos emitidos por `source` dentro de un arreglo. |
| `paginateAsync` | `paginateAsync<TItem, TCursor = string>(fetchPage: (cursor: TCursor \| undefined) => Promise<AsyncPageResult<TItem, TCursor>>, options?: PaginateAsyncOptions<TCursor>)` | `TCursor = string`, `options = {}` (`initialCursor = undefined`, `maxPages = Number.MAX_SAFE_INTEGER`, `signal = undefined`) | `AsyncGenerator<TItem, void, undefined>` | Convierte cualquier función paginada por cursor en un `AsyncGenerator` perezoso elemento por elemento. Se detiene cuando `nextCursor` es `null`/`undefined` o se alcanza `maxPages`. |
| `createAsyncIteratorRegistry` | `createAsyncIteratorRegistry<TKey extends string, TArgs extends readonly unknown[], TItem>(initial?: Partial<Record<TKey, AsyncIteratorFactory<TArgs, TItem>>>, options?: CreateAsyncIteratorRegistryOptions)` | `initial = {}`, `options = {}` (`allowOverwrite = true`) | `AsyncIteratorRegistry<TKey, TArgs, TItem>` | Crea un registro entre archivos de fábricas de `AsyncIterable`. Las entradas `undefined` en `initial` se ignoran. |

---

## 3. Ejemplo de uso independiente

Filtra SKUs activos de inventario, los enriquece de forma asíncrona, los agrupa en lotes de 2 para escrituras masivas y materializa los lotes.

```ts
import {
    chunkAsync,
    collectAsync,
    filterAsync,
    mapAsync,
    takeAsync,
} from "@co-company/utils/patterns";

interface InventoryRow {
    readonly sku: string;
    readonly quantity: number;
    readonly archived: boolean;
}

async function* streamWarehouseRows(): AsyncGenerator<InventoryRow> {
    const rows: InventoryRow[] = [
        { sku: "SKU-001", quantity: 14, archived: false },
        { sku: "SKU-002", quantity: 0, archived: true },
        { sku: "SKU-003", quantity: 8, archived: false },
        { sku: "SKU-004", quantity: 22, archived: false },
        { sku: "SKU-005", quantity: 5, archived: false },
    ];
    for (const row of rows) {
        yield row;
    }
}

// Composición perezosa: solo se leen los elementos realmente consumidos
const activeRows = filterAsync(streamWarehouseRows(), (row) => !row.archived && row.quantity > 0);
const topThree = takeAsync(activeRows, 3);
const enriched = mapAsync(topThree, async (row, index) => ({
    position: index,
    sku: row.sku,
    quantity: row.quantity,
    syncedAt: Temporal.Now.instant().toString(),
}));
const batches = chunkAsync(enriched, 2);

const materializedBatches = await collectAsync(batches);
// materializedBatches => [ [SKU-001, SKU-003], [SKU-004] ]
```

---

## 4. Ejemplo multiarchivo de registro y acceso

Expón un `AsyncIteratorRegistry` compartido desde `registry.ts` para que cada módulo de dominio registre sus flujos paginados mientras los procesos de exportación consumen cualquier flujo de forma uniforme.

### `registry.ts`

```ts
import {
    createAsyncIteratorRegistry,
    createRegistry,
    createToken,
    type AsyncIteratorRegistry,
} from "@co-company/utils/patterns";

export type ExportFeedKey = "audit-events" | "customer-invoices";

export interface ExportFeedQuery {
    readonly tenantId: string;
    readonly since: Temporal.Instant;
    readonly signal?: AbortSignal;
}

export interface ExportRecord {
    readonly id: string;
    readonly kind: ExportFeedKey;
    readonly createdAt: string;
    readonly payload: Record<string, unknown>;
}

// Registro dedicado de iteradores asíncronos entre archivos
export const exportFeedRegistry = createAsyncIteratorRegistry<
    ExportFeedKey,
    [query: ExportFeedQuery],
    ExportRecord
>({}, { allowOverwrite: false });

// Token opcional para integración con un PatternRegistry central
export const EXPORT_FEEDS_TOKEN = createToken<
    AsyncIteratorRegistry<ExportFeedKey, [query: ExportFeedQuery], ExportRecord>
>("exports.feeds");

export const appPatternRegistry = createRegistry().register(
    EXPORT_FEEDS_TOKEN,
    exportFeedRegistry,
);
```

### `feature-a.ts` (Registro)

```ts
import { paginateAsync } from "@co-company/utils/patterns";
import { exportFeedRegistry, type ExportRecord } from "./registry.js";

exportFeedRegistry.register("audit-events", (query) =>
    paginateAsync<ExportRecord, string>(
        async (cursor) => {
            // Consulta paginada por cursor simulada
            if (cursor === undefined) {
                return {
                    items: [
                        {
                            id: "evt_001",
                            kind: "audit-events",
                            createdAt: query.since.toString(),
                            payload: { tenantId: query.tenantId, action: "user.login" },
                        },
                    ],
                    nextCursor: "page-2",
                };
            }
            return {
                items: [
                    {
                        id: "evt_002",
                        kind: "audit-events",
                        createdAt: Temporal.Now.instant().toString(),
                        payload: { tenantId: query.tenantId, action: "role.updated" },
                    },
                ],
                nextCursor: null,
            };
        },
        { signal: query.signal, maxPages: 50 },
    ),
);
```

### `feature-b.ts` (Consumo)

```ts
import { chunkAsync, mapAsync } from "@co-company/utils/patterns";
import { appPatternRegistry, EXPORT_FEEDS_TOKEN, type ExportFeedQuery } from "./registry.js";

export async function exportFeedAsNdjsonBatches(
    feedKey: string,
    query: ExportFeedQuery,
    batchSize = 100,
): Promise<string[]> {
    const registry = appPatternRegistry.resolve(EXPORT_FEEDS_TOKEN);
    if (!registry.has(feedKey)) {
        throw new Error(
            `Flujo de exportación desconocido "${feedKey}". Registrados: ${registry.keys().join(", ")}`,
        );
    }

    const lines = mapAsync(registry.iterate(feedKey, query), (record) => JSON.stringify(record));
    const chunks: string[] = [];

    for await (const batch of chunkAsync(lines, batchSize)) {
        chunks.push(batch.join("\n"));
    }

    return chunks;
}
```

---

## 5. Uso avanzado: `paginateAsync` con `AbortSignal`, `initialCursor` y `maxPages`

Combina `paginateAsync` con `AbortController`, tope de seguridad `maxPages`, reanudación mediante `initialCursor` y operadores perezosos para no pedir más páginas de las estrictamente necesarias.

```ts
import {
    chunkAsync,
    filterAsync,
    paginateAsync,
    takeAsync,
} from "@co-company/utils/patterns";

interface ApiOrder {
    readonly id: string;
    readonly totalCents: number;
    readonly placedAt: string;
}

const controller = new AbortController();

// Reanuda la paginación desde un cursor guardado con límite de páginas y cancelación cooperativa
const orderStream = paginateAsync<ApiOrder, string>(
    async (cursor) => {
        const params = new URLSearchParams({ limit: "50" });
        if (cursor) {
            params.set("cursor", cursor);
        }

        const response = await fetch(`https://api.co-company.com/orders?${params.toString()}`, {
            signal: controller.signal,
        });
        if (!response.ok) {
            throw new Error(`La API de pedidos respondió HTTP ${response.status}`);
        }

        const body = (await response.json()) as {
            items: ApiOrder[];
            nextCursor: string | null;
        };
        return { items: body.items, nextCursor: body.nextCursor };
    },
    {
        initialCursor: "cursor_2026_01_0001", // Reanudar desde punto de control
        maxPages: 10, // Tope de seguridad contra bucles infinitos de cursor
        signal: controller.signal, // Comprobado antes de cada página y cada elemento emitido
    },
);

// Solo consulta las páginas necesarias para obtener 25 pedidos de alto valor, procesados de 5 en 5
const highValueOrders = filterAsync(orderStream, (order) => order.totalCents >= 50_000);
const cappedOrders = takeAsync(highValueOrders, 25);

for await (const batch of chunkAsync(cappedOrders, 5)) {
    console.log(
        `[${Temporal.Now.instant().toString()}] Sincronizando lote de ${batch.length} pedidos`,
    );
}
```
