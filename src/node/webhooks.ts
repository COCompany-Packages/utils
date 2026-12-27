import { createHmac, timingSafeEqual } from "node:crypto";

export interface SignedWebhookHeaders {
    readonly timestamp: string;
    readonly signature: string;
}

export interface VerifyWebhookSignatureInput {
    readonly rawBody: string;
    readonly secret: string;
    readonly timestampHeader: string;
    readonly signatureHeader: string;
    /** Anti-replay timestamp tolerance in seconds (default: 300). */
    readonly toleranceSeconds?: number | undefined;
    /** Optional deterministic current Unix epoch seconds for unit testing. */
    readonly nowSeconds?: number | undefined;
}

export interface WebhookVerificationResult {
    readonly valid: boolean;
    readonly reason?: string | undefined;
}

/**
 * Produces HMAC-SHA256 webhook signature headers (`X-Timestamp` + `X-Signature`)
 * over `${timestamp}.${rawBody}` using TC39 `Temporal.Now.instant()`.
 */
export function signWebhookPayload(
    rawBody: string,
    secret: string,
    timestampSeconds: number = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000),
): SignedWebhookHeaders {
    const timestamp = String(timestampSeconds);
    const mac = createHmac("sha256", secret)
        .update(`${timestamp}.${rawBody}`, "utf8")
        .digest("hex");
    return {
        timestamp,
        signature: `sha256=${mac}`,
    };
}

/**
 * Verifies an HMAC-SHA256 webhook signature in constant time and rejects timestamps
 * outside the configured anti-replay tolerance window.
 */
export function verifyWebhookSignature(
    input: VerifyWebhookSignatureInput,
): WebhookVerificationResult {
    const trimmedTimestamp = input.timestampHeader.trim();
    if (!/^\d+$/.test(trimmedTimestamp)) {
        return { valid: false, reason: "Invalid timestamp header" };
    }
    const ts = Number(trimmedTimestamp);
    if (!Number.isSafeInteger(ts) || ts <= 0) {
        return { valid: false, reason: "Invalid timestamp header" };
    }
    const nowSec =
        input.nowSeconds ?? Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);
    if (!Number.isFinite(nowSec)) {
        return { valid: false, reason: "Invalid reference timestamp" };
    }
    const tolerance = input.toleranceSeconds ?? 300;
    if (!Number.isFinite(tolerance) || tolerance < 0) {
        return { valid: false, reason: "Invalid anti-replay tolerance" };
    }
    if (Math.abs(nowSec - ts) > tolerance) {
        return { valid: false, reason: "Webhook timestamp outside allowed anti-replay window" };
    }

    const expected = signWebhookPayload(input.rawBody, input.secret, ts).signature;
    const expectedBuf = Buffer.from(expected, "utf8");
    const providedBuf = Buffer.from(input.signatureHeader.trim(), "utf8");
    if (expectedBuf.length !== providedBuf.length) {
        return { valid: false, reason: "Invalid webhook signature" };
    }
    return timingSafeEqual(expectedBuf, providedBuf)
        ? { valid: true }
        : { valid: false, reason: "Invalid webhook signature" };
}
