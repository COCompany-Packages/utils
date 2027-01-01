> **Idioma:** [English](./stores.md) | **Español** · [README del paquete](../../README.es.md)

# Almacenes en memoria (`@co-company/utils/stores`)

```ts
import {
    InMemoryCacheClient,
    InMemoryRateLimitStore,
    InMemoryIdempotencyStore,
    type InMemoryStoreOptions,
} from "@co-company/utils/stores";
```

## Descripción general

El subpaquete `@co-company/utils/stores` ofrece implementaciones en memoria ligeras, acotadas y sin dependencias de tres contratos de infraestructura definidos en `@co-company/utils/types`:

- `InMemoryCacheClient` implementa `CacheClient` (caché con TTL serializada en JSON).
- `InMemoryRateLimitStore` implementa `IRateLimitStore` (limitador de tasa de ventana fija).
- `InMemoryIdempotencyStore` implementa `IIdempotencyStore` (registro de idempotencia con expiración TTL).

Los tres almacenes calculan la expiración mediante `Temporal.Now.instant().epochMilliseconds` (sin usar el `Date` heredado) y aplican un límite configurable `maxEntries` (por defecto `10_000`) purgando primero las entradas expiradas y luego desalojando las claves más antiguas según el orden de inserción FIFO del `Map`.

### Cuándo usarlo

- **Pruebas unitarias e integración**: Reemplazar Redis o bases de datos por dobles rápidos y deterministas sin servicios externos.
- **Desarrollo local y aplicaciones de un solo proceso**: Ejecutar caché, limitación de tasa e idempotencia sin configuración adicional.
- **Respaldo acotado en memoria**: Evitar crecimiento ilimitado en un worker de Node.js o instancia serverless mediante `maxEntries`.

> **Nota de proceso único y entorno:** Estos almacenes viven en la memoria del proceso y no se comparten entre múltiples réplicas o workers. Dado que utilizan `Temporal.Now.instant().epochMilliseconds`, el entorno debe proveer el global TC39 `Temporal` (Node.js `>=26.0.0` o un polyfill compatible).

---

## Resumen de símbolos exportados

| Tipo | Cantidad | Símbolos |
| --- | --- | --- |
| Interfaces | 1 | `InMemoryStoreOptions` |
| Clases | 3 | `InMemoryCacheClient`, `InMemoryRateLimitStore`, `InMemoryIdempotencyStore` |

---

## Referencia de API — Interfaces

### `InMemoryStoreOptions`

| Propiedad | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `maxEntries` | `readonly number \| undefined` | `10_000` | Número máximo de entradas activas antes de purgar las expiradas y desalojar las más antiguas. Se normaliza a entero finito `>= 1` con `toFinitePositiveInt`. |

---

## Referencia de API — Clases

### `InMemoryCacheClient`

Caché en memoria serializada en JSON con TTL que implementa `CacheClient` (de `@co-company/utils/types`).

**Constructor:**

```ts
new InMemoryCacheClient(options?: InMemoryStoreOptions)
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `options` | `InMemoryStoreOptions` | `{}` | Configuración opcional de capacidad (`maxEntries`, por defecto `10_000`). |

**Métodos:**

| Método | Firma | Descripción y comportamiento | Errores lanzados |
| --- | --- | --- | --- |
| `initialize` | `initialize(): Promise<void>` | Operación sin efecto (no-op) por compatibilidad con el contrato. | Ninguno. |
| `setData` | `setData<T>(key: string, data: T, ttlSeconds?: number): Promise<T>` | Serializa `data` como JSON, lo almacena con TTL opcional (`nowMs + ttlSeconds * 1000`, o sin expiración si `ttlSeconds` es `undefined`), aplica `maxEntries` y retorna `data`. | `TypeError("Cache value cannot be undefined.")`, `RangeError("Invalid ttlSeconds: expected a finite non-negative number.")`, `TypeError("Cache value must be JSON-serializable.")` (y `TypeError` nativo de `JSON.stringify` ante referencias circulares/`BigInt`). |
| `getData` | `getData<T>(key: string): Promise<T \| null>` | Elimina perezosamente entradas expiradas (`nowMs >= expiresAtMs`). Retorna copia deserializada o `null` si no existe o expiró. | Ninguno. |
| `updateData` | `updateData<T>(key: string, data: T, ttlSeconds?: number): Promise<T>` | Verifica que `key` exista y esté activa; sobrescribe el valor y TTL opcional sin alterar la posición de inserción en el `Map`. | `Error(\`Cannot update: key "${key}" does not exist\`)`, más todos los errores de `setData`. |
| `deleteKey` | `deleteKey(key: string): Promise<boolean>` | Elimina `key` del mapa interno. Retorna `true` si existía, `false` en caso contrario. | Ninguno. |
| `existKey` | `existKey(key: string): Promise<boolean>` | Comprueba si `key` existe y no ha expirado (la elimina si expiró). | Ninguno. |
| `close` | `close(): Promise<void>` | Limpia todas las entradas almacenadas. | Ninguno. |

**Notas de expiración y desalojo:**
- `ttlSeconds = 0` está permitido por `assertValidTtlSeconds` (`>= 0`) y establece `expiresAtMs = nowMs`, por lo que las lecturas posteriores la consideran expirada de inmediato.
- Los valores se clonan mediante `JSON.stringify` / `JSON.parse`, evitando mutaciones accidentales entre consumidores.
- El desalojo solo se dispara al insertar una clave **nueva** con `map.size >= maxEntries`: primero elimina entradas expiradas y, si sigue lleno, desaloja las claves más antiguas en orden FIFO.

---

### `InMemoryRateLimitStore`

Almacén de limitación de tasa de ventana fija que implementa `IRateLimitStore` (de `@co-company/utils/types`).

**Constructor:**

```ts
new InMemoryRateLimitStore(options?: InMemoryStoreOptions)
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `options` | `InMemoryStoreOptions` | `{}` | Configuración opcional de capacidad (`maxEntries`, por defecto `10_000`). |

**Métodos:**

| Método | Firma | Descripción y comportamiento | Errores lanzados |
| --- | --- | --- | --- |
| `consume` | `consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>` | Incrementa el contador de ventana fija para `key` (creándolo o reiniciándolo si falta o `now >= resetAtMs`). Retorna `{ allowed, count, limit, remaining, resetAtMs }`. | `RangeError("Invalid limit: expected a finite non-negative number.")` si `!Number.isFinite(limit) \|\| limit < 0`; `RangeError("Invalid windowSeconds: expected a finite positive number.")` si `!Number.isFinite(windowSeconds) \|\| windowSeconds <= 0`. |
| `clear` | `clear(): void` | Limpia todos los contadores de ventana de forma síncrona. | Ninguno. |

**Campos de `RateLimitResult` (de `@co-company/utils/types`):**

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `allowed` | `readonly boolean` | `bucket.count <= limit`. |
| `count` | `readonly number` | Total de peticiones dentro de la ventana actual (incluyendo esta). |
| `limit` | `readonly number` | Límite máximo permitido por ventana. |
| `remaining` | `readonly number` | `Math.max(0, limit - bucket.count)`. |
| `resetAtMs` | `readonly number` | Milisegundos epoch en que se reinicia la ventana (`now + windowSeconds * 1000`). |

---

### `InMemoryIdempotencyStore`

Almacén de idempotencia en memoria con TTL que implementa `IIdempotencyStore` (de `@co-company/utils/types`).

**Constructor:**

```ts
new InMemoryIdempotencyStore(options?: InMemoryStoreOptions)
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `options` | `InMemoryStoreOptions` | `{}` | Configuración opcional de capacidad (`maxEntries`, por defecto `10_000`). |

**Métodos:**

| Método | Firma | Descripción y comportamiento | Errores lanzados |
| --- | --- | --- | --- |
| `get` | `get<T = unknown>(key: string): Promise<IdempotencyRecord<T> \| null>` | Retorna el registro activo para `key`, o `null` si no existe o expiró (eliminándolo perezosamente). | Ninguno. |
| `createIfNotExists` | `createIfNotExists(record: IdempotencyRecord, ttlSeconds?: number): Promise<boolean>` | Ejecuta verificación e inserción síncronas (atómico dentro del mismo turno del event loop). Retorna `false` si ya existe un registro activo; de lo contrario lo guarda y retorna `true`. Si se indica `ttlSeconds`, sobrescribe `expiresAtMs` en una copia superficial. | `RangeError("Invalid ttlSeconds: expected a finite non-negative number.")`; `RangeError("Invalid expiresAtMs: expected a finite timestamp.")`. |
| `update` | `update<T = unknown>(record: IdempotencyRecord<T>, ttlSeconds?: number): Promise<void>` | Inserta o actualiza `record` bajo `record.key` (aplicando `ttlSeconds` si se provee) y respeta `maxEntries`. | `RangeError("Invalid ttlSeconds: expected a finite non-negative number.")`; `RangeError("Invalid expiresAtMs: expected a finite timestamp.")`. |
| `delete` | `delete(key: string): Promise<void>` | Elimina el registro asociado a `key`. | Ninguno. |
| `clear` | `clear(): void` | Limpia todos los registros de forma síncrona. | Ninguno. |

**Campos de `IdempotencyRecord<TResponse>` (de `@co-company/utils/types`):**

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `key` | `readonly string` | Clave única de idempotencia. |
| `requestHash` | `readonly string` | Hash del cuerpo de la solicitud entrante. |
| `status` | `readonly IdempotencyRecordStatus` | `"processing" \| "completed" \| "failed"`. |
| `statusCode` | `readonly number \| undefined` | Código de estado HTTP opcional de la respuesta almacenada. |
| `responseBody` | `readonly TResponse \| undefined` | Cuerpo de respuesta almacenado en caché. |
| `createdAtMs` | `readonly number` | Marca de creación en milisegundos epoch. |
| `expiresAtMs` | `readonly number` | Marca de expiración en milisegundos epoch (debe ser finita). |

---

## Ejemplos

### 1. Inicio rápido: caché con TTL mediante `InMemoryCacheClient`

```ts
import { InMemoryCacheClient } from "@co-company/utils/stores";

interface TenantProfile {
    readonly id: string;
    readonly plan: "starter" | "pro";
    readonly fetchedAt: string;
}

const cache = new InMemoryCacheClient({ maxEntries: 500 });
await cache.initialize();

const profile: TenantProfile = {
    id: "ten_01",
    plan: "pro",
    fetchedAt: Temporal.Now.instant().toString(),
};

// Guardar con TTL de 60 segundos
await cache.setData("tenant:ten_01", profile, 60);

const cached = await cache.getData<TenantProfile>("tenant:ten_01");
// Actualizar entrada existente (lanza error si no existe o ya expiró)
await cache.updateData("tenant:ten_01", { ...profile, plan: "starter" }, 120);

const exists = await cache.existKey("tenant:ten_01"); // true
await cache.deleteKey("tenant:ten_01");              // true
await cache.close();
```

### 2. Limitación de tasa de ventana fija con `InMemoryRateLimitStore`

```ts
import { InMemoryRateLimitStore } from "@co-company/utils/stores";

const rateLimiter = new InMemoryRateLimitStore({ maxEntries: 5_000 });

export async function checkApiQuota(clientIp: string) {
    const result = await rateLimiter.consume(`ip:${clientIp}`, 100, 60);
    const resetAt = Temporal.Instant.fromEpochMilliseconds(result.resetAtMs);

    if (!result.allowed) {
        return {
            status: 429,
            headers: {
                "X-RateLimit-Limit": String(result.limit),
                "X-RateLimit-Remaining": String(result.remaining),
                "X-RateLimit-Reset": resetAt.toString(),
            },
        };
    }

    return {
        status: 200,
        remaining: result.remaining,
        resetAt,
    };
}
```

### 3. Ejecución atómica e idempotente con `InMemoryIdempotencyStore`

```ts
import { InMemoryIdempotencyStore } from "@co-company/utils/stores";
import type { IdempotencyRecord } from "@co-company/utils/types";

interface ChargeResponse {
    readonly chargeId: string;
    readonly amountCents: number;
}

const idempotencyStore = new InMemoryIdempotencyStore({ maxEntries: 2_000 });

export async function processChargeOnce(
    idempotencyKey: string,
    requestHash: string,
    executeCharge: () => Promise<ChargeResponse>,
) {
    const nowMs = Temporal.Now.instant().epochMilliseconds;
    const ttlSeconds = 300;

    const initialRecord: IdempotencyRecord<ChargeResponse> = {
        key: idempotencyKey,
        requestHash,
        status: "processing",
        createdAtMs: nowMs,
        expiresAtMs: nowMs + ttlSeconds * 1000,
    };

    const acquired = await idempotencyStore.createIfNotExists(initialRecord, ttlSeconds);
    if (!acquired) {
        const existing = await idempotencyStore.get<ChargeResponse>(idempotencyKey);
        return { replayed: true as const, record: existing };
    }

    try {
        const body = await executeCharge();
        await idempotencyStore.update(
            {
                ...initialRecord,
                status: "completed",
                statusCode: 201,
                responseBody: body,
            },
            ttlSeconds,
        );
        return { replayed: false as const, body };
    } catch (error) {
        await idempotencyStore.update({ ...initialRecord, status: "failed" }, 60);
        throw error;
    }
}
```

### 4. Manejo de errores y validaciones

```ts
import {
    InMemoryCacheClient,
    InMemoryRateLimitStore,
    InMemoryIdempotencyStore,
} from "@co-company/utils/stores";

const cache = new InMemoryCacheClient();
const limiter = new InMemoryRateLimitStore();
const idem = new InMemoryIdempotencyStore();

// La caché rechaza undefined, valores no serializables, TTL negativos o actualizar claves inexistentes
await cache.setData("bad", undefined).catch((err: TypeError) => err.message);
// -> "Cache value cannot be undefined."

await cache.updateData("missing", { ok: true }).catch((err: Error) => err.message);
// -> 'Cannot update: key "missing" does not exist'

// El limitador valida limit (>= 0) y windowSeconds (> 0)
await limiter.consume("u:1", -1, 60).catch((err: RangeError) => err.message);
// -> "Invalid limit: expected a finite non-negative number."

// El almacén de idempotencia rechaza expiresAtMs no finitos o ttlSeconds negativos
const nowMs = Temporal.Now.instant().epochMilliseconds;
await idem
    .createIfNotExists({
        key: "k1",
        requestHash: "abc",
        status: "processing",
        createdAtMs: nowMs,
        expiresAtMs: Number.POSITIVE_INFINITY,
    })
    .catch((err: RangeError) => err.message);
// -> "Invalid expiresAtMs: expected a finite timestamp."
```
