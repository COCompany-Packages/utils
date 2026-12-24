# `@co-company/utils/http`

Utilidades HTTP independientes del framework para analizar encabezados de autenticación (`Bearer` y `Basic`), manipular parámetros de consulta (*query strings*) de forma segura sin filtrar secretos en registros, extraer IPs de clientes tras proxies inversos y ejecutar peticiones `fetch` con tiempo límite (`AbortSignal.timeout`) y reintentos con retroceso.

## Importación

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

## Tipos exportados

### `BasicAuthCredentials`

Credenciales extraídas de un encabezado `Authorization: Basic ...`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `username` | `string` | *(obligatorio)* | Nombre de usuario antes del primer carácter `:`. |
| `password` | `string` | *(obligatorio)* | Contraseña (todo el contenido posterior al primer `:`, permitiendo que incluya `:` adicionales). |

### `HeaderReadableRequest`

Interfaz mínima compatible con objetos de petición de Express, Fastify, NestJS o Node HTTP.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `ip` | `string \| undefined` | `undefined` | Dirección IP reportada directamente por el servidor o framework. |
| `headers` | `Readonly<Record<string, string \| string[] \| undefined>>` | `undefined` | Mapa de encabezados HTTP con claves en minúsculas. |
| `header` | `(name: string) => string \| undefined` | `undefined` | Método opcional (estilo Express) para leer un encabezado por nombre. Si existe, tiene prioridad sobre `headers`. |

### `FetchWithRetryOptions`

Opciones de tiempo límite y política de reintento para `fetchWithRetry`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `timeoutMs` | `number` | `5000` | Tiempo máximo por intento en milisegundos usando `AbortSignal.timeout` (si no se pasó `init.signal`). |
| `maxRetries` | `number` | `1` | Número máximo de reintentos adicionales tras el intento inicial (`Math.max(0, ...)`). |
| `retryDelayMs` | `number` | `150` | Espera base en milisegundos multiplicada linealmente por el número de intento (`retryDelayMs * (attempt + 1)`). |
| `fetchImpl` | `typeof fetch` | `fetch` | Implementación personalizada de `fetch` (útil para inyección en pruebas unitarias). |
| `shouldRetryResponse` | `(response: Response) => boolean` | `undefined` | Predicado opcional que decide si una respuesta HTTP recibida (por ejemplo `502`, `503` o `429`) debe reintentarse. |

---

## Funciones exportadas

### `extractBearerToken(authHeader)`

Extrae el token de un encabezado `Authorization: Bearer <token>` (insensible a mayúsculas en el esquema `Bearer`). Devuelve `undefined` si el encabezado falta, no es cadena o el token está vacío.

**Valor de retorno:** `string | undefined`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `authHeader` | `string \| undefined \| null` | *(obligatorio)* | Valor crudo del encabezado `Authorization`. |

#### Ejemplo práctico

```ts
import { extractBearerToken } from "@co-company/utils/http";

const token = extractBearerToken("Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig");
// -> "eyJhbGciOiJIUzI1NiJ9.payload.sig"
```

---

### `parseBasicAuth(authHeader)`

Decodifica un encabezado `Authorization: Basic <base64>` (compatible con Node `Buffer` y `atob` en navegador) y separa usuario y contraseña por el primer `:`. Devuelve `undefined` si el encabezado es inválido o carece de `:`.

**Valor de retorno:** `BasicAuthCredentials | undefined`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `authHeader` | `string \| undefined \| null` | *(obligatorio)* | Valor crudo del encabezado `Authorization`. |

#### Ejemplo práctico

```ts
import { parseBasicAuth } from "@co-company/utils/http";

const header = `Basic ${Buffer.from("admin:s3cr3t:pass").toString("base64")}`;
const creds = parseBasicAuth(header);
// -> { username: "admin", password: "s3cr3t:pass" }
```

---

### `parseSafeQueryParams(rawQuery)`

Convierte de manera segura una cadena de consulta opcional (con o sin prefijo `?`) en una instancia de `URLSearchParams`. Si la entrada no es una cadena o está vacía, devuelve un `URLSearchParams` vacío.

**Valor de retorno:** `URLSearchParams`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `rawQuery` | `unknown` | *(obligatorio)* | Cadena de consulta cruda (ej. `"?page=2&sort=desc"` o `"page=2"`). |

#### Ejemplo práctico

```ts
import { parseSafeQueryParams } from "@co-company/utils/http";

const params = parseSafeQueryParams("?page=2&status=active");
params.get("page"); // -> "2"
```

---

### `getQueryParamInsensitive(params, candidateNames)`

Busca el primer parámetro no vacío dentro de un `URLSearchParams` comparando los nombres de `candidateNames` sin distinguir entre mayúsculas y minúsculas, respetando el orden de prioridad indicado en `candidateNames`.

**Valor de retorno:** `string | undefined`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `params` | `URLSearchParams` | *(obligatorio)* | Instancia de parámetros de consulta a inspeccionar. |
| `candidateNames` | `readonly string[]` | *(obligatorio)* | Lista ordenada de posibles nombres de clave (alias) a buscar de forma insensible a mayúsculas. |

#### Ejemplo práctico

```ts
import { parseSafeQueryParams, getQueryParamInsensitive } from "@co-company/utils/http";

const params = parseSafeQueryParams("?Access_Token=tok_123&page=1");
const token = getQueryParamInsensitive(
    params, // Parámetros analizados
    ["token", "access_token", "apiKey"], // Alias buscados en orden de prioridad -> "tok_123"
);
```

---

### `toSafeQueryKeys(rawQuery)`

Extrae una lista deduplicada de **solo los nombres** de las claves presentes en una cadena *query*, omitiendo sus valores para poder registrar peticiones HTTP en logs sin exponer tokens, contraseñas o datos personales.

**Valor de retorno:** `string[]`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `rawQuery` | `unknown` | *(obligatorio)* | Cadena *query* cruda de la URL de la petición. |

#### Ejemplo práctico

```ts
import { toSafeQueryKeys } from "@co-company/utils/http";

const keys = toSafeQueryKeys("?token=super-secret&page=1&page=2");
// -> ["token", "page"] (nunca expone "super-secret")
```

---

### `isLoopbackIp(ip)`

Comprueba si una dirección IP o host corresponde a la interfaz local *loopback* (`127.0.0.1`, `::1`, `::ffff:127.0.0.1` o `localhost`).

**Valor de retorno:** `boolean`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `ip` | `string \| undefined \| null` | *(obligatorio)* | Dirección IP o nombre de host a evaluar. |

#### Ejemplo práctico

```ts
import { isLoopbackIp } from "@co-company/utils/http";

isLoopbackIp("::ffff:127.0.0.1"); // -> true
isLoopbackIp("203.0.113.10"); // -> false
```

---

### `extractClientIp(req, explicitIp?)`

Obtiene la dirección IP de origen del cliente siguiendo estrictamente este orden de prioridad: `explicitIp` -> encabezado `x-real-ip` -> primer salto de `x-forwarded-for` -> `req.ip`.

**Valor de retorno:** `string | undefined`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `req` | `HeaderReadableRequest` | *(obligatorio)* | Objeto de petición con `headers`, `header()` y/o `ip`. |
| `explicitIp` | `string` | `undefined` | Sobrescritura explícita de IP; si es no vacía, tiene máxima prioridad. |

#### Ejemplo práctico

```ts
import { extractClientIp } from "@co-company/utils/http";

const clientIp = extractClientIp(
    {
        headers: {
            "x-forwarded-for": "198.51.100.42, 10.0.0.1", // Toma el primer salto "198.51.100.42"
        },
        ip: "127.0.0.1", // Respaldo si no hay encabezados de proxy
    },
    undefined, // Sin sobrescritura explícita
); // -> "198.51.100.42"
```

---

### `fetchWithRetry(url, init?, options?)`

Ejecuta `fetch` con tiempo límite por intento mediante `AbortSignal.timeout(timeoutMs)` (salvo que se provea `init.signal`) y reintentos configurables ante errores de red o respuestas marcadas como reintentables por `shouldRetryResponse`.

**Valor de retorno:** `Promise<Response>`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `url` | `string \| URL` | *(obligatorio)* | URL de destino de la petición HTTP. |
| `init` | `RequestInit` | `{}` | Configuración estándar de `fetch` (método, encabezados, cuerpo, señal `AbortSignal` personalizada). |
| `options` | `FetchWithRetryOptions` | `{}` | Configuración de tiempo límite, cantidad de reintentos, demora lineal y predicado de respuesta (ver tabla `FetchWithRetryOptions`). |

#### Ejemplo práctico

```ts
import { fetchWithRetry } from "@co-company/utils/http";

async function syncWebhookStatus(endpoint: string): Promise<Response> {
    const sentAt = Temporal.Now.instant().toString();
    return fetchWithRetry(
        endpoint, // URL remota a consultar
        {
            method: "POST", // Método HTTP
            headers: { "Content-Type": "application/json" }, // Encabezados de la petición
            body: JSON.stringify({ sentAt }), // Carga útil con sello Temporal
        },
        {
            timeoutMs: 4_000, // Tiempo máximo de 4 segundos por cada intento
            maxRetries: 2, // Hasta 2 reintentos adicionales (3 intentos en total)
            retryDelayMs: 250, // Esperas de 250 ms y 500 ms entre reintentos
            shouldRetryResponse: (res) => res.status >= 500 || res.status === 429, // Reintenta en errores 5xx o rate limit
        },
    );
}
```
