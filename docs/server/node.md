> **Language:** **English** | [Español](./node.es.md) · [Package README](../../README.md)

# Node.js Security, Crypto, JWT & Storage (`@co-company/utils/node`)

Zero-dependency Node.js server utilities built on `node:crypto`, `node:fs/promises`, `node:net`, `node:path`, and TC39 `Temporal`. Covers constant-time comparisons, SHA-256 hashing, opaque tokens, `scrypt` password hashing, AES-256-GCM authenticated encryption, HS256 JWT signing/verification, IP sanitization, path-traversal guards, magic-byte MIME detection, decoupled file storage (`InMemoryFileStorage`, `LocalFileStorage`), and `BigInt` JSON serialization. It also re-exports the webhook and OIDC/JWKS helpers.

> **Runtime requirement:** Node.js `>=26.0.0` (with TC39 `Temporal`). This subpath imports `node:*` built-ins and is intended strictly for server/CLI environments, not browsers.

```ts
import {
    // Timing-safe comparison, hashing & opaque tokens
    timingSafeStringEqual,
    hashSha256,
    generateOpaqueToken,
    // Password hashing (scrypt)
    hashPassword,
    verifyPassword,
    // AES-256-GCM authenticated encryption
    deriveAes256Key,
    encryptAesGcm,
    decryptAesGcm,
    // Zero-dependency HS256 JWT & base64url
    base64UrlEncode,
    base64UrlDecode,
    signJwtHs256,
    decodeJwtPayload,
    decodeJwtExp,
    isJwtExpired,
    verifyJwtHs256,
    type JwtPayload,
    type VerifyJwtOptions,
    // Network & IP sanitization
    sanitizeIpAddress,
    // Path traversal guard & magic-byte MIME detection
    resolveSafeSubpath,
    detectFileMimeByMagicBytes,
    type DetectedMagicMime,
    // Storage implementations (implement IFileStorage)
    InMemoryFileStorage,
    LocalFileStorage,
    type FileStorageOptions,
    type LocalFileStorageOptions,
    // Runtime helper
    installBigIntJsonSerializer,
    // Re-exported from @co-company/utils/webhooks
    signWebhookPayload,
    verifyWebhookSignature,
    type SignedWebhookHeaders,
    type VerifyWebhookSignatureInput,
    type WebhookVerificationResult,
    // Re-exported from @co-company/utils/oidc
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

## 1. Overview & When to Use It

`@co-company/utils/node` consolidates security-sensitive backend primitives without pulling in external crypto, JWT, or upload dependencies.

### When to Use It

- **Auth & secrets:** Hash user passwords with `scrypt`, issue prefixed opaque API/session tokens, encrypt secrets at rest with AES-256-GCM, and compare secrets/HMACs in constant time.
- **Internal HS256 JWTs:** Issue and validate lightweight symmetric JWTs for service-to-service calls, short-lived download tickets, or email verification links. (For external OIDC providers using `RS256`/`ES256`/`PS256`, use [`@co-company/utils/oidc`](./oidc.md).)
- **Hardened file uploads:** Verify actual binary file headers (magic bytes) instead of trusting `Content-Type`, guard local filesystem paths against traversal (`..`), and abstract persistence behind `IFileStorage` (`LocalFileStorage` in production, `InMemoryFileStorage` in unit tests).
- **HTTP edge hygiene:** Extract clean IPv4/IPv6 strings for PostgreSQL `INET` columns and audit logs, and serialize `bigint` database IDs safely with `JSON.stringify`.

### Internal Modules

The helper file `src/node/jwt-shared.ts` contains `@internal` functions (`splitJwtSegments`, `decodeBase64UrlJsonObject`) and the `JwtSegments` type shared by `@co-company/utils/node` and `@co-company/utils/oidc`. They are not part of the public export surface.

---

## 2. Complete API Reference

### Timing-Safe Comparison, Hashing & Opaque Tokens

| Function | Signature | Default(s) | Return Type | Notes / Thrown Errors |
| :--- | :--- | :--- | :--- | :--- |
| `timingSafeStringEqual` | `(a: string, b: string)` | — | `boolean` | Compares UTF-8 byte buffers via `node:crypto.timingSafeEqual`. Returns `false` immediately if byte lengths differ. |
| `hashSha256` | `(value: string \| Uint8Array)` | — | `string` | Lowercase hexadecimal SHA-256 digest. |
| `generateOpaqueToken` | `(prefix?: string, numBytes?: number)` | `prefix = "tok"`, `numBytes = 32` | `string` | Generates `numBytes` of cryptographic randomness encoded as `base64url`. Returns `` `${prefix}_${raw}` `` when `prefix` is truthy, or `raw` when `prefix` is `""`. |

### Password Hashing (`scrypt`)

| Function | Signature | Return Type | Notes |
| :--- | :--- | :--- | :--- |
| `hashPassword` | `(plainPassword: string)` | `Promise<string>` | Generates a 16-byte random salt (32 hex chars) and derives a 64-byte key using `crypto.scrypt`. Output format: `scrypt:<saltHex>:<derivedHex>`. |
| `verifyPassword` | `(plainPassword: string, storedHash: string)` | `Promise<boolean>` | Parses the `scrypt:<salt>:<hash>` format, re-derives a 64-byte key, and compares with `timingSafeEqual`. Returns `false` if format is invalid or buffer lengths differ. |

### AES-256-GCM Authenticated Encryption

Uses a 12-byte random IV (`AES_GCM_IV_BYTES = 12`) and a 16-byte authentication tag (`AES_GCM_TAG_BYTES = 16`). Ciphertext payload layout before `base64url` encoding: `[iv (12B) | tag (16B) | ciphertext]`.

| Function | Signature | Return Type | Notes / Thrown Errors |
| :--- | :--- | :--- | :--- |
| `deriveAes256Key` | `(rawKey: string)` | `Buffer` | Trims `rawKey`. If it matches `/^[0-9a-f]{64}$/i`, decodes directly as 32 hex bytes; otherwise hashes the trimmed UTF-8 string with SHA-256 to produce a 32-byte key. |
| `encryptAesGcm` | `(plaintext: string, key: Buffer)` | `string` | Encrypts UTF-8 `plaintext` and returns `base64url(iv + tag + ciphertext)`. **Throws** `Error("AES-256-GCM requires a 32-byte key (received <n> bytes).")` when `key.length !== 32`. |
| `decryptAesGcm` | `(encoded: string, key: Buffer)` | `string \| null` | Returns the decrypted UTF-8 string, or `null` if `key.length !== 32`, decoded byte length `< 28`, or authentication/decryption fails. |

### Zero-Dependency HS256 JWT & Base64URL

#### Interfaces

##### `JwtPayload`

| Property | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `sub` | `readonly string` | No | Subject claim. |
| `iss` | `readonly string` | No | Issuer claim. |
| `aud` | `readonly string \| readonly string[]` | No | Audience claim (single string or list). |
| `exp` | `readonly number` | No | Expiration Unix timestamp (seconds). |
| `nbf` | `readonly number` | No | Not-before Unix timestamp (seconds). |
| `iat` | `readonly number` | No | Issued-at Unix timestamp (seconds). |
| `[key: string]` | `readonly unknown` | No | Additional custom claims. |

##### `VerifyJwtOptions`

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `issuer` | `readonly string` | `undefined` | When set, `payload.iss` must strictly equal this value. |
| `audience` | `readonly string` | `undefined` | When set, `payload.aud` must equal this string (or include it when `payload.aud` is an array). |
| `clockSkewSeconds` | `readonly number` | `0` | Allowed clock skew in seconds for `exp` and `nbf` checks. Non-finite or `undefined` values fall back to `0`; negative values clamp to `0`. |

#### Functions

| Function | Signature | Default(s) | Return Type | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `base64UrlEncode` | `(input: string \| Buffer)` | — | `string` | Encodes input to unpadded `base64url`. |
| `base64UrlDecode` | `(input: string)` | — | `string` | Decodes `base64url` input to a UTF-8 string. |
| `signJwtHs256` | `(payload: JwtPayload, secret: string)` | — | `string` | Signs `{ alg: "HS256", typ: "JWT" }` + `payload` using HMAC-SHA256. |
| `decodeJwtPayload` | `(token: string)` | — | `JwtPayload \| null` | **Unverified** decode of the payload segment. Returns `null` if segment count !== 3, any segment is empty, or decoded JSON is not a plain object. |
| `decodeJwtExp` | `(token: string)` | — | `number \| null` | Returns `payload.exp` when it is a finite `number`, otherwise `null`. Does **not** verify the signature. |
| `isJwtExpired` | `(token: string, skewSeconds?: number)` | `skewSeconds = 30` | `boolean` | Uses `Temporal.Now.instant()`. Returns `true` if payload cannot be decoded, `exp` is non-numeric/non-finite, or `exp <= nowSeconds + skew`. Returns `false` if `exp === undefined`. Non-finite `skewSeconds` falls back to `30`; negative values clamp to `0`. |
| `verifyJwtHs256` | `(token: string, secret: string, options?: VerifyJwtOptions)` | `options = {}` | `JwtPayload \| null` | Verifies HMAC-SHA256 signature in constant time **before** calling `JSON.parse` on header/payload. Checks `header.alg === "HS256"`, `exp` (`exp + skew <= nowSeconds` fails), `nbf` (`nowSeconds + skew < nbf` fails), `issuer`, and `audience`. Returns `null` on any failure. |

### Network & IP Sanitization

| Function | Signature | Return Type | Notes |
| :--- | :--- | :--- | :--- |
| `sanitizeIpAddress` | `(raw: string \| undefined \| null)` | `string \| null` | Extracts a PostgreSQL `INET`-safe IPv4 or IPv6 address from `x-forwarded-for` lists (takes first comma-separated entry, trimmed), raw IPs, bracketed `[::1]:8080` / `[::1]`, or IPv4 `ip:port` strings. Validated via `node:net.isIP()`. Returns `null` otherwise. |

### Path Traversal Guard & Magic-Byte MIME Detection

#### Type `DetectedMagicMime`

```ts
export type DetectedMagicMime =
    | "application/pdf"
    | "image/png"
    | "image/jpeg"
    | "image/webp";
```

#### Functions

| Function | Signature | Return Type | Notes |
| :--- | :--- | :--- | :--- |
| `resolveSafeSubpath` | `(baseDir: string, ...segments: string[])` | `string \| null` | Resolves `...segments` under `resolve(baseDir)`. Returns `null` if the resolved target equals `baseDir` or escapes `${resolvedBase}${path.sep}`. |
| `detectFileMimeByMagicBytes` | `(buffer: Uint8Array)` | `DetectedMagicMime \| null` | Matches binary signatures: PDF (`%PDF-`, min 5 B), PNG (`89 50 4E 47 0D 0A 1A 0A`, min 8 B), JPEG (`FF D8 FF`, min 3 B), WebP (`RIFF....WEBP`, min 12 B). Returns `null` if unrecognized. |

### Storage Implementations (`IFileStorage`)

Both classes implement `IFileStorage<TCategory>` from `@co-company/utils/types`:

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

#### Options Interfaces

##### `FileStorageOptions<TCategory extends string = string>`

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `publicBaseUrl` | `readonly string` | `""` | Origin/base URL prepended to public URLs (trailing slashes stripped). |
| `publicPrefix` | `readonly string` | `"/uploads/public"` | URL path prefix for public files (trailing slashes stripped; leading slash normalized when extracting keys). |
| `publicCategories` | `readonly ReadonlySet<TCategory>` | `undefined` | Categories eligible for a public URL. Categories absent from this set produce `publicUrl: null`. |

##### `LocalFileStorageOptions<TCategory extends string = string>`

Extends `FileStorageOptions<TCategory>` with:

| Option | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `baseDir` | `readonly string` | Yes | Root directory on disk. Resolved once in constructor via `path.resolve(options.baseDir)`. |

#### Classes

##### `InMemoryFileStorage<TCategory extends string = string>`

`new InMemoryFileStorage(options?: FileStorageOptions<TCategory>)` — defaults `options = {}`.

| Method | Signature | Return Type | Behavior / Thrown Errors |
| :--- | :--- | :--- | :--- |
| `save` | `(input: SaveFileInput<TCategory>)` | `Promise<StoredFileResult>` | Validates category (rejects empty, `\0`, `\`, leading/trailing `/`, `.`, `..`), sanitizes file extension (lowercased, `[a-z0-9.]`, collapsed dots), generates `${category}/${randomUUID()}${ext}`, stores a copied `Buffer`, returns `{ storageKey, sizeBytes, sha256, publicUrl }`. **Throws** `Error("Invalid storage category: \"<category>\"")` or `Error("Invalid storage key: \"<storageKey>\"")`. |
| `read` | `(storageKey: string)` | `Promise<Uint8Array \| null>` | Returns a defensive `Buffer` copy or `null` if key is unsafe or missing. |
| `exists` | `(storageKey: string)` | `Promise<boolean>` | Returns `false` for unsafe keys; otherwise checks internal `Map`. |
| `delete` | `(storageKey: string)` | `Promise<boolean>` | Returns `false` for unsafe keys; otherwise deletes from `Map` and returns whether an entry existed. |
| `extractStorageKeyFromPublicUrl` | `(url: string)` | `string \| null` | Parses absolute URLs with `new URL(url).pathname` (returns `null` if malformed) or strips `?query`/`#hash` on relative paths. Matches `publicPrefix` and validates safe storage key. |
| `clear` | `()` | `void` | Removes all stored entries (useful in test `afterEach` hooks). |

##### `LocalFileStorage<TCategory extends string = string>`

`new LocalFileStorage(options: LocalFileStorageOptions<TCategory>)`

| Method | Signature | Return Type | Behavior / Thrown Errors |
| :--- | :--- | :--- | :--- |
| `save` | `(input: SaveFileInput<TCategory>)` | `Promise<StoredFileResult>` | Same key validation/extension sanitization as `InMemoryFileStorage`, plus `resolveSafeSubpath(this.baseDir, storageKey)`. Creates parent directories recursively and writes file to disk. **Throws** `Error("Invalid storage category: \"<category>\"")` or `Error("Invalid storage key: \"<storageKey>\"")` (plus underlying filesystem errors). |
| `read` | `(storageKey: string)` | `Promise<Uint8Array \| null>` | Guards path with `resolveSafeSubpath`; returns `null` if unsafe or if `readFile` fails. |
| `exists` | `(storageKey: string)` | `Promise<boolean>` | Guards path with `resolveSafeSubpath`; returns `true` if `stat` succeeds, else `false`. |
| `delete` | `(storageKey: string)` | `Promise<boolean>` | Guards path with `resolveSafeSubpath`; returns `true` if `unlink` succeeds, else `false`. |
| `extractStorageKeyFromPublicUrl` | `(url: string)` | `string \| null` | Same extraction logic as `InMemoryFileStorage`. |

### Runtime Helper

| Function | Signature | Return Type | Notes |
| :--- | :--- | :--- | :--- |
| `installBigIntJsonSerializer` | `()` | `void` | Idempotently defines `BigInt.prototype.toJSON` (returning `this.toString()`) only if it is not already a function, so `JSON.stringify` handles `bigint` values cleanly. |

### Re-Exports

For convenience, `@co-company/utils/node` re-exports all symbols from the dedicated webhook and OIDC subpaths:

| Source Subpath | Re-exported Symbols | Documentation |
| :--- | :--- | :--- |
| `@co-company/utils/webhooks` | `SignedWebhookHeaders`, `VerifyWebhookSignatureInput`, `WebhookVerificationResult`, `signWebhookPayload`, `verifyWebhookSignature` | [Webhooks Reference](./webhooks.md) |
| `@co-company/utils/oidc` | `ALLOWED_ASYMMETRIC_ALGS`, `AllowedAsymmetricAlg`, `OidcIssuerConfig`, `JwkKey`, `VerifiedOidcClaims`, `JwksVerifierOptions`, `JwksIdTokenVerifier` | [OIDC / JWKS Reference](./oidc.md) |

---

## 3. Examples

### Quick Start: Passwords, Opaque Tokens & AES-256-GCM Secrets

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

// 1. Hash and verify a user password with scrypt
const passwordHash = await hashPassword("correct-horse-battery-staple");
const isValid = await verifyPassword("correct-horse-battery-staple", passwordHash);
console.log({ isValid, prefix: passwordHash.split(":")[0] }); // { isValid: true, prefix: "scrypt" }

// 2. Issue an API key and store only its SHA-256 digest
const apiKey = generateOpaqueToken("sk_live", 32);
const apiKeyHash = hashSha256(apiKey);
console.log({ apiKeyStartsWith: apiKey.startsWith("sk_live_"), apiKeyHash });

// 3. Encrypt a third-party webhook secret at rest
const masterKey = deriveAes256Key(process.env.SECRETS_MASTER_KEY ?? "dev-only-passphrase");
const sealedSecret = encryptAesGcm("whsec_example_12345", masterKey);
const plaintext = decryptAesGcm(sealedSecret, masterKey);
console.log({ decryptedMatches: plaintext === "whsec_example_12345" });
```

### Variant 1: HS256 JWT Lifecycle with TC39 `Temporal` & Error Handling

```ts
import {
    decodeJwtExp,
    isJwtExpired,
    signJwtHs256,
    timingSafeStringEqual,
    verifyJwtHs256,
    type JwtPayload,
} from "@co-company/utils/node";

const signingSecret = process.env.INTERNAL_JWT_SECRET ?? "replace-with-32-byte-secret";
const nowSeconds = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);

const token = signJwtHs256(
    {
        sub: "usr_01J9XK2M",
        iss: "https://api.example.com",
        aud: ["media-service", "billing-service"],
        iat: nowSeconds,
        nbf: nowSeconds,
        exp: nowSeconds + 900, // 15 minutes
        role: "admin",
    } satisfies JwtPayload,
    signingSecret,
);

// Unverified quick checks (e.g., deciding whether to refresh on a worker)
const exp = decodeJwtExp(token);
const shouldRefresh = isJwtExpired(token, 60); // 60s skew window
console.log({ exp, shouldRefresh });

// Full verification (HMAC checked before JSON.parse)
const claims = verifyJwtHs256(token, signingSecret, {
    issuer: "https://api.example.com",
    audience: "media-service",
    clockSkewSeconds: 15,
});

if (!claims) {
    throw new Error("Invalid, expired, or mis-scoped internal JWT");
}

// Constant-time comparison for shared internal headers
const providedKey = "edge-key-value";
const expectedKey = "edge-key-value";
if (!timingSafeStringEqual(providedKey, expectedKey)) {
    throw new Error("Unauthorized internal caller");
}
```

### Variant 2: Hardened File Uploads with Magic-Byte Detection & Storage Abstraction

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
        throw new Error("Unsupported or spoofed file content");
    }

    const saved = await storage.save({
        category,
        originalName,
        mimeType: detectedMime,
        buffer: bytes,
    });

    // Reverse-lookup key from a stored public URL (null for private "invoices")
    const roundTrippedKey = saved.publicUrl
        ? storage.extractStorageKeyFromPublicUrl(saved.publicUrl)
        : null;

    return { saved, roundTrippedKey };
}

// Guard custom filesystem lookups against traversal attempts
const safeExportPath = resolveSafeSubpath("/var/app/exports", "2026", "report.pdf");
const blockedPath = resolveSafeSubpath("/var/app/exports", "..", "..", "etc", "passwd");
console.log({ safeExportPath, blockedPath }); // blockedPath === null
```

### Variant 3: Request Edge Hygiene (`sanitizeIpAddress` + `installBigIntJsonSerializer`)

```ts
import { installBigIntJsonSerializer, sanitizeIpAddress } from "@co-company/utils/node";

// Run once during server bootstrap so PostgreSQL BIGINT columns serialize cleanly
installBigIntJsonSerializer();

export function buildAuditEntry(
    headers: Readonly<Record<string, string | undefined>>,
    actorId: bigint,
) {
    const clientIp = sanitizeIpAddress(headers["x-forwarded-for"]);
    const proxyIp = sanitizeIpAddress(headers["x-real-ip"]);

    const entry = {
        actorId,
        clientIp, // e.g., "203.0.113.42" or "::1", or null if invalid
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

### Variant 4: Handling Invalid Encryption Keys & Corrupted Ciphertexts

```ts
import { decryptAesGcm, encryptAesGcm } from "@co-company/utils/node";

const shortKey = Buffer.from("too-short");
try {
    encryptAesGcm("sensitive-data", shortKey);
} catch (error) {
    console.error("Caught encryption error:", error instanceof Error ? error.message : error);
    // "AES-256-GCM requires a 32-byte key (received 9 bytes)."
}

// decryptAesGcm never throws on invalid key lengths or tampered payloads — it returns null
const badDecrypt = decryptAesGcm("tampered-base64url", Buffer.alloc(32, 1));
console.log({ badDecrypt }); // { badDecrypt: null }
```
