> **Language:** **English** | [Español](./webhooks.es.md) · [Package README](../../README.md)

# Webhook Signing & Verification (`@co-company/utils/webhooks`)

Focused, zero-dependency HMAC-SHA256 webhook signature helpers built on `node:crypto` and TC39 `Temporal`. Produces timestamped signature headers (`X-Timestamp` + `X-Signature`) and verifies incoming requests in constant time with configurable anti-replay tolerance.

> **Runtime requirement:** Node.js `>=26.0.0` (with TC39 `Temporal`). These symbols are also re-exported from [`@co-company/utils/node`](./node.md).

```ts
import {
    signWebhookPayload,
    verifyWebhookSignature,
    type SignedWebhookHeaders,
    type VerifyWebhookSignatureInput,
    type WebhookVerificationResult,
} from "@co-company/utils/webhooks";
```

---

## 1. Overview & When to Use It

Webhook receivers must prove two things before processing a payload:
1. **Authenticity & integrity:** The raw request body was signed by a party holding the shared webhook secret (preventing spoofing and tampering).
2. **Freshness (anti-replay):** The signature was generated recently enough that an attacker cannot replay a captured HTTP request hours later.

`signWebhookPayload` computes HMAC-SHA256 over `${timestamp}.${rawBody}` and formats the digest as `sha256=<hex>`. `verifyWebhookSignature` validates the timestamp format, checks the anti-replay window, recomputes the expected signature, and compares byte buffers with `timingSafeEqual`.

### When to Use It

- **Outbound webhooks:** Sign JSON payloads before dispatching them to customer or partner callback URLs.
- **Inbound webhook endpoints:** Verify raw body bytes in Express, Fastify, or NestJS middleware/controllers before triggering billing, order, or sync workflows.
- **Deterministic tests:** Pass explicit `timestampSeconds` and `nowSeconds` values to test expiration boundaries without mocking global clocks.

### Important Security Note

Always verify against the **exact raw request body string** received over the wire — never re-serialize a parsed JSON object (`JSON.stringify(req.body)`), as whitespace or key-ordering differences will invalidate the HMAC.

---

## 2. Complete API Reference

### Interfaces

#### `SignedWebhookHeaders`

| Property | Type | Description |
| :--- | :--- | :--- |
| `timestamp` | `readonly string` | Unix epoch seconds as a string (suitable for `X-Timestamp`). |
| `signature` | `readonly string` | HMAC-SHA256 signature prefixed with `"sha256="` (suitable for `X-Signature`). |

#### `VerifyWebhookSignatureInput`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `rawBody` | `readonly string` | Required | Exact raw UTF-8 request body string. |
| `secret` | `readonly string` | Required | Shared webhook signing secret. |
| `timestampHeader` | `readonly string` | Required | Received timestamp header value (trimmed before validation; must match `/^\d+$/` and parse to a positive safe integer). |
| `signatureHeader` | `readonly string` | Required | Received signature header value (trimmed before comparison, e.g., `"sha256=..."`). |
| `toleranceSeconds` | `readonly number \| undefined` | `300` | Allowed anti-replay window in seconds (`\|nowSec - ts\| <= tolerance`). Must be finite and `>= 0`. |
| `nowSeconds` | `readonly number \| undefined` | `Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)` | Optional reference Unix epoch seconds for deterministic unit testing. Must be finite. |

#### `WebhookVerificationResult`

| Property | Type | Description |
| :--- | :--- | :--- |
| `valid` | `readonly boolean` | `true` if timestamp, anti-replay window, and constant-time HMAC check all pass. |
| `reason` | `readonly string \| undefined` | Human-readable failure reason when `valid` is `false`; omitted when `valid` is `true`. |

### Functions

| Function | Signature | Default(s) | Return Type | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `signWebhookPayload` | `(rawBody: string, secret: string, timestampSeconds?: number)` | `timestampSeconds = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)` | `SignedWebhookHeaders` | Computes `createHmac("sha256", secret).update(\`${timestamp}.${rawBody}\`, "utf8").digest("hex")` and returns `{ timestamp, signature: \`sha256=${mac}\` }`. |
| `verifyWebhookSignature` | `(input: VerifyWebhookSignatureInput)` | `toleranceSeconds = 300`, `nowSeconds = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)` | `WebhookVerificationResult` | Never throws on invalid input; returns `{ valid: false, reason }` for all validation or cryptographic failures. |

### Exact Failure Reasons Returned by `verifyWebhookSignature`

| Condition | Returned `reason` |
| :--- | :--- |
| `timestampHeader.trim()` fails `/^\d+$/`, is not a safe integer, or is `<= 0` | `"Invalid timestamp header"` |
| `nowSeconds` is not finite (`NaN`, `Infinity`, `-Infinity`) | `"Invalid reference timestamp"` |
| `toleranceSeconds` is not finite or `< 0` | `"Invalid anti-replay tolerance"` |
| `Math.abs(nowSec - ts) > tolerance` | `"Webhook timestamp outside allowed anti-replay window"` |
| Signature byte length differs or `timingSafeEqual` returns `false` | `"Invalid webhook signature"` |

---

## 3. Examples

### Quick Start: Sign and Verify a Webhook Payload

```ts
import {
    signWebhookPayload,
    verifyWebhookSignature,
} from "@co-company/utils/webhooks";

const secret = process.env.WEBHOOK_SECRET ?? "whsec_demo_secret";
const rawBody = JSON.stringify({
    event: "invoice.paid",
    invoiceId: "inv_2026_0042",
    occurredAt: Temporal.Now.instant().toString(),
});

// Sender signs the raw body
const headers = signWebhookPayload(rawBody, secret);
// headers -> { timestamp: "1798740574", signature: "sha256=..." }

// Receiver verifies incoming headers
const result = verifyWebhookSignature({
    rawBody,
    secret,
    timestampHeader: headers.timestamp,
    signatureHeader: headers.signature,
});

if (!result.valid) {
    throw new Error(`Webhook rejected: ${result.reason}`);
}
```

### Variant 1: Outbound Webhook Dispatch with `fetch`

```ts
import { signWebhookPayload } from "@co-company/utils/webhooks";

export async function sendSignedWebhook(
    endpointUrl: string,
    secret: string,
    eventType: string,
    data: Record<string, unknown>,
): Promise<Response> {
    const rawBody = JSON.stringify({
        type: eventType,
        sentAt: Temporal.Now.instant().toString(),
        data,
    });

    const { timestamp, signature } = signWebhookPayload(rawBody, secret);

    return fetch(endpointUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Timestamp": timestamp,
            "X-Signature": signature,
        },
        body: rawBody,
    });
}
```

### Variant 2: Inbound Verification with Custom Anti-Replay Window & Secret Rotation

```ts
import { verifyWebhookSignature } from "@co-company/utils/webhooks";

export function verifyWithRotatedSecrets(
    rawBody: string,
    timestampHeader: string,
    signatureHeader: string,
    activeSecrets: readonly string[],
): { valid: boolean; reason?: string } {
    let lastReason: string | undefined;

    for (const secret of activeSecrets) {
        const result = verifyWebhookSignature({
            rawBody,
            secret,
            timestampHeader,
            signatureHeader,
            toleranceSeconds: 120, // tighter 2-minute anti-replay window
        });

        if (result.valid) {
            return { valid: true };
        }
        lastReason = result.reason;

        // Timestamp/tolerance errors apply to every secret; fail fast
        if (result.reason !== "Invalid webhook signature") {
            return { valid: false, reason: result.reason };
        }
    }

    return { valid: false, reason: lastReason ?? "Invalid webhook signature" };
}
```

### Variant 3: Deterministic Boundary Testing with TC39 `Temporal`

```ts
import { signWebhookPayload, verifyWebhookSignature } from "@co-company/utils/webhooks";

const secret = "whsec_test_key";
const rawBody = '{"event":"order.shipped","orderId":"ord_99"}';

const baseInstant = Temporal.Instant.from("2026-12-31T18:00:00Z");
const signedAtSec = Math.floor(baseInstant.epochMilliseconds / 1000);
const signed = signWebhookPayload(rawBody, secret, signedAtSec);

// Exactly at the 300-second boundary -> valid
const onBoundary = verifyWebhookSignature({
    rawBody,
    secret,
    timestampHeader: signed.timestamp,
    signatureHeader: signed.signature,
    toleranceSeconds: 300,
    nowSeconds: signedAtSec + 300,
});

// 1 second past the boundary -> rejected
const expired = verifyWebhookSignature({
    rawBody,
    secret,
    timestampHeader: signed.timestamp,
    signatureHeader: signed.signature,
    toleranceSeconds: 300,
    nowSeconds: signedAtSec + 301,
});

console.log({ onBoundary, expired });
// onBoundary -> { valid: true }
// expired    -> { valid: false, reason: "Webhook timestamp outside allowed anti-replay window" }
```
