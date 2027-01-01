> **Idioma:** [English](./types.md) | **Español** · [README del paquete](../../README.es.md)

# Tipos base y contratos de infraestructura

```ts
import type {
    UUID,
    ISODateString,
    TimeFormat,
    DataResponse,
    MessageResponse,
    ErrorResponse,
    ServiceHealthStatus,
    CacheClient,
    QueryResultRow,
    DbQueryResult,
    IQueryExecutor,
    IDatabaseClient,
    IUnitOfWork,
    SaveFileInput,
    StoredFileResult,
    IFileStorage,
    RateLimitResult,
    IRateLimitStore,
    IdempotencyRecordStatus,
    IdempotencyRecord,
    IIdempotencyStore,
    EmailAttachment,
    EmailMessage,
    IEmailService,
} from "@co-company/utils/types";
```

## Descripción general y cuándo usarlo

`@co-company/utils/types` define los tipos TypeScript compartidos (sin costo en tiempo de ejecución) y las interfaces de puertos de infraestructura utilizadas en servicios backend, workers y clientes frontend. Como este subpaquete contiene **solo declaraciones de tipos** (sin exportaciones JavaScript en tiempo de ejecución), importarlo con `import type` añade cero peso al bundle y funciona de forma segura en Node.js, navegadores, runtimes edge y compilaciones SSR.

Usa este subpaquete cuando necesites:

- Compartir envolturas canónicas de respuesta API (`DataResponse`, `MessageResponse`, `ErrorResponse`) y estados de salud (`ServiceHealthStatus`) entre handlers de servidor y clientes UI.
- Desacoplar la lógica de dominio de controladores de infraestructura concretos mediante puertos/interfaces para caché (`CacheClient`), bases de datos SQL (`IQueryExecutor`, `IDatabaseClient`, `IUnitOfWork`), almacenamiento de archivos (`IFileStorage`), límite de tasa (`IRateLimitStore`), idempotencia (`IIdempotencyStore`) y envío de correos (`IEmailService`).
- Estandarizar alias primitivos de dominio (`UUID`, `ISODateString`, `TimeFormat`).

---

## Referencia de API

### Alias de tipos primitivos

| Símbolo | Definición | Descripción |
| :--- | :--- | :--- |
| `UUID` | `string` | Alias semántico para un UUID en texto (no es un tipo nominal en tiempo de ejecución). Valida con `isUuid` de `@co-company/utils/string`. |
| `ISODateString` | `string` | Alias semántico para una fecha/timestamp en formato ISO 8601 (por ejemplo, desde `Temporal.Now.instant().toString()` o `Temporal.PlainDate.toString()`). |
| `TimeFormat` | `"12h" \| "24h"` | Literal unión que representa la preferencia de formato de reloj. |

### Interfaces de respuesta API y salud

#### `DataResponse<T>`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly data` | `T` | Sí | Carga útil de respuesta envuelta en el campo estándar `data`. |

#### `MessageResponse`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly message` | `string` | Sí | Mensaje legible de confirmación o estado. |

#### `ErrorResponse`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly error` | `string` | Sí | Código de error legible por máquina (habitualmente alineado con `AppError.code`). |
| `readonly message` | `string` | Sí | Mensaje de error legible por humanos. |
| `readonly details` | `unknown` | No | Carga estructurada opcional con detalles de validación o diagnóstico. |
| `readonly correlationId` | `string` | No | Identificador opcional de correlación/traza para localizar registros. |

#### `ServiceHealthStatus`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly status` | `"ok" \| "unreachable"` | Sí | Estado de disponibilidad de un servicio dependiente. |
| `readonly latencyMs` | `number` | Sí | Latencia medida de ida y vuelta del chequeo de salud en milisegundos. |

---

### Contrato de caché

#### `CacheClient`

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `initialize` | `initialize(): Promise<void>` | Establece conexiones o prepara el cliente de caché subyacente. |
| `setData` | `setData<T>(key: string, data: T, ttlSeconds?: number): Promise<T>` | Guarda `data` bajo `key` con un TTL opcional en segundos y devuelve el valor almacenado. |
| `getData` | `getData<T>(key: string): Promise<T \| null>` | Lee el valor en caché para `key`, o `null` si no existe. |
| `updateData` | `updateData<T>(key: string, data: T, ttlSeconds?: number): Promise<T>` | Reemplaza el valor en caché para `key` con un TTL opcional en segundos y devuelve el valor actualizado. |
| `deleteKey` | `deleteKey(key: string): Promise<boolean>` | Elimina `key` y devuelve `true` si se borró un registro. |
| `existKey` | `existKey(key: string): Promise<boolean>` | Verifica si `key` existe actualmente en la caché. |
| `close` | `close(): Promise<void>` | Cierra las conexiones ordenadamente y libera recursos. |

---

### Contratos de base de datos

#### `QueryResultRow`

| Símbolo | Definición | Descripción |
| :--- | :--- | :--- |
| `QueryResultRow` | `Record<string, unknown>` | Restricción base para un objeto que representa una fila SQL. |

#### `DbQueryResult<T extends QueryResultRow = QueryResultRow>`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly rows` | `readonly T[]` | Sí | Arreglo inmutable de filas devueltas. |
| `readonly rowCount` | `number` | Sí | Número de filas devueltas o afectadas por la consulta. |

#### `IQueryExecutor`

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `query` | `query<T extends QueryResultRow = QueryResultRow>(sql: string, params?: readonly unknown[]): Promise<DbQueryResult<T>>` | Ejecuta una consulta SQL parametrizada y resuelve con filas tipadas y `rowCount`. |

#### `IDatabaseClient`

Extiende `IQueryExecutor` con operaciones de ciclo de vida, transacciones y comprobación de salud.

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `query` | *(heredado de `IQueryExecutor`)* | Ejecuta una sentencia SQL parametrizada fuera de una transacción explícita. |
| `initialize` | `initialize(): Promise<void>` | Inicializa el pool de conexiones o el cliente de base de datos. |
| `transaction` | `transaction<T>(work: (tx: IQueryExecutor) => Promise<T>): Promise<T>` | Ejecuta `work` dentro de una transacción, confirmando al resolver o revirtiendo al rechazar. |
| `healthCheck` | `healthCheck(): Promise<boolean>` | Devuelve `true` si la base de datos responde y está saludable. |
| `close` | `close(): Promise<void>` | Drena y cierra ordenadamente las conexiones. |

#### `IUnitOfWork<TRepos>`

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `execute` | `execute<T>(work: (repos: TRepos) => Promise<T>): Promise<T>` | Ejecuta una unidad de trabajo sobre múltiples repositorios transaccionales (`repos`). |

---

### Contratos de almacenamiento

#### `SaveFileInput<TCategory extends string = string>`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly category` | `TCategory` | Sí | Categoría/bucket lógico de almacenamiento (`string` por defecto; acótable con una unión de literales). |
| `readonly originalName` | `string` | Sí | Nombre de archivo original suministrado por quien realiza la subida. |
| `readonly mimeType` | `string` | Sí | Tipo MIME del contenido (por ejemplo, `"image/webp"`). |
| `readonly buffer` | `Uint8Array` | Sí | Bytes crudos del archivo (compatible con Node.js y Web APIs). |

#### `StoredFileResult`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly storageKey` | `string` | Sí | Clave interna canónica que identifica el objeto almacenado. |
| `readonly sizeBytes` | `number` | Sí | Longitud en bytes del archivo guardado. |
| `readonly sha256` | `string` | Sí | Resumen SHA-256 del contenido. |
| `readonly publicUrl` | `string \| null` | Sí | URL pública si está disponible, o `null` para objetos privados. |

#### `IFileStorage<TCategory extends string = string>`

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `save` | `save(input: SaveFileInput<TCategory>): Promise<StoredFileResult>` | Persiste un archivo y devuelve los metadatos de almacenamiento. |
| `read` | `read(storageKey: string): Promise<Uint8Array \| null>` | Lee los bytes crudos de `storageKey`, o `null` si no existe. |
| `exists` | `exists(storageKey: string): Promise<boolean>` | Comprueba si existe un objeto en `storageKey`. |
| `delete` | `delete(storageKey: string): Promise<boolean>` | Elimina el objeto en `storageKey` y devuelve `true` si se eliminó. |
| `extractStorageKeyFromPublicUrl` | `extractStorageKeyFromPublicUrl(url: string): string \| null` | Extrae la `storageKey` desde una URL pública, o devuelve `null` si la URL no pertenece a este adaptador. |

---

### Contratos de límite de tasa (Rate Limit)

#### `RateLimitResult`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly allowed` | `boolean` | Sí | Indica si la solicitud está permitida dentro de la cuota. |
| `readonly count` | `number` | Sí | Conteo actual de solicitudes en la ventana activa. |
| `readonly limit` | `number` | Sí | Máximo de solicitudes permitidas para la ventana. |
| `readonly remaining` | `number` | Sí | Solicitudes restantes antes de bloquear. |
| `readonly resetAtMs` | `number` | Sí | Timestamp epoch en milisegundos en el que se reinicia la ventana (por ejemplo, `Temporal.Now.instant().epochMilliseconds`). |

#### `IRateLimitStore`

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `consume` | `consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>` | Incrementa atómicamente el contador de `key` dentro de una ventana de `windowSeconds` frente a `limit`. |

---

### Contratos de idempotencia

#### `IdempotencyRecordStatus`

| Símbolo | Definición | Descripción |
| :--- | :--- | :--- |
| `IdempotencyRecordStatus` | `"processing" \| "completed" \| "failed"` | Estado del ciclo de vida de un registro de idempotencia. |

#### `IdempotencyRecord<TResponse = unknown>`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly key` | `string` | Sí | Clave de idempotencia enviada por el cliente (habitualmente acotada por tenant/ruta). |
| `readonly requestHash` | `string` | Sí | Huella determinista de la solicitud (por ejemplo, hash de `stableSerialize`). |
| `readonly status` | `IdempotencyRecordStatus` | Sí | Estado actual de ejecución (`"processing"`, `"completed"` o `"failed"`). |
| `readonly statusCode` | `number` | No | Código HTTP opcional registrado al finalizar o fallar. |
| `readonly responseBody` | `TResponse` | No | Respuesta en caché opcional devuelta al reproducir la solicitud. |
| `readonly createdAtMs` | `number` | Sí | Timestamp epoch de creación en milisegundos. |
| `readonly expiresAtMs` | `number` | Sí | Timestamp epoch de expiración en milisegundos. |

#### `IIdempotencyStore`

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `get` | `get<T = unknown>(key: string): Promise<IdempotencyRecord<T> \| null>` | Obtiene un registro existente por clave, o `null` si no existe. |
| `createIfNotExists` | `createIfNotExists(record: IdempotencyRecord, ttlSeconds?: number): Promise<boolean>` | Inserta `record` atómicamente solo si `key` no existe; devuelve `true` si se insertó. |
| `update` | `update<T = unknown>(record: IdempotencyRecord<T>, ttlSeconds?: number): Promise<void>` | Actualiza un registro existente (por ejemplo, de `"processing"` a `"completed"`). |
| `delete` | `delete(key: string): Promise<void>` | Elimina un registro de idempotencia (por ejemplo, tras un error transitorio para permitir reintentos). |

---

### Contratos de correo electrónico

#### `EmailAttachment`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly filename` | `string` | Sí | Nombre visible del archivo adjunto para el destinatario. |
| `readonly contentType` | `string` | Sí | Tipo MIME del adjunto (por ejemplo, `"application/pdf"`). |
| `readonly content` | `Uint8Array` | No | Bytes en línea del adjunto (alternativa a `storageKey` según el adaptador). |
| `readonly storageKey` | `string` | No | Referencia a un archivo almacenado en un adaptador `IFileStorage`. |

#### `EmailMessage`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `readonly to` | `string \| readonly string[]` | Sí | Dirección o lista de direcciones destinatarias principales. |
| `readonly subject` | `string` | Sí | Asunto del correo. |
| `readonly text` | `string` | No | Cuerpo en texto plano. |
| `readonly html` | `string` | No | Cuerpo en HTML. |
| `readonly cc` | `string \| readonly string[]` | No | Destinatario(s) en copia. |
| `readonly bcc` | `string \| readonly string[]` | No | Destinatario(s) en copia oculta. |
| `readonly replyTo` | `string` | No | Dirección de respuesta (`Reply-To`). |
| `readonly attachments` | `readonly EmailAttachment[]` | No | Lista opcional de adjuntos en línea o referenciados por almacenamiento. |

#### `IEmailService`

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `send` | `send(message: EmailMessage): Promise<void>` | Envía el mensaje de correo usando el adaptador de transporte configurado. |

---

## Ejemplos

### Inicio rápido: envolturas de respuesta API y estado de salud

```ts
import type {
    DataResponse,
    ErrorResponse,
    ISODateString,
    ServiceHealthStatus,
    UUID,
} from "@co-company/utils/types";

interface InvoiceSummary {
    readonly id: UUID;
    readonly issuedAt: ISODateString;
    readonly totalCents: number;
}

export function buildInvoiceResponse(invoiceId: UUID, totalCents: number): DataResponse<InvoiceSummary> {
    return {
        data: {
            id: invoiceId,
            issuedAt: Temporal.Now.instant().toString(),
            totalCents,
        },
    };
}

export function buildHealthPayload(latencyMs: number, isHealthy: boolean): ServiceHealthStatus {
    return {
        status: isHealthy ? "ok" : "unreachable",
        latencyMs,
    };
}

export function toErrorEnvelope(code: string, message: string, correlationId?: string): ErrorResponse {
    return {
        error: code,
        message,
        ...(correlationId ? { correlationId } : {}),
    };
}
```

### Implementación en memoria de `IRateLimitStore` y helper para `CacheClient`

```ts
import type { CacheClient, IRateLimitStore, RateLimitResult } from "@co-company/utils/types";

export class MemoryRateLimitStore implements IRateLimitStore {
    private readonly windows = new Map<string, { count: number; resetAtMs: number }>();

    async consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
        const nowMs = Temporal.Now.instant().epochMilliseconds;
        const existing = this.windows.get(key);
        const windowMs = windowSeconds * 1000;

        if (!existing || nowMs >= existing.resetAtMs) {
            const resetAtMs = nowMs + windowMs;
            this.windows.set(key, { count: 1, resetAtMs });
            return { allowed: 1 <= limit, count: 1, limit, remaining: Math.max(0, limit - 1), resetAtMs };
        }

        const nextCount = existing.count + 1;
        this.windows.set(key, { count: nextCount, resetAtMs: existing.resetAtMs });
        return {
            allowed: nextCount <= limit,
            count: nextCount,
            limit,
            remaining: Math.max(0, limit - nextCount),
            resetAtMs: existing.resetAtMs,
        };
    }
}

export async function getOrLoadCached<T>(
    cache: CacheClient,
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
): Promise<T> {
    const cached = await cache.getData<T>(key);
    if (cached !== null) {
        return cached;
    }
    const fresh = await loader();
    return cache.setData(key, fresh, ttlSeconds);
}
```

### Composición de contratos: subida de archivo + unidad de trabajo + correo

```ts
import type {
    IEmailService,
    IFileStorage,
    IUnitOfWork,
    QueryResultRow,
    UUID,
} from "@co-company/utils/types";

type AssetCategory = "avatars" | "invoices" | "contracts";

interface InvoiceRow extends QueryResultRow {
    readonly id: UUID;
    readonly storage_key: string;
}

interface BillingRepos {
    readonly invoices: {
        insert(storageKey: string, recipient: string): Promise<InvoiceRow>;
    };
}

export async function storeAndSendInvoice(deps: {
    readonly storage: IFileStorage<AssetCategory>;
    readonly uow: IUnitOfWork<BillingRepos>;
    readonly email: IEmailService;
    readonly pdfBytes: Uint8Array;
    readonly recipient: string;
    readonly invoiceNumber: string;
}): Promise<InvoiceRow> {
    const stored = await deps.storage.save({
        category: "invoices",
        originalName: `invoice-${deps.invoiceNumber}.pdf`,
        mimeType: "application/pdf",
        buffer: deps.pdfBytes,
    });

    const row = await deps.uow.execute((repos) =>
        repos.invoices.insert(stored.storageKey, deps.recipient),
    );

    await deps.email.send({
        to: deps.recipient,
        subject: `Factura ${deps.invoiceNumber}`,
        text: `Tu factura ${deps.invoiceNumber} está adjunta.`,
        attachments: [
            {
                filename: `invoice-${deps.invoiceNumber}.pdf`,
                contentType: "application/pdf",
                storageKey: stored.storageKey,
            },
        ],
    });

    return row;
}
```

### Ciclo de vida de idempotencia con `IIdempotencyStore`

```ts
import type { IdempotencyRecord, IIdempotencyStore } from "@co-company/utils/types";

export async function runIdempotent<TResponse>(
    store: IIdempotencyStore,
    key: string,
    requestHash: string,
    ttlSeconds: number,
    execute: () => Promise<{ statusCode: number; body: TResponse }>,
): Promise<{ replayed: boolean; statusCode: number; body: TResponse }> {
    const now = Temporal.Now.instant();
    const pending: IdempotencyRecord<TResponse> = {
        key,
        requestHash,
        status: "processing",
        createdAtMs: now.epochMilliseconds,
        expiresAtMs: now.add({ seconds: ttlSeconds }).epochMilliseconds,
    };

    const acquired = await store.createIfNotExists(pending, ttlSeconds);
    if (!acquired) {
        const existing = await store.get<TResponse>(key);
        if (existing?.status === "completed" && existing.responseBody !== undefined) {
            return {
                replayed: true,
                statusCode: existing.statusCode ?? 200,
                body: existing.responseBody,
            };
        }
        throw new Error(`La clave de idempotencia "${key}" ya está en estado "${existing?.status ?? "desconocido"}".`);
    }

    try {
        const result = await execute();
        await store.update<TResponse>(
            {
                ...pending,
                status: "completed",
                statusCode: result.statusCode,
                responseBody: result.body,
            },
            ttlSeconds,
        );
        return { replayed: false, statusCode: result.statusCode, body: result.body };
    } catch (error) {
        await store.delete(key);
        throw error;
    }
}
```
