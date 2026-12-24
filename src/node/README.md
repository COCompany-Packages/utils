# `@co-company/utils/node`

Utilidades exclusivas de **Node.js** sin dependencias externas (`node:crypto`, `node:fs/promises`, `node:net`, `node:path`) para seguridad criptográfica, autenticación, saneamiento de red y rutas, detección de MIME por *magic bytes*, almacenamiento de archivos desacoplado, verificación **OIDC/JWKS** (`jwks.ts`) y firma/verificación de **webhooks** (`webhooks.ts`).

> Este módulo cubre los archivos `src/node/index.ts`, `src/node/jwks.ts` y `src/node/webhooks.ts`.

## Importación

```ts
import {
    // Comparación segura, hashing y tokens
    timingSafeStringEqual,
    hashSha256,
    generateOpaqueToken,
    // Contraseñas (scrypt)
    hashPassword,
    verifyPassword,
    // Cifrado autenticado AES-256-GCM
    deriveAes256Key,
    encryptAesGcm,
    decryptAesGcm,
    // JWT HS256 sin dependencias
    base64UrlEncode,
    base64UrlDecode,
    signJwtHs256,
    decodeJwtPayload,
    decodeJwtExp,
    isJwtExpired,
    verifyJwtHs256,
    // Red, rutas y magic bytes
    sanitizeIpAddress,
    resolveSafeSubpath,
    detectFileMimeByMagicBytes,
    // Almacenamiento de archivos
    InMemoryFileStorage,
    LocalFileStorage,
    // Runtime helper
    installBigIntJsonSerializer,
    // Re-exportados desde ./webhooks.ts y ./jwks.ts
    signWebhookPayload,
    verifyWebhookSignature,
    ALLOWED_ASYMMETRIC_ALGS,
    JwksIdTokenVerifier,
    type JwtPayload,
    type VerifyJwtOptions,
    type DetectedMagicMime,
    type FileStorageOptions,
    type LocalFileStorageOptions,
    type SignedWebhookHeaders,
    type VerifyWebhookSignatureInput,
    type WebhookVerificationResult,
    type AllowedAsymmetricAlg,
    type OidcIssuerConfig,
    type JwkKey,
    type VerifiedOidcClaims,
    type JwksVerifierOptions,
} from "@co-company/utils/node";
```

---

## 1. Comparación en tiempo constante, hashing y tokens (`index.ts`)

### `timingSafeStringEqual(a, b)`

Compara dos cadenas UTF-8 en tiempo constante mediante `crypto.timingSafeEqual` para mitigar ataques de temporización (*timing attacks*). Devuelve `false` si las longitudes en bytes difieren.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `a` | `string` | *(obligatorio)* | Primera cadena (por ejemplo, firma o token proporcionado). |
| `b` | `string` | *(obligatorio)* | Segunda cadena esperada. |

### `hashSha256(value)`

Calcula el resumen **SHA-256** en formato hexadecimal en minúsculas.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `string \| Uint8Array` | *(obligatorio)* | Texto o buffer binario a resumir. |

### `generateOpaqueToken(prefix?, numBytes?)`

Genera un token criptográficamente aleatorio codificado en `base64url`, opcionalmente precedido por `<prefix>_`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `prefix` | `string` | `"tok"` | Prefijo identificador del token (si es `""`, omite el prefijo y el guion bajo). |
| `numBytes` | `number` | `32` | Cantidad de bytes aleatorios generados con `crypto.randomBytes`. |

#### Ejemplo práctico

```ts
import { timingSafeStringEqual, hashSha256, generateOpaqueToken } from "@co-company/utils/node";

const apiKey = generateOpaqueToken(
    "co_live", // Prefijo descriptivo para identificación rápida
    32, // 256 bits de entropía aleatoria
); // ej. "co_live_9xK3..."

const storedHash = hashSha256(apiKey); // Hash SHA-256 hex para guardar en base de datos
const valid = timingSafeStringEqual(hashSha256(apiKey), storedHash); // Comparación segura -> true
```

---

## 2. Contraseñas con `scrypt` (`index.ts`)

### `hashPassword(plainPassword)` y `verifyPassword(plainPassword, storedHash)`

- `hashPassword` genera una sal aleatoria de 16 bytes (32 caracteres hex) y deriva 64 bytes con `scrypt`, devolviendo `"scrypt:<saltHex>:<derivedHex>"`.
- `verifyPassword` recalcula la derivación usando la sal almacenada y la compara con `timingSafeEqual`. Devuelve `false` ante formatos inválidos.

| Función | Parámetros | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `hashPassword(plainPassword)` | `plainPassword: string` | *(obligatorio)* | `Promise<string>` | Deriva y formatea el hash seguro de la contraseña. |
| `verifyPassword(plainPassword, storedHash)` | `plainPassword: string`, `storedHash: string` | *(obligatorios)* | `Promise<boolean>` | Verifica la contraseña contra el hash almacenado en tiempo constante. |

#### Ejemplo práctico

```ts
import { hashPassword, verifyPassword } from "@co-company/utils/node";

const stored = await hashPassword("MiClaveSegura#2026"); // Genera "scrypt:<salt>:<hash>"
const ok = await verifyPassword("MiClaveSegura#2026", stored); // -> true
const wrong = await verifyPassword("otra-clave", stored); // -> false
```

---

## 3. Cifrado autenticado AES-256-GCM (`index.ts`)

### `deriveAes256Key(rawKey)`, `encryptAesGcm(plaintext, key)`, `decryptAesGcm(encoded, key)`

- `deriveAes256Key`: convierte una clave hexadecimal de 64 caracteres directamente en un `Buffer` de 32 bytes, o aplica SHA-256 a cualquier frase de paso arbitraria.
- `encryptAesGcm`: cifra UTF-8 con IV aleatorio de 12 bytes y etiqueta de autenticación de 16 bytes, devolviendo `base64url([iv, tag, ciphertext])`. Lanza `Error` si `key.length !== 32`.
- `decryptAesGcm`: descifra y valida la etiqueta de autenticación; devuelve `null` si la clave no mide 32 bytes, el formato es inválido o el texto fue alterado.

| Función | Parámetros | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `deriveAes256Key(rawKey)` | `rawKey: string` | *(obligatorio)* | `Buffer` | Obtiene una clave exacta de 32 bytes para AES-256. |
| `encryptAesGcm(plaintext, key)` | `plaintext: string`, `key: Buffer` | *(obligatorios)* | `string` | Cifra y autentica `plaintext` devolviendo `base64url`. |
| `decryptAesGcm(encoded, key)` | `encoded: string`, `key: Buffer` | *(obligatorios)* | `string \| null` | Descifra el payload o devuelve `null` si falla la autenticación. |

#### Ejemplo práctico

```ts
import { deriveAes256Key, encryptAesGcm, decryptAesGcm } from "@co-company/utils/node";

const key = deriveAes256Key("frase-secreta-de-cifrado"); // Deriva exactamente 32 bytes vía SHA-256
const token = encryptAesGcm("secreto-oauth-refresh-token", key); // Cifrado autenticado base64url
const plain = decryptAesGcm(token, key); // -> "secreto-oauth-refresh-token"
```

---

## 4. JWT HS256 sin dependencias (`index.ts`)

### Tipos: `JwtPayload` y `VerifyJwtOptions`

| Tipo / Propiedad | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `JwtPayload.sub` | `string` | `undefined` | Sujeto del token (ID de usuario o servicio). |
| `JwtPayload.iss` | `string` | `undefined` | Emisor del token. |
| `JwtPayload.aud` | `string \| readonly string[]` | `undefined` | Audiencia o lista de audiencias permitidas. |
| `JwtPayload.exp` | `number` | `undefined` | Expiración en segundos Unix. |
| `JwtPayload.iat` | `number` | `undefined` | Fecha de emisión en segundos Unix. |
| `VerifyJwtOptions.issuer` | `string` | `undefined` | Si se define, exige que `payload.iss === issuer`. |
| `VerifyJwtOptions.audience` | `string` | `undefined` | Si se define, exige que `payload.aud` coincida o contenga `audience`. |
| `VerifyJwtOptions.clockSkewSeconds` | `number` | `0` | Tolerancia en segundos añadida a `payload.exp` al verificar vencimiento con `Temporal.Now.instant()`. |

### Funciones JWT

| Función | Parámetros | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `base64UrlEncode(input)` | `input: string \| Buffer` | *(obligatorio)* | `string` | Codifica en Base64URL sin relleno. |
| `base64UrlDecode(input)` | `input: string` | *(obligatorio)* | `string` | Decodifica Base64URL a cadena UTF-8. |
| `signJwtHs256(payload, secret)` | `payload: JwtPayload`, `secret: string` | *(obligatorios)* | `string` | Firma un JWT con `{ alg: "HS256", typ: "JWT" }` usando HMAC-SHA256. |
| `decodeJwtPayload(token)` | `token: string` | *(obligatorio)* | `JwtPayload \| null` | Decodifica el payload sin verificar la firma; devuelve `null` si está mal formado. |
| `decodeJwtExp(token)` | `token: string` | *(obligatorio)* | `number \| null` | Extrae el claim numérico finito `exp` o `null`. |
| `isJwtExpired(token, skewSeconds?)` | `token: string`, `skewSeconds?: number` | `skewSeconds = 30` | `boolean` | Comprueba si `exp <= nowSeconds + skewSeconds` usando `Temporal.Now.instant()`. Si no tiene `exp`, devuelve `false`. |
| `verifyJwtHs256(token, secret, options?)` | `token: string`, `secret: string`, `options?: VerifyJwtOptions` | `options = {}` | `JwtPayload \| null` | Valida estructura, `alg === "HS256"`, firma en tiempo constante, expiración (`Temporal`), `issuer` y `audience`. Devuelve `null` ante cualquier fallo. |

#### Ejemplo práctico

```ts
import { signJwtHs256, verifyJwtHs256, isJwtExpired } from "@co-company/utils/node";

const nowSec = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);
const secret = "hs256-signing-secret";

const jwt = signJwtHs256(
    {
        sub: "usr_101", // Identificador del usuario
        iss: "co-auth", // Emisor del token
        aud: "co-api", // Audiencia destinataria
        iat: nowSec, // Emitido ahora (Temporal)
        exp: nowSec + 900, // Expira en 15 minutos
    },
    secret, // Clave HMAC compartida
);

const expiredSoon = isJwtExpired(jwt, 30); // false (quedan ~870 s)
const claims = verifyJwtHs256(
    jwt, // Token recibido
    secret, // Clave HMAC
    {
        issuer: "co-auth", // Exige emisor exacto
        audience: "co-api", // Exige audiencia exacta
        clockSkewSeconds: 5, // Tolerancia de reloj de 5 segundos
    },
);
```

---

## 5. Saneamiento de IP, protección contra *Path Traversal* y *Magic Bytes* (`index.ts`)

### `sanitizeIpAddress(raw)`

Extrae una dirección IPv4 o IPv6 válida (compatible con PostgreSQL `INET`) a partir de cadenas como `x-forwarded-for`, IPv6 entre corchetes `[::1]:8080` o `ipv4:puerto`. Devuelve `null` si no es una IP válida.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined \| null` | *(obligatorio)* | Cadena cruda de dirección de red. |

### `resolveSafeSubpath(baseDir, ...segments)`

Resuelve segmentos de ruta estrictamente dentro de `baseDir`. Devuelve `null` si la ruta apunta al propio `baseDir` o intenta escapar de él mediante *path traversal* (`../`).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `baseDir` | `string` | *(obligatorio)* | Directorio raíz permitido. |
| `...segments` | `string[]` | *(obligatorio)* | Subrutas relativas a resolver dentro de `baseDir`. |

### `detectFileMimeByMagicBytes(buffer)` y `DetectedMagicMime`

Inspecciona los primeros bytes reales del archivo (*magic bytes*) para identificar `"application/pdf" | "image/png" | "image/jpeg" | "image/webp"`, devolviendo `null` si no coincide con ninguno.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `buffer` | `Uint8Array` | *(obligatorio)* | Bytes binarios del archivo subido. |

#### Ejemplo práctico

```ts
import {
    sanitizeIpAddress,
    resolveSafeSubpath,
    detectFileMimeByMagicBytes,
} from "@co-company/utils/node";

const ip = sanitizeIpAddress("[2001:db8::1]:443, 10.0.0.1"); // -> "2001:db8::1"
const safePath = resolveSafeSubpath("/srv/uploads", "invoices", "2026/fac-1.pdf"); // Ruta segura dentro de /srv/uploads
const blockedPath = resolveSafeSubpath("/srv/uploads", "../etc/passwd"); // -> null (bloqueado)

const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const detected = detectFileMimeByMagicBytes(pngHeader); // -> "image/png"
```

---

## 6. Almacenamiento de archivos (`InMemoryFileStorage`, `LocalFileStorage`) (`index.ts`)

### Opciones: `FileStorageOptions<TCategory>` y `LocalFileStorageOptions<TCategory>`

| Propiedad | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `publicBaseUrl` | `string` | `""` | URL base antepuesta a la ruta pública (ej. `"https://cdn.co-company.com"`). |
| `publicPrefix` | `string` | `"/uploads/public"` | Prefijo de ruta usado para construir y extraer URLs públicas. |
| `publicCategories` | `ReadonlySet<TCategory>` | `undefined` | Categorías cuyos archivos generan `publicUrl`; las demás devuelven `publicUrl: null`. |
| `baseDir` *(solo `LocalFileStorageOptions`)* | `string` | *(obligatorio)* | Directorio local donde se guardan los archivos (protegido con `resolveSafeSubpath`). |

### Clases `InMemoryFileStorage<TCategory>` y `LocalFileStorage<TCategory>`

Ambas implementan `IFileStorage<TCategory>`: `save(input)`, `read(storageKey)`, `exists(storageKey)`, `delete(storageKey)` y `extractStorageKeyFromPublicUrl(url)`. `InMemoryFileStorage` agrega además `clear(): void`.

#### Ejemplo práctico

```ts
import { InMemoryFileStorage, LocalFileStorage } from "@co-company/utils/node";

type UploadCategory = "avatars" | "contracts";

const storage = new LocalFileStorage<UploadCategory>({
    baseDir: "./storage-data", // Directorio base seguro en disco
    publicBaseUrl: "https://files.co-company.com", // Dominio base para archivos públicos
    publicPrefix: "/public", // Prefijo de ruta pública
    publicCategories: new Set(["avatars"]), // Solo "avatars" expone publicUrl
});

const saved = await storage.save({
    category: "avatars", // Categoría pública
    originalName: "perfil.png", // Preserva extensión segura ".png"
    mimeType: "image/png",
    buffer: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
});
// saved.publicUrl -> "https://files.co-company.com/public/avatars/<uuid>.png"

const memStorage = new InMemoryFileStorage<UploadCategory>(); // Ideal para pruebas unitarias
memStorage.clear();
```

---

## 7. Runtime Helper (`index.ts`)

### `installBigIntJsonSerializer()`

Instala de forma idempotente `BigInt.prototype.toJSON` (si aún no está definido) para que `JSON.stringify` serialice valores `bigint` como cadenas sin lanzar `TypeError`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| *(ninguno)* | — | — | Habilita la serialización JSON segura de `bigint` globalmente. |

#### Ejemplo práctico

```ts
import { installBigIntJsonSerializer } from "@co-company/utils/node";

installBigIntJsonSerializer();
JSON.stringify({ epochNs: Temporal.Now.instant().epochNanoseconds });
// -> '{"epochNs":"1798143410000000000"}'
```

---

## 8. OIDC JWKS (`jwks.ts`) y Webhooks HMAC (`webhooks.ts`)

`src/node/index.ts` re-exporta todo el contenido de:
- **`src/node/jwks.ts`** (`ALLOWED_ASYMMETRIC_ALGS`, `JwksIdTokenVerifier`, `AllowedAsymmetricAlg`, `OidcIssuerConfig`, `JwkKey`, `VerifiedOidcClaims`, `JwksVerifierOptions`) — consulta [src/oidc/README.md](../oidc/README.md) para tablas detalladas de cada opción y ejemplo completo.
- **`src/node/webhooks.ts`** (`signWebhookPayload`, `verifyWebhookSignature`, `SignedWebhookHeaders`, `VerifyWebhookSignatureInput`, `WebhookVerificationResult`) — consulta [src/webhooks/README.md](../webhooks/README.md) para tablas detalladas de cada opción y ejemplo completo.

### Resumen rápido de parámetros (`jwks.ts` y `webhooks.ts`)

| Símbolo | Parámetros / Configuración clave | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `new JwksIdTokenVerifier(options)` | `issuers`, `allowedAlgs`, `clockSkewSeconds`, `cacheTtlSeconds`, `fetchImpl` | `allowedAlgs = ["RS256", "ES256"]`, `clockSkewSeconds = 60`, `cacheTtlSeconds = 300`, `fetchImpl = globalThis.fetch` | Verifica ID Tokens OIDC asimétricos (`RS256`, `ES256`, `PS256`) con caché JWKS y refresco automático ante `kid` nuevo. |
| `verifier.verifyIdToken(idToken, opts?)` | `idToken: string`, `opts?: { expectedNonce?: string }` | `opts = undefined` | Valida firma, emisor, audiencia, `exp`/`nbf` con `Temporal` y `nonce` opcional. |
| `signWebhookPayload(rawBody, secret, timestampSeconds?)` | `rawBody: string`, `secret: string`, `timestampSeconds?: number` | `timestampSeconds = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)` | Produce `{ timestamp, signature: "sha256=..." }` sobre `${timestamp}.${rawBody}`. |
| `verifyWebhookSignature(input)` | `rawBody`, `secret`, `timestampHeader`, `signatureHeader`, `toleranceSeconds?`, `nowSeconds?` | `toleranceSeconds = 300`, `nowSeconds = now (Temporal)` | Verifica ventana anti-replay y firma HMAC-SHA256 en tiempo constante. |

#### Ejemplo combinado (`jwks.ts` + `webhooks.ts` desde `@co-company/utils/node`)

```ts
import {
    JwksIdTokenVerifier,
    signWebhookPayload,
    verifyWebhookSignature,
} from "@co-company/utils/node";

// Firma y verificación de webhook
const body = JSON.stringify({ event: "user.verified", at: Temporal.Now.instant().toString() });
const signed = signWebhookPayload(body, "whsec_demo");
const verification = verifyWebhookSignature({
    rawBody: body,
    secret: "whsec_demo",
    timestampHeader: signed.timestamp,
    signatureHeader: signed.signature,
    toleranceSeconds: 300,
});

// Verificador OIDC JWKS
const oidcVerifier = new JwksIdTokenVerifier({
    issuers: [
        {
            issuer: "https://idp.co-company.com",
            audience: "co-backend",
            jwksUri: "https://idp.co-company.com/.well-known/jwks.json",
        },
    ],
    allowedAlgs: ["RS256", "PS256"],
    clockSkewSeconds: 60,
    cacheTtlSeconds: 300,
});
```
