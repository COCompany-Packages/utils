import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "vitest";
import {
    AdaptivePoller,
    AppError,
    buildPaginationMeta,
    createCommandInvoker,
    createEventEmitter,
    createObservable,
    createStateMachine,
    deriveAllowedOrigins,
    encodeCursor,
    executeObservablePipeline,
    extractClientIp,
    fetchWithRetry,
    formatBytes,
    formatCentsAmount,
    formatDateTime,
    formatDuration,
    getAccessibleOnColor,
    InMemoryCacheClient,
    InMemoryIdempotencyStore,
    InMemoryRateLimitStore,
    isLocalOrExampleHost,
    paginateArray,
    paginateWithCursor,
    parseBasicAuth,
    parseCsvText,
    parseDocxArrayBuffer,
    parseXlsxArrayBuffer,
    slugify,
    stableSerialize,
    toTitleCase,
    withMemoize,
    withTiming,
} from "../dist/esm/index.js";
import {
    InMemoryFileStorage,
    isJwtExpired,
    signJwtHs256,
    verifyJwtHs256,
} from "../dist/esm/node/index.js";
import { JwksIdTokenVerifier } from "../dist/esm/oidc/index.js";
import { signWebhookPayload, verifyWebhookSignature } from "../dist/esm/webhooks/index.js";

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

/** Builds a minimal uncompressed (STORE) ZIP archive for testing OOXML parsers without deps. */
function buildStoredZip(files: Record<string, string | Buffer>): ArrayBuffer {
    const entries = Object.entries(files).map(([name, content]) => ({
        nameBuf: Buffer.from(name, "utf8"),
        data: Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8"),
    }));
    const localParts: Buffer[] = [];
    const centralParts: Buffer[] = [];
    let offset = 0;

    for (const { nameBuf, data } of entries) {
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0, 6);
        local.writeUInt16LE(0, 8);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(nameBuf.length, 26);
        localParts.push(local, nameBuf, data);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0, 8);
        central.writeUInt16LE(0, 10);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(nameBuf.length, 28);
        central.writeUInt32LE(offset, 42);
        centralParts.push(central, nameBuf);

        offset += 30 + nameBuf.length + data.length;
    }

    const centralDir = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralDir.length, 12);
    eocd.writeUInt32LE(offset, 16);

    const archive = Buffer.concat([...localParts, centralDir, eocd]);
    return archive.buffer.slice(archive.byteOffset, archive.byteOffset + archive.byteLength);
}

/** Builds a minimal deflate-raw ZIP archive for testing `inflateRawBytes`. */
function buildDeflatedZip(entryName: string, rawCompressed: Buffer, uncompressedSize: number): ArrayBuffer {
    const nameBuf = Buffer.from(entryName, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(rawCompressed.length, 18);
    local.writeUInt32LE(uncompressedSize, 22);
    local.writeUInt16LE(nameBuf.length, 26);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(rawCompressed.length, 20);
    central.writeUInt32LE(uncompressedSize, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(0, 42);

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(1, 8);
    eocd.writeUInt16LE(1, 10);
    eocd.writeUInt32LE(46 + nameBuf.length, 12);
    eocd.writeUInt32LE(30 + nameBuf.length + rawCompressed.length, 16);

    const archive = Buffer.concat([local, nameBuf, rawCompressed, central, nameBuf, eocd]);
    return archive.buffer.slice(archive.byteOffset, archive.byteOffset + archive.byteLength);
}

describe("Security & Correctness Regressions", () => {
    it("JWKS: refreshes only on unknown kid with cooldown, deduplicates fetches, enforces alg/crv/exp/nbf/nonce", async () => {
        const rsa1 = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
        const rsa2 = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
        const ec384 = crypto.generateKeyPairSync("ec", { namedCurve: "secp384r1" });
        const issuer = "https://idp.test/realm";
        const jwksUri = `${issuer}/jwks`;
        const nowSec = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);

        const keys: Record<string, unknown>[] = [
            { ...(rsa1.publicKey.export({ format: "jwk" }) as Record<string, unknown>), kid: "rsa-1", use: "sig", alg: "RS256" },
            { ...(ec384.publicKey.export({ format: "jwk" }) as Record<string, unknown>), kid: "ec-384", use: "sig", alg: "ES256" },
        ];

        let fetchCount = 0;
        const verifier = new JwksIdTokenVerifier({
            issuers: [{ issuer, audience: "api", jwksUri }],
            allowedAlgs: ["RS256", "ES256"],
            minRefreshIntervalSeconds: 60,
            fetchImpl: (async () => {
                fetchCount += 1;
                await new Promise((resolve) => setTimeout(resolve, 15));
                return new Response(JSON.stringify({ keys }), {
                    status: 200,
                    headers: { "Content-Type": "application/json" },
                });
            }) as unknown as typeof fetch,
        });

        // Concurrent requests deduplicate into a single JWKS fetch
        const valid = signAsymmetricJwt(
            "RS256",
            { iss: issuer, aud: "api", sub: "u1", exp: nowSec + 300, nonce: "" },
            rsa1.privateKey,
            "rsa-1",
        );
        const [r1, r2] = await Promise.all([
            verifier.verifyIdToken(valid, { expectedNonce: "" }),
            verifier.verifyIdToken(valid, { expectedNonce: "" }),
        ]);
        assert.equal(r1.claims.sub, "u1");
        assert.equal(r2.claims.sub, "u1");
        assert.equal(fetchCount, 1);

        // expectedNonce: "" must NOT be skipped when token has a different nonce
        const wrongNonce = signAsymmetricJwt(
            "RS256",
            { iss: issuer, aud: "api", sub: "u1", exp: nowSec + 300, nonce: "abc" },
            rsa1.privateKey,
            "rsa-1",
        );
        await assert.rejects(() => verifier.verifyIdToken(wrongNonce, { expectedNonce: "" }), /nonce mismatch/);

        // Known kid with bad signature must NOT force-refresh JWKS
        const forgedWithKnownKid = signAsymmetricJwt(
            "RS256",
            { iss: issuer, aud: "api", sub: "u1", exp: nowSec + 300 },
            rsa2.privateKey,
            "rsa-1",
        );
        await assert.rejects(() => verifier.verifyIdToken(forgedWithKnownKid), /Invalid OIDC ID token signature/);
        assert.equal(fetchCount, 1);

        // Unknown kid triggers at most 1 refresh within cooldown window
        const unknown1 = signAsymmetricJwt(
            "RS256",
            { iss: issuer, aud: "api", sub: "u1", exp: nowSec + 300 },
            rsa2.privateKey,
            "unknown-1",
        );
        const unknown2 = signAsymmetricJwt(
            "RS256",
            { iss: issuer, aud: "api", sub: "u1", exp: nowSec + 300 },
            rsa2.privateKey,
            "unknown-2",
        );
        await assert.rejects(() => verifier.verifyIdToken(unknown1), /Invalid OIDC ID token signature/);
        assert.equal(fetchCount, 2);
        await assert.rejects(() => verifier.verifyIdToken(unknown2), /Invalid OIDC ID token signature/);
        assert.equal(fetchCount, 2);

        // ES256 with P-384 key must be rejected
        const ec384Token = signAsymmetricJwt(
            "ES256",
            { iss: issuer, aud: "api", sub: "u1", exp: nowSec + 300 },
            ec384.privateKey,
            "ec-384",
        );
        await assert.rejects(() => verifier.verifyIdToken(ec384Token), /Invalid OIDC ID token signature/);

        // Non-finite / non-numeric exp & nbf rejected
        const badExp = signAsymmetricJwt(
            "RS256",
            { iss: issuer, aud: "api", sub: "u1", exp: "9999999999" },
            rsa1.privateKey,
            "rsa-1",
        );
        await assert.rejects(() => verifier.verifyIdToken(badExp), /expired/);
        const badNbf = signAsymmetricJwt(
            "RS256",
            { iss: issuer, aud: "api", sub: "u1", exp: nowSec + 300, nbf: "invalid" },
            rsa1.privateKey,
            "rsa-1",
        );
        await assert.rejects(() => verifier.verifyIdToken(badNbf), /nbf/);
    });

    it("Webhooks: rejects malformed timestamp headers and non-finite tolerance", () => {
        const rawBody = '{"ok":true}';
        const secret = "webhook-secret";
        const nowSec = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);
        const signed = signWebhookPayload(rawBody, secret, nowSec);

        assert.equal(
            verifyWebhookSignature({
                rawBody,
                secret,
                timestampHeader: `${signed.timestamp}foo`,
                signatureHeader: signed.signature,
                nowSeconds: nowSec,
            }).valid,
            false,
        );
        assert.equal(
            verifyWebhookSignature({
                rawBody,
                secret,
                timestampHeader: `${signed.timestamp}.evil`,
                signatureHeader: signed.signature,
                nowSeconds: nowSec,
            }).valid,
            false,
        );
        assert.equal(
            verifyWebhookSignature({
                rawBody,
                secret,
                timestampHeader: signed.timestamp,
                signatureHeader: signed.signature,
                toleranceSeconds: Number.NaN,
                nowSeconds: nowSec,
            }).valid,
            false,
        );
    });

    it("HS256 JWT: verifies signature before JSON.parse, rejects arrays/bad exp, enforces nbf, and isJwtExpired fails closed", () => {
        const secret = "jwt-secret";
        const nowSec = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);

        const origParse = JSON.parse;
        let parseCalls = 0;
        JSON.parse = ((...args: Parameters<typeof JSON.parse>) => {
            parseCalls += 1;
            return origParse(...args);
        }) as typeof JSON.parse;
        try {
            const forged = `${b64url('{"alg":"HS256"}')}.${b64url('{"sub":"x"}')}.badsig`;
            assert.equal(verifyJwtHs256(forged, secret), null);
            assert.equal(parseCalls, 0);
        } finally {
            JSON.parse = origParse;
        }

        // Array payload rejected even when signed with valid HMAC
        const h = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
        const pArr = b64url(JSON.stringify(["not", "an", "object"]));
        const arrSig = crypto.createHmac("sha256", secret).update(`${h}.${pArr}`).digest("base64url");
        assert.equal(verifyJwtHs256(`${h}.${pArr}.${arrSig}`, secret), null);

        // Non-numeric exp rejected
        const badExpToken = signJwtHs256({ sub: "u", exp: "later" as unknown as number }, secret);
        assert.equal(verifyJwtHs256(badExpToken, secret), null);
        assert.equal(isJwtExpired(badExpToken), true);

        // Future nbf rejected
        const futureNbf = signJwtHs256({ sub: "u", exp: nowSec + 600, nbf: nowSec + 300 }, secret);
        assert.equal(verifyJwtHs256(futureNbf, secret), null);

        // Valid token with past nbf passes
        const validNbf = signJwtHs256({ sub: "u", exp: nowSec + 600, nbf: nowSec - 10 }, secret);
        assert.equal(verifyJwtHs256(validNbf, secret)?.sub, "u");

        // Malformed token fails closed, valid token without exp returns false
        assert.equal(isJwtExpired("not-a-jwt"), true);
        const noExp = signJwtHs256({ sub: "u" }, secret);
        assert.equal(isJwtExpired(noExp), false);
    });

    it("Stores: atomic InMemoryIdempotencyStore + ttlSeconds, Cache undefined/NaN guards, RateLimit NaN guard", async () => {
        const idem = new InMemoryIdempotencyStore();
        const now = Temporal.Now.instant().epochMilliseconds;
        const base = {
            key: "race-1",
            requestHash: "h1",
            status: "processing" as const,
            createdAtMs: now,
            expiresAtMs: now + 60_000,
        };
        const results = await Promise.all([
            idem.createIfNotExists(base, 0.05),
            idem.createIfNotExists(base, 0.05),
            idem.createIfNotExists(base, 0.05),
        ]);
        assert.deepEqual(results, [true, false, false]);
        await new Promise((resolve) => setTimeout(resolve, 70));
        assert.equal(await idem.get("race-1"), null);

        await assert.rejects(() => idem.createIfNotExists(base, Number.NaN), RangeError);

        const cache = new InMemoryCacheClient({ maxEntries: 2 });
        await assert.rejects(() => cache.setData("u", undefined), TypeError);
        await assert.rejects(() => cache.setData("nan", "v", Number.NaN), RangeError);
        await cache.setData("a", 1);
        await cache.setData("b", 2);
        await cache.setData("c", 3);
        assert.equal(await cache.getData("a"), null);
        assert.equal(await cache.getData("c"), 3);

        const rl = new InMemoryRateLimitStore();
        await assert.rejects(() => rl.consume("k", 5, Number.NaN), RangeError);
    });

    it("Env: isLocalOrExampleHost handles IPv6, 127.0.0.0/8, example.org/net, trailing dot; deriveAllowedOrigins skips invalid schemes", () => {
        assert.equal(isLocalOrExampleHost("::1"), true);
        assert.equal(isLocalOrExampleHost("[::1]:3000"), true);
        assert.equal(isLocalOrExampleHost("http://[::ffff:127.0.0.1]:8080"), true);
        assert.equal(isLocalOrExampleHost("127.0.0.2"), true);
        assert.equal(isLocalOrExampleHost("127.255.255.1:9000"), true);
        assert.equal(isLocalOrExampleHost("localhost."), true);
        assert.equal(isLocalOrExampleHost("https://sub.example.org"), true);
        assert.equal(isLocalOrExampleHost("https://sub.example.net"), true);
        assert.equal(isLocalOrExampleHost("https://app.company.com"), false);

        assert.deepEqual(
            deriveAllowedOrigins(
                ["https://ok.company.com"],
                "javascript:alert(1), data:text/html,x, null, not-a-url, https://two.company.com/path",
            ),
            ["https://ok.company.com", "https://two.company.com"],
        );
    });

    it("StateMachine guards prototype keys; InMemoryFileStorage validates paths; extractKeyFromUrl strips #fragment", async () => {
        const fsm = createStateMachine({
            initial: "idle" as "idle" | "done",
            transitions: {
                idle: { GO: "done" },
                done: {},
            },
        });
        assert.equal(fsm.can("toString" as "GO"), false);
        assert.equal(fsm.send("constructor" as "GO").changed, false);
        assert.equal(fsm.state, "idle");

        const storage = new InMemoryFileStorage({
            publicBaseUrl: "https://cdn.company.com",
            publicPrefix: "/files",
            publicCategories: new Set(["avatars"]),
        });
        await assert.rejects(
            () =>
                storage.save({
                    category: "../escape",
                    originalName: "x.png",
                    mimeType: "image/png",
                    buffer: Buffer.from("x"),
                }),
            /Invalid storage category/,
        );
        assert.equal(
            storage.extractStorageKeyFromPublicUrl(
                "https://cdn.company.com/files/avatars/123.png?v=1#frag",
            ),
            "avatars/123.png",
        );
        assert.equal(
            storage.extractStorageKeyFromPublicUrl(
                "https://cdn.company.com/other/redirect?next=/files/avatars/123.png",
            ),
            null,
        );
        assert.equal(
            storage.extractStorageKeyFromPublicUrl(
                "https://cdn.company.com/files/../secret.txt",
            ),
            null,
        );
    });

    it("Documents: handles malformed deflate, oversized deflate, DOCX w:val=0, XLSX ../ paths, CSV BOM & trailing empty row", async () => {
        const badDeflate = buildDeflatedZip("word/document.xml", Buffer.from([0xff, 0xff, 0xff]), 10);
        await assert.rejects(() => parseDocxArrayBuffer(badDeflate));

        // Build a deflate-raw stream that expands > 15MB (zeros compress tiny)
        const bigZeros = Buffer.alloc(16 * 1024 * 1024);
        const compressedBig = await new Promise<Buffer>((resolve, reject) => {
            import("node:zlib").then(({ deflateRaw }) => {
                deflateRaw(bigZeros, (err, out) => (err ? reject(err) : resolve(out)));
            });
        });
        // Lie about uncompressed size in ZIP header so inflateRawBytes streaming guard triggers
        const bombZip = buildDeflatedZip("word/document.xml", compressedBig, 100);
        await assert.rejects(() => parseDocxArrayBuffer(bombZip), /maximum safe size limit/);

        if (typeof DOMParser !== "undefined") {
            const docx = buildStoredZip({
                "word/document.xml": `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:rPr><w:b w:val="0"/><w:i w:val="false"/><w:u w:val="none"/></w:rPr><w:t>Plain</w:t></w:r></w:p></w:body></w:document>`,
            });
            const parsedDoc = await parseDocxArrayBuffer(docx);
            const firstBlock = parsedDoc.blocks[0];
            assert.equal(firstBlock?.kind, "paragraph");
            if (firstBlock?.kind === "paragraph") {
                assert.equal(firstBlock.runs[0]?.bold, false);
                assert.equal(firstBlock.runs[0]?.italic, false);
                assert.equal(firstBlock.runs[0]?.underline, false);
            }

            const xlsx = buildStoredZip({
                "xl/workbook.xml": `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>`,
                "xl/_rels/workbook.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="../xl/worksheets/sheet1.xml"/></Relationships>`,
                "xl/worksheets/sheet1.xml": `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Hello</t></is></c></row></sheetData></worksheet>`,
            });
            const parsedXlsx = await parseXlsxArrayBuffer(xlsx);
            assert.equal(parsedXlsx.sheets[0]?.rows[0]?.[0], "Hello");
        }

        const csv = parseCsvText("\uFEFFa,b\n1,2\n,,");
        assert.deepEqual(csv.sheets[0]?.rows, [
            ["a", "b"],
            ["1", "2"],
        ]);
    });

    it("AdaptivePoller ignores stale ticks after stop()/start()", async () => {
        let tickNum = 0;
        let finishFirst!: () => void;
        const firstDone = new Promise<void>((resolve) => {
            finishFirst = resolve;
        });

        const poller = new AdaptivePoller({
            waitingIntervalMs: 50,
            activeIntervalMs: 50,
            onTick: async () => {
                tickNum += 1;
                if (tickNum === 1) {
                    await firstDone;
                    return "stop";
                }
                return "waiting";
            },
        });

        poller.start(true);
        poller.stop();
        assert.equal(poller.isRunning, false);
        poller.start(false);
        finishFirst();
        await new Promise((resolve) => setTimeout(resolve, 20));
        // Stale "stop" from tick 1 must NOT stop the restarted poller
        assert.equal(poller.isRunning, true);
        poller.destroy();
    });

    it("fetchWithRetry combines abort+timeout, validates NaN maxRetries, cancels retried body, and readHeaderValue is case-insensitive", async () => {
        let calls = 0;
        let bodyCanceled = false;
        const res = await fetchWithRetry(
            "https://example.test/retry",
            {},
            {
                maxRetries: 1,
                retryDelayMs: 1,
                shouldRetryResponse: (r) => r.status === 503,
                fetchImpl: async () => {
                    calls += 1;
                    if (calls === 1) {
                        const stream = new ReadableStream({
                            start(ctrl) {
                                ctrl.enqueue(new TextEncoder().encode("retry"));
                            },
                            cancel() {
                                bodyCanceled = true;
                            },
                        });
                        return new Response(stream, { status: 503 });
                    }
                    return new Response("ok", { status: 200 });
                },
            },
        );
        assert.equal(res.status, 200);
        assert.equal(bodyCanceled, true);

        await assert.rejects(() =>
            fetchWithRetry(
                "https://example.test/nan",
                {},
                {
                    maxRetries: Number.NaN,
                    fetchImpl: async () => {
                        throw new Error("boom");
                    },
                },
            ),
        );

        const controller = new AbortController();
        let abortAttempts = 0;
        await assert.rejects(() =>
            fetchWithRetry(
                "https://example.test/abort",
                { signal: controller.signal },
                {
                    maxRetries: 5,
                    retryDelayMs: 1,
                    fetchImpl: async () => {
                        abortAttempts += 1;
                        controller.abort(new Error("user cancelled"));
                        throw new Error("aborted");
                    },
                },
            ),
        );
        assert.equal(abortAttempts, 1);

        assert.equal(
            extractClientIp({ headers: { "X-Forwarded-For": "198.51.100.7, 10.0.0.1" } }),
            "198.51.100.7",
        );
        assert.deepEqual(
            parseBasicAuth(`Basic ${Buffer.from("josé:cláve", "utf8").toString("base64")}`),
            { username: "josé", password: "cláve" },
        );
    });

    it("PubSub catches async rejections and removes once wrapper via off()", async () => {
        const errors: unknown[] = [];
        const emitter = createEventEmitter<{ fail: string; ping: number }>({
            onError: (err) => errors.push(err),
        });
        emitter.on("fail", async () => {
            throw new Error("async boom");
        });
        emitter.emit("fail", "go");
        await new Promise((resolve) => setTimeout(resolve, 10));
        assert.equal(errors.length, 1);

        let called = 0;
        const listener = () => {
            called += 1;
        };
        emitter.once("ping", listener);
        assert.equal(emitter.listenerCount("ping"), 1);
        emitter.off("ping", listener);
        assert.equal(emitter.listenerCount("ping"), 0);
        emitter.emit("ping", 1);
        assert.equal(called, 0);
    });

    it("stableSerialize supports Temporal, array undefined, bigint, shared refs, and throws on cycles", () => {
        const inst = Temporal.Instant.from("2026-01-02T03:04:05Z");
        const shared = { b: 2, a: 1 };
        const serialized = stableSerialize({
            ts: inst,
            arr: [1, undefined, () => 2, Symbol("x")],
            big: 42n,
            x: shared,
            y: shared,
        });
        assert.equal(
            serialized,
            '{"arr":[1,null,null,null],"big":"42","ts":"2026-01-02T03:04:05Z","x":{"a":1,"b":2},"y":{"a":1,"b":2}}',
        );

        const cyclic: Record<string, unknown> = {};
        cyclic.self = cyclic;
        assert.throws(() => stableSerialize(cyclic), TypeError);
    });

    it("Pagination preserves nanosecond precision, code-unit tie-break, accurate hasPrev, and clamps offset", () => {
        const items = [
            { id: "B", ts: "2026-01-01T00:00:00.000000001Z" },
            { id: "a", ts: "2026-01-01T00:00:00.000000001Z" },
            { id: "early", ts: "2026-01-01T00:00:00.000000000Z" },
            { id: "late", ts: "2026-01-01T00:00:00.000000002Z" },
        ];
        const page = paginateWithCursor(items, {
            order: "asc",
            limit: Number.NaN,
            getTimestamp: (i) => i.ts,
            getId: (i) => i.id,
        });
        assert.deepEqual(
            page.items.map((i) => i.id),
            ["early", "B", "a", "late"],
        );
        assert.equal(page.pagination.hasPrev, false);

        const beforeAllCursor = encodeCursor("2025-01-01T00:00:00Z", "z");
        const fromBefore = paginateWithCursor(items, {
            order: "asc",
            cursor: beforeAllCursor,
            getTimestamp: (i) => i.ts,
            getId: (i) => i.id,
        });
        assert.equal(fromBefore.pagination.hasPrev, false);

        assert.deepEqual(paginateArray([1, 2, 3], { page: 1, limit: 2, offset: -5 }).items, [1, 2]);
        assert.equal(buildPaginationMeta(Number.NaN, 0, 0).limit, 1);
    });

    it("Color, Observable, Command, Number, String, Temporal, AppError, Pipeline, Decorator fixes", async () => {
        // WCAG contrast ratio picks higher contrast color (crossover is ~0.1791, between #757575 and #777777)
        assert.equal(getAccessibleOnColor("#757575", { darkColor: "#000000", lightColor: "#FFFFFF" }), "#FFFFFF");
        assert.equal(getAccessibleOnColor("#777777", { darkColor: "#000000", lightColor: "#FFFFFF" }), "#000000");
        // Custom low-contrast darkColor picks lightColor even when background is mid-light
        assert.equal(getAccessibleOnColor("#808080", { darkColor: "#555555", lightColor: "#FFFFFF" }), "#FFFFFF");

        // Observable lazy subscribe/unsubscribe & complete propagation
        const src = createObservable<number>();
        const derived = src.filter((n) => n > 0).map((n) => n * 2);
        assert.equal(src.subscriberCount, 0);
        const vals: number[] = [];
        const unsub = derived.subscribe((v) => vals.push(v));
        assert.equal(src.subscriberCount, 1);
        src.next(-1);
        src.next(3);
        assert.deepEqual(vals, [6]);
        unsub();
        assert.equal(src.subscriberCount, 0);

        const unsub2 = derived.subscribe((v) => vals.push(v));
        assert.equal(src.subscriberCount, 1);
        src.complete();
        assert.equal(src.subscriberCount, 0);
        assert.equal(derived.subscriberCount, 0);
        unsub2();

        // CommandInvoker keeps command on failed undo/redo
        let failUndo = true;
        let failRedo = true;
        const invoker = createCommandInvoker();
        await invoker.execute({
            execute: () => {
                if (failRedo && invoker.canRedo) throw new Error("redo fail");
            },
            undo: () => {
                if (failUndo) throw new Error("undo fail");
            },
        });
        await assert.rejects(() => invoker.undo(), /undo fail/);
        assert.equal(invoker.canUndo, true);
        failUndo = false;
        assert.equal(await invoker.undo(), true);
        await assert.rejects(() => invoker.redo(), /redo fail/);
        assert.equal(invoker.canRedo, true);
        failRedo = false;
        assert.equal(await invoker.redo(), true);

        // Number formatting edge cases
        assert.equal(formatBytes(0.5), "0.5 B");
        assert.equal(formatBytes(512), "512 B");
        assert.equal(formatCentsAmount(Number.NaN), "$0");

        // String edge cases
        assert.equal(slugify("hello world foo", 6), "hello");
        assert.equal(toTitleCase("josé garcía don't stop"), "José García Don't Stop");

        // Temporal calendar duration & ZonedDateTime timeZone preservation
        assert.equal(formatDuration(Temporal.Duration.from({ years: 1, months: 2, seconds: 5 })), "1y 2mo 00:05");
        const tokyo = Temporal.ZonedDateTime.from("2026-07-01T23:30:00[Asia/Tokyo]");
        const formattedTokyo = formatDateTime(tokyo, { locale: "en-US", includeTime: true });
        assert.ok(formattedTokyo.includes("11:30") || formattedTokyo.includes("23:30"));

        // AppError checks own properties
        const errObj = new AppError("X", "msg", 400, { details: { a: 1 } });
        assert.deepEqual(errObj.details, { a: 1 });

        // executeObservablePipeline defaults NaN startFromIndex to 0
        const pipeRes = await executeObservablePipeline<number, number>(
            [{ id: "s1", label: "inc", run: (n) => (n as number) + 1 }],
            1,
            { startFromIndex: Number.NaN },
        );
        assert.equal(pipeRes.value, 2);

        // withMemoize distinguishes NaN / null / undefined / Infinity
        let memoCalls = 0;
        const memoFn = withMemoize<[unknown], number>()(() => {
            memoCalls += 1;
            return memoCalls;
        });
        assert.equal(memoFn(Number.NaN), 1);
        assert.equal(memoFn(null), 2);
        assert.equal(memoFn(undefined), 3);
        assert.equal(memoFn(Infinity), 4);
        assert.equal(memoFn(Number.NaN), 1);

        // withTiming invokes callback even on sync throw
        let measuredMs = -1;
        const throwing = withTiming<[], void>((ms) => {
            measuredMs = ms;
        })(() => {
            throw new Error("sync boom");
        });
        assert.throws(() => throwing(), /sync boom/);
        assert.ok(measuredMs >= 0);
    });
});
