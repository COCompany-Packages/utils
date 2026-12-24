# `@co-company/utils/stores`

Implementaciones en memoria sin dependencias externas para los contratos de `@co-company/utils/types`: caché JSON con TTL (`InMemoryCacheClient`), limitador de tasa de ventana fija (`InMemoryRateLimitStore`) y almacén de idempotencia con expiración (`InMemoryIdempotencyStore`). Todas utilizan exclusivamente `Temporal.Now.instant()` para el control temporal. Ideales para desarrollo local, pruebas unitarias y servicios de una sola instancia.

## Importación

```ts
import {
    InMemoryCacheClient,
    InMemoryRateLimitStore,
    InMemoryIdempotencyStore,
} from "@co-company/utils/stores";
```

---

## Clases exportadas

### `InMemoryCacheClient`

Implementa `CacheClient` almacenando valores serializados como JSON en un `Map` interno (aislando mutaciones por referencia) con soporte opcional de expiración por TTL en segundos.

#### Constructor: `new InMemoryCacheClient()`

No recibe parámetros de configuración.

#### Métodos

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `initialize()` | `() => Promise<void>` | — | Operación *no-op* para cumplir el contrato `CacheClient`. |
| `setData(key, data, ttlSeconds?)` | `<T>(key: string, data: T, ttlSeconds?: number) => Promise<T>` | `ttlSeconds = undefined` | Serializa `data` como JSON y lo guarda bajo `key`. Si se pasa `ttlSeconds`, calcula `expiresAtMs` sumando `ttlSeconds * 1000` al instante actual de `Temporal.Now.instant()`. |
| `getData(key)` | `<T>(key: string) => Promise<T \| null>` | — | Recupera y deserializa el valor asociado a `key`. Si no existe o ya expiró, elimina la entrada y devuelve `null`. |
| `updateData(key, data, ttlSeconds?)` | `<T>(key: string, data: T, ttlSeconds?: number) => Promise<T>` | `ttlSeconds = undefined` | Actualiza una clave existente (recalculando TTL si se especifica). Lanza `Error` si la clave no existe o ya expiró. |
| `deleteKey(key)` | `(key: string) => Promise<boolean>` | — | Elimina `key` de la caché y devuelve `true` si existía. |
| `existKey(key)` | `(key: string) => Promise<boolean>` | — | Verifica si `key` existe y no ha expirado (purgándola si ya venció). |
| `close()` | `() => Promise<void>` | — | Limpia todas las entradas almacenadas en memoria. |

#### Ejemplo práctico

```ts
import { InMemoryCacheClient } from "@co-company/utils/stores";

const cache = new InMemoryCacheClient();
await cache.initialize();

// Guarda un perfil de usuario con TTL de 300 segundos (5 minutos)
await cache.setData(
    "user:42", // Clave única en caché
    { id: "42", role: "admin", cachedAt: Temporal.Now.instant().toString() }, // Valor serializable a JSON
    300, // Tiempo de vida en segundos
);

const profile = await cache.getData<{ id: string; role: string }>("user:42");
await cache.updateData("user:42", { id: "42", role: "owner" }, 600); // Actualiza datos y renueva TTL a 10 min
await cache.close();
```

---

### `InMemoryRateLimitStore`

Implementa `IRateLimitStore` aplicando un algoritmo de ventana fija en memoria (*fixed-window*) basado en `Temporal.Now.instant().epochMilliseconds`.

#### Constructor: `new InMemoryRateLimitStore()`

No recibe parámetros de configuración.

#### Métodos

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `consume(key, limit, windowSeconds)` | `(key: string, limit: number, windowSeconds: number) => Promise<RateLimitResult>` | *(obligatorio)* | Incrementa el contador de `key` dentro de la ventana activa (o abre una ventana nueva si expiró) y devuelve `{ allowed, count, limit, remaining, resetAtMs }`. |
| `clear()` | `() => void` | — | Vacía todos los cubos de conteo (útil entre pruebas unitarias). |

#### Parámetros de `consume(key, limit, windowSeconds)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `key` | `string` | *(obligatorio)* | Identificador del sujeto limitado (por ejemplo, IP del cliente o `tenantId:route`). |
| `limit` | `number` | *(obligatorio)* | Número máximo de peticiones permitidas dentro de la ventana. |
| `windowSeconds` | `number` | *(obligatorio)* | Duración de la ventana fija en segundos. |

#### Ejemplo práctico

```ts
import { InMemoryRateLimitStore } from "@co-company/utils/stores";

const rateLimiter = new InMemoryRateLimitStore();

const result = await rateLimiter.consume(
    "ip:203.0.113.10:login", // Clave compuesta de cliente + endpoint
    5, // Máximo 5 intentos permitidos
    60, // Ventana fija de 60 segundos
);

if (!result.allowed) {
    const resetIso = Temporal.Instant.fromEpochMilliseconds(result.resetAtMs).toString();
    console.log(`Límite excedido (${result.count}/${result.limit}). Se reinicia en ${resetIso}`);
}
```

---

### `InMemoryIdempotencyStore`

Implementa `IIdempotencyStore` en memoria para evitar el procesamiento duplicado de solicitudes mutables (como pagos o creación de órdenes), expirando automáticamente los registros cuyo `expiresAtMs` fue superado según `Temporal.Now.instant()`.

#### Constructor: `new InMemoryIdempotencyStore()`

No recibe parámetros de configuración.

#### Métodos

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `get(key)` | `<T = unknown>(key: string) => Promise<IdempotencyRecord<T> \| null>` | — | Obtiene el registro de idempotencia para `key`, o `null` si no existe o ya venció (eliminándolo si expiró). |
| `createIfNotExists(record)` | `(record: IdempotencyRecord) => Promise<boolean>` | — | Inserta `record` solo si no existe un registro vigente con la misma `record.key`. Devuelve `true` si se insertó y `false` si ya existía. |
| `update(record)` | `<T = unknown>(record: IdempotencyRecord<T>) => Promise<void>` | — | Sobrescribe el registro bajo `record.key` (por ejemplo, para pasar de `"processing"` a `"completed"` con `statusCode` y `responseBody`). |
| `delete(key)` | `(key: string) => Promise<void>` | — | Elimina el registro asociado a `key`. |
| `clear()` | `() => void` | — | Borra todos los registros en memoria. |

#### Ejemplo práctico

```ts
import { InMemoryIdempotencyStore } from "@co-company/utils/stores";

const store = new InMemoryIdempotencyStore();
const nowMs = Temporal.Now.instant().epochMilliseconds;
const expiresAtMs = Temporal.Now.instant().add({ hours: 24 }).epochMilliseconds;

const acquired = await store.createIfNotExists({
    key: "idem-order-9001", // Clave recibida en el encabezado Idempotency-Key
    requestHash: "sha256-abc123", // Hash determinista del payload de la solicitud
    status: "processing", // Estado inicial mientras se ejecuta la operación
    createdAtMs: nowMs, // Instante de creación en ms
    expiresAtMs, // Instante de expiración en ms (24 horas después)
});

if (acquired) {
    await store.update({
        key: "idem-order-9001",
        requestHash: "sha256-abc123",
        status: "completed", // Marca la operación como finalizada
        statusCode: 201, // Código HTTP a reenviar en reintentos del cliente
        responseBody: { orderId: "ord_778" }, // Respuesta cacheada
        createdAtMs: nowMs,
        expiresAtMs,
    });
}
```
