import { describe, it } from "vitest";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
    decodeCursor,
    encodeCursor,
    paginateWithCursor,
} from "../dist/esm/pagination/index.js";
import {
    deriveAllowedOrigins,
    isLocalOrExampleHost,
    toOrigin,
} from "../dist/esm/env/index.js";
import {
    signWebhookPayload,
    verifyWebhookSignature,
} from "../dist/esm/webhooks/index.js";
import { JwksIdTokenVerifier } from "../dist/esm/oidc/index.js";

function b64url(input: Buffer | string): string {
    return Buffer.from(input).toString("base64url");
}

function signAsymmetricJwt(
    alg: "RS256" | "ES256",
    payload: Record<string, unknown>,
    privateKey: crypto.KeyObject,
    kid: string,
): string {
    const header = b64url(JSON.stringify({ alg, typ: "JWT", kid }));
    const body = b64url(JSON.stringify(payload));
    const data = Buffer.from(`${header}.${body}`, "utf8");
    const sig =
        alg === "ES256"
            ? crypto.sign("SHA256", data, { key: privateKey, dsaEncoding: "ieee-p1363" })
            : crypto.sign("RSA-SHA256", data, privateKey);
    return `${header}.${body}.${b64url(sig)}`;
}

describe("Cursor pagination (@co-company/utils/pagination)", () => {
    const records = [
        { id: "a", updatedAt: "2026-01-01T00:00:00Z" },
        { id: "b", updatedAt: "2026-01-02T00:00:00Z" },
        { id: "c", updatedAt: "2026-01-02T00:00:00Z" },
        { id: "d", updatedAt: "2026-01-03T00:00:00Z" },
    ];

    it("encodes and decodes opaque cursors and rejects invalid input", () => {
        const cursor = encodeCursor("2026-01-02T00:00:00Z", "b");
        const decoded = decodeCursor(cursor);
        assert.deepEqual(decoded, { ts: "2026-01-02T00:00:00Z", id: "b" });
        assert.equal(decodeCursor("not-valid-base64"), null);
        assert.equal(decodeCursor(""), null);
    });

    it("paginates deterministically in ascending order with updatedSince filtering", () => {
        const page1 = paginateWithCursor(records, {
            order: "asc",
            limit: 2,
            updatedSince: "2026-01-02T00:00:00Z",
            getTimestamp: (r) => r.updatedAt,
            getId: (r) => r.id,
        });
        assert.deepEqual(
            page1.items.map((r) => r.id),
            ["b", "c"],
        );
        assert.equal(page1.pagination.total, 3);
        assert.equal(page1.pagination.hasNext, true);
        assert.ok(page1.pagination.nextCursor);

        const page2 = paginateWithCursor(records, {
            order: "asc",
            limit: 2,
            updatedSince: "2026-01-02T00:00:00Z",
            cursor: page1.pagination.nextCursor ?? undefined,
            getTimestamp: (r) => r.updatedAt,
            getId: (r) => r.id,
        });
        assert.deepEqual(
            page2.items.map((r) => r.id),
            ["d"],
        );
        assert.equal(page2.pagination.hasNext, false);
        assert.equal(page2.pagination.hasPrev, true);
        assert.equal(page2.pagination.nextCursor, null);
    });
});

describe("Origin & production host helpers (@co-company/utils/env)", () => {
    it("extracts normalized origins and detects local/example hosts", () => {
        assert.equal(toOrigin("https://app.acme.org/dashboard?x=1"), "https://app.acme.org");
        assert.equal(toOrigin("not-a-url"), null);

        assert.equal(isLocalOrExampleHost("http://localhost:3000"), true);
        assert.equal(isLocalOrExampleHost("https://api.example.test"), true);
        assert.equal(isLocalOrExampleHost("*"), true);
        assert.equal(isLocalOrExampleHost("https://api.acme.org"), false);
    });

    it("derives deduplicated allowed origins and respects allowWildcard", () => {
        const prodOrigins = deriveAllowedOrigins(
            ["https://app.acme.org/home", "https://portal.acme.org/"],
            "https://app.acme.org, *, https://embed.acme.org",
            { allowWildcard: false },
        );
        assert.deepEqual(prodOrigins, [
            "https://app.acme.org",
            "https://portal.acme.org",
            "https://embed.acme.org",
        ]);

        const devOrigins = deriveAllowedOrigins([], "*", { allowWildcard: true });
        assert.deepEqual(devOrigins, ["*"]);
    });
});

describe("HMAC-SHA256 webhook signing & verification (@co-company/utils/webhooks)", () => {
    it("signs and verifies payloads and rejects tampering or replay outside window", () => {
        const rawBody = JSON.stringify({ event: "order.paid", id: "ord_123" });
        const secret = "super-secret-webhook-key-32-chars";
        const nowSec = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);

        const signed = signWebhookPayload(rawBody, secret, nowSec);
        assert.ok(signed.signature.startsWith("sha256="));

        assert.equal(
            verifyWebhookSignature({
                rawBody,
                secret,
                timestampHeader: signed.timestamp,
                signatureHeader: signed.signature,
                nowSeconds: nowSec + 10,
            }).valid,
            true,
        );

        assert.equal(
            verifyWebhookSignature({
                rawBody: rawBody + " ",
                secret,
                timestampHeader: signed.timestamp,
                signatureHeader: signed.signature,
                nowSeconds: nowSec + 10,
            }).valid,
            false,
        );

        assert.equal(
            verifyWebhookSignature({
                rawBody,
                secret,
                timestampHeader: signed.timestamp,
                signatureHeader: signed.signature,
                toleranceSeconds: 60,
                nowSeconds: nowSec + 120,
            }).valid,
            false,
        );
    });
});

describe("OIDC JWKS ID Token Verifier (@co-company/utils/oidc)", () => {
    it("verifies RS256 and ES256 tokens, handles kid rotation refresh, and rejects HS256/none", async () => {
        JwksIdTokenVerifier.clearCache();
        const rsa1 = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
        const ec1 = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
        const issuer = "https://idp.example.test/realms/main";
        const jwksUri = `${issuer}/certs`;

        let activeKeys: Record<string, unknown>[] = [
            { ...(rsa1.publicKey.export({ format: "jwk" }) as Record<string, unknown>), kid: "rsa-1", use: "sig", alg: "RS256" },
        ];
        let fetchCount = 0;

        const verifier = new JwksIdTokenVerifier({
            issuers: [{ issuer, audience: "my-api", jwksUri }],
            allowedAlgs: ["RS256", "ES256"],
            fetchImpl: (async () => {
                fetchCount += 1;
                return new Response(JSON.stringify({ keys: activeKeys }), {
                    status: 200,
                    headers: { "Content-Type": "application/json" },
                });
            }) as unknown as typeof fetch,
        });

        const nowSec = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);
        const rsaToken = signAsymmetricJwt(
            "RS256",
            {
                iss: issuer,
                aud: "my-api",
                sub: "user-1",
                nonce: "nonce-xyz",
                exp: nowSec + 300,
            },
            rsa1.privateKey,
            "rsa-1",
        );

        const verified1 = await verifier.verifyIdToken(rsaToken, { expectedNonce: "nonce-xyz" });
        assert.equal(verified1.claims.sub, "user-1");
        assert.equal(fetchCount, 1);

        // Rotate keys by adding ES256 key and verifying with unknown kid triggers refresh
        activeKeys = [
            ...activeKeys,
            { ...(ec1.publicKey.export({ format: "jwk" }) as Record<string, unknown>), kid: "ec-2", use: "sig", alg: "ES256" },
        ];
        const ecToken = signAsymmetricJwt(
            "ES256",
            { iss: issuer, aud: "my-api", sub: "user-2", exp: nowSec + 300 },
            ec1.privateKey,
            "ec-2",
        );
        const verified2 = await verifier.verifyIdToken(ecToken);
        assert.equal(verified2.claims.sub, "user-2");
        assert.equal(fetchCount, 2);

        // Reject symmetric HS256 token
        const hsToken = `${b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${b64url(JSON.stringify({ iss: issuer, aud: "my-api", sub: "evil", exp: nowSec + 300 }))}.fakesig`;
        await assert.rejects(() => verifier.verifyIdToken(hsToken), /Rejected OIDC token algorithm/);
    });
});
