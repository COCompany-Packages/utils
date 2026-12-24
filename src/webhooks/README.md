# `@co-company/utils/webhooks`

Punto de entrada dedicado para firmar y verificar cargas útiles de webhooks mediante **HMAC-SHA256**, comparación en tiempo constante (`timingSafeEqual`) y ventana anti-repetición (*anti-replay*) respaldada por TC39 `Temporal`. Re-exporta íntegramente `src/node/webhooks.ts`.

## Importación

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

## Tipos exportados

### `SignedWebhookHeaders`

Par de encabezados generados por `signWebhookPayload` listos para enviar en una petición HTTP (por ejemplo `X-Timestamp` y `X-Signature`).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `timestamp` | `string` | *(obligatorio)* | Marca de tiempo Unix en segundos convertida a cadena. |
| `signature` | `string` | *(obligatorio)* | Firma HMAC-SHA256 con prefijo `sha256=<hex>` calculada sobre `${timestamp}.${rawBody}`. |

### `VerifyWebhookSignatureInput`

Objeto de entrada para `verifyWebhookSignature`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `rawBody` | `string` | *(obligatorio)* | Cuerpo HTTP crudo exacto recibido (sin re-serializar JSON) tal como se firmó en origen. |
| `secret` | `string` | *(obligatorio)* | Secreto compartido del webhook utilizado para recalcular el HMAC-SHA256. |
| `timestampHeader` | `string` | *(obligatorio)* | Valor del encabezado `X-Timestamp` recibido (segundos Unix). |
| `signatureHeader` | `string` | *(obligatorio)* | Valor del encabezado `X-Signature` recibido (formato `sha256=<hex>`). |
| `toleranceSeconds` | `number \| undefined` | `300` | Ventana anti-repetición máxima permitida en segundos (`|nowSeconds - timestamp| <= toleranceSeconds`). |
| `nowSeconds` | `number \| undefined` | `Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)` | Reloj Unix opcional en segundos para pruebas deterministas. |

### `WebhookVerificationResult`

Resultado devuelto por `verifyWebhookSignature`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `valid` | `boolean` | *(obligatorio)* | `true` si el timestamp está dentro de la ventana permitida y la firma coincide en tiempo constante. |
| `reason` | `string \| undefined` | `undefined` | Motivo legible del rechazo cuando `valid` es `false` (timestamp inválido, fuera de ventana o firma inválida). |

---

## Funciones exportadas

### `signWebhookPayload(rawBody, secret, timestampSeconds?)`

Calcula los encabezados de firma HMAC-SHA256 (`timestamp` y `signature` con prefijo `sha256=`) sobre la cadena `${timestampSeconds}.${rawBody}`.

**Valor de retorno:** `SignedWebhookHeaders`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `rawBody` | `string` | *(obligatorio)* | Cadena exacta del cuerpo del webhook a enviar. |
| `secret` | `string` | *(obligatorio)* | Clave secreta compartida del endpoint webhook. |
| `timestampSeconds` | `number` | `Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)` | Marca de tiempo Unix en segundos usada para firmar y ligar la firma a un instante concreto. |

#### Ejemplo práctico

```ts
import { signWebhookPayload } from "@co-company/utils/webhooks";

const payload = JSON.stringify({
    event: "invoice.paid",
    occurredAt: Temporal.Now.instant().toString(),
    invoiceId: "inv_901",
});

const headers = signWebhookPayload(
    payload, // Cuerpo JSON exacto a enviar
    "whsec_super_secret_key", // Secreto compartido del webhook
    Math.floor(Temporal.Now.instant().epochMilliseconds / 1000), // Timestamp Unix actual usando Temporal
);
// Enviar en la petición como:
// "X-Timestamp": headers.timestamp
// "X-Signature": headers.signature
```

---

### `verifyWebhookSignature(input)`

Valida primero que `timestampHeader` sea un entero positivo dentro de `toleranceSeconds` respecto al reloj actual (`Temporal.Now.instant()`) y luego compara la firma HMAC-SHA256 esperada contra `signatureHeader` en tiempo constante con `crypto.timingSafeEqual`.

**Valor de retorno:** `WebhookVerificationResult`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `input` | `VerifyWebhookSignatureInput` | *(obligatorio)* | Cuerpo crudo, secreto, encabezados recibidos, tolerancia anti-replay y reloj opcional (ver tabla `VerifyWebhookSignatureInput`). |

#### Ejemplo práctico

```ts
import { signWebhookPayload, verifyWebhookSignature } from "@co-company/utils/webhooks";

const rawBody = '{"event":"subscription.renewed","id":"sub_42"}';
const secret = "whsec_super_secret_key";
const signed = signWebhookPayload(rawBody, secret);

const check = verifyWebhookSignature({
    rawBody, // Cuerpo crudo recibido del middleware HTTP
    secret, // Secreto configurado para este consumidor
    timestampHeader: signed.timestamp, // Valor del encabezado X-Timestamp
    signatureHeader: signed.signature, // Valor del encabezado X-Signature
    toleranceSeconds: 180, // Acepta hasta 3 minutos de antigüedad/desfase
});

if (!check.valid) {
    throw new Error(`Webhook rechazado: ${check.reason}`);
}
```
