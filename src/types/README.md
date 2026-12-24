# `@co-company/utils/types`

Contratos e interfaces TypeScript transversales compartidos por todos los módulos de `@co-company/utils` y servicios de C. O. Company: alias básicos, envoltorios de respuesta HTTP, salud de servicios, caché, base de datos, unidad de trabajo, almacenamiento de archivos, *rate limiting*, idempotencia y correo electrónico. Este módulo solo exporta tipos (cero sobrecarga en tiempo de ejecución).

## Importación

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

---

## Alias y respuestas generales

### `UUID`, `ISODateString`, `TimeFormat`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `UUID` | `string` | — | Alias semántico para cadenas con formato UUID RFC 4122. |
| `ISODateString` | `string` | — | Alias semántico para marcas temporales en formato ISO 8601 (por ejemplo, salida de `Temporal.Instant.prototype.toString()`). |
| `TimeFormat` | `"12h" \| "24h"` | — | Formato horario de 12 o 24 horas usado por utilidades de reloj como `formatTime`. |

### `DataResponse<T>`, `MessageResponse`, `ErrorResponse`, `ServiceHealthStatus`

| Interfaz / Propiedad | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `DataResponse<T>.data` | `T` | *(obligatorio)* | Envoltorio estándar para respuestas JSON con carga útil tipada. |
| `MessageResponse.message` | `string` | *(obligatorio)* | Envoltorio estándar para respuestas informativas de confirmación. |
| `ErrorResponse.error` | `string` | *(obligatorio)* | Código legible por máquina del error (ej. `"VALIDATION_ERROR"`). |
| `ErrorResponse.message` | `string` | *(obligatorio)* | Descripción legible del fallo. |
| `ErrorResponse.details` | `unknown` | `undefined` | Metadatos opcionales con detalles del error. |
| `ErrorResponse.correlationId` | `string` | `undefined` | Identificador de trazabilidad distribuida de la petición. |
| `ServiceHealthStatus.status` | `"ok" \| "unreachable"` | *(obligatorio)* | Estado de disponibilidad de una dependencia externa. |
| `ServiceHealthStatus.latencyMs` | `number` | *(obligatorio)* | Latencia observada en milisegundos al comprobar el servicio. |

---

## Contrato de Caché

### `CacheClient`

Interfaz común para clientes de caché (como `InMemoryCacheClient` o adaptadores Redis).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `initialize()` | `() => Promise<void>` | — | Abre conexiones o prepara la caché antes de su uso. |
| `setData(key, data, ttlSeconds?)` | `<T>(key: string, data: T, ttlSeconds?: number) => Promise<T>` | `ttlSeconds = undefined` | Almacena `data` bajo `key` con expiración opcional en segundos. |
| `getData(key)` | `<T>(key: string) => Promise<T \| null>` | — | Obtiene el valor almacenado o `null` si no existe o venció. |
| `updateData(key, data, ttlSeconds?)` | `<T>(key: string, data: T, ttlSeconds?: number) => Promise<T>` | `ttlSeconds = undefined` | Reemplaza el valor de una clave existente. |
| `deleteKey(key)` | `(key: string) => Promise<boolean>` | — | Elimina una clave y devuelve `true` si existía. |
| `existKey(key)` | `(key: string) => Promise<boolean>` | — | Indica si la clave existe y sigue vigente. |
| `close()` | `() => Promise<void>` | — | Cierra conexiones o libera recursos de caché. |

---

## Contratos de Base de Datos

### `QueryResultRow`, `DbQueryResult<T>`, `IQueryExecutor`, `IDatabaseClient`, `IUnitOfWork<TRepos>`

| Interfaz / Miembro | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `QueryResultRow` | `Record<string, unknown>` | — | Representa una fila genérica retornada por una consulta SQL. |
| `DbQueryResult<T>.rows` | `readonly T[]` | *(obligatorio)* | Filas resultantes de la consulta. |
| `DbQueryResult<T>.rowCount` | `number` | *(obligatorio)* | Cantidad total de filas retornadas o afectadas. |
| `IQueryExecutor.query(sql, params?)` | `<T extends QueryResultRow = QueryResultRow>(sql: string, params?: readonly unknown[]) => Promise<DbQueryResult<T>>` | `params = undefined` | Ejecuta una consulta SQL parametrizada. |
| `IDatabaseClient` *(extiende `IQueryExecutor`)* | — | — | Añade `initialize(): Promise<void>`, `transaction<T>(work: (tx: IQueryExecutor) => Promise<T>): Promise<T>`, `healthCheck(): Promise<boolean>` y `close(): Promise<void>`. |
| `IUnitOfWork<TRepos>.execute(work)` | `<T>(work: (repos: TRepos) => Promise<T>) => Promise<T>` | *(obligatorio)* | Ejecuta un bloque de negocio atómico inyectando un conjunto tipado de repositorios ligados a la misma transacción. |

---

## Contratos de Almacenamiento de Archivos

### `SaveFileInput<TCategory>`, `StoredFileResult`, `IFileStorage<TCategory>`

| Interfaz / Miembro | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `SaveFileInput.category` | `TCategory` | *(obligatorio)* | Carpeta lógica o categoría del archivo (ej. `"avatars"`, `"invoices"`). |
| `SaveFileInput.originalName` | `string` | *(obligatorio)* | Nombre original del archivo subido (se usa para preservar la extensión). |
| `SaveFileInput.mimeType` | `string` | *(obligatorio)* | Tipo MIME declarado del archivo. |
| `SaveFileInput.buffer` | `Uint8Array` | *(obligatorio)* | Contenido binario del archivo. |
| `StoredFileResult.storageKey` | `string` | *(obligatorio)* | Clave única asignada en el almacenamiento (ej. `"avatars/<uuid>.png"`). |
| `StoredFileResult.sizeBytes` | `number` | *(obligatorio)* | Tamaño final guardado en bytes. |
| `StoredFileResult.sha256` | `string` | *(obligatorio)* | Resumen SHA-256 en hexadecimal para verificación de integridad. |
| `StoredFileResult.publicUrl` | `string \| null` | *(obligatorio)* | URL pública si la categoría es pública, o `null` si el archivo es privado. |
| `IFileStorage.save(input)` | `(input: SaveFileInput<TCategory>) => Promise<StoredFileResult>` | — | Guarda el archivo y devuelve sus metadatos. |
| `IFileStorage.read(storageKey)` | `(storageKey: string) => Promise<Uint8Array \| null>` | — | Lee los bytes del archivo o `null` si no existe. |
| `IFileStorage.exists(storageKey)` | `(storageKey: string) => Promise<boolean>` | — | Indica si el archivo existe en el almacén. |
| `IFileStorage.delete(storageKey)` | `(storageKey: string) => Promise<boolean>` | — | Elimina el archivo y devuelve `true` si fue borrado. |
| `IFileStorage.extractStorageKeyFromPublicUrl(url)` | `(url: string) => string \| null` | — | Extrae la `storageKey` desde una URL pública o `null` si no coincide. |

---

## Contratos de Rate Limit e Idempotencia

### `RateLimitResult` e `IRateLimitStore`

| Interfaz / Miembro | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `RateLimitResult.allowed` | `boolean` | *(obligatorio)* | `true` si la petición está dentro del cupo permitido. |
| `RateLimitResult.count` | `number` | *(obligatorio)* | Número total de peticiones registradas en la ventana actual. |
| `RateLimitResult.limit` | `number` | *(obligatorio)* | Límite configurado para la ventana. |
| `RateLimitResult.remaining` | `number` | *(obligatorio)* | Peticiones restantes disponibles (`>= 0`). |
| `RateLimitResult.resetAtMs` | `number` | *(obligatorio)* | Marca temporal Unix en milisegundos en que se reinicia la ventana. |
| `IRateLimitStore.consume(key, limit, windowSeconds)` | `(key: string, limit: number, windowSeconds: number) => Promise<RateLimitResult>` | — | Consume una unidad de cuota y retorna el estado resultante. |

### `IdempotencyRecordStatus`, `IdempotencyRecord<TResponse>` e `IIdempotencyStore`

| Interfaz / Miembro | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `IdempotencyRecordStatus` | `"processing" \| "completed" \| "failed"` | — | Ciclo de vida del procesamiento idempotente. |
| `IdempotencyRecord.key` | `string` | *(obligatorio)* | Clave de idempotencia única por operación. |
| `IdempotencyRecord.requestHash` | `string` | *(obligatorio)* | Huella criptográfica del cuerpo de la solicitud para detectar conflictos. |
| `IdempotencyRecord.status` | `IdempotencyRecordStatus` | *(obligatorio)* | Estado actual del registro. |
| `IdempotencyRecord.statusCode` | `number` | `undefined` | Código HTTP almacenado tras completar la solicitud. |
| `IdempotencyRecord.responseBody` | `TResponse` | `undefined` | Cuerpo de respuesta guardado para reproducirlo en reintentos. |
| `IdempotencyRecord.createdAtMs` | `number` | *(obligatorio)* | Instante de creación en milisegundos desde época Unix. |
| `IdempotencyRecord.expiresAtMs` | `number` | *(obligatorio)* | Instante de expiración en milisegundos desde época Unix. |
| `IIdempotencyStore` | `get`, `createIfNotExists`, `update`, `delete` | — | Contrato CRUD para consultar, bloquear, actualizar y eliminar claves de idempotencia (acepta `ttlSeconds?` opcional en `createIfNotExists` y `update`). |

---

## Contratos de Correo Electrónico

### `EmailAttachment`, `EmailMessage`, `IEmailService`

| Interfaz / Miembro | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `EmailAttachment.filename` | `string` | *(obligatorio)* | Nombre visible del archivo adjunto. |
| `EmailAttachment.contentType` | `string` | *(obligatorio)* | Tipo MIME del adjunto (ej. `"application/pdf"`). |
| `EmailAttachment.content` | `Uint8Array` | `undefined` | Bytes en memoria del adjunto (alternativo a `storageKey`). |
| `EmailAttachment.storageKey` | `string` | `undefined` | Referencia a un archivo en `IFileStorage` para adjuntarlo sin duplicar bytes. |
| `EmailMessage.to` | `string \| readonly string[]` | *(obligatorio)* | Uno o varios destinatarios principales. |
| `EmailMessage.subject` | `string` | *(obligatorio)* | Asunto del correo. |
| `EmailMessage.text` | `string` | `undefined` | Cuerpo en texto plano. |
| `EmailMessage.html` | `string` | `undefined` | Cuerpo en formato HTML. |
| `EmailMessage.cc` | `string \| readonly string[]` | `undefined` | Destinatarios en copia. |
| `EmailMessage.bcc` | `string \| readonly string[]` | `undefined` | Destinatarios en copia oculta. |
| `EmailMessage.replyTo` | `string` | `undefined` | Dirección de respuesta sugerida. |
| `EmailMessage.attachments` | `readonly EmailAttachment[]` | `undefined` | Lista de archivos adjuntos. |
| `IEmailService.send(message)` | `(message: EmailMessage) => Promise<void>` | — | Envía el correo electrónico utilizando el proveedor configurado. |

---

## Ejemplo práctico

```ts
import type {
    DataResponse,
    EmailMessage,
    IEmailService,
    ISODateString,
    ServiceHealthStatus,
    UUID,
} from "@co-company/utils/types";

interface InvoiceSummary {
    readonly id: UUID;
    readonly issuedAt: ISODateString;
    readonly totalCents: number;
}

const response: DataResponse<InvoiceSummary> = {
    data: {
        id: "550e8400-e29b-41d4-a716-446655440000", // Cumple con UUID
        issuedAt: Temporal.Now.instant().toString(), // Cumple con ISODateString usando Temporal
        totalCents: 19900,
    },
};

const health: ServiceHealthStatus = {
    status: "ok", // Estado saludable
    latencyMs: 14, // Latencia medida en ms
};

async function notifyInvoice(mailer: IEmailService, to: string, pdfBytes: Uint8Array): Promise<void> {
    const message: EmailMessage = {
        to, // Destinatario principal
        subject: `Factura ${response.data.id}`, // Asunto
        text: "Adjuntamos su factura electrónica.", // Cuerpo en texto plano
        attachments: [
            {
                filename: `factura-${response.data.id}.pdf`, // Nombre del archivo adjunto
                contentType: "application/pdf", // MIME del PDF
                content: pdfBytes, // Contenido binario en memoria
            },
        ],
    };
    await mailer.send(message);
}
```
