> **Idioma:** [English](./oidc.md) | **Español** · [README del paquete](../../README.es.md)

# Verificador de ID Tokens OIDC / JWKS (`@co-company/utils/oidc`)

Verificador de ID Tokens de OpenID Connect (OIDC) sin dependencias externas, basado en `node:crypto` y TC39 `Temporal`. Exige estrictamente algoritmos asimétricos (`RS256`, `ES256`, `PS256`), admite múltiples emisores para rotación sin tiempo de inactividad y almacena en caché las respuestas JWKS en una caché acotada por instancia con deduplicación de peticiones en vuelo y enfriamiento (*cooldown*) ante `kid` desconocidos.

> **Requisito de entorno:** Node.js `>=26.0.0` (con TC39 `Temporal`). Estos símbolos también se reexportan desde [`@co-company/utils/node`](./node.es.md).

```ts
import {
    ALLOWED_ASYMMETRIC_ALGS,
    JwksIdTokenVerifier,
    type AllowedAsymmetricAlg,
    type OidcIssuerConfig,
    type JwkKey,
    type VerifiedOidcClaims,
    type JwksVerifierOptions,
} from "@co-company/utils/oidc";
```

---

## 1. Descripción General y Cuándo Usarlo

Verificar ID Tokens OIDC emitidos por proveedores de identidad (como Keycloak, Auth0, Google o Entra ID) exige validar la estructura del JWT, rechazar algoritmos simétricos o sin firma (`HS256`, `none`), comprobar `iss`, `aud`, `exp`, `nbf` y el `nonce` opcional, obtener y cachear las claves JWKS del emisor y verificar criptográficamente la firma asimétrica.

`JwksIdTokenVerifier` realiza todas estas comprobaciones sin dependencias externas de JWT/JWKS y lanza errores estructurados `AppError.unauthorized(...)` (HTTP `401`, código `"UNAUTHORIZED"`) de `@co-company/utils/errors` ante cualquier fallo.

### Cuándo usarlo

- **Gateways y backends API:** Valida ID Tokens OIDC procedentes de uno o varios proveedores de identidad confiables.
- **Rotación sin caída de emisores/claves:** Configura múltiples `OidcIssuerConfig` en paralelo; un `kid` desconocido provoca una única actualización JWKS protegida por enfriamiento.
- **Endpoints de alta concurrencia:** La deduplicación en vuelo garantiza que peticiones simultáneas hacia la misma `jwksUri` compartan una única llamada HTTP (con timeout `AbortSignal.timeout(8_000)` de 8 segundos).

### Cuándo no usarlo

- Para JWT simétricos internos HS256, utiliza `signJwtHs256` y `verifyJwtHs256` desde [`@co-company/utils/node`](./node.es.md).

---

## 2. Referencia Completa de la API

### Constantes y Tipos

#### `ALLOWED_ASYMMETRIC_ALGS`

```ts
export const ALLOWED_ASYMMETRIC_ALGS = ["RS256", "ES256", "PS256"] as const;
```

#### `AllowedAsymmetricAlg`

```ts
export type AllowedAsymmetricAlg = (typeof ALLOWED_ASYMMETRIC_ALGS)[number];
// "RS256" | "ES256" | "PS256"
```

### Interfaces

#### `OidcIssuerConfig`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :--- | :--- |
| `issuer` | `readonly string` | Sí | Claim `iss` esperado. Se eliminan las barras finales tanto en `issuer` como en `claims.iss` al comparar. |
| `audience` | `readonly string` | Sí | Valor esperado en `aud` (coincidencia exacta de cadena o inclusión en arreglo). |
| `jwksUri` | `readonly string` | Sí | Endpoint HTTPS que devuelve un JSON Web Key Set (`{ keys: JwkKey[] }`). |

#### `JwkKey`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :--- | :--- |
| `kty` | `readonly string` | Sí | Tipo de clave (`"RSA"` para `RS256`/`PS256`, `"EC"` para `ES256`). |
| `kid` | `readonly string \| undefined` | No | ID de clave comparado con el `kid` de la cabecera JWT cuando ambos están presentes. |
| `use` | `readonly string \| undefined` | No | Si está definido, debe ser `"sig"`. |
| `alg` | `readonly string \| undefined` | No | Si está definido, debe coincidir con `alg` de la cabecera JWT. |
| `n` | `readonly string \| undefined` | No | Módulo RSA (`base64url`). |
| `e` | `readonly string \| undefined` | No | Exponente RSA (`base64url`). |
| `crv` | `readonly string \| undefined` | No | Curva EC (debe ser `"P-256"` para `ES256`). |
| `x` | `readonly string \| undefined` | No | Coordenada `x` EC (`base64url`). |
| `y` | `readonly string \| undefined` | No | Coordenada `y` EC (`base64url`). |
| `[key: string]` | `readonly unknown` | No | Propiedades JWK adicionales reenviadas a `node:crypto.createPublicKey`. |

#### `VerifiedOidcClaims`

| Propiedad | Tipo | Requerida | Descripción |
| :--- | :--- | :--- | :--- |
| `iss` | `readonly string` | Sí | Identificador de emisor verificado. |
| `sub` | `readonly string` | Sí | Identificador de sujeto no vacío. |
| `aud` | `readonly string \| readonly string[]` | Sí | Claim de audiencia que contiene `issuerConfig.audience`. |
| `exp` | `readonly number` | Sí | Timestamp Unix de expiración finito (segundos). |
| `iat` | `readonly number \| undefined` | No | Timestamp Unix de emisión (segundos). |
| `nbf` | `readonly number \| undefined` | No | Timestamp Unix *not-before* (segundos). |
| `nonce` | `readonly string \| undefined` | No | Claim `nonce` (se verifica si se proporciona `opts.expectedNonce`). |
| `email` | `readonly string \| undefined` | No | Claim estándar OIDC de correo. |
| `email_verified` | `readonly boolean \| undefined` | No | Bandera estándar OIDC de verificación de correo. |
| `name` | `readonly string \| undefined` | No | Nombre para mostrar estándar OIDC. |
| `preferred_username` | `readonly string \| undefined` | No | Nombre de usuario estándar OIDC. |
| `[key: string]` | `readonly unknown` | No | Claims adicionales específicos del emisor. |

#### `JwksVerifierOptions`

| Opción | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `issuers` | `readonly OidcIssuerConfig[]` | Requerida | Configuraciones de emisores confiables. |
| `allowedAlgs` | `readonly AllowedAsymmetricAlg[] \| undefined` | `["RS256", "ES256"]` | Algoritmos asimétricos permitidos. Nota: `"PS256"` está en `ALLOWED_ASYMMETRIC_ALGS`, pero **debe habilitarse explícitamente** en `allowedAlgs`. |
| `clockSkewSeconds` | `readonly number \| undefined` | `60` | Tolerancia de reloj (segundos) para `exp` y `nbf`. Normalizado a número finito no negativo (`undefined`/no finito → `60`, negativo → `0`). |
| `cacheTtlSeconds` | `readonly number \| undefined` | `300` | TTL de la caché JWKS en segundos por `jwksUri`. Normalizado a número finito no negativo. |
| `minRefreshIntervalSeconds` | `readonly number \| undefined` | `30` | Enfriamiento mínimo entre recargas forzadas de JWKS ante un `kid` desconocido. Normalizado a número finito no negativo. |
| `maxCacheEntries` | `readonly number \| undefined` | `64` | Máximo de `jwksUri` distintas en caché (desaloja la entrada más antigua al llenarse). Normalizado a entero finito `>= 1`. |
| `fetchImpl` | `typeof fetch \| undefined` | `globalThis.fetch` | Implementación personalizada de `fetch` para pruebas, proxies o agentes TLS. |

### Clase: `JwksIdTokenVerifier`

`new JwksIdTokenVerifier(options: JwksVerifierOptions)`

| Miembro | Firma | Tipo de retorno | Notas |
| :--- | :--- | :--- | :--- |
| `JwksIdTokenVerifier.clearCache` (estático) | `()` | `void` | Incrementa un contador global de generación para que cada instancia limpie sus mapas `cache` e `inFlight` en su siguiente consulta JWKS. |
| `clearCache` (instancia) | `()` | `void` | Limpia de inmediato los mapas `cache` e `inFlight` de esta instancia. |
| `verifyIdToken` | `(idToken: string, opts?: { readonly expectedNonce?: string \| undefined })` | `Promise<{ readonly claims: VerifiedOidcClaims; readonly issuerConfig: OidcIssuerConfig }>` | Aplica `trim()` a `idToken`, valida estructura, algoritmo, claims, `nonce` (si se indica) y verifica la firma contra claves cacheadas o recargadas. Lanza `AppError` (HTTP `401`, código `"UNAUTHORIZED"`) si falla. |

### Detalles de verificación de algoritmos y selección de claves

- **`RS256`:** Requiere `kty === "RSA"`. Verifica con `crypto.verify("RSA-SHA256", ...)`.
- **`PS256`:** Requiere `kty === "RSA"`. Verifica con `crypto.verify("RSA-SHA256", ..., { padding: 6 /* RSA_PKCS1_PSS_PADDING */, saltLength: 32 })`.
- **`ES256`:** Requiere `kty === "EC"` y `crv === "P-256"`. Verifica con `crypto.verify("SHA256", ..., { dsaEncoding: "ieee-p1363" })`.
- **Consulta JWKS:** `GET` con encabezado `Accept: "application/json"` y `signal: AbortSignal.timeout(8_000)`. Se descartan elementos que no sean objetos con `kty` de tipo `string`.

### Errores exactos lanzados (`AppError.unauthorized`, HTTP `401`)

| Condición | Mensaje exacto |
| :--- | :--- |
| El token no se divide en 3 segmentos no vacíos | `"Malformed OIDC ID token"` |
| Cabecera o payload no se decodifican como objeto JSON plano | `"Unable to decode OIDC ID token segments"` |
| `alg` no está en `["RS256", "ES256", "PS256"]` | `` `Rejected OIDC token algorithm "${alg \|\| "none"}"` `` |
| `alg` es válido asimétricamente pero está excluido por `allowedAlgs` | `` `OIDC algorithm "${typedAlg}" is not permitted by configuration` `` |
| Falta `iss`, falta `sub` o `sub` está vacío | `"OIDC token missing required iss or sub claim"` |
| Ningún `OidcIssuerConfig` coincide con `claims.iss` (sin `/` final) | `` `Untrusted OIDC issuer "${claims.iss}"` `` |
| `claims.aud` no coincide ni incluye `issuerConfig.audience` | `"OIDC token audience mismatch"` |
| `exp` no es numérico/finito o `nowSec > claims.exp + clockSkewSeconds` | `"OIDC token has expired"` |
| `nbf` está definido y no es numérico o finito | `"OIDC token has invalid nbf claim"` |
| `nbf` está definido y `nowSec + clockSkewSeconds < claims.nbf` | `"OIDC token is not yet valid"` |
| `opts.expectedNonce !== undefined` y `claims.nonce !== opts.expectedNonce` | `"OIDC token nonce mismatch"` |
| La respuesta HTTP de JWKS no es `ok` | `` `Failed to fetch JWKS from ${jwksUri} (HTTP ${res.status})` `` |
| El cuerpo JSON de JWKS no contiene un arreglo `keys` | `"Invalid JWKS response payload"` |
| Ninguna clave candidata verifica la firma (incluso tras recarga forzada opcional) | `"Invalid OIDC ID token signature"` |

---

## 3. Ejemplos

### Inicio rápido: Verificar un ID Token OIDC

```ts
import { JwksIdTokenVerifier } from "@co-company/utils/oidc";

const verifier = new JwksIdTokenVerifier({
    issuers: [
        {
            issuer: "https://auth.example.com/realms/main",
            audience: "co-company-web",
            jwksUri: "https://auth.example.com/realms/main/protocol/openid-connect/certs",
        },
    ],
});

export async function authenticateIdToken(idToken: string, sessionNonce: string) {
    const { claims, issuerConfig } = await verifier.verifyIdToken(idToken, {
        expectedNonce: sessionNonce,
    });

    return {
        userId: claims.sub,
        email: claims.email,
        issuer: issuerConfig.issuer,
        verifiedAt: Temporal.Now.instant().toString(),
    };
}
```

### Variante 1: Rotación multi-emisor y habilitación de `PS256`

```ts
import { ALLOWED_ASYMMETRIC_ALGS, JwksIdTokenVerifier } from "@co-company/utils/oidc";

const verifier = new JwksIdTokenVerifier({
    issuers: [
        {
            issuer: "https://auth-v2.example.com/",
            audience: "api-gateway",
            jwksUri: "https://auth-v2.example.com/.well-known/jwks.json",
        },
        {
            // Mantener el emisor anterior activo durante la migración
            issuer: "https://auth-v1.example.com",
            audience: "api-gateway",
            jwksUri: "https://auth-v1.example.com/.well-known/jwks.json",
        },
    ],
    // Habilitar PS256 explícitamente junto con RS256 y ES256
    allowedAlgs: ALLOWED_ASYMMETRIC_ALGS,
    clockSkewSeconds: 30,
    cacheTtlSeconds: 600,
    minRefreshIntervalSeconds: 15,
    maxCacheEntries: 16,
});

// Invalidar la caché en todas las instancias durante una revocación de emergencia
export function revokeCachedJwksKeys(): void {
    JwksIdTokenVerifier.clearCache();
}
```

### Variante 2: Manejo limpio de errores `AppError`

```ts
import { isAppError } from "@co-company/utils/errors";
import { JwksIdTokenVerifier } from "@co-company/utils/oidc";

const verifier = new JwksIdTokenVerifier({
    issuers: [
        {
            issuer: "https://auth.example.com",
            audience: "billing-api",
            jwksUri: "https://auth.example.com/.well-known/jwks.json",
        },
    ],
});

export async function safeVerify(rawToken: string) {
    try {
        return await verifier.verifyIdToken(rawToken);
    } catch (error) {
        if (isAppError(error)) {
            // Error 401 UNAUTHORIZED estructurado emitido por JwksIdTokenVerifier
            console.warn("OIDC rechazado", {
                statusCode: error.statusCode,
                code: error.code,
                reason: error.message,
            });
            return null;
        }
        // Error de red, timeout u otro fallo inesperado (p. ej. AbortSignal.timeout)
        throw error;
    }
}
```

### Variante 3: Pruebas unitarias determinísticas con `fetchImpl` y `node:crypto`

```ts
import { generateKeyPairSync, sign } from "node:crypto";
import { JwksIdTokenVerifier, type JwkKey } from "@co-company/utils/oidc";

const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const publicJwk: JwkKey = {
    ...(publicKey.export({ format: "jwk" }) as JwkKey),
    kid: "ec-key-2026-12",
    use: "sig",
    alg: "ES256",
};

const nowSec = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);
const header = Buffer.from(JSON.stringify({ alg: "ES256", typ: "JWT", kid: publicJwk.kid })).toString("base64url");
const payload = Buffer.from(
    JSON.stringify({
        iss: "https://issuer.test",
        sub: "user-42",
        aud: "test-app",
        iat: nowSec,
        exp: nowSec + 300,
    }),
).toString("base64url");

const signingInput = `${header}.${payload}`;
const sig = sign("SHA256", Buffer.from(signingInput), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
}).toString("base64url");
const idToken = `${signingInput}.${sig}`;

const verifier = new JwksIdTokenVerifier({
    issuers: [
        {
            issuer: "https://issuer.test",
            audience: "test-app",
            jwksUri: "https://issuer.test/.well-known/jwks.json",
        },
    ],
    fetchImpl: async () =>
        new Response(JSON.stringify({ keys: [publicJwk] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
        }),
});

const verified = await verifier.verifyIdToken(idToken);
console.log(verified.claims.sub); // "user-42"
```
