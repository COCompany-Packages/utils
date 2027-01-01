> **Idioma:** [English](./http.md) | **Español** · [README del paquete](../../README.es.md)

# Utilidades HTTP (`@co-company/utils/http`)

Utilidades HTTP sin dependencias y agnósticas del entorno de ejecución para analizar cabeceras `Authorization` (`Bearer` y `Basic`), leer y redactar parámetros de consulta de forma segura, detectar direcciones loopback, resolver la IP del cliente detrás de proxies inversos y ejecutar llamadas `fetch` resilientes con `AbortSignal.timeout` por intento y espera lineal configurable.

```ts
import {
    extractBearerToken,
    parseBasicAuth,
    parseSafeQueryParams,
    getQueryParamInsensitive,
    toSafeQueryKeys,
    isLoopbackIp,
    extractClientIp,
    fetchWithRetry,
    type BasicAuthCredentials,
    type HeaderReadableRequest,
    type FetchWithRetryOptions,
} from "@co-company/utils/http";
```

---

## Resumen y cuándo utilizarlo

Los servicios, API gateways y clientes frontend resuelven repetidamente los mismos casos límite HTTP: extraer tokens sin fallar por mayúsculas o espacios, decodificar credenciales Basic Auth que contienen dos puntos o caracteres UTF-8, registrar nombres de parámetros de consulta sin exponer secretos, obtener la IP real del cliente en Express/Fastify/Web y envolver `fetch` con timeouts y reintentos.

`@co-company/utils/http` no contiene importaciones `node:*`. Funciona de manera idéntica en Node.js (usando `Buffer` cuando está disponible para decodificación base64), navegadores, runtimes Edge y entornos SSR (con respaldo mediante `atob` + `TextDecoder("utf-8")`).

### Cuándo utilizarlo

- **Middlewares y guards de autenticación:** Analizar cabeceras `Authorization: Bearer <token>` o `Authorization: Basic <base64>` de forma segura sin lanzar excepciones ante entradas malformadas.
- **Logging estructurado de solicitudes:** Registrar únicamente las claves de consulta con `toSafeQueryKeys` sin filtrar tokens, firmas ni datos sensibles contenidos en los valores.
- **Limitación de tasa y auditoría detrás de proxies:** Resolver la IP del cliente en orden coherente entre `x-real-ip`, `x-forwarded-for` y `req.ip`, e identificar tráfico loopback exacto con `isLoopbackIp`.
- **Solicitudes salientes resilientes:** Usar `fetchWithRetry` en llamadas HTTP idempotentes que requieren timeout por intento, composición con el `AbortSignal` del llamador y reintentos según el código de estado.

### Cuándo no utilizarlo

- Para **backoff exponencial con jitter, hooks de logger, envoltura `Result` o registros compartidos de políticas**, usa `retry` / `retryResult` / `createRetryPolicyRegistry` de `@co-company/utils/patterns`.
- Para **validación amplia de hosts en producción** (incluyendo `127.0.0.0/8`, `0.0.0.0`, `*.local`, `*.test` y `example.com`), usa `isLocalOrExampleHost` de `@co-company/utils/env` en lugar de `isLoopbackIp`.

---

## Referencia de API

### Resumen

| Exportación | Tipo | Propósito |
| :--- | :--- | :--- |
| `BasicAuthCredentials` | `interface` | Objeto `{ username, password }` decodificado devuelto por `parseBasicAuth`. |
| `HeaderReadableRequest` | `interface` | Contrato estructural de solicitud aceptado por `extractClientIp`. |
| `FetchWithRetryOptions` | `interface` | Opciones de timeout, reintentos, `fetch` personalizado y predicado de respuesta para `fetchWithRetry`. |
| `extractBearerToken` | `function` | Extrae un token Bearer recortado desde una cabecera `Authorization` (esquema insensible a mayúsculas). |
| `parseBasicAuth` | `function` | Decodifica una cabecera `Basic` en UTF-8 hacia `{ username, password }`. |
| `parseSafeQueryParams` | `function` | Analiza de forma segura cualquier entrada de consulta en una instancia de `URLSearchParams`. |
| `getQueryParamInsensitive` | `function` | Busca el primer parámetro no vacío que coincida con una lista de nombres candidatos (sin distinguir mayúsculas). |
| `toSafeQueryKeys` | `function` | Extrae nombres únicos de parámetros de consulta sin exponer sus valores. |
| `isLoopbackIp` | `function` | Comprueba si una cadena IP o host coincide exactamente con un literal loopback estándar. |
| `extractClientIp` | `function` | Resuelve la IP del cliente en orden: override → `x-real-ip` → primer salto de `x-forwarded-for` → `req.ip`. |
| `fetchWithRetry` | `function` | Ejecuta `fetch` con `AbortSignal.timeout` por intento y espera lineal de reintento. |

---

### Interfaces

#### `BasicAuthCredentials`

Credenciales decodificadas devueltas por `parseBasicAuth`.

| Propiedad | Tipo | Solo lectura | Descripción |
| :--- | :--- | :--- | :--- |
| `username` | `string` | Sí | Subcadena anterior al primer carácter `:` en la carga decodificada. |
| `password` | `string` | Sí | Subcadena posterior al primer carácter `:` (preserva dos puntos adicionales). |

#### `HeaderReadableRequest`

Contrato estructural mínimo compatible con Express, Fastify, NestJS, `http.IncomingMessage` de Node y objetos mock planos.

| Propiedad / Método | Tipo | Solo lectura | Opcional | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `ip` | `string \| undefined` | Sí | Sí | IP de respaldo cuando no hay cabecera de proxy ni override explícito. |
| `headers` | `Readonly<Record<string, string \| string[] \| undefined>>` | Sí | Sí | Mapa de cabeceras inspeccionado sin distinguir mayúsculas cuando no se proporciona `header()`. |
| `header` | `(name: string) => string \| undefined` | — | Sí | Método lector opcional (ej. `req.header(name)` en Express). Tiene prioridad sobre `headers` cuando existe. |

#### `FetchWithRetryOptions`

Opciones aceptadas como tercer argumento de `fetchWithRetry`.

| Propiedad | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `timeoutMs` | `number \| undefined` | `5000` | Timeout por intento en milisegundos pasado a `AbortSignal.timeout`. Valores no finitos o `<= 0` vuelven a `5000`. |
| `maxRetries` | `number \| undefined` | `1` | Número de reintentos *posteriores* al intento inicial (`maxRetries + 1` intentos totales). Se normaliza a entero finito no negativo; `0` desactiva reintentos. |
| `retryDelayMs` | `number \| undefined` | `150` | Retardo base en milisegundos. La espera tras el `attempt` fallido (base 0) es `retryDelayMs * (attempt + 1)` (espera lineal: ej. 150 ms, 300 ms, 450 ms). Valores no finitos vuelven a `150` (valores negativos finitos se ajustan a `0`). |
| `fetchImpl` | `typeof fetch \| undefined` | `globalThis.fetch` | Implementación `fetch` personalizada para inyección de dependencias, pruebas o instrumentación. |
| `shouldRetryResponse` | `((response: Response) => boolean) \| undefined` | `undefined` | Predicado evaluado sobre objetos `Response` resueltos. Si devuelve `true`, cancela el cuerpo y reintenta si quedan intentos y `init.signal` no fue abortado. |

---

### Funciones

#### `extractBearerToken(authHeader)`

```ts
function extractBearerToken(authHeader: string | undefined | null): string | undefined
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `authHeader` | `string \| undefined \| null` | — | Valor crudo de la cabecera `Authorization`. |

- **Retorna:** `string | undefined` — El token recortado, o `undefined` si `authHeader` no es cadena, no coincide con `/^Bearer\s+(.+)$/i` o solo contiene espacios tras el esquema.
- **Lanza:** Nunca.
- **Notas:** La coincidencia del esquema no distingue mayúsculas (`bearer`, `Bearer`, `BEARER`), mientras que el contenido del token conserva sus mayúsculas/minúsculas originales.

#### `parseBasicAuth(authHeader)`

```ts
function parseBasicAuth(authHeader: string | undefined | null): BasicAuthCredentials | undefined
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `authHeader` | `string \| undefined \| null` | — | Valor crudo de la cabecera `Authorization`. |

- **Retorna:** `BasicAuthCredentials | undefined` — `{ username, password }`, o `undefined` si la entrada no es cadena, no coincide con `/^Basic\s+(.+)$/i`, falla la decodificación base64/UTF-8 o el texto decodificado no contiene `:`.
- **Lanza:** Nunca (los errores de decodificación se capturan internamente y devuelven `undefined`).
- **Notas:** Divide en el *primer* carácter `:` (`indexOf(":")`), preservando contraseñas que contengan `:`. Usa decodificación UTF-8 tanto en Node.js (`Buffer`) como en navegadores (`atob` + `TextDecoder("utf-8")`).

#### `parseSafeQueryParams(rawQuery)`

```ts
function parseSafeQueryParams(rawQuery: unknown): URLSearchParams
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `rawQuery` | `unknown` | — | Cadena de consulta cruda (con o sin `?` inicial) o cualquier valor desconocido. |

- **Retorna:** `URLSearchParams` — `URLSearchParams` vacío si `rawQuery` no es cadena o queda vacío tras quitar un único `?` inicial; de lo contrario, `new URLSearchParams(clean)`.
- **Lanza:** Nunca ante entradas que no sean cadenas.

#### `getQueryParamInsensitive(params, candidateNames)`

```ts
function getQueryParamInsensitive(
    params: URLSearchParams,
    candidateNames: readonly string[],
): string | undefined
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `params` | `URLSearchParams` | — | Parámetros de consulta ya analizados. |
| `candidateNames` | `readonly string[]` | — | Lista ordenada de nombres candidatos (mayor prioridad primero). |

- **Retorna:** `string | undefined` — El primer valor recortado y no vacío cuya clave coincida sin distinguir mayúsculas con alguno de los nombres candidatos, o `undefined` si no hay coincidencia.
- **Lanza:** Nunca.
- **Notas:** Los valores vacíos o de solo espacios se omiten y la búsqueda continúa con las siguientes entradas o nombres candidatos.

#### `toSafeQueryKeys(rawQuery)`

```ts
function toSafeQueryKeys(rawQuery: unknown): string[]
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `rawQuery` | `unknown` | — | Cadena de consulta cruda (con o sin `?` inicial) o entrada desconocida. |

- **Retorna:** `string[]` — Arreglo deduplicado con únicamente los nombres de clave. Si una clave malformada contiene `=`, se elimina todo desde `=` en adelante.
- **Lanza:** Nunca.

#### `isLoopbackIp(ip)`

```ts
function isLoopbackIp(ip: string | undefined | null): boolean
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `ip` | `string \| undefined \| null` | — | Dirección IP o nombre de host candidato. |

- **Retorna:** `boolean` — `true` únicamente si la cadena recortada y en minúsculas coincide con `"127.0.0.1"`, `"::1"`, `"::ffff:127.0.0.1"` o `"localhost"`; `false` en cualquier otro caso (incluyendo `undefined`, `null` o `""`).
- **Lanza:** Nunca.
- **Notas:** Realiza comparación literal exacta. **No** coincide con otras direcciones en `127.0.0.0/8` (ej. `127.0.0.2`). Usa `isLocalOrExampleHost` de `@co-company/utils/env` para validaciones de rango CIDR o dominios.

#### `extractClientIp(req, explicitIp?)`

```ts
function extractClientIp(
    req: HeaderReadableRequest,
    explicitIp?: string,
): string | undefined
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `req` | `HeaderReadableRequest` | — | Objeto de solicitud entrante que expone `header()`, `headers` y/o `ip`. |
| `explicitIp` | `string \| undefined` | `undefined` | Override explícito opcional (máxima prioridad si no queda vacío tras recortar). |

- **Retorna:** `string | undefined` — La primera IP no vacía encontrada en orden de prioridad:
  1. `explicitIp`
  2. Cabecera `x-real-ip`
  3. Primer valor separado por comas de `x-forwarded-for`
  4. `req.ip`
- **Lanza:** Nunca.
- **Notas:** Cuando `req.header` es función, se invoca directamente en lugar de leer `req.headers`. Al inspeccionar `req.headers`, verifica primero la clave en minúsculas con `Object.hasOwn(headers, lower)` y luego recorre `Object.keys(headers)` sin distinguir mayúsculas. Si el valor es `string[]`, solo se inspecciona `raw[0]`.

#### `fetchWithRetry(url, init?, options?)`

```ts
async function fetchWithRetry(
    url: string | URL,
    init: RequestInit = {},
    options: FetchWithRetryOptions = {},
): Promise<Response>
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `url` | `string \| URL` | — | URL de destino. |
| `init` | `RequestInit` | `{}` | Opciones estándar de `fetch` (`method`, `headers`, `body`, `signal`, etc.). |
| `options` | `FetchWithRetryOptions` | `{}` | Timeout, cantidad de reintentos, retardo lineal, `fetchImpl` personalizado y predicado `shouldRetryResponse`. |

- **Retorna:** `Promise<Response>` — El primer objeto `Response` que no dispare `shouldRetryResponse`, o la respuesta del último intento incluso si `shouldRetryResponse` devolvió `true`.
- **Lanza:**
  - Relanza inmediatamente el error subyacente si `init.signal?.aborted` es `true` (sin más reintentos).
  - Lanza `lastError` (el último error rechazado, como un `DOMException` `TimeoutError` o un `TypeError` de red) cuando se agotan los `maxRetries`.
- **Notas:**
  - Cada intento crea un `AbortSignal.timeout(timeoutMs)` nuevo y lo combina con `init.signal` mediante `AbortSignal.any([init.signal, timeoutSignal])` cuando existe.
  - Cuando `shouldRetryResponse(response)` devuelve `true` y quedan intentos, cancela el cuerpo con `response.body?.cancel().catch(() => undefined)` antes de esperar para evitar fugas de conexión.
  - La espera entre reintentos es **lineal**: `retryDelayMs * (attempt + 1)`. No aplica jitter.

---

## Ejemplos

### 1. Inicio rápido — Autenticación y logging seguro de una solicitud entrante

```ts
import {
    extractBearerToken,
    parseBasicAuth,
    extractClientIp,
    isLoopbackIp,
    toSafeQueryKeys,
    type HeaderReadableRequest,
} from "@co-company/utils/http";

export function inspectRequest(req: HeaderReadableRequest, rawQuery: string) {
    const authHeader =
        typeof req.header === "function"
            ? req.header("authorization")
            : Array.isArray(req.headers?.["authorization"])
              ? req.headers["authorization"][0]
              : req.headers?.["authorization"];

    const bearer = extractBearerToken(authHeader);
    const basic = bearer ? undefined : parseBasicAuth(authHeader);
    const clientIp = extractClientIp(req);

    return {
        timestamp: Temporal.Now.instant().toString(),
        authScheme: bearer ? "bearer" : basic ? "basic" : "none",
        userHint: basic?.username,
        clientIp: clientIp ?? "unknown",
        internalLoopback: isLoopbackIp(clientIp),
        // Seguro para logs estructurados: omite valores sensibles como ?token=...&code=...
        queryKeys: toSafeQueryKeys(rawQuery),
    };
}
```

### 2. Búsqueda de parámetros de consulta sin distinguir mayúsculas y con fallbacks

```ts
import {
    parseSafeQueryParams,
    getQueryParamInsensitive,
} from "@co-company/utils/http";

export function resolveWebhookRequestMeta(rawQuery: unknown) {
    const params = parseSafeQueryParams(rawQuery);

    // Orden de prioridad: primero correlationId, luego request_id y por último reqId
    const correlationId = getQueryParamInsensitive(params, [
        "correlationId",
        "request_id",
        "reqId",
    ]);

    const tenantSlug = getQueryParamInsensitive(params, ["tenant", "org"]);

    return {
        receivedAt: Temporal.Now.instant().toString(),
        correlationId,
        tenantSlug,
    };
}

// "?CorrelationID=%20%20&REQUEST_ID=req-92&TENANT=acme"
// -> { receivedAt: "...", correlationId: "req-92", tenantSlug: "acme" }
```

### 3. `fetchWithRetry` resiliente con predicado de estado y cancelación

```ts
import { fetchWithRetry } from "@co-company/utils/http";

export interface InvoiceSummary {
    readonly id: string;
    readonly totalCents: number;
    readonly issuedDate: string;
}

export async function fetchInvoiceSummary(
    invoiceId: string,
    callerSignal?: AbortSignal,
): Promise<InvoiceSummary> {
    const startedAt = Temporal.Now.instant();

    const response = await fetchWithRetry(
        `https://api.example.org/v1/invoices/${encodeURIComponent(invoiceId)}`,
        {
            method: "GET",
            headers: { accept: "application/json" },
            signal: callerSignal,
        },
        {
            timeoutMs: 3_000,
            maxRetries: 2,        // Hasta 3 intentos totales (inicial + 2 reintentos)
            retryDelayMs: 200,    // Esperas lineales: 200 ms y luego 400 ms
            shouldRetryResponse: (res) => res.status === 429 || res.status >= 500,
        },
    );

    if (!response.ok) {
        const elapsedMs = startedAt.until(Temporal.Now.instant()).total("milliseconds");
        throw new Error(
            `Invoice fetch failed with HTTP ${response.status} after ${Math.round(elapsedMs)} ms`,
        );
    }

    return (await response.json()) as InvoiceSummary;
}
```

### 4. Pruebas unitarias deterministas con `fetchImpl` personalizado y resolución de IP

```ts
import {
    fetchWithRetry,
    extractClientIp,
    type HeaderReadableRequest,
} from "@co-company/utils/http";

// Inyectar un fetchImpl simulado evita llamadas reales de red en pruebas unitarias
let attempts = 0;
const fakeFetch: typeof fetch = async () => {
    attempts += 1;
    if (attempts === 1) {
        return new Response("busy", { status: 503 });
    }
    return new Response(
        JSON.stringify({ ok: true, checkedOn: Temporal.Now.plainDateISO().toString() }),
        { status: 200, headers: { "content-type": "application/json" } },
    );
};

const res = await fetchWithRetry(
    "https://service.internal/health",
    {},
    {
        maxRetries: 2,
        retryDelayMs: 10,
        fetchImpl: fakeFetch,
        shouldRetryResponse: (r) => r.status === 503,
    },
);

// Compatible con req.header() tipo Express o req.headers de Node/Fastify
const rawReq: HeaderReadableRequest = {
    ip: "10.0.0.12",
    headers: {
        "X-Forwarded-For": "203.0.113.45, 198.51.100.2",
    },
};

const clientIp = extractClientIp(rawReq); // "203.0.113.45"
const overridden = extractClientIp(rawReq, "192.0.2.99"); // "192.0.2.99"
```

---

## Notas de entorno y SSR

- Requiere `AbortSignal.timeout` y `AbortSignal.any` al ejecutar `fetchWithRetry` (soportado en Node.js 20+, Chromium/Firefox/Safari modernos y Deno/Bun).
- `parseBasicAuth` usa `Buffer` cuando está disponible (Node.js) y recurre a `atob` + `TextDecoder("utf-8")` en navegadores y workers Edge.
- Ninguna exportación lee `window`, `document` ni `process` al importarse.
