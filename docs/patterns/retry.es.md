> **Idioma:** [English](./retry.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

# Retry (`@co-company/utils/patterns`)

Primitivas resilientes de reintento con retroceso exponencial acotado, *jitter* equitativo (para evitar tormentas sincronizadas de reintentos), cancelación cooperativa con `AbortSignal`, filtrado selectivo de errores (`shouldRetry`), notificaciones compatibles con `@co-company/logger`, versión sin excepciones orientada a `Result` (`retryResult`) y un `RetryPolicyRegistry` entre archivos para políticas centralizadas y reutilizables.

```ts
import {
    retry,
    retryResult,
    createRetryPolicyRegistry,
    type RetryLoggerLike,
    type RetryOptions,
    type CreateRetryPolicyRegistryOptions,
    type RetryPolicyRegistry,
} from "@co-company/utils/patterns";
```

---

## 1. Propósito y cuándo usarlo

Los fallos transitorios de infraestructura —microcortes de red, respuestas HTTP `429`/`503`, bloqueos temporales de base de datos o reinicios en frío de servicios externos— son inevitables en sistemas distribuidos. El patrón **Retry** encapsula el cálculo de retroceso, *jitter*, cancelación y observabilidad para evitar bucles manuales frágiles.

### Fórmula de retroceso exponencial y *jitter*

Antes del reintento número `attempt + 1` (donde `attempt` es el índice base 0 de la ejecución fallida: `0`, `1`, `2`, ...):

$$\text{exp} = \min(\text{maxDelayMs},\ \text{baseDelayMs} \times 2^{\text{attempt}})$$

- Cuando `jitter` es `true` *(por defecto)*: $\text{delayMs} = \operatorname{round}(\text{exp} \times (0.5 + 0.5 \times r))$, con $r \in [0, 1)$ (*equal jitter* dentro de `[50%, 100%]` de `exp`).
- Cuando `jitter` es `false`: $\text{delayMs} = \text{exp}$.

### Semántica clave

- **Numeración de intentos:** `operation(attempt)` y `shouldRetry(error, attempt)` reciben `attempt` en **base 0** (`0` = llamada inicial, `1` = primer reintento, ..., `maxRetries` = último reintento; hasta `maxRetries + 1` ejecuciones totales). En cambio, `onRetry({ attempt, delayMs, error })` y `logger.warn(...)` informan el número de reintento en **base 1** (`1` para el primer reintento, `2` para el segundo, etc.).
- **Cancelación inmediata:** `options.signal` se comprueba antes de cada intento, antes de programar un reintento y *durante* la espera (limpiando el temporizador al instante y rechazando con `signal.reason ?? new Error("Retry aborted")`).
- **Políticas inmutables:** `createRetryPolicyRegistry` realiza una copia superficial y congela cada política registrada (`Object.freeze({ ...policy })`) para que las sobrescrituras por llamada nunca muten la configuración compartida.

### Cuándo usarlo

- **Llamadas externas idempotentes:** Peticiones HTTP `GET`, `POST` con clave de idempotencia, entregas de webhooks, subidas a almacenamiento de objetos y publicaciones en colas.
- **Contención transitoria en base de datos:** Conflictos de serialización o fallos momentáneos del pool filtrados mediante `shouldRetry`.
- **Políticas estandarizadas entre servicios:** Definir `"http-read"`, `"webhook"` o `"db-write"` una sola vez en `createRetryPolicyRegistry` y permitir sobrescrituras puntuales de `signal`, `logger` o `mapError`.

### Cuándo no usarlo

- **No** reintentes a ciegas operaciones no idempotentes con efectos secundarios (como cobrar una tarjeta sin clave de idempotencia).
- **No** reintentes errores deterministas del cliente (`400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `422 Unprocessable Entity`); exclúyelos siempre en `shouldRetry`.

---

## 2. Referencia completa de la API

### Interfaces

#### `RetryLoggerLike`

Contrato mínimo de logger estructurado compatible con `@co-company/logger`.

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `warn` | `warn?(message: string, context?: Record<string, unknown>): void` | Método opcional de advertencia invocado antes de cada espera con el mensaje `"Retrying failed operation"` y el contexto `{ attempt, maxRetries, delayMs, error }`. |

#### `RetryOptions`

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `maxRetries` | `number \| undefined` | `3` | Máximo de reintentos tras la llamada inicial (acotado a `>= 0`). `0` ejecuta la operación una sola vez sin reintentos. |
| `baseDelayMs` | `number \| undefined` | `100` | Retardo base en milisegundos para el retroceso exponencial (acotado a `>= 0`). |
| `maxDelayMs` | `number \| undefined` | `5000` | Techo máximo del retardo en milisegundos (acotado a `>= baseDelayMs`). |
| `jitter` | `boolean \| undefined` | `true` | Aplica *jitter* equitativo `[50%, 100%]` al retardo exponencial para evitar tormentas sincronizadas. |
| `signal` | `AbortSignal \| undefined` | `undefined` | Señal opcional de cancelación evaluada antes de cada intento y durante la espera (`signal.reason ?? new Error("Retry aborted")`). |
| `shouldRetry` | `((error: unknown, attempt: number) => boolean) \| undefined` | `() => true` | Predicado que decide si un error es reintentable; recibe el `error` y el `attempt` fallido en base 0. |
| `onRetry` | `((info: { readonly attempt: number; readonly delayMs: number; readonly error: unknown }) => void) \| undefined` | `undefined` | Callback invocado antes de dormir para cada reintento (`info.attempt` es el número de reintento en base 1). |
| `logger` | `RetryLoggerLike \| undefined` | `undefined` | Logger estructurado opcional que recibe `warn("Retrying failed operation", { attempt, maxRetries, delayMs, error })`. |

#### `CreateRetryPolicyRegistryOptions`

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `allowOverwrite` | `boolean \| undefined` | `true` | Si es `false`, registrar una clave ya existente lanza `Error('Retry policy "<key>" is already registered')`. |

#### `RetryPolicyRegistry<TKey extends string>`

Registro entre archivos de políticas de reintento congeladas con soporte de sobrescritura por llamada.

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `register` | `key: TKey`, `policy: RetryOptions` | `RetryPolicyRegistry<TKey>` | Almacena `Object.freeze({ ...policy })` bajo `key`. Retorna el registro para encadenamiento. Lanza error si `allowOverwrite === false` y `key` ya existe. |
| `unregister` | `key: TKey` | `boolean` | Elimina `key` del registro. Retorna `true` si existía, `false` en caso contrario. |
| `has` | `key: string` | `key is TKey` | *Type guard* que verifica si `key` está registrada. |
| `keys` | *(ninguno)* | `readonly TKey[]` | Retorna un arreglo con las claves registradas. |
| `get` | `key: TKey` | `Readonly<RetryOptions>` | Devuelve la política congelada para `key`. Lanza `Error('No retry policy registered for key "<key>"')` si no existe. |
| `run` | `key: TKey`, `operation: (attempt: number) => Promise<T> \| T`, `overrides?: RetryOptions` | `Promise<T>` | Ejecuta `retry(operation, { ...registry.get(key), ...overrides })`. |
| `runResult` | `key: TKey`, `operation: (attempt: number) => Promise<T> \| T`, `overrides?: RetryOptions & { readonly mapError?: (error: unknown) => E }` | `Promise<Result<T, E>>` | Ejecuta `retryResult(operation, { ...registry.get(key), ...overrides })`. |
| `clear` | *(ninguno)* | `void` | Elimina todas las políticas registradas. |

---

### Funciones

| Función | Firma | Valores por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `retry` | `retry<T>(operation: (attempt: number) => Promise<T> \| T, options?: RetryOptions)` | `options = {}` (`maxRetries = 3`, `baseDelayMs = 100`, `maxDelayMs = 5000`, `jitter = true`) | `Promise<T>` | Ejecuta `operation(attempt)` con retroceso exponencial acotado, *jitter*, `AbortSignal`, `shouldRetry`, `onRetry` y `logger` opcional. Relanza el último error al agotar intentos, rechazar `shouldRetry` o abortar. |
| `retryResult` | `retryResult<T, E = unknown>(operation: (attempt: number) => Promise<T> \| T, options?: RetryOptions & { readonly mapError?: (error: unknown) => E })` | `E = unknown`, `options = {}`, `mapError = undefined` | `Promise<Result<T, E>>` | Mismo ciclo de vida que `retry`, retornando `ok(value)` en éxito o `err(mapError ? mapError(error) : (error as E))` ante fallo definitivo o cancelación. |
| `createRetryPolicyRegistry` | `createRetryPolicyRegistry<TKey extends string>(initial?: Partial<Record<TKey, RetryOptions>>, options?: CreateRetryPolicyRegistryOptions)` | `initial = {}`, `options = {}` (`allowOverwrite = true`) | `RetryPolicyRegistry<TKey>` | Crea un registro entre archivos de políticas congeladas por nombre. Las entradas `undefined` en `initial` se ignoran. |

---

## 3. Ejemplo de uso independiente

Reintenta una consulta HTTP idempotente con filtrado selectivo de errores (`shouldRetry`), tiempo límite mediante `AbortSignal.timeout` y registro estructurado de advertencias.

```ts
import { AppError } from "@co-company/utils/errors";
import { retry, type RetryLoggerLike } from "@co-company/utils/patterns";

const logger: RetryLoggerLike = {
    warn(message, context) {
        console.warn(`[${Temporal.Now.instant().toString()}] ${message}`, context);
    },
};

interface ExchangeRatesResponse {
    readonly base: string;
    readonly rates: Record<string, number>;
}

const rates = await retry<ExchangeRatesResponse>(
    async (attempt) => {
        const response = await fetch("https://fx.co-company.com/v1/rates?base=USD", {
            headers: { "X-Retry-Attempt": String(attempt) },
        });
        if (response.status >= 400 && response.status < 500 && response.status !== 429) {
            throw AppError.badRequest(`Error de cliente no reintentable: HTTP ${response.status}`);
        }
        if (!response.ok) {
            throw AppError.serviceUnavailable(`Error remoto: HTTP ${response.status}`);
        }
        return (await response.json()) as ExchangeRatesResponse;
    },
    {
        maxRetries: 4,
        baseDelayMs: 150,
        maxDelayMs: 2_500,
        jitter: true,
        signal: AbortSignal.timeout(10_000),
        shouldRetry: (error) => !(error instanceof AppError && error.statusCode === 400),
        onRetry: ({ attempt, delayMs }) => {
            console.info(`Reintento #${attempt} programado en ${delayMs}ms`);
        },
        logger,
    },
);
```

---

## 4. Ejemplo multiarchivo de registro y acceso

Define políticas compartidas una sola vez en `registry.ts`, registra políticas específicas de cada módulo en `feature-a.ts` y consúmelas en `feature-b.ts` con sobrescrituras por solicitud (`signal`, `mapError`).

### `registry.ts`

```ts
import {
    createRegistry,
    createRetryPolicyRegistry,
    createToken,
    type RetryPolicyRegistry,
} from "@co-company/utils/patterns";

export type RetryPolicyKey = "http-read" | "webhook-delivery" | "db-write";

// Registro compartido preconfigurado con una política base de lectura HTTP
export const retryPolicies = createRetryPolicyRegistry<RetryPolicyKey>(
    {
        "http-read": {
            maxRetries: 3,
            baseDelayMs: 100,
            maxDelayMs: 2_000,
            jitter: true,
        },
    },
    { allowOverwrite: false },
);

// Token opcional para integración con PatternRegistry
export const RETRY_POLICIES_TOKEN = createToken<RetryPolicyRegistry<RetryPolicyKey>>(
    "resilience.retryPolicies",
);

export const appPatternRegistry = createRegistry().register(RETRY_POLICIES_TOKEN, retryPolicies);
```

### `feature-a.ts` (Registro)

```ts
import { AppError } from "@co-company/utils/errors";
import { retryPolicies } from "./registry.js";

// El módulo de webhooks registra una política con retroceso más amplio para socios externos
retryPolicies.register("webhook-delivery", {
    maxRetries: 5,
    baseDelayMs: 500,
    maxDelayMs: 15_000,
    jitter: true,
    shouldRetry: (error) => {
        if (error instanceof AppError) {
            return error.statusCode === 429 || error.statusCode >= 500;
        }
        return true;
    },
});
```

### `feature-b.ts` (Consumo)

```ts
import { AppError } from "@co-company/utils/errors";
import { match } from "@co-company/utils/patterns";
import { appPatternRegistry, RETRY_POLICIES_TOKEN } from "./registry.js";

export async function deliverPartnerWebhook(
    url: string,
    payload: Record<string, unknown>,
    signal: AbortSignal,
) {
    const policies = appPatternRegistry.resolve(RETRY_POLICIES_TOKEN);

    // Ejecuta usando la política congelada "webhook-delivery" más sobrescrituras de la llamada
    const outcome = await policies.runResult(
        "webhook-delivery",
        async (attempt) => {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-Delivery-Attempt": String(attempt + 1),
                    "X-Sent-At": Temporal.Now.instant().toString(),
                },
                body: JSON.stringify(payload),
                signal,
            });
            if (!response.ok) {
                throw new AppError(
                    response.status === 429 ? "TOO_MANY_REQUESTS" : "SERVICE_UNAVAILABLE",
                    `El destino del webhook respondió HTTP ${response.status}`,
                    response.status,
                );
            }
            return { deliveredAt: Temporal.Now.instant().toString(), status: response.status };
        },
        {
            signal,
            mapError: (error) =>
                error instanceof AppError
                    ? error
                    : AppError.serviceUnavailable(
                          error instanceof Error ? error.message : String(error),
                      ),
        },
    );

    return match(outcome, {
        ok: (receipt) => ({ delivered: true as const, ...receipt }),
        err: (error) => ({ delivered: false as const, code: error.code, message: error.message }),
    });
}
```

---

## 5. Uso avanzado: `retryResult` + `RetryPolicyRegistry` + `ResultPipeline`

Combina `retryResult` (o `retryPolicies.runResult`) dentro de un [`ResultPipeline`](./pipeline.es.md) para que los errores transitorios se reintenten automáticamente y los fallos definitivos fluyan por la rama `Err` sin lanzar excepciones.

```ts
import { AppError } from "@co-company/utils/errors";
import {
    createResultPipeline,
    createRetryPolicyRegistry,
    ok,
    retryResult,
} from "@co-company/utils/patterns";

const servicePolicies = createRetryPolicyRegistry<"inventory-sync">({
    "inventory-sync": {
        maxRetries: 2,
        baseDelayMs: 100,
        maxDelayMs: 1_000,
        jitter: false, // Retardos deterministas útiles en pruebas y workers predecibles
    },
});

const syncOrderPipeline = createResultPipeline<
    { readonly sku: string; readonly qty: number },
    AppError
>()
    .pipe(async (input) =>
        // `retryResult` independiente devolviendo `Result<T, AppError>` directamente
        retryResult(
            async () => ({
                ...input,
                reservedAt: Temporal.Now.instant().toString(),
            }),
            {
                maxRetries: 2,
                baseDelayMs: 50,
                mapError: (reason) =>
                    AppError.serviceUnavailable(
                        `Falló la reserva para ${input.sku}: ${String(reason)}`,
                    ),
            },
        ),
    )
    .pipe(async (reserved) =>
        // `runResult` basado en política registrada con telemetría `onRetry` por llamada
        servicePolicies.runResult(
            "inventory-sync",
            async () => ({
                ...reserved,
                synced: true,
            }),
            {
                onRetry: ({ attempt, delayMs }) => {
                    console.warn(`Reintento de sincronización #${attempt} en ${delayMs}ms`);
                },
                mapError: (reason) =>
                    AppError.serviceUnavailable(`Falló la sincronización: ${String(reason)}`),
            },
        ),
    )
    .pipe((synced) => ok(synced));

const finalResult = await syncOrderPipeline.execute({ sku: "SKU-404", qty: 3 });
```
