import { isPlainObject } from "../object/index.js";

export type JwtSegments = readonly [headerPart: string, payloadPart: string, signaturePart: string];

/**
 * Splits a compact JWS/JWT into its 3 non-empty dot-separated segments, or returns `null`.
 * @internal
 */
export function splitJwtSegments(token: string): JwtSegments | null {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
        return null;
    }
    return [parts[0], parts[1], parts[2]];
}

/**
 * Decodes a base64url-encoded JSON segment as a plain object (rejecting arrays and primitives).
 * @internal
 */
export function decodeBase64UrlJsonObject<T extends Record<string, unknown>>(
    segment: string,
): T | null {
    try {
        const raw = Buffer.from(segment, "base64url").toString("utf8");
        const parsed: unknown = JSON.parse(raw);
        return isPlainObject(parsed) ? (parsed as T) : null;
    } catch {
        return null;
    }
}
