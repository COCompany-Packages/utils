import { createPublicKey, verify as cryptoVerify, type JsonWebKeyInput, type KeyObject } from "node:crypto";
import { AppError } from "../errors/index.js";
import { toFiniteNonNegative, toFinitePositiveInt } from "../internal/index.js";
import { decodeBase64UrlJsonObject, splitJwtSegments } from "./jwt-shared.js";

export const ALLOWED_ASYMMETRIC_ALGS = ["RS256", "ES256", "PS256"] as const;
export type AllowedAsymmetricAlg = (typeof ALLOWED_ASYMMETRIC_ALGS)[number];

export interface OidcIssuerConfig {
    readonly issuer: string;
    readonly audience: string;
    readonly jwksUri: string;
}

export interface JwkKey {
    readonly kty: string;
    readonly kid?: string | undefined;
    readonly use?: string | undefined;
    readonly alg?: string | undefined;
    readonly n?: string | undefined;
    readonly e?: string | undefined;
    readonly crv?: string | undefined;
    readonly x?: string | undefined;
    readonly y?: string | undefined;
    readonly [key: string]: unknown;
}

export interface VerifiedOidcClaims {
    readonly iss: string;
    readonly sub: string;
    readonly aud: string | readonly string[];
    readonly exp: number;
    readonly iat?: number | undefined;
    readonly nbf?: number | undefined;
    readonly nonce?: string | undefined;
    readonly email?: string | undefined;
    readonly email_verified?: boolean | undefined;
    readonly name?: string | undefined;
    readonly preferred_username?: string | undefined;
    readonly [key: string]: unknown;
}

export interface JwksVerifierOptions {
    readonly issuers: readonly OidcIssuerConfig[];
    readonly allowedAlgs?: readonly AllowedAsymmetricAlg[] | undefined;
    readonly clockSkewSeconds?: number | undefined;
    readonly cacheTtlSeconds?: number | undefined;
    /** Minimum cooldown between forced JWKS refreshes on unknown `kid` (seconds). Default: 30. */
    readonly minRefreshIntervalSeconds?: number | undefined;
    /** Maximum number of distinct JWKS URIs kept in the instance cache. Default: 64. */
    readonly maxCacheEntries?: number | undefined;
    readonly fetchImpl?: typeof fetch | undefined;
}

interface CachedJwks {
    readonly keys: readonly JwkKey[];
    readonly expiresAtMs: number;
    readonly lastForcedRefreshAtMs: number;
}

function verifyAsymmetricSignature(
    alg: AllowedAsymmetricAlg,
    signingInput: string,
    signature: Buffer,
    keyObj: KeyObject,
): boolean {
    const data = Buffer.from(signingInput, "utf8");
    switch (alg) {
        case "RS256":
            return cryptoVerify("RSA-SHA256", data, keyObj, signature);
        case "PS256":
            return cryptoVerify(
                "RSA-SHA256",
                data,
                {
                    key: keyObj,
                    padding: 6, // RSA_PKCS1_PSS_PADDING
                    saltLength: 32,
                },
                signature,
            );
        case "ES256":
            return cryptoVerify(
                "SHA256",
                data,
                {
                    key: keyObj,
                    dsaEncoding: "ieee-p1363",
                },
                signature,
            );
    }
}

/**
 * Zero-dependency OIDC ID Token verifier powered by Node.js `node:crypto` and TC39 `Temporal`.
 *
 * - Strictly enforces asymmetric algorithms (`RS256`, `ES256`, `PS256`); rejects `HS256`/`none`.
 * - Supports multiple issuers simultaneously for zero-downtime key/issuer rotation.
 * - Caches JWKS responses per `jwksUri` in a bounded instance cache with in-flight deduplication
 *   and cooldown-protected refresh on unknown `kid`.
 */
export class JwksIdTokenVerifier {
    private static clearGeneration = 0;

    private readonly cache = new Map<string, CachedJwks>();
    private readonly inFlight = new Map<string, Promise<readonly JwkKey[]>>();
    private seenClearGeneration = JwksIdTokenVerifier.clearGeneration;
    private readonly fetchFn: typeof fetch;
    private readonly allowedAlgs: readonly AllowedAsymmetricAlg[];
    private readonly clockSkewSeconds: number;
    private readonly cacheTtlSeconds: number;
    private readonly minRefreshIntervalMs: number;
    private readonly maxCacheEntries: number;

    constructor(private readonly options: JwksVerifierOptions) {
        this.fetchFn = options.fetchImpl ?? globalThis.fetch;
        this.allowedAlgs = options.allowedAlgs ?? ["RS256", "ES256"];
        this.clockSkewSeconds = toFiniteNonNegative(options.clockSkewSeconds, 60);
        this.cacheTtlSeconds = toFiniteNonNegative(options.cacheTtlSeconds, 300);
        this.minRefreshIntervalMs =
            toFiniteNonNegative(options.minRefreshIntervalSeconds, 30) * 1000;
        this.maxCacheEntries = toFinitePositiveInt(options.maxCacheEntries, 64);
    }

    static clearCache(): void {
        JwksIdTokenVerifier.clearGeneration += 1;
    }

    clearCache(): void {
        this.cache.clear();
        this.inFlight.clear();
    }

    private syncClearGeneration(): void {
        if (this.seenClearGeneration !== JwksIdTokenVerifier.clearGeneration) {
            this.seenClearGeneration = JwksIdTokenVerifier.clearGeneration;
            this.cache.clear();
            this.inFlight.clear();
        }
    }

    private setCachedJwks(jwksUri: string, entry: CachedJwks): void {
        if (this.cache.has(jwksUri)) {
            this.cache.delete(jwksUri);
        } else if (this.cache.size >= this.maxCacheEntries) {
            const oldestKey = this.cache.keys().next().value;
            if (oldestKey !== undefined) {
                this.cache.delete(oldestKey);
            }
        }
        this.cache.set(jwksUri, entry);
    }

    private async loadJwks(jwksUri: string, forceRefresh = false): Promise<readonly JwkKey[]> {
        this.syncClearGeneration();
        const nowMs = Temporal.Now.instant().epochMilliseconds;
        const cached = this.cache.get(jwksUri);
        if (!forceRefresh && cached && cached.expiresAtMs > nowMs) {
            return cached.keys;
        }

        const existingInFlight = this.inFlight.get(jwksUri);
        if (existingInFlight) {
            return existingInFlight;
        }

        const fetchPromise = (async (): Promise<readonly JwkKey[]> => {
            const res = await this.fetchFn(jwksUri, {
                method: "GET",
                headers: { Accept: "application/json" },
                signal: AbortSignal.timeout(8_000),
            });
            if (!res.ok) {
                throw AppError.unauthorized(`Failed to fetch JWKS from ${jwksUri} (HTTP ${res.status})`);
            }
            const body = (await res.json()) as { keys?: unknown };
            if (!Array.isArray(body.keys)) {
                throw AppError.unauthorized("Invalid JWKS response payload");
            }
            const keys = body.keys.filter(
                (k): k is JwkKey => typeof k === "object" && k !== null && typeof (k as JwkKey).kty === "string",
            );
            const completedAtMs = Temporal.Now.instant().epochMilliseconds;
            this.setCachedJwks(jwksUri, {
                keys,
                expiresAtMs: completedAtMs + this.cacheTtlSeconds * 1000,
                lastForcedRefreshAtMs: forceRefresh ? completedAtMs : 0,
            });
            return keys;
        })();

        this.inFlight.set(jwksUri, fetchPromise);
        try {
            return await fetchPromise;
        } finally {
            if (this.inFlight.get(jwksUri) === fetchPromise) {
                this.inFlight.delete(jwksUri);
            }
        }
    }

    private findMatchingKeys(keys: readonly JwkKey[], kid: string | undefined, alg: AllowedAsymmetricAlg): JwkKey[] {
        const expectedKty = alg === "ES256" ? "EC" : "RSA";
        return keys.filter((k) => {
            if (k.kty !== expectedKty) return false;
            if (k.use !== undefined && k.use !== "sig") return false;
            if (k.alg !== undefined && k.alg !== alg) return false;
            if (alg === "ES256" && k.crv !== "P-256") return false;
            if (kid !== undefined && k.kid !== undefined && k.kid !== kid) return false;
            return true;
        });
    }

    private shouldForceRefresh(
        jwksUri: string,
        keys: readonly JwkKey[],
        kid: string | undefined,
    ): boolean {
        if (kid !== undefined && keys.some((k) => k.kid === kid)) {
            return false;
        }
        const cached = this.cache.get(jwksUri);
        if (!cached) {
            return true;
        }
        const nowMs = Temporal.Now.instant().epochMilliseconds;
        return nowMs - cached.lastForcedRefreshAtMs >= this.minRefreshIntervalMs;
    }

    async verifyIdToken(
        idToken: string,
        opts?: { readonly expectedNonce?: string | undefined },
    ): Promise<{ readonly claims: VerifiedOidcClaims; readonly issuerConfig: OidcIssuerConfig }> {
        const parts = splitJwtSegments(idToken.trim());
        if (!parts) {
            throw AppError.unauthorized("Malformed OIDC ID token");
        }
        const [headerB64, payloadB64, sigB64] = parts;

        const header = decodeBase64UrlJsonObject<{ alg?: unknown; kid?: unknown }>(headerB64);
        const claims = decodeBase64UrlJsonObject<VerifiedOidcClaims>(payloadB64);
        if (!header || !claims) {
            throw AppError.unauthorized("Unable to decode OIDC ID token segments");
        }

        const alg = typeof header.alg === "string" ? header.alg : "";
        if (!(ALLOWED_ASYMMETRIC_ALGS as readonly string[]).includes(alg)) {
            throw AppError.unauthorized(`Rejected OIDC token algorithm "${alg || "none"}"`);
        }
        const typedAlg = alg as AllowedAsymmetricAlg;
        if (!this.allowedAlgs.includes(typedAlg)) {
            throw AppError.unauthorized(`OIDC algorithm "${typedAlg}" is not permitted by configuration`);
        }

        if (typeof claims.iss !== "string" || typeof claims.sub !== "string" || !claims.sub.trim()) {
            throw AppError.unauthorized("OIDC token missing required iss or sub claim");
        }

        const issuerConfig = this.options.issuers.find(
            (i) => i.issuer.replace(/\/+$/, "") === claims.iss.replace(/\/+$/, ""),
        );
        if (!issuerConfig) {
            throw AppError.unauthorized(`Untrusted OIDC issuer "${claims.iss}"`);
        }

        const audList = Array.isArray(claims.aud)
            ? claims.aud
            : typeof claims.aud === "string"
              ? [claims.aud]
              : [];
        if (!audList.includes(issuerConfig.audience)) {
            throw AppError.unauthorized("OIDC token audience mismatch");
        }

        const nowSec = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);
        if (
            typeof claims.exp !== "number" ||
            !Number.isFinite(claims.exp) ||
            nowSec > claims.exp + this.clockSkewSeconds
        ) {
            throw AppError.unauthorized("OIDC token has expired");
        }
        if (claims.nbf !== undefined) {
            if (typeof claims.nbf !== "number" || !Number.isFinite(claims.nbf)) {
                throw AppError.unauthorized("OIDC token has invalid nbf claim");
            }
            if (nowSec + this.clockSkewSeconds < claims.nbf) {
                throw AppError.unauthorized("OIDC token is not yet valid");
            }
        }
        if (opts?.expectedNonce !== undefined && claims.nonce !== opts.expectedNonce) {
            throw AppError.unauthorized("OIDC token nonce mismatch");
        }

        const kid = typeof header.kid === "string" ? header.kid : undefined;
        const signingInput = `${headerB64}.${payloadB64}`;
        const signature = Buffer.from(sigB64, "base64url");

        const verifyWithKeys = (keys: readonly JwkKey[]): boolean => {
            const candidates = this.findMatchingKeys(keys, kid, typedAlg);
            for (const jwk of candidates) {
                try {
                    const cleanJwk = Object.fromEntries(
                        Object.entries(jwk).filter(([, v]) => v !== undefined),
                    ) as JsonWebKeyInput["key"];
                    const keyObj = createPublicKey({ key: cleanJwk, format: "jwk" });
                    if (verifyAsymmetricSignature(typedAlg, signingInput, signature, keyObj)) {
                        return true;
                    }
                } catch {
                    // Try next candidate key
                }
            }
            return false;
        };

        const initialKeys = await this.loadJwks(issuerConfig.jwksUri, false);
        let verified = verifyWithKeys(initialKeys);
        if (!verified && this.shouldForceRefresh(issuerConfig.jwksUri, initialKeys, kid)) {
            const refreshedKeys = await this.loadJwks(issuerConfig.jwksUri, true);
            verified = verifyWithKeys(refreshedKeys);
        }
        if (!verified) {
            throw AppError.unauthorized("Invalid OIDC ID token signature");
        }

        return { claims, issuerConfig };
    }
}
