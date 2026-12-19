import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
    decryptAesGcm,
    deriveAes256Key,
    detectFileMimeByMagicBytes,
    encryptAesGcm,
    generateOpaqueToken,
    hashPassword,
    hashSha256,
    InMemoryFileStorage,
    isJwtExpired,
    LocalFileStorage,
    resolveSafeSubpath,
    sanitizeIpAddress,
    signJwtHs256,
    timingSafeStringEqual,
    verifyJwtHs256,
    verifyPassword,
} from "../dist/esm/node/index.js";

describe("@co-company/utils/node — Crypto, JWT, IP, Magic Bytes & Storage", () => {
    it("performs timing-safe comparison, scrypt password hashing, AES-256-GCM, and HS256 JWT", async () => {
        assert.equal(timingSafeStringEqual("secret-1", "secret-1"), true);
        assert.equal(timingSafeStringEqual("secret-1", "secret-2"), false);
        assert.equal(timingSafeStringEqual("short", "longer"), false);

        const token = generateOpaqueToken("co");
        assert.ok(token.startsWith("co_"));
        assert.equal(hashSha256("hello").length, 64);

        const hashed = await hashPassword("MyStr0ng!Pass");
        assert.ok(hashed.startsWith("scrypt:"));
        assert.equal(await verifyPassword("MyStr0ng!Pass", hashed), true);
        assert.equal(await verifyPassword("wrong", hashed), false);

        const key = deriveAes256Key("super-secret-passphrase");
        const cipher = encryptAesGcm("sensitive-jwt-token", key);
        assert.equal(decryptAesGcm(cipher, key), "sensitive-jwt-token");
        assert.equal(decryptAesGcm(`${cipher}tampered`, key), null);

        const futureExp = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000) + 3600;
        const jwt = signJwtHs256({ sub: "user-1", iss: "co-api", aud: "co-media", exp: futureExp }, "jwt-secret");
        assert.equal(isJwtExpired(jwt), false);
        const verified = verifyJwtHs256(jwt, "jwt-secret", { issuer: "co-api", audience: "co-media" });
        assert.equal(verified?.sub, "user-1");
        assert.equal(verifyJwtHs256(jwt, "wrong-secret"), null);
    });

    it("sanitizes IPs, guards path traversal, detects MIME magic bytes, and persists files", async () => {
        assert.equal(sanitizeIpAddress("203.0.113.5:54321, 10.0.0.1"), "203.0.113.5");
        assert.equal(sanitizeIpAddress("[::1]:8080"), "::1");
        assert.equal(sanitizeIpAddress("not-an-ip"), null);

        assert.ok(resolveSafeSubpath("/var/data", "uploads", "a.pdf"));
        assert.equal(resolveSafeSubpath("/var/data", "../etc/passwd"), null);

        assert.equal(detectFileMimeByMagicBytes(Buffer.from("%PDF-1.7")), "application/pdf");
        assert.equal(
            detectFileMimeByMagicBytes(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
            "image/png",
        );
        assert.equal(detectFileMimeByMagicBytes(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
        assert.equal(detectFileMimeByMagicBytes(Buffer.from("plain text")), null);

        const memStorage = new InMemoryFileStorage<"avatars" | "private">({
            publicBaseUrl: "https://cdn.example.com",
            publicPrefix: "/public",
            publicCategories: new Set(["avatars"]),
        });
        const saved = await memStorage.save({
            category: "avatars",
            originalName: "me.png",
            mimeType: "image/png",
            buffer: Buffer.from("png-bytes"),
        });
        assert.ok(saved.publicUrl?.startsWith("https://cdn.example.com/public/avatars/"));
        assert.equal(memStorage.extractStorageKeyFromPublicUrl(saved.publicUrl!), saved.storageKey);

        const dir = mkdtempSync(join(tmpdir(), "co-utils-storage-"));
        try {
            const local = new LocalFileStorage({ baseDir: dir });
            const stored = await local.save({
                category: "docs",
                originalName: "test.pdf",
                mimeType: "application/pdf",
                buffer: Buffer.from("%PDF-1.4"),
            });
            assert.equal(await local.exists(stored.storageKey), true);
            const data = await local.read(stored.storageKey);
            assert.equal(Buffer.from(data!).toString(), "%PDF-1.4");
            assert.equal(await local.read("../../etc/passwd"), null);
            assert.equal(await local.delete(stored.storageKey), true);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});
