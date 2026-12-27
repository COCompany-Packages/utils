import {
    createCipheriv,
    createDecipheriv,
    createHash,
    createHmac,
    randomBytes,
    randomUUID,
    scrypt as scryptCallback,
    timingSafeEqual,
} from "node:crypto";
import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import { dirname, extname, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { toFiniteNonNegative } from "../internal/index.js";
import type { IFileStorage, SaveFileInput, StoredFileResult } from "../types/index.js";
import { decodeBase64UrlJsonObject, splitJwtSegments } from "./jwt-shared.js";

const scryptAsync = promisify(scryptCallback);

// ─── Timing-safe Comparison & Hashing ────────────────────────────────

export function timingSafeStringEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length) {
        return false;
    }
    return timingSafeEqual(bufA, bufB);
}

export function hashSha256(value: string | Uint8Array): string {
    return createHash("sha256").update(value).digest("hex");
}

export function generateOpaqueToken(prefix = "tok", numBytes = 32): string {
    const raw = randomBytes(numBytes).toString("base64url");
    return prefix ? `${prefix}_${raw}` : raw;
}

// ─── Password Hashing (scrypt) ───────────────────────────────────────

export async function hashPassword(plainPassword: string): Promise<string> {
    const salt = randomBytes(16).toString("hex");
    const derived = (await scryptAsync(plainPassword, salt, 64)) as Buffer;
    return `scrypt:${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split(":");
    if (parts.length !== 3 || parts[0] !== "scrypt") {
        return false;
    }
    const salt = parts[1]!;
    const expectedHex = parts[2]!;
    const derived = (await scryptAsync(plainPassword, salt, 64)) as Buffer;
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) {
        return false;
    }
    return timingSafeEqual(derived, expected);
}

// ─── AES-256-GCM Authenticated Encryption ────────────────────────────

const AES_GCM_IV_BYTES = 12;
const AES_GCM_TAG_BYTES = 16;

/**
 * Derives a 32-byte AES-256 key from either a 64-char hex string or arbitrary passphrase (via SHA-256).
 */
export function deriveAes256Key(rawKey: string): Buffer {
    const trimmed = rawKey.trim();
    if (/^[0-9a-f]{64}$/i.test(trimmed)) {
        return Buffer.from(trimmed, "hex");
    }
    return createHash("sha256").update(trimmed, "utf8").digest();
}

export function encryptAesGcm(plaintext: string, key: Buffer): string {
    if (key.length !== 32) {
        throw new Error(`AES-256-GCM requires a 32-byte key (received ${key.length} bytes).`);
    }
    const iv = randomBytes(AES_GCM_IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decryptAesGcm(encoded: string, key: Buffer): string | null {
    if (key.length !== 32) {
        return null;
    }
    try {
        const buf = Buffer.from(encoded, "base64url");
        if (buf.length < AES_GCM_IV_BYTES + AES_GCM_TAG_BYTES) {
            return null;
        }
        const iv = buf.subarray(0, AES_GCM_IV_BYTES);
        const tag = buf.subarray(AES_GCM_IV_BYTES, AES_GCM_IV_BYTES + AES_GCM_TAG_BYTES);
        const ciphertext = buf.subarray(AES_GCM_IV_BYTES + AES_GCM_TAG_BYTES);
        const decipher = createDecipheriv("aes-256-gcm", key, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    } catch {
        return null;
    }
}

// ─── Zero-Dependency HS256 JWT ───────────────────────────────────────

export interface JwtPayload {
    readonly sub?: string;
    readonly iss?: string;
    readonly aud?: string | readonly string[];
    readonly exp?: number;
    readonly nbf?: number;
    readonly iat?: number;
    readonly [key: string]: unknown;
}

export interface VerifyJwtOptions {
    readonly issuer?: string;
    readonly audience?: string;
    readonly clockSkewSeconds?: number;
}

export function base64UrlEncode(input: string | Buffer): string {
    return Buffer.from(input).toString("base64url");
}

export function base64UrlDecode(input: string): string {
    return Buffer.from(input, "base64url").toString("utf8");
}

export function signJwtHs256(payload: JwtPayload, secret: string): string {
    const headerPart = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payloadPart = base64UrlEncode(JSON.stringify(payload));
    const signingInput = `${headerPart}.${payloadPart}`;
    const signature = createHmac("sha256", secret).update(signingInput).digest("base64url");
    return `${signingInput}.${signature}`;
}

export function decodeJwtPayload(token: string): JwtPayload | null {
    const parts = splitJwtSegments(token);
    if (!parts) {
        return null;
    }
    return decodeBase64UrlJsonObject<JwtPayload>(parts[1]);
}

export function decodeJwtExp(token: string): number | null {
    const payload = decodeJwtPayload(token);
    return typeof payload?.exp === "number" && Number.isFinite(payload.exp) ? payload.exp : null;
}

export function isJwtExpired(token: string, skewSeconds = 30): boolean {
    const payload = decodeJwtPayload(token);
    if (payload === null) {
        return true;
    }
    if (payload.exp === undefined) {
        return false;
    }
    if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) {
        return true;
    }
    const skew = toFiniteNonNegative(skewSeconds, 30);
    const nowSeconds = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);
    return payload.exp <= nowSeconds + skew;
}

export function verifyJwtHs256(
    token: string,
    secret: string,
    options: VerifyJwtOptions = {},
): JwtPayload | null {
    const parts = splitJwtSegments(token);
    if (!parts) {
        return null;
    }
    const [headerPart, payloadPart, signaturePart] = parts;

    // Verify HMAC signature before JSON.parse on untrusted header/payload segments.
    const expectedSig = createHmac("sha256", secret)
        .update(`${headerPart}.${payloadPart}`)
        .digest("base64url");
    if (!timingSafeStringEqual(signaturePart, expectedSig)) {
        return null;
    }

    const header = decodeBase64UrlJsonObject<{ alg?: unknown }>(headerPart);
    const payload = decodeBase64UrlJsonObject<JwtPayload>(payloadPart);
    if (!header || !payload || header.alg !== "HS256") {
        return null;
    }

    const skew = toFiniteNonNegative(options.clockSkewSeconds, 0);
    const nowSeconds = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);
    if (payload.exp !== undefined) {
        if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) {
            return null;
        }
        if (payload.exp + skew <= nowSeconds) {
            return null;
        }
    }
    if (payload.nbf !== undefined) {
        if (typeof payload.nbf !== "number" || !Number.isFinite(payload.nbf)) {
            return null;
        }
        if (nowSeconds + skew < payload.nbf) {
            return null;
        }
    }

    if (options.issuer !== undefined && payload.iss !== options.issuer) {
        return null;
    }

    if (options.audience !== undefined) {
        const aud = payload.aud;
        const matches = Array.isArray(aud)
            ? aud.includes(options.audience)
            : aud === options.audience;
        if (!matches) {
            return null;
        }
    }

    return payload;
}

// ─── Network & IP Sanitization ───────────────────────────────────────

/**
 * Extracts a PostgreSQL `INET`-safe IPv4 or IPv6 address from `x-forwarded-for`,
 * bracketed `[::1]:8080`, or `ip:port` strings.
 */
export function sanitizeIpAddress(raw: string | undefined | null): string | null {
    if (!raw) {
        return null;
    }
    const first = raw.split(",")[0]?.trim();
    if (!first) {
        return null;
    }
    if (isIP(first) !== 0) {
        return first;
    }
    const bracketedMatch = /^\[([^\]]+)\](?::\d+)?$/.exec(first);
    if (bracketedMatch?.[1] && isIP(bracketedMatch[1]) !== 0) {
        return bracketedMatch[1];
    }
    const ipv4PortMatch = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(first);
    if (ipv4PortMatch?.[1] && isIP(ipv4PortMatch[1]) !== 0) {
        return ipv4PortMatch[1];
    }
    return null;
}

// ─── Path Traversal Guard & Magic-Byte MIME Detection ────────────────

/**
 * Resolves path segments strictly inside `baseDir`, returning `null` if path traversal is attempted.
 */
export function resolveSafeSubpath(baseDir: string, ...segments: string[]): string | null {
    const resolvedBase = resolve(baseDir);
    const target = resolve(resolvedBase, ...segments);
    if (target === resolvedBase || !target.startsWith(`${resolvedBase}${sep}`)) {
        return null;
    }
    return target;
}

export type DetectedMagicMime = "application/pdf" | "image/png" | "image/jpeg" | "image/webp";

/**
 * Detects file MIME type from binary magic bytes (PDF, PNG, JPEG, WebP).
 */
export function detectFileMimeByMagicBytes(buffer: Uint8Array): DetectedMagicMime | null {
    if (buffer.length >= 5) {
        // %PDF-
        if (
            buffer[0] === 0x25 &&
            buffer[1] === 0x50 &&
            buffer[2] === 0x44 &&
            buffer[3] === 0x46 &&
            buffer[4] === 0x2d
        ) {
            return "application/pdf";
        }
    }
    if (buffer.length >= 8) {
        // PNG
        if (
            buffer[0] === 0x89 &&
            buffer[1] === 0x50 &&
            buffer[2] === 0x4e &&
            buffer[3] === 0x47 &&
            buffer[4] === 0x0d &&
            buffer[5] === 0x0a &&
            buffer[6] === 0x1a &&
            buffer[7] === 0x0a
        ) {
            return "image/png";
        }
    }
    if (buffer.length >= 3) {
        // JPEG
        if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
            return "image/jpeg";
        }
    }
    if (buffer.length >= 12) {
        // RIFF....WEBP
        if (
            buffer[0] === 0x52 &&
            buffer[1] === 0x49 &&
            buffer[2] === 0x46 &&
            buffer[3] === 0x46 &&
            buffer[8] === 0x57 &&
            buffer[9] === 0x45 &&
            buffer[10] === 0x42 &&
            buffer[11] === 0x50
        ) {
            return "image/webp";
        }
    }
    return null;
}

// ─── Storage Implementations (Decoupled) ─────────────────────────────

export interface FileStorageOptions<TCategory extends string = string> {
    readonly publicBaseUrl?: string;
    readonly publicPrefix?: string;
    readonly publicCategories?: ReadonlySet<TCategory>;
}

function hasUnsafePathSegments(value: string): boolean {
    if (!value || value.includes("\0") || value.includes("\\")) {
        return true;
    }
    if (value.startsWith("/") || value.endsWith("/")) {
        return true;
    }
    const segments = value.split("/");
    return segments.some((seg) => seg === "" || seg === "." || seg === "..");
}

function isSafeStorageKey(storageKey: string): boolean {
    return !hasUnsafePathSegments(storageKey);
}

function sanitizeFileExtension(originalName: string): string {
    const rawExt = extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, "").replace(/^\.+/, "");
    const clean = rawExt.replace(/\.+/g, ".");
    return clean ? `.${clean}` : "";
}

function createValidatedStorageKey(category: string, originalName: string): string {
    if (hasUnsafePathSegments(category)) {
        throw new Error(`Invalid storage category: "${category}"`);
    }
    const ext = sanitizeFileExtension(originalName);
    const storageKey = `${category}/${randomUUID()}${ext}`;
    if (!isSafeStorageKey(storageKey)) {
        throw new Error(`Invalid storage key: "${storageKey}"`);
    }
    return storageKey;
}

function buildPublicUrl<TCategory extends string>(
    storageKey: string,
    category: TCategory,
    options: FileStorageOptions<TCategory>,
): string | null {
    if (!options.publicCategories?.has(category)) {
        return null;
    }
    const prefix = (options.publicPrefix ?? "/uploads/public").replace(/\/+$/, "");
    const base = (options.publicBaseUrl ?? "").replace(/\/+$/, "");
    return `${base}${prefix}/${storageKey}`;
}

function extractKeyFromUrl(url: string, publicPrefix = "/uploads/public"): string | null {
    const cleanPrefix = publicPrefix.replace(/\/+$/, "");
    const normalizedPrefix = `${cleanPrefix.startsWith("/") ? cleanPrefix : `/${cleanPrefix}`}/`;
    let pathname: string;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
        try {
            pathname = new URL(url).pathname;
        } catch {
            return null;
        }
    } else {
        pathname = url.split("#", 1)[0]?.split("?", 1)[0] ?? "";
    }
    if (!pathname.startsWith(normalizedPrefix)) {
        return null;
    }
    const key = pathname.slice(normalizedPrefix.length).trim();
    return key.length > 0 && isSafeStorageKey(key) ? key : null;
}

export class InMemoryFileStorage<TCategory extends string = string>
    implements IFileStorage<TCategory>
{
    private readonly files = new Map<string, Buffer>();
    private readonly options: FileStorageOptions<TCategory>;

    constructor(options: FileStorageOptions<TCategory> = {}) {
        this.options = options;
    }

    async save(input: SaveFileInput<TCategory>): Promise<StoredFileResult> {
        const storageKey = createValidatedStorageKey(input.category, input.originalName);
        const buf = Buffer.from(input.buffer);
        this.files.set(storageKey, buf);
        return {
            storageKey,
            sizeBytes: buf.byteLength,
            sha256: hashSha256(buf),
            publicUrl: buildPublicUrl(storageKey, input.category, this.options),
        };
    }

    async read(storageKey: string): Promise<Uint8Array | null> {
        if (!isSafeStorageKey(storageKey)) return null;
        const found = this.files.get(storageKey);
        return found ? Buffer.from(found) : null;
    }

    async exists(storageKey: string): Promise<boolean> {
        if (!isSafeStorageKey(storageKey)) return false;
        return this.files.has(storageKey);
    }

    async delete(storageKey: string): Promise<boolean> {
        if (!isSafeStorageKey(storageKey)) return false;
        return this.files.delete(storageKey);
    }

    extractStorageKeyFromPublicUrl(url: string): string | null {
        return extractKeyFromUrl(url, this.options.publicPrefix);
    }

    clear(): void {
        this.files.clear();
    }
}

export interface LocalFileStorageOptions<TCategory extends string = string>
    extends FileStorageOptions<TCategory> {
    readonly baseDir: string;
}

export class LocalFileStorage<TCategory extends string = string>
    implements IFileStorage<TCategory>
{
    private readonly baseDir: string;
    private readonly options: LocalFileStorageOptions<TCategory>;

    constructor(options: LocalFileStorageOptions<TCategory>) {
        this.baseDir = resolve(options.baseDir);
        this.options = options;
    }

    async save(input: SaveFileInput<TCategory>): Promise<StoredFileResult> {
        const storageKey = createValidatedStorageKey(input.category, input.originalName);
        const fullPath = resolveSafeSubpath(this.baseDir, storageKey);
        if (!fullPath) {
            throw new Error(`Invalid storage key: "${storageKey}"`);
        }
        const buf = Buffer.from(input.buffer);
        await mkdir(dirname(fullPath), { recursive: true });
        await writeFile(fullPath, buf);
        return {
            storageKey,
            sizeBytes: buf.byteLength,
            sha256: hashSha256(buf),
            publicUrl: buildPublicUrl(storageKey, input.category, this.options),
        };
    }

    async read(storageKey: string): Promise<Uint8Array | null> {
        const fullPath = resolveSafeSubpath(this.baseDir, storageKey);
        if (!fullPath) return null;
        try {
            return await readFile(fullPath);
        } catch {
            return null;
        }
    }

    async exists(storageKey: string): Promise<boolean> {
        const fullPath = resolveSafeSubpath(this.baseDir, storageKey);
        if (!fullPath) return false;
        try {
            await stat(fullPath);
            return true;
        } catch {
            return false;
        }
    }

    async delete(storageKey: string): Promise<boolean> {
        const fullPath = resolveSafeSubpath(this.baseDir, storageKey);
        if (!fullPath) return false;
        try {
            await unlink(fullPath);
            return true;
        } catch {
            return false;
        }
    }

    extractStorageKeyFromPublicUrl(url: string): string | null {
        return extractKeyFromUrl(url, this.options.publicPrefix);
    }
}

// ─── Runtime Helper ──────────────────────────────────────────────────

/**
 * Installs `BigInt.prototype.toJSON` so `JSON.stringify` serializes `bigint` values cleanly as strings.
 */
export function installBigIntJsonSerializer(): void {
    const proto = BigInt.prototype as unknown as { toJSON?: () => string };
    if (typeof proto.toJSON !== "function") {
        proto.toJSON = function toJSON(this: bigint): string {
            return this.toString();
        };
    }
}

export * from "./webhooks.js";
export * from "./jwks.js";
