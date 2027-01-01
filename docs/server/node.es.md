> **Idioma:** [English](./node.md) | **Español** · [README del paquete](../../README.es.md)

# Seguridad en Node.js, Criptografía, JWT y Almacenamiento (`@co-company/utils/node`)

Utilidades de servidor para Node.js sin dependencias externas, construidas sobre `node:crypto`, `node:fs/promises`, `node:net`, `node:path` y TC39 `Temporal`. Incluye comparaciones en tiempo constante, hash SHA-256, tokens opacos, hash de contraseñas con `scrypt`, cifrado autenticado AES-256-GCM, firma y verificación de JWT HS256, saneamiento de direcciones IP, protección contra *path traversal*, detección MIME por *magic bytes*, almacenamiento de archivos desacoplado (`InMemoryFileStorage`, `LocalFileStorage`) y serialización JSON de `BigInt`. También reexporta los helpers de webhooks y OIDC/JWKS.

> **Requisito de entorno:** Node.js `>=26.0.0` (con TC39 `Temporal`). Este subpaquete importa módulos nativos `node:*` y está diseñado estrictamente para servidor/CLI, no para navegadores.

```ts
import {
    // Comparación en tiempo constante, hashing y tokens opacos
    timingSafeStringEqual,
    hashSha256,
    generateOpaqueToken,
    // Hash de contraseñas (scrypt)
    hashPassword,
    verifyPassword,
    // Cifrado autenticado AES-256-GCM
    deriveAes256Key,
    encryptAesGcm,
    decryptAesGcm,
    // JWT HS256 sin dependencias y base64url
    base64UrlEncode,
    base64UrlDecode,
    signJwtHs256,
    decodeJwtPayload,
    decodeJwtExp,
    isJwtExpired,
    verifyJwtHs256,
    type JwtPayload,
    type VerifyJwtOptions,
    // Red y saneamiento de IP
    sanitizeIpAddress,
    // Protección contra path traversal y detección MIME por magic bytes
    resolveSafeSubpath,
    detectFileMimeByMagicBytes,
    type DetectedMagicMime,
    // Implementaciones de almacenamiento (implementan IFileStorage)
    InMemoryFileStorage,
    LocalFileStorage,
    type FileStorageOptions,
    type LocalFileStorageOptions,
    // Helper de runtime
    installBigIntJsonSerializer,
    // Reexportados desde @co-company/utils/webhooks
    signWebhookPayload,
    verifyWebhookSignature,
    type SignedWebhookHeaders,
    type VerifyWebhookSignatureInput,
    type WebhookVerificationResult,
    // Reexportados desde @co-company/utils/oidc
    ALLOWED_ASYMMETRIC_ALGS,
    JwksIdTokenVerifier,
    type AllowedAsymmetricAlg,
    type OidcIssuerConfig,
    type JwkKey,
    type VerifiedOidcClaims,
    type JwksVerifierOptions,
} from "@co-company/utils/node";
```

---

## 1. Descripción General y Cuándo Usarlo

`@co-company/utils/node` centraliza primitivas críticas de seguridad para backend sin añadir dependencias externas de criptografía, JWT o manejo de cargas de archivos.

### Cuándo usarlo

- **Autenticación y secretos:** Hashea contraseñas con `scrypt`, genera tokens opacos con prefijo para API/sesiones, cifra secretos en reposo con AES-256-GCM y compara firmas o secretos en tiempo constante.
- **JWT HS256 internos:** Emite y valida JWT simétricos ligeros para comunicación entre servicios, enlaces de descarga temporales o verificación de correo. (Para proveedores OIDC externos con `RS256`/`ES256`/`PS256`, utiliza [`@co-company/utils/oidc`](./oidc.es.md).)
- **Subida segura de archivos:** Comprueba la firma binaria real (*magic bytes*) en lugar de confiar en `Content-Type`, protege rutas locales contra *path traversal* (`..`) y desacopla la persistencia mediante `IFileStorage` (`LocalFileStorage` en producción, `InMemoryFileStorage` en pruebas unitarias).
- **Higiene en el borde HTTP:** Extrae direcciones IPv4/IPv6 válidas para columnas `INET` de PostgreSQL y auditorías, y serializa IDs `bigint` de forma segura con `JSON.stringify`.

### Módulos internos

El archivo auxiliar `src/node/jwt-shared.ts` contiene funciones `@internal` (`splitJwtSegments`, `decodeBase64UrlJsonObject`) y el tipo `JwtSegments`, compartidos entre `@co-company/utils/node` y `@co-company/utils/oidc`. No forman parte de la API pública exportada.

---

## 2. Referencia Completa de la API

### Comparación en Tiempo Constante, Hashing y Tokens Opacos

| Función | Firma | Valor(es) por defecto | Tipo de retorno | Notas / Errores lanzados |
| :--- | :--- | :--- | :--- | :--- |
| `timingSafeStringEqual` | `(a: string, b: string)` | — | `boolean` | Compara buffers UTF-8 con `node:crypto.timingSafeEqual`. Devuelve `false` de inmediato si las longitudes en bytes difieren. |
| `hashSha256` | `(value: string \| Uint8Array)` | — | `string` | Resumen SHA-256 hexadecimal en minúsculas. |
| `generateOpaqueToken` | `(prefix?: string, numBytes?: number)` | `prefix = "tok"`, `numBytes = 32` | `string` | Genera `numBytes` aleatorios criptográficos codificados en `base64url`. Devuelve `` `${prefix}_${raw}` `` si `prefix` es *truthy*, o `raw` si `prefix` es `""`. |

### Hash de Contraseñas (`scrypt`)

| Función | Firma | Tipo de retorno | Notas |
| :--- | :--- | :--- | :--- |
| `hashPassword` | `(plainPassword: string)` | `Promise<string>` | Genera una sal aleatoria de 16 bytes (32 caracteres hex) y deriva una clave de 64 bytes mediante `crypto.scrypt`. Formato de salida: `scrypt:<saltHex>:<derivedHex>`. |
| `verifyPassword` | `(plainPassword: string, storedHash: string)` | `Promise<boolean>` | Analiza `scrypt:<salt>:<hash>`, rederiva 64 bytes y compara con `timingSafeEqual`. Devuelve `false` si el formato es inválido o difieren las longitudes. |

### Cifrado Autenticado AES-256-GCM

Utiliza un IV aleatorio de 12 bytes (`AES_GCM_IV_BYTES = 12`) y una etiqueta de autenticación de 16 bytes (`AES_GCM_TAG_BYTES = 16`). Distribución antes de codificar en `base64url`: `[iv (12B) | tag (16B) | ciphertext]`.

| Función | Firma | Tipo de retorno | Notas / Errores lanzados |
| :--- | :--- | :--- | :--- |
| `deriveAes256Key` | `(rawKey: string)` | `Buffer` | Aplica `trim()` a `rawKey`. Si coincide con `/^[0-9a-f]{64}$/i`, lo decodifica como 32 bytes hexadecimales; en caso contrario, calcula el SHA-256 del texto UTF-8 recortado para obtener 32 bytes. |
| `encryptAesGcm` | `(plaintext: string, key: Buffer)` | `string` | Cifra `plaintext` (UTF-8) y devuelve `base64url(iv + tag + ciphertext)`. **Lanza** `Error("AES-256-GCM requires a 32-byte key (received <n> bytes).")` si `key.length !== 32`. |
| `decryptAesGcm` | `(encoded: string, key: Buffer)` | `string \| null` | Devuelve el texto UTF-8 descifrado, o `null` si `key.length !== 32`, la longitud decodificada es `< 28`, o falla la autenticación/descifrado. |

### JWT HS256 sin Dependencias y Base64URL

#### Interfaces

##### `JwtPayload`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :--- | :--- |
| `sub` | `readonly string` | No | Claim de sujeto (*subject*). |
| `iss` | `readonly string` | No | Claim de emisor (*issuer*). |
| `aud` | `readonly string \| readonly string[]` | No | Claim de audiencia (*audience*), cadena o arreglo. |
| `exp` | `readonly number` | No | Marca de expiración en segundos Unix. |
| `nbf` | `readonly number` | No | Marca *not-before* en segundos Unix. |
| `iat` | `readonly number` | No | Marca de emisión (*issued-at*) en segundos Unix. |
| `[key: string]` | `readonly unknown` | No | Claims personalizados adicionales. |

##### `VerifyJwtOptions`

| Opción | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `issuer` | `readonly string` | `undefined` | Si se especifica, `payload.iss` debe coincidir exactamente. |
| `audience` | `readonly string` | `undefined` | Si se especifica, `payload.aud` debe igualar este valor (o incluirlo si es arreglo). |
| `clockSkewSeconds` | `readonly number` | `0` | Margen de reloj permitido en segundos para `exp` y `nbf`. Valores no finitos o `undefined` usan `0`; valores negativos se limitan a `0`. |

#### Funciones

| Función | Firma | Valor(es) por defecto | Tipo de retorno | Notas |
| :--- | :--- | :--- | :--- | :--- |
| `base64UrlEncode` | `(input: string \| Buffer)` | — | `string` | Codifica en `base64url` sin relleno (`=`). |
| `base64UrlDecode` | `(input: string)` | — | `string` | Decodifica `base64url` a cadena UTF-8. |
| `signJwtHs256` | `(payload: JwtPayload, secret: string)` | — | `string` | Firma `{ alg: "HS256", typ: "JWT" }` + `payload` usando HMAC-SHA256. |
| `decodeJwtPayload` | `(token: string)` | — | `JwtPayload \| null` | Decodificación **sin verificar** del payload. Devuelve `null` si no hay 3 segmentos no vacíos o si el JSON no es un objeto plano. |
| `decodeJwtExp` | `(token: string)` | — | `number \| null` | Devuelve `payload.exp` si es un número finito; si no, `null`. **No** verifica la firma. |
| `isJwtExpired` | `(token: string, skewSeconds?: number)` | `skewSeconds = 30` | `boolean` | Usa `Temporal.Now.instant()`. Devuelve `true` si el payload es inválido, `exp` no es numérico/finito, o `exp <= nowSeconds + skew`. Devuelve `false` si `exp === undefined`. Valores no finitos de `skewSeconds` usan `30`; negativos se limitan a `0`. |
| `verifyJwtHs256` | `(token: string, secret: string, options?: VerifyJwtOptions)` | `options = {}` | `JwtPayload \| null` | Verifica la firma HMAC-SHA256 en tiempo constante **antes** de ejecutar `JSON.parse` en cabecera/payload. Comprueba `header.alg === "HS256"`, `exp` (`exp + skew <= nowSeconds` falla), `nbf` (`nowSeconds + skew < nbf` falla), `issuer` y `audience`. Devuelve `null` ante cualquier fallo. |

### Red y Saneamiento de IP

| Función | Firma | Tipo de retorno | Notas |
| :--- | :--- | :--- | :--- |
| `sanitizeIpAddress` | `(raw: string \| undefined \| null)` | `string \| null` | Extrae una dirección IPv4 o IPv6 segura para PostgreSQL `INET` desde encabezados `x-forwarded-for` (primer elemento separado por coma, recortado), IP directas, `[::1]:8080` / `[::1]` o `ip:port` IPv4. Validada con `node:net.isIP()`. Devuelve `null` si no es válida. |

### Protección contra Path Traversal y Detección MIME por Magic Bytes

#### Tipo `DetectedMagicMime`

```ts
export type DetectedMagicMime =
    | "application/pdf"
    | "image/png"
    | "image/jpeg"
    | "image/webp";
```

#### Funciones

| Función | Firma | Tipo de retorno | Notas |
| :--- | :--- | :--- | :--- |
| `resolveSafeSubpath` | `(baseDir: string, ...segments: string[])` | `string \| null` | Resuelve `...segments` dentro de `resolve(baseDir)`. Devuelve `null` si el destino coincide con `baseDir` o sale de `${resolvedBase}${path.sep}`. |
| `detectFileMimeByMagicBytes` | `(buffer: Uint8Array)` | `DetectedMagicMime \| null` | Identifica firmas binarias: PDF (`%PDF-`, mín. 5 B), PNG (`89 50 4E 47 0D 0A 1A 0A`, mín. 8 B), JPEG (`FF D8 FF`, mín. 3 B), WebP (`RIFF....WEBP`, mín. 12 B). Devuelve `null` si no coincide. |

### Implementaciones de Almacenamiento (`IFileStorage`)

Ambas clases implementan `IFileStorage<TCategory>` de `@co-company/utils/types`:

```ts
interface SaveFileInput<TCategory extends string = string> {
    readonly category: TCategory;
    readonly originalName: string;
    readonly mimeType: string;
    readonly buffer: Uint8Array;
}

interface StoredFileResult {
    readonly storageKey: string;
    readonly sizeBytes: number;
    readonly sha256: string;
    readonly publicUrl: string | null;
}

interface IFileStorage<TCategory extends string = string> {
    save(input: SaveFileInput<TCategory>): Promise<StoredFileResult>;
    read(storageKey: string): Promise<Uint8Array | null>;
    exists(storageKey: string): Promise<boolean>;
    delete(storageKey: string): Promise<boolean>;
    extractStorageKeyFromPublicUrl(url: string): string | null;
}
```

#### Interfaces de opciones

##### `FileStorageOptions<TCategory extends string = string>`

| Opción | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `publicBaseUrl` | `readonly string` | `""` | Origen o URL base antepuesto a URLs públicas (sin barras finales). |
| `publicPrefix` | `readonly string` | `"/uploads/public"` | Prefijo de ruta para archivos públicos (se eliminan barras finales y se normaliza barra inicial al extraer claves). |
| `publicCategories` | `readonly ReadonlySet<TCategory>` | `undefined` | Categorías con URL pública. Si una categoría no pertenece al conjunto, `publicUrl` será `null`. |

##### `LocalFileStorageOptions<TCategory extends string = string>`

Extiende `FileStorageOptions<TCategory>` con:

| Opción | Tipo | Requerida | Descripción |
| :--- | :--- | :--- | :--- |
| `baseDir` | `readonly string` | Sí | Directorio raíz en disco. Se resuelve una sola vez en el constructor con `path.resolve(options.baseDir)`. |

#### Clases

##### `InMemoryFileStorage<TCategory extends string = string>`

`new InMemoryFileStorage(options?: FileStorageOptions<TCategory>)` — por defecto `options = {}`.

| Método | Firma | Tipo de retorno | Comportamiento / Errores lanzados |
| :--- | :--- | :--- | :--- |
| `save` | `(input: SaveFileInput<TCategory>)` | `Promise<StoredFileResult>` | Valida la categoría (rechaza vacío, `\0`, `\`, `/` inicial o final, `.`, `..`), sanea la extensión (minúsculas, `[a-z0-9.]`, puntos colapsados), genera `${category}/${randomUUID()}${ext}`, guarda una copia del `Buffer` y devuelve `{ storageKey, sizeBytes, sha256, publicUrl }`. **Lanza** `Error("Invalid storage category: \"<category>\"")` o `Error("Invalid storage key: \"<storageKey>\"")`. |
| `read` | `(storageKey: string)` | `Promise<Uint8Array \| null>` | Devuelve una copia defensiva del `Buffer` o `null` si la clave no es segura o no existe. |
| `exists` | `(storageKey: string)` | `Promise<boolean>` | Devuelve `false` para claves inseguras; en caso contrario consulta el `Map` interno. |
| `delete` | `(storageKey: string)` | `Promise<boolean>` | Devuelve `false` para claves inseguras; en caso contrario elimina del `Map` y devuelve si existía. |
| `extractStorageKeyFromPublicUrl` | `(url: string)` | `string \| null` | Analiza URLs absolutas con `new URL(url).pathname` (devuelve `null` si es inválida) o elimina `?query`/`#hash` en rutas relativas. Comprueba `publicPrefix` y valida la seguridad de la clave. |
| `clear` | `()` | `void` | Elimina todas las entradas almacenadas (útil en hooks `afterEach` de pruebas). |

##### `LocalFileStorage<TCategory extends string = string>`

`new LocalFileStorage(options: LocalFileStorageOptions<TCategory>)`

| Método | Firma | Tipo de retorno | Comportamiento / Errores lanzados |
| :--- | :--- | :--- | :--- |
| `save` | `(input: SaveFileInput<TCategory>)` | `Promise<StoredFileResult>` | Aplica la misma validación/saneamiento que `InMemoryFileStorage`, más `resolveSafeSubpath(this.baseDir, storageKey)`. Crea directorios padre recursivamente y escribe en disco. **Lanza** `Error("Invalid storage category: \"<category>\"")` o `Error("Invalid storage key: \"<storageKey>\"")` (además de errores del sistema de archivos). |
| `read` | `(storageKey: string)` | `Promise<Uint8Array \| null>` | Protege la ruta con `resolveSafeSubpath`; devuelve `null` si es insegura o si falla `readFile`. |
| `exists` | `(storageKey: string)` | `Promise<boolean>` | Protege la ruta con `resolveSafeSubpath`; devuelve `true` si `stat` tiene éxito, si no `false`. |
| `delete` | `(storageKey: string)` | `Promise<boolean>` | Protege la ruta con `resolveSafeSubpath`; devuelve `true` si `unlink` tiene éxito, si no `false`. |
| `extractStorageKeyFromPublicUrl` | `(url: string)` | `string \| null` | Misma lógica de extracción que `InMemoryFileStorage`. |

### Helper de Runtime

| Función | Firma | Tipo de retorno | Notas |
| :--- | :--- | :--- | :--- |
| `installBigIntJsonSerializer` | `()` | `void` | Define de forma idempotente `BigInt.prototype.toJSON` (devolviendo `this.toString()`) solo si aún no es una función, permitiendo serializar `bigint` con `JSON.stringify`. |

### Reexportaciones

Por comodidad, `@co-company/utils/node` reexporta todos los símbolos de los subpaquetes dedicados de webhooks y OIDC:

| Subpaquete de origen | Símbolos reexportados | Documentación |
| :--- | :--- | :--- |
| `@co-company/utils/webhooks` | `SignedWebhookHeaders`, `VerifyWebhookSignatureInput`, `WebhookVerificationResult`, `signWebhookPayload`, `verifyWebhookSignature` | [Referencia de Webhooks](./webhooks.es.md) |
| `@co-company/utils/oidc` | `ALLOWED_ASYMMETRIC_ALGS`, `AllowedAsymmetricAlg`, `OidcIssuerConfig`, `JwkKey`, `VerifiedOidcClaims`, `JwksVerifierOptions`, `JwksIdTokenVerifier` | [Referencia de OIDC / JWKS](./oidc.es.md) |

---

## 3. Ejemplos

### Inicio rápido: Contraseñas, tokens opacos y secretos AES-256-GCM

```ts
import {
    deriveAes256Key,
    decryptAesGcm,
    encryptAesGcm,
    generateOpaqueToken,
    hashPassword,
    hashSha256,
    verifyPassword,
} from "@co-company/utils/node";

// 1. Hashear y verificar una contraseña con scrypt
const passwordHash = await hashPassword("clave-segura-de-ejemplo-2026");
const isValid = await verifyPassword("clave-segura-de-ejemplo-2026", passwordHash);
console.log({ isValid, prefix: passwordHash.split(":")[0] }); // { isValid: true, prefix: "scrypt" }

// 2. Emitir una clave de API y persistir solo su digest SHA-256
const apiKey = generateOpaqueToken("sk_live", 32);
const apiKeyHash = hashSha256(apiKey);
console.log({ apiKeyStartsWith: apiKey.startsWith("sk_live_"), apiKeyHash });

// 3. Cifrar un secreto de webhook en reposo
const masterKey = deriveAes256Key(process.env.SECRETS_MASTER_KEY ?? "frase-solo-desarrollo");
const sealedSecret = encryptAesGcm("whsec_ejemplo_12345", masterKey);
const plaintext = decryptAesGcm(sealedSecret, masterKey);
console.log({ decryptedMatches: plaintext === "whsec_ejemplo_12345" });
```

### Variante 1: Ciclo de vida JWT HS256 con TC39 `Temporal` y manejo de errores

```ts
import {
    decodeJwtExp,
    isJwtExpired,
    signJwtHs256,
    timingSafeStringEqual,
    verifyJwtHs256,
    type JwtPayload,
} from "@co-company/utils/node";

const signingSecret = process.env.INTERNAL_JWT_SECRET ?? "reemplazar-por-secreto-32-bytes";
const nowSeconds = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);

const token = signJwtHs256(
    {
        sub: "usr_01J9XK2M",
        iss: "https://api.example.com",
        aud: ["media-service", "billing-service"],
        iat: nowSeconds,
        nbf: nowSeconds,
        exp: nowSeconds + 900, // 15 minutos
        role: "admin",
    } satisfies JwtPayload,
    signingSecret,
);

// Comprobaciones rápidas sin verificar firma (p. ej. para decidir renovación en un worker)
const exp = decodeJwtExp(token);
const shouldRefresh = isJwtExpired(token, 60); // margen de 60 s
console.log({ exp, shouldRefresh });

// Verificación completa (firma HMAC comprobada antes de JSON.parse)
const claims = verifyJwtHs256(token, signingSecret, {
    issuer: "https://api.example.com",
    audience: "media-service",
    clockSkewSeconds: 15,
});

if (!claims) {
    throw new Error("JWT interno inválido, expirado o con audiencia incorrecta");
}

// Comparación en tiempo constante para encabezados compartidos entre servicios
const providedKey = "edge-key-value";
const expectedKey = "edge-key-value";
if (!timingSafeStringEqual(providedKey, expectedKey)) {
    throw new Error("Llamada interna no autorizada");
}
```

### Variante 2: Cargas de archivos seguras con *magic bytes* y abstracción de almacenamiento

```ts
import type { IFileStorage } from "@co-company/utils/types";
import {
    InMemoryFileStorage,
    LocalFileStorage,
    detectFileMimeByMagicBytes,
    resolveSafeSubpath,
} from "@co-company/utils/node";

type UploadCategory = "avatars" | "invoices";

const ALLOWED_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "application/pdf"]);

export function createStorage(isTest: boolean): IFileStorage<UploadCategory> {
    const publicCategories = new Set<UploadCategory>(["avatars"]);
    if (isTest) {
        return new InMemoryFileStorage<UploadCategory>({
            publicBaseUrl: "https://cdn.example.com",
            publicPrefix: "/media",
            publicCategories,
        });
    }
    return new LocalFileStorage<UploadCategory>({
        baseDir: "/var/app/uploads",
        publicBaseUrl: "https://cdn.example.com",
        publicPrefix: "/media",
        publicCategories,
    });
}

export async function storeValidatedUpload(
    storage: IFileStorage<UploadCategory>,
    category: UploadCategory,
    originalName: string,
    bytes: Uint8Array,
) {
    const detectedMime = detectFileMimeByMagicBytes(bytes);
    if (!detectedMime || !ALLOWED_MIMES.has(detectedMime)) {
        throw new Error("Contenido de archivo no soportado o suplantado");
    }

    const saved = await storage.save({
        category,
        originalName,
        mimeType: detectedMime,
        buffer: bytes,
    });

    // Recuperar la clave desde la URL pública (null para categoría privada "invoices")
    const roundTrippedKey = saved.publicUrl
        ? storage.extractStorageKeyFromPublicUrl(saved.publicUrl)
        : null;

    return { saved, roundTrippedKey };
}

// Proteger búsquedas personalizadas en disco frente a traversal
const safeExportPath = resolveSafeSubpath("/var/app/exports", "2026", "report.pdf");
const blockedPath = resolveSafeSubpath("/var/app/exports", "..", "..", "etc", "passwd");
console.log({ safeExportPath, blockedPath }); // blockedPath === null
```

### Variante 3: Higiene en el borde HTTP (`sanitizeIpAddress` + `installBigIntJsonSerializer`)

```ts
import { installBigIntJsonSerializer, sanitizeIpAddress } from "@co-company/utils/node";

// Ejecutar una sola vez al iniciar el servidor para serializar columnas BIGINT de PostgreSQL
installBigIntJsonSerializer();

export function buildAuditEntry(
    headers: Readonly<Record<string, string | undefined>>,
    actorId: bigint,
) {
    const clientIp = sanitizeIpAddress(headers["x-forwarded-for"]);
    const proxyIp = sanitizeIpAddress(headers["x-real-ip"]);

    const entry = {
        actorId,
        clientIp, // p. ej. "203.0.113.42" o "::1", o null si no es válida
        proxyIp,
        recordedAt: Temporal.Now.instant().toString(),
    };

    return JSON.stringify(entry);
}

console.log(
    buildAuditEntry(
        { "x-forwarded-for": "203.0.113.42, 10.0.0.1", "x-real-ip": "[::1]:8080" },
        9007199254740993n,
    ),
);
```

### Variante 4: Manejo de claves inválidas y textos cifrados corruptos

```ts
import { decryptAesGcm, encryptAesGcm } from "@co-company/utils/node";

const shortKey = Buffer.from("muy-corta");
try {
    encryptAesGcm("datos-sensibles", shortKey);
} catch (error) {
    console.error("Error de cifrado:", error instanceof Error ? error.message : error);
    // "AES-256-GCM requires a 32-byte key (received 9 bytes)."
}

// decryptAesGcm nunca lanza por longitud de clave inválida o payload alterado: devuelve null
const badDecrypt = decryptAesGcm("base64url-alterado", Buffer.alloc(32, 1));
console.log({ badDecrypt }); // { badDecrypt: null }
```
