import { createPublicKey, verify as cryptoVerify, type JsonWebKeyInput, type KeyObject } from "node:crypto";
import { AppError } from "../errors/index.js";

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
    readonly fetchImpl?: typeof fetch | undefined;
}

interface CachedJwks {
    readonly keys: readonly JwkKey[];
    readonly expiresAtMs: number;
}

function decodeBase64UrlJson<T>(segment: string): T {
    const raw = Buffer.from(segment, "base64url").toString("utf8");
    return JSON.parse(raw) as T;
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
 * - Caches JWKS responses per `jwksUri` and automatically refreshes once on unknown `kid`.
 */
export class JwksIdTokenVerifier {
    private static readonly cache = new Map<string, CachedJwks>();
    private readonly fetchFn: typeof fetch;
    private readonly allowedAlgs: readonly AllowedAsymmetricAlg[];
    private readonly clockSkewSeconds: number;
    private readonly cacheTtlSeconds: number;

    constructor(private readonly options: JwksVerifierOptions) {
        this.fetchFn = options.fetchImpl ?? globalThis.fetch;
        this.allowedAlgs = options.allowedAlgs ?? ["RS256", "ES256"];
        this.clockSkewSeconds = options.clockSkewSeconds ?? 60;
        this.cacheTtlSeconds = options.cacheTtlSeconds ?? 300;
    }

    static clearCache(): void {
        JwksIdTokenVerifier.cache.clear();
    }

    private async loadJwks(jwksUri: string, forceRefresh = false): Promise<readonly JwkKey[]> {
        const nowMs = Temporal.Now.instant().epochMilliseconds;
        const cached = JwksIdTokenVerifier.cache.get(jwksUri);
        if (!forceRefresh && cached && cached.expiresAtMs > nowMs) {
            return cached.keys;
        }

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
        JwksIdTokenVerifier.cache.set(jwksUri, {
            keys,
            expiresAtMs: nowMs + this.cacheTtlSeconds * 1000,
        });
        return keys;
    }

    private findMatchingKeys(keys: readonly JwkKey[], kid: string | undefined, alg: AllowedAsymmetricAlg): JwkKey[] {
        const expectedKty = alg === "ES256" ? "EC" : "RSA";
        return keys.filter((k) => {
            if (k.kty !== expectedKty) return false;
            if (k.use && k.use !== "sig") return false;
            if (kid && k.kid && k.kid !== kid) return false;
            return true;
        });
    }

    async verifyIdToken(
        idToken: string,
        opts?: { readonly expectedNonce?: string | undefined },
    ): Promise<{ readonly claims: VerifiedOidcClaims; readonly issuerConfig: OidcIssuerConfig }> {
        const parts = idToken.trim().split(".");
        if (parts.length !== 3) {
            throw AppError.unauthorized("Malformed OIDC ID token");
        }
        const [headerB64, payloadB64, sigB64] = parts as [string, string, string];

        let header: { alg?: unknown; kid?: unknown };
        let claims: VerifiedOidcClaims;
        try {
            header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown }>(headerB64);
            claims = decodeBase64UrlJson<VerifiedOidcClaims>(payloadB64);
        } catch {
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
        if (typeof claims.exp !== "number" || nowSec > claims.exp + this.clockSkewSeconds) {
            throw AppError.unauthorized("OIDC token has expired");
        }
        if (typeof claims.nbf === "number" && nowSec + this.clockSkewSeconds < claims.nbf) {
            throw AppError.unauthorized("OIDC token is not yet valid");
        }
        if (opts?.expectedNonce && claims.nonce !== opts.expectedNonce) {
            throw AppError.unauthorized("OIDC token nonce mismatch");
        }

        const kid = typeof header.kid === "string" ? header.kid : undefined;
        const signingInput = `${headerB64}.${payloadB64}`;
        const signature = Buffer.from(sigB64, "base64url");

        const tryVerify = async (forceRefresh: boolean): Promise<boolean> => {
            const keys = await this.loadJwks(issuerConfig.jwksUri, forceRefresh);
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

        const verified = (await tryVerify(false)) || (await tryVerify(true));
        if (!verified) {
            throw AppError.unauthorized("Invalid OIDC ID token signature");
        }

        return { claims, issuerConfig };
    }
}
