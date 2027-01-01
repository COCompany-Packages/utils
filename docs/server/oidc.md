> **Language:** **English** | [Español](./oidc.es.md) · [Package README](../../README.md)

# OIDC / JWKS ID Token Verifier (`@co-company/utils/oidc`)

Zero-dependency OpenID Connect (OIDC) ID Token verifier powered by Node.js `node:crypto` and TC39 `Temporal`. Strictly enforces asymmetric signing algorithms (`RS256`, `ES256`, `PS256`), supports multi-issuer configurations for zero-downtime rotation, and caches JWKS responses in a bounded instance cache with in-flight deduplication and cooldown-protected key refresh on unknown `kid`.

> **Runtime requirement:** Node.js `>=26.0.0` (with TC39 `Temporal`). These symbols are also re-exported from [`@co-company/utils/node`](./node.md).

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

## 1. Overview & When to Use It

Verifying OIDC ID tokens from identity providers (such as Keycloak, Auth0, Google, or Entra ID) requires checking JWT structure, rejecting symmetric/unsigned algorithms (`HS256`, `none`), validating `iss`, `aud`, `exp`, `nbf`, and optional `nonce`, fetching and caching the issuer's JWKS keys, and verifying the asymmetric cryptographic signature.

`JwksIdTokenVerifier` performs all of these checks with zero third-party JWT/JWKS dependencies and throws structured `AppError.unauthorized(...)` (HTTP `401`, code `"UNAUTHORIZED"`) errors from `@co-company/utils/errors` on every failure.

### When to Use It

- **API gateways & backends:** Validate OIDC ID tokens issued by one or more trusted identity providers.
- **Zero-downtime issuer/key rotation:** Configure multiple `OidcIssuerConfig` entries simultaneously; unknown `kid` values trigger a single cooldown-protected JWKS refresh.
- **High-concurrency endpoints:** In-flight deduplication ensures concurrent requests with the same `jwksUri` share a single outbound HTTP fetch (with an 8-second `AbortSignal.timeout(8_000)` timeout).

### When Not to Use It

- For internally issued symmetric HS256 JWTs, use `signJwtHs256` and `verifyJwtHs256` from [`@co-company/utils/node`](./node.md).

---

## 2. Complete API Reference

### Constants & Types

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

| Property | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `issuer` | `readonly string` | Yes | Expected `iss` claim. Trailing slashes are stripped on both `issuer` and `claims.iss` during matching. |
| `audience` | `readonly string` | Yes | Expected `aud` claim value (matches exact string or inclusion in string array). |
| `jwksUri` | `readonly string` | Yes | HTTPS endpoint returning a JSON Web Key Set (`{ keys: JwkKey[] }`). |

#### `JwkKey`

| Property | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `kty` | `readonly string` | Yes | Key type (`"RSA"` for `RS256`/`PS256`, `"EC"` for `ES256`). |
| `kid` | `readonly string \| undefined` | No | Key ID matched against the JWT header `kid` when both are present. |
| `use` | `readonly string \| undefined` | No | When defined, must equal `"sig"`. |
| `alg` | `readonly string \| undefined` | No | When defined, must equal the JWT header `alg`. |
| `n` | `readonly string \| undefined` | No | RSA modulus (base64url). |
| `e` | `readonly string \| undefined` | No | RSA exponent (base64url). |
| `crv` | `readonly string \| undefined` | No | EC curve name (must be `"P-256"` for `ES256`). |
| `x` | `readonly string \| undefined` | No | EC x-coordinate (base64url). |
| `y` | `readonly string \| undefined` | No | EC y-coordinate (base64url). |
| `[key: string]` | `readonly unknown` | No | Additional JWK fields passed through to `node:crypto.createPublicKey`. |

#### `VerifiedOidcClaims`

| Property | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `iss` | `readonly string` | Yes | Verified issuer identifier. |
| `sub` | `readonly string` | Yes | Non-empty subject identifier. |
| `aud` | `readonly string \| readonly string[]` | Yes | Audience claim containing `issuerConfig.audience`. |
| `exp` | `readonly number` | Yes | Finite Unix expiration timestamp (seconds). |
| `iat` | `readonly number \| undefined` | No | Issued-at Unix timestamp (seconds). |
| `nbf` | `readonly number \| undefined` | No | Not-before Unix timestamp (seconds). |
| `nonce` | `readonly string \| undefined` | No | Nonce claim (verified if `opts.expectedNonce` is passed). |
| `email` | `readonly string \| undefined` | No | Standard OIDC email claim. |
| `email_verified` | `readonly boolean \| undefined` | No | Standard OIDC email verification flag. |
| `name` | `readonly string \| undefined` | No | Standard OIDC display name claim. |
| `preferred_username` | `readonly string \| undefined` | No | Standard OIDC username claim. |
| `[key: string]` | `readonly unknown` | No | Additional issuer-specific claims. |

#### `JwksVerifierOptions`

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `issuers` | `readonly OidcIssuerConfig[]` | Required | Trusted issuer definitions. |
| `allowedAlgs` | `readonly AllowedAsymmetricAlg[] \| undefined` | `["RS256", "ES256"]` | Permitted asymmetric algorithms. Note that `"PS256"` is supported by `ALLOWED_ASYMMETRIC_ALGS` but **must be explicitly enabled** in `allowedAlgs`. |
| `clockSkewSeconds` | `readonly number \| undefined` | `60` | Clock skew tolerance (seconds) for `exp` and `nbf`. Normalized to finite non-negative number (`undefined`/non-finite → `60`, negative → `0`). |
| `cacheTtlSeconds` | `readonly number \| undefined` | `300` | JWKS cache TTL in seconds per `jwksUri`. Normalized to finite non-negative number. |
| `minRefreshIntervalSeconds` | `readonly number \| undefined` | `30` | Minimum cooldown between forced JWKS refreshes on unknown `kid`. Normalized to finite non-negative number. |
| `maxCacheEntries` | `readonly number \| undefined` | `64` | Maximum distinct `jwksUri` entries kept in the instance cache (evicts oldest entry when full). Normalized to finite integer `>= 1`. |
| `fetchImpl` | `typeof fetch \| undefined` | `globalThis.fetch` | Custom `fetch` implementation for testing, proxies, or custom TLS agents. |

### Class: `JwksIdTokenVerifier`

`new JwksIdTokenVerifier(options: JwksVerifierOptions)`

| Member | Signature | Return Type | Notes |
| :--- | :--- | :--- | :--- |
| `JwksIdTokenVerifier.clearCache` (static) | `()` | `void` | Increments a global generation counter so every instance clears its `cache` and `inFlight` maps lazily on its next JWKS lookup. |
| `clearCache` (instance) | `()` | `void` | Immediately clears this instance's JWKS `cache` and `inFlight` maps. |
| `verifyIdToken` | `(idToken: string, opts?: { readonly expectedNonce?: string \| undefined })` | `Promise<{ readonly claims: VerifiedOidcClaims; readonly issuerConfig: OidcIssuerConfig }>` | Trims `idToken`, validates structure, header algorithm, claims, nonce (if provided), and verifies the signature against cached or refreshed JWKS keys. Throws `AppError` (HTTP `401`, code `"UNAUTHORIZED"`) on any failure. |

### Algorithm Verification & Key-Matching Details

- **`RS256`:** Requires `kty === "RSA"`. Verifies with `crypto.verify("RSA-SHA256", ...)`.
- **`PS256`:** Requires `kty === "RSA"`. Verifies with `crypto.verify("RSA-SHA256", ..., { padding: 6 /* RSA_PKCS1_PSS_PADDING */, saltLength: 32 })`.
- **`ES256`:** Requires `kty === "EC"` and `crv === "P-256"`. Verifies with `crypto.verify("SHA256", ..., { dsaEncoding: "ieee-p1363" })`.
- **JWKS fetch:** `GET` with header `Accept: "application/json"` and `signal: AbortSignal.timeout(8_000)`. Non-object keys or keys without string `kty` are filtered out.

### Exact Thrown Errors (`AppError.unauthorized`, HTTP `401`)

| Condition | Exact Message |
| :--- | :--- |
| Token does not split into 3 non-empty segments | `"Malformed OIDC ID token"` |
| Header or payload cannot be decoded as a plain JSON object | `"Unable to decode OIDC ID token segments"` |
| Header `alg` is not in `["RS256", "ES256", "PS256"]` | `` `Rejected OIDC token algorithm "${alg \|\| "none"}"` `` |
| Header `alg` is valid asymmetrically but excluded by `allowedAlgs` | `` `OIDC algorithm "${typedAlg}" is not permitted by configuration` `` |
| Missing `iss`, missing `sub`, or blank `sub` | `"OIDC token missing required iss or sub claim"` |
| No `OidcIssuerConfig` matches `claims.iss` (trailing `/` ignored) | `` `Untrusted OIDC issuer "${claims.iss}"` `` |
| `claims.aud` does not match/include `issuerConfig.audience` | `"OIDC token audience mismatch"` |
| `exp` is non-numeric, non-finite, or `nowSec > claims.exp + clockSkewSeconds` | `"OIDC token has expired"` |
| `nbf` is defined and non-numeric or non-finite | `"OIDC token has invalid nbf claim"` |
| `nbf` is defined and `nowSec + clockSkewSeconds < claims.nbf` | `"OIDC token is not yet valid"` |
| `opts.expectedNonce !== undefined` and `claims.nonce !== opts.expectedNonce` | `"OIDC token nonce mismatch"` |
| JWKS HTTP response is not `ok` | `` `Failed to fetch JWKS from ${jwksUri} (HTTP ${res.status})` `` |
| JWKS JSON body does not contain an array `keys` field | `"Invalid JWKS response payload"` |
| No candidate JWK verifies the signature (including after optional forced refresh) | `"Invalid OIDC ID token signature"` |

---

## 3. Examples

### Quick Start: Verify an OIDC ID Token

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

### Variant 1: Multi-Issuer Rotation & Enabling `PS256`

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
            // Keep legacy issuer active during migration window
            issuer: "https://auth-v1.example.com",
            audience: "api-gateway",
            jwksUri: "https://auth-v1.example.com/.well-known/jwks.json",
        },
    ],
    // Explicitly opt in to PS256 alongside RS256 and ES256
    allowedAlgs: ALLOWED_ASYMMETRIC_ALGS,
    clockSkewSeconds: 30,
    cacheTtlSeconds: 600,
    minRefreshIntervalSeconds: 15,
    maxCacheEntries: 16,
});

// Clear cache across all verifier instances during an emergency key revocation
export function revokeCachedJwksKeys(): void {
    JwksIdTokenVerifier.clearCache();
}
```

### Variant 2: Handling `AppError` Failures Cleanly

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
            // Structured 401 UNAUTHORIZED from JwksIdTokenVerifier
            console.warn("OIDC rejected", {
                statusCode: error.statusCode,
                code: error.code,
                reason: error.message,
            });
            return null;
        }
        // Network/timeout/unexpected fetch error (e.g., AbortSignal.timeout)
        throw error;
    }
}
```

### Variant 3: Deterministic Unit Testing with Custom `fetchImpl` & `node:crypto`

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
