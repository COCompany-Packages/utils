/**
 * Shared browser- and Node-safe internal helpers (zero `node:*` imports).
 * @internal
 */

/** Encodes a UTF-8 string into unpadded base64url. */
export function encodeBase64UrlUtf8(value: string): string {
    if (typeof Buffer !== "undefined") {
        return Buffer.from(value, "utf8").toString("base64url");
    }
    const bytes = new TextEncoder().encode(value);
    let binary = "";
    for (const byte of bytes) {
        binary += String.fromCharCode(byte);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/** Decodes a standard base64 string into UTF-8 text using `Buffer` or `TextDecoder`. */
export function decodeBase64Utf8(value: string): string {
    if (typeof Buffer !== "undefined") {
        return Buffer.from(value, "base64").toString("utf8");
    }
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8").decode(bytes);
}

/** Decodes a base64url string (padded or unpadded) into UTF-8 text. */
export function decodeBase64UrlUtf8(value: string): string {
    if (typeof Buffer !== "undefined") {
        return Buffer.from(value, "base64url").toString("utf8");
    }
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    return decodeBase64Utf8(padded);
}

/** Normalizes an optional number to a finite non-negative value, falling back otherwise. */
export function toFiniteNonNegative(value: number | undefined, fallback: number): number {
    if (value === undefined || !Number.isFinite(value)) {
        return fallback;
    }
    return Math.max(0, value);
}

/** Normalizes an optional number to a finite non-negative integer, falling back otherwise. */
export function toFiniteNonNegativeInt(value: number | undefined, fallback: number): number {
    return Math.floor(toFiniteNonNegative(value, fallback));
}

/** Normalizes an optional number to a finite integer >= 1, falling back otherwise. */
export function toFinitePositiveInt(value: number | undefined, fallback: number): number {
    if (value === undefined || !Number.isFinite(value)) {
        return fallback;
    }
    return Math.max(1, Math.floor(value));
}

/** Deterministic UTF-16 code-unit string comparator (locale-independent). */
export function compareCodeUnits(a: string, b: string): -1 | 0 | 1 {
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
}

/** Validates that a TTL (in seconds) is a finite non-negative number when provided. */
export function assertValidTtlSeconds(ttlSeconds: number | undefined, label = "ttlSeconds"): void {
    if (ttlSeconds === undefined) {
        return;
    }
    if (!Number.isFinite(ttlSeconds) || ttlSeconds < 0) {
        throw new RangeError(`Invalid ${label}: expected a finite non-negative number.`);
    }
}
