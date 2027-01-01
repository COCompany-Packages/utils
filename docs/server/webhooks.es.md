> **Idioma:** [English](./webhooks.md) | **Español** · [README del paquete](../../README.es.md)

# Firma y Verificación de Webhooks (`@co-company/utils/webhooks`)

Helpers ligeros y sin dependencias externas para firma HMAC-SHA256 de webhooks, basados en `node:crypto` y TC39 `Temporal`. Generan encabezados con marca temporal (`X-Timestamp` + `X-Signature`) y verifican peticiones entrantes en tiempo constante con tolerancia anti-replay configurable.

> **Requisito de entorno:** Node.js `>=26.0.0` (con TC39 `Temporal`). Estos símbolos también se reexportan desde [`@co-company/utils/node`](./node.es.md).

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

## 1. Descripción General y Cuándo Usarlo

Todo receptor de webhooks debe demostrar dos propiedades antes de procesar un cuerpo:
1. **Autenticidad e integridad:** El cuerpo sin procesar fue firmado por quien posee el secreto compartido (evita suplantación y manipulación).
2. **Frescura (anti-replay):** La firma se generó hace suficientemente poco como para impedir que un atacante reutilice una petición HTTP capturada.

`signWebhookPayload` calcula HMAC-SHA256 sobre `${timestamp}.${rawBody}` y formatea el resultado como `sha256=<hex>`. `verifyWebhookSignature` valida el formato del *timestamp*, comprueba la ventana anti-replay, recalcula la firma esperada y compara los buffers en tiempo constante con `timingSafeEqual`.

### Cuándo usarlo

- **Webhooks salientes:** Firma cargas JSON antes de enviarlas a URLs de clientes o socios externos.
- **Endpoints de webhooks entrantes:** Verifica los bytes originales en middleware o controladores de Express, Fastify o NestJS antes de ejecutar procesos de facturación, pedidos o sincronización.
- **Pruebas determinísticas:** Pasa valores explícitos de `timestampSeconds` y `nowSeconds` para probar límites de expiración sin simular el reloj global.

### Nota importante de seguridad

Verifica siempre contra la **cadena exacta del cuerpo sin procesar** recibida por red; nunca vuelvas a serializar un objeto JSON ya parseado (`JSON.stringify(req.body)`), porque diferencias de espacios o de orden de claves invalidarán el HMAC.

---

## 2. Referencia Completa de la API

### Interfaces

#### `SignedWebhookHeaders`

| Propiedad | Tipo | Descripción |
| :--- | :--- | :--- |
| `timestamp` | `readonly string` | Segundos desde la época Unix como cadena (adecuado para `X-Timestamp`). |
| `signature` | `readonly string` | Firma HMAC-SHA256 con prefijo `"sha256="` (adecuada para `X-Signature`). |

#### `VerifyWebhookSignatureInput`

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `rawBody` | `readonly string` | Requerida | Cuerpo UTF-8 original y exacto de la petición. |
| `secret` | `readonly string` | Requerida | Secreto compartido de firma del webhook. |
| `timestampHeader` | `readonly string` | Requerida | Valor del encabezado de timestamp (se recorta con `trim()`; debe cumplir `/^\d+$/` y ser un entero seguro positivo). |
| `signatureHeader` | `readonly string` | Requerida | Valor del encabezado de firma (se recorta con `trim()`, p. ej. `"sha256=..."`). |
| `toleranceSeconds` | `readonly number \| undefined` | `300` | Ventana anti-replay permitida en segundos (`\|nowSec - ts\| <= tolerance`). Debe ser finita y `>= 0`. |
| `nowSeconds` | `readonly number \| undefined` | `Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)` | Segundos Unix de referencia opcionales para pruebas determinísticas. Debe ser finito. |

#### `WebhookVerificationResult`

| Propiedad | Tipo | Descripción |
| :--- | :--- | :--- |
| `valid` | `readonly boolean` | `true` si el timestamp, la ventana anti-replay y la comparación HMAC en tiempo constante son válidos. |
| `reason` | `readonly string \| undefined` | Motivo legible del fallo cuando `valid` es `false`; omitido cuando `valid` es `true`. |

### Funciones

| Función | Firma | Valor(es) por defecto | Tipo de retorno | Notas |
| :--- | :--- | :--- | :--- | :--- |
| `signWebhookPayload` | `(rawBody: string, secret: string, timestampSeconds?: number)` | `timestampSeconds = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)` | `SignedWebhookHeaders` | Calcula `createHmac("sha256", secret).update(\`${timestamp}.${rawBody}\`, "utf8").digest("hex")` y devuelve `{ timestamp, signature: \`sha256=${mac}\` }`. |
| `verifyWebhookSignature` | `(input: VerifyWebhookSignatureInput)` | `toleranceSeconds = 300`, `nowSeconds = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)` | `WebhookVerificationResult` | Nunca lanza por entrada inválida; devuelve `{ valid: false, reason }` ante cualquier fallo de validación o criptografía. |

### Motivos exactos devueltos por `verifyWebhookSignature`

| Condición | `reason` devuelto |
| :--- | :--- |
| `timestampHeader.trim()` no cumple `/^\d+$/`, no es entero seguro o es `<= 0` | `"Invalid timestamp header"` |
| `nowSeconds` no es finito (`NaN`, `Infinity`, `-Infinity`) | `"Invalid reference timestamp"` |
| `toleranceSeconds` no es finito o es `< 0` | `"Invalid anti-replay tolerance"` |
| `Math.abs(nowSec - ts) > tolerance` | `"Webhook timestamp outside allowed anti-replay window"` |
| La longitud de la firma difiere o `timingSafeEqual` devuelve `false` | `"Invalid webhook signature"` |

---

## 3. Ejemplos

### Inicio rápido: Firmar y verificar una carga de webhook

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

// El emisor firma el cuerpo sin procesar
const headers = signWebhookPayload(rawBody, secret);
// headers -> { timestamp: "1798740574", signature: "sha256=..." }

// El receptor verifica los encabezados entrantes
const result = verifyWebhookSignature({
    rawBody,
    secret,
    timestampHeader: headers.timestamp,
    signatureHeader: headers.signature,
});

if (!result.valid) {
    throw new Error(`Webhook rechazado: ${result.reason}`);
}
```

### Variante 1: Envío saliente de webhook con `fetch`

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

### Variante 2: Verificación entrante con ventana personalizada y rotación de secretos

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
            toleranceSeconds: 120, // ventana anti-replay más estricta de 2 minutos
        });

        if (result.valid) {
            return { valid: true };
        }
        lastReason = result.reason;

        // Los errores de timestamp o tolerancia aplican a todos los secretos; fallar rápido
        if (result.reason !== "Invalid webhook signature") {
            return { valid: false, reason: result.reason };
        }
    }

    return { valid: false, reason: lastReason ?? "Invalid webhook signature" };
}
```

### Variante 3: Pruebas determinísticas de límite con TC39 `Temporal`

```ts
import { signWebhookPayload, verifyWebhookSignature } from "@co-company/utils/webhooks";

const secret = "whsec_test_key";
const rawBody = '{"event":"order.shipped","orderId":"ord_99"}';

const baseInstant = Temporal.Instant.from("2026-12-31T18:00:00Z");
const signedAtSec = Math.floor(baseInstant.epochMilliseconds / 1000);
const signed = signWebhookPayload(rawBody, secret, signedAtSec);

// Exactamente en el límite de 300 segundos -> válido
const onBoundary = verifyWebhookSignature({
    rawBody,
    secret,
    timestampHeader: signed.timestamp,
    signatureHeader: signed.signature,
    toleranceSeconds: 300,
    nowSeconds: signedAtSec + 300,
});

// 1 segundo fuera del límite -> rechazado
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
