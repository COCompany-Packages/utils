# `@co-company/utils/oidc`

Punto de entrada dedicado para la verificación criptográfica sin dependencias de **OIDC ID Tokens** mediante **JWKS** en Node.js (`node:crypto`) y TC39 `Temporal`. Re-exporta íntegramente `src/node/jwks.ts`.

- Exige exclusivamente algoritmos asimétricos seguros (`RS256`, `ES256`, `PS256`) y rechaza `HS256` o `none`.
- Soporta múltiples emisores (*issuers*) simultáneamente para rotaciones sin tiempo de inactividad.
- Cachea las claves JWKS por `jwksUri` con TTL configurable y refresca automáticamente una vez si aparece un `kid` desconocido.

## Importación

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

## Constantes y tipos exportados

### `ALLOWED_ASYMMETRIC_ALGS` y `AllowedAsymmetricAlg`

- `ALLOWED_ASYMMETRIC_ALGS`: tupla de solo lectura `["RS256", "ES256", "PS256"] as const`.
- `AllowedAsymmetricAlg`: tipo unión `"RS256" | "ES256" | "PS256"`.

### `OidcIssuerConfig`

Configuración de confianza de un proveedor de identidad OIDC.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `issuer` | `string` | *(obligatorio)* | URL del emisor esperada en el claim `iss` (la comparación ignora barras `/` finales). |
| `audience` | `string` | *(obligatorio)* | Audiencia esperada en el claim `aud` (el `client_id` de tu aplicación). |
| `jwksUri` | `string` | *(obligatorio)* | Endpoint HTTPS desde el cual se descargan las claves públicas en formato JWKS (`{ keys: [...] }`). |

### `JwkKey`

Representación tipada de una clave pública JWK (`kty`, `kid?`, `use?`, `alg?`, parámetros RSA `n`/`e`, parámetros EC `crv`/`x`/`y` y propiedades adicionales).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `kty` | `string` | *(obligatorio)* | Tipo de clave (`"RSA"` para `RS256`/`PS256`, `"EC"` para `ES256`). |
| `kid` | `string \| undefined` | `undefined` | Identificador de clave para emparejar con el encabezado `kid` del JWT. |
| `use` | `string \| undefined` | `undefined` | Uso declarado; si está presente debe ser `"sig"` para considerarse candidata. |
| `alg` | `string \| undefined` | `undefined` | Algoritmo asociado opcional. |
| `n`, `e` | `string \| undefined` | `undefined` | Módulo y exponente en base64url para claves RSA. |
| `crv`, `x`, `y` | `string \| undefined` | `undefined` | Curva y coordenadas en base64url para claves elípticas (EC). |

### `VerifiedOidcClaims`

Claims devueltos tras verificar firma, emisor, audiencia, vigencia temporal (`exp`/`nbf`) y `nonce` opcional: `iss`, `sub`, `aud`, `exp`, `iat?`, `nbf?`, `nonce?`, `email?`, `email_verified?`, `name?`, `preferred_username?` y claims personalizados adicionales (`[key: string]: unknown`).

### `JwksVerifierOptions`

Configuración del constructor de `JwksIdTokenVerifier`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `issuers` | `readonly OidcIssuerConfig[]` | *(obligatorio)* | Lista de emisores OIDC de confianza aceptados. |
| `allowedAlgs` | `readonly AllowedAsymmetricAlg[] \| undefined` | `["RS256", "ES256"]` | Subconjunto de algoritmos asimétricos permitidos por la configuración. |
| `clockSkewSeconds` | `number \| undefined` | `60` | Margen de tolerancia en segundos al validar `exp` y `nbf` contra `Temporal.Now.instant()`. |
| `cacheTtlSeconds` | `number \| undefined` | `300` | Tiempo de vida en segundos de la caché estática de JWKS por `jwksUri`. |
| `fetchImpl` | `typeof fetch \| undefined` | `globalThis.fetch` | Implementación personalizada de `fetch` (útil en pruebas unitarias o proxies corporativos). |

---

## Clases exportadas

### `JwksIdTokenVerifier`

Verifica ID Tokens OIDC de extremo a extremo lanzando `AppError.unauthorized` (HTTP 401) ante cualquier fallo de estructura, algoritmo no permitido, emisor desconocido, audiencia incorrecta, expiración, `nbf` futuro, `nonce` distinto o firma inválida.

#### Constructor: `new JwksIdTokenVerifier(options)`

Recibe un objeto `JwksVerifierOptions` (ver tabla superior).

#### Métodos

| Nombre | Parámetros | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `JwksIdTokenVerifier.clearCache()` | *(ninguno)* | — | `void` | Limpia la caché estática compartida de JWKS (útil en pruebas o rotaciones forzadas). |
| `verifyIdToken(idToken, opts?)` | `idToken: string`, `opts?: { readonly expectedNonce?: string \| undefined }` | `opts = undefined` | `Promise<{ readonly claims: VerifiedOidcClaims; readonly issuerConfig: OidcIssuerConfig }>` | Valida el token completo (incluyendo reintento de descarga JWKS si no coincide ninguna clave en caché) y devuelve los claims verificados junto con la configuración del emisor que lo validó. |

#### Ejemplo práctico

```ts
import { JwksIdTokenVerifier } from "@co-company/utils/oidc";

const verifier = new JwksIdTokenVerifier({
    issuers: [
        {
            issuer: "https://accounts.google.com", // Emisor OIDC de confianza
            audience: "1234567890-app.apps.googleusercontent.com", // Client ID esperado en `aud`
            jwksUri: "https://www.googleapis.com/oauth2/v3/certs", // Endpoint público de claves JWKS
        },
    ],
    allowedAlgs: ["RS256", "ES256"], // Solo permite firmas asimétricas RSA o ECDSA
    clockSkewSeconds: 60, // Permite hasta 60 s de desfase de reloj al validar exp/nbf
    cacheTtlSeconds: 300, // Cachea las claves JWKS durante 5 minutos
});

async function authenticateOidcUser(idToken: string, sessionNonce: string) {
    const { claims, issuerConfig } = await verifier.verifyIdToken(
        idToken, // JWT recibido desde el cliente tras el flujo OIDC
        {
            expectedNonce: sessionNonce, // Protege contra ataques de repetición validando el claim `nonce`
        },
    );

    const verifiedAt = Temporal.Now.instant().toString();
    return {
        subject: claims.sub,
        email: claims.email,
        issuer: issuerConfig.issuer,
        verifiedAt,
    };
}
```
