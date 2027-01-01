> **Idioma:** [English](./env.md) | **Español** · [README del paquete](../../README.es.md)

# Utilidades de Entorno y Orígenes (`@co-company/utils/env`)

Parsers de variables de entorno con fallo rápido (*fail-fast*), normalizadores de URL y orígenes, validadores de hosts loopback y RFC 2606, derivación de orígenes CORS y un almacén de configuración ligero compatible con SSR.

```ts
import {
    normalizeOptional,
    normalizeBaseUrl,
    parsePort,
    parseOptionalPort,
    parseNodeEnv,
    parseBoolean,
    parseIntEnv,
    parseEnumEnv,
    parseCsvSet,
    toOrigin,
    isLocalOrExampleHost,
    deriveAllowedOrigins,
    createConfigStore,
    type NodeEnv,
    type DeriveOriginsOptions,
    type ConfigStore,
} from "@co-company/utils/env";
```

---

## Resumen y cuándo utilizarlo

Las variables de entorno mal configuradas son una causa frecuente de caídas en producción: puertos inválidos convertidos silenciosamente en `NaN`, barras finales que rompen URLs de webhooks, orígenes CORS con comodín `*` filtrándose en producción o dominios `localhost`/`example.com` pasando sin detección.

`@co-company/utils/env` ofrece parsers estrictos y sin dependencias que fallan de inmediato con mensajes de error claros para valores numéricos o enumerados, manteniendo valores de respaldo seguros para cadenas opcionales y booleanos. Todas las funciones son puras salvo `createConfigStore`, que usa `process.env` solo cuando `typeof process !== "undefined"`.

### Cuándo utilizarlo

- **Validación al arrancar el servicio:** Analizar `PORT`, `NODE_ENV`, tamaños de pool, timeouts y banderas enum durante el bootstrap y fallar temprano ante valores inválidos.
- **Seguridad CORS y de orígenes:** Construir listas deduplicadas de orígenes permitidos a partir de URLs de servicios y listas CSV mediante `deriveAllowedOrigins`, y bloquear comodines o hosts locales/de ejemplo en producción con `isLocalOrExampleHost`.
- **Acceso testeable a configuración:** Envolver `process.env` (o un mapa simulado) con `createConfigStore` para leer claves tipadas y cachear objetos en tiempo de ejecución.

### Cuándo no utilizarlo

- Para **comprobaciones loopback exactas** sobre una cabecera IP (`127.0.0.1`, `::1`, `::ffff:127.0.0.1`, `localhost`), usa `isLoopbackIp` de `@co-company/utils/http`.
- Para **validación compleja de esquemas JSON/YAML anidados**, combina este módulo con un validador dedicado y usa `createConfigStore.setObject` / `getObject` para compartir el objeto validado.

---

## Referencia de API

### Resumen

| Exportación | Tipo | Propósito |
| :--- | :--- | :--- |
| `NodeEnv` | `type` | Unión de nombres de entorno soportados. |
| `DeriveOriginsOptions` | `interface` | Opciones de manejo de comodín `*` para `deriveAllowedOrigins`. |
| `ConfigStore<TKey>` | `interface` | Interfaz tipada de almacenamiento de variables de entorno y objetos en memoria. |
| `normalizeOptional` | `function` | Recorta espacios y devuelve `undefined` si la cadena queda vacía. |
| `normalizeBaseUrl` | `function` | Recorta una URL y elimina las barras `/` finales. |
| `parsePort` | `function` | Analiza un puerto TCP entero (`0`–`65535`) o lanza un `Error` descriptivo. |
| `parseOptionalPort` | `function` | Igual que `parsePort`, pero devuelve `undefined` cuando no está definido o está en blanco. |
| `parseNodeEnv` | `function` | Analiza y valida `NODE_ENV` frente a `NodeEnv`. |
| `parseBoolean` | `function` | Analiza `true`/`1`/`yes` y `false`/`0`/`no` con valor de respaldo. |
| `parseIntEnv` | `function` | Analiza una variable entera acotada o lanza un error. |
| `parseEnumEnv` | `function` | Valida un valor enumerado sin distinguir mayúsculas. |
| `parseCsvSet` | `function` | Divide una cadena separada por comas en un `ReadonlySet<string>` recortado. |
| `toOrigin` | `function` | Extrae `scheme://host[:port]` de una URL válida, o `null`. |
| `isLocalOrExampleHost` | `function` | Detecta comodines, IPs loopback/no especificadas, `*.local`, `*.test` y dominios de ejemplo RFC 2606. |
| `deriveAllowedOrigins` | `function` | Construye un arreglo deduplicado de orígenes HTTP normalizados. |
| `createConfigStore` | `function` | Crea un `ConfigStore` compatible con SSR respaldado por un registro de entorno y un `Map` interno. |

---

### Tipos e Interfaces

#### `NodeEnv`

```ts
export type NodeEnv = "development" | "test" | "staging" | "production";
```

#### `DeriveOriginsOptions`

| Propiedad | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `allowWildcard` | `boolean \| undefined` | `false` | Cuando es `true`, conserva una entrada explícita `"*"` (ej. entornos no productivos) y devuelve `["*"]`. |

#### `ConfigStore<TKey extends string = string>`

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `getEnv` | `getEnv(key: TKey, fallback?: string): string` | Lee `envSource[key]`. Devuelve `fallback` (por defecto `""`) únicamente cuando el valor es `undefined` (preserva `""` explícito). |
| `getObject` | `getObject<T extends object>(key: string, fallback: T): T` | Recupera un objeto previamente almacenado bajo `key`, o devuelve `fallback` si no existe. |
| `setObject` | `setObject<T extends object>(key: string, value: T): T` | Almacena `value` bajo `key` en el `Map` interno y lo devuelve. |

---

### Funciones

#### `normalizeOptional(raw)`

```ts
function normalizeOptional(raw: string | undefined): string | undefined
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Valor de cadena crudo. |

- **Retorna:** `string | undefined` — Cadena recortada y no vacía, o `undefined` cuando `raw` es `undefined` o solo contiene espacios.
- **Lanza:** Nunca.

#### `normalizeBaseUrl(raw)`

```ts
function normalizeBaseUrl(raw: string | undefined): string | undefined
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | URL base cruda. |

- **Retorna:** `string | undefined` — Valor recortado sin barras `/` finales (`replace(/\/+$/, "")`), o `undefined` si está vacío.
- **Lanza:** Nunca.

#### `parsePort(raw, fallback?, name?)`

```ts
function parsePort(raw: string | undefined, fallback = 3000, name = "PORT"): number
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Valor crudo del puerto. |
| `fallback` | `number` | `3000` | Se devuelve cuando `raw` es `undefined` o solo contiene espacios. |
| `name` | `string` | `"PORT"` | Nombre de la variable incluido en el mensaje de error. |

- **Retorna:** `number` — Entero válido entre `0` y `65535` inclusive (o `fallback` si está vacío/no definido).
- **Lanza:** `Error`: ``Invalid ${name} environment variable: "${raw}". Expected an integer between 0 and 65535.``

#### `parseOptionalPort(raw, name?)`

```ts
function parseOptionalPort(raw: string | undefined, name = "PORT"): number | undefined
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Valor opcional crudo del puerto. |
| `name` | `string` | `"PORT"` | Nombre de la variable incluido en el mensaje de error. |

- **Retorna:** `number | undefined` — `undefined` cuando `raw` es `undefined` o solo contiene espacios; de lo contrario, delega en `parsePort(raw, 0, name)`.
- **Lanza:** El mismo `Error` que `parsePort` cuando no está vacío y es inválido.

#### `parseNodeEnv(raw, fallback?)`

```ts
function parseNodeEnv(raw: string | undefined, fallback: NodeEnv = "development"): NodeEnv
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Valor crudo de `NODE_ENV` (recortado y pasado a minúsculas antes de validar). |
| `fallback` | `NodeEnv` | `"development"` | Se devuelve cuando `raw` es `undefined` o queda vacío tras recortar. |

- **Retorna:** `NodeEnv` — `"development" | "test" | "staging" | "production"`.
- **Lanza:** `Error`: ``Invalid NODE_ENV: "${value}". Expected development, test, staging, or production.`` (donde `value` es el texto recortado y en minúsculas).

#### `parseBoolean(raw, fallback)`

```ts
function parseBoolean(raw: string | undefined, fallback: boolean): boolean
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Cadena booleana cruda (recortada y en minúsculas). |
| `fallback` | `boolean` | — | Se devuelve cuando `raw` no está definido, está en blanco o no coincide con un literal reconocido. |

- **Retorna:** `boolean` — `true` para `"true"`, `"1"`, `"yes"`; `false` para `"false"`, `"0"`, `"no"`; en otro caso `fallback`.
- **Lanza:** Nunca.

#### `parseIntEnv(raw, name, options)`

```ts
function parseIntEnv(
    raw: string | undefined,
    name: string,
    options: { readonly fallback: number; readonly min?: number; readonly max?: number },
): number
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Cadena entera cruda. |
| `name` | `string` | — | Nombre de la variable usado en el mensaje de error. |
| `options.fallback` | `number` | — | Se devuelve cuando `raw` es `undefined` o solo contiene espacios. |
| `options.min` | `number \| undefined` | `Number.MIN_SAFE_INTEGER` | Entero mínimo válido (inclusive). |
| `options.max` | `number \| undefined` | `Number.MAX_SAFE_INTEGER` | Entero máximo válido (inclusive). |

- **Retorna:** `number` — Entero válido tal que `min <= parsed <= max`.
- **Lanza:** `Error`: ``Invalid ${name} environment variable: "${raw}". Expected an integer between ${min} and ${max}.``

#### `parseEnumEnv(raw, name, allowed, fallback)`

```ts
function parseEnumEnv<T extends string>(
    raw: string | undefined,
    name: string,
    allowed: readonly T[],
    fallback: T,
): T
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Valor crudo (comparado sin distinguir mayúsculas tras recortar). |
| `name` | `string` | — | Nombre de la variable usado en el mensaje de error. |
| `allowed` | `readonly T[]` | — | Valores canónicos permitidos. |
| `fallback` | `T` | — | Se devuelve cuando `raw` es `undefined` o solo contiene espacios. |

- **Retorna:** `T` — El elemento canónico coincidente de `allowed` (preservando el formato de mayúsculas de `allowed`).
- **Lanza:** `Error`: ``Invalid ${name} environment variable: "${raw}". Expected one of: ${allowed.join(", ")}.``

#### `parseCsvSet(raw)`

```ts
function parseCsvSet(raw: string | undefined): ReadonlySet<string>
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | — | Lista de valores separados por comas. |

- **Retorna:** `ReadonlySet<string>` — Conjunto deduplicado de elementos recortados y no vacíos (conjunto vacío si `raw` es `undefined` o vacío).
- **Lanza:** Nunca.

#### `toOrigin(raw)`

```ts
function toOrigin(raw: string | undefined | null): string | null
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined \| null` | — | Cadena URL candidata. |

- **Retorna:** `string | null` — Origen normalizado `scheme://host[:port]` mediante `new URL(trimmed).origin`, o `null` si está vacío, es inválido o produce el origen opaco `"null"` (ej. URLs `data:` o `file:`).
- **Lanza:** Nunca.

#### `isLocalOrExampleHost(raw)`

```ts
function isLocalOrExampleHost(raw: string | undefined | null): boolean
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined \| null` | — | URL, origen, nombre de host o comodín `"*"`. |

- **Retorna:** `boolean` — `true` cuando el valor normalizado coincide con alguno de:
  - Comodín `"*"`
  - `localhost`, `*.localhost`
  - IPv4 loopback `127.0.0.0/8` (octetos válidos `0`–`255`) y no especificada `0.0.0.0`
  - IPv6 loopback/no especificada `::1`, `::`, `0:0:0:0:0:0:0:1`
  - IPv4 mapeada en IPv6 `::ffff:127.0.0.0/8` (forma decimal y hexadecimal WHATWG `::ffff:7fxx:yyzz`)
  - Dominios locales/de prueba reservados `*.local`, `*.test`
  - Dominios de ejemplo RFC 2606 `example.com`, `*.example.com`, `example.org`, `*.example.org`, `example.net`, `*.example.net`
  Devuelve `false` para `undefined`, `null` o cadenas vacías/de solo espacios.
- **Lanza:** Nunca.
- **Notas:** Soporta URLs completas (vía `new URL`), literales IPv6 entre corchetes (con o sin puerto), `host:port`, rutas y puntos DNS finales.

#### `deriveAllowedOrigins(urls, extraCsv?, options?)`

```ts
function deriveAllowedOrigins(
    urls: readonly (string | undefined | null)[],
    extraCsv?: string,
    options: DeriveOriginsOptions = {},
): string[]
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `urls` | `readonly (string \| undefined \| null)[]` | — | URLs principales de servicio cuyos orígenes se permitirán. |
| `extraCsv` | `string \| undefined` | `undefined` | Lista opcional separada por comas de orígenes adicionales o `"*"`. |
| `options` | `DeriveOriginsOptions` | `{}` | Controla el manejo de comodines (`allowWildcard` es `false` por defecto). |

- **Retorna:** `string[]` — Arreglo deduplicado de orígenes válidos, o `["*"]` cuando `options.allowWildcard` es `true` y `extraCsv` contiene `"*"` (solo o dentro de la lista CSV). Las URLs inválidas y orígenes opacos se omiten en silencio. Si `allowWildcard` es `false`, las entradas `"*"` se descartan.
- **Lanza:** Nunca.

#### `createConfigStore(envSource?)`

```ts
function createConfigStore<TKey extends string = string>(
    envSource?: Readonly<Record<string, string | undefined>>,
): ConfigStore<TKey>
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `envSource` | `Readonly<Record<string, string \| undefined>>` | `typeof process !== "undefined" ? process.env : {}` | Registro clave/valor de respaldo. |

- **Retorna:** `ConfigStore<TKey>` — Almacén con `getEnv`, `getObject` y `setObject`.
- **Lanza:** Nunca.

---

## Ejemplos

### 1. Inicio rápido — Configuración de arranque con fallo rápido (*fail-fast*)

```ts
import {
    parseNodeEnv,
    parsePort,
    parseOptionalPort,
    parseBoolean,
    parseIntEnv,
    parseEnumEnv,
    normalizeBaseUrl,
    normalizeOptional,
} from "@co-company/utils/env";

const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;

export function loadAppConfig(env: Readonly<Record<string, string | undefined>>) {
    const nodeEnv = parseNodeEnv(env["NODE_ENV"], "development");
    const port = parsePort(env["PORT"], 3000);
    const metricsPort = parseOptionalPort(env["METRICS_PORT"], "METRICS_PORT");
    const enableSwagger = parseBoolean(env["ENABLE_SWAGGER"], nodeEnv !== "production");
    const dbPoolMax = parseIntEnv(env["DB_POOL_MAX"], "DB_POOL_MAX", {
        fallback: 10,
        min: 1,
        max: 100,
    });
    const logLevel = parseEnumEnv(env["LOG_LEVEL"], "LOG_LEVEL", LOG_LEVELS, "info");
    const publicBaseUrl = normalizeBaseUrl(env["PUBLIC_BASE_URL"]);
    const sentryDsn = normalizeOptional(env["SENTRY_DSN"]);

    return {
        nodeEnv,
        port,
        metricsPort,
        enableSwagger,
        dbPoolMax,
        logLevel,
        publicBaseUrl,
        sentryDsn,
        loadedAt: Temporal.Now.instant().toString(),
    };
}
```

### 2. Guardrails de producción — Derivación de orígenes CORS y bloqueo de hosts locales

```ts
import {
    deriveAllowedOrigins,
    isLocalOrExampleHost,
    parseCsvSet,
    parseNodeEnv,
    toOrigin,
} from "@co-company/utils/env";

export function buildCorsConfig(env: Readonly<Record<string, string | undefined>>) {
    const nodeEnv = parseNodeEnv(env["NODE_ENV"], "development");
    const isProd = nodeEnv === "production";

    const allowedOrigins = deriveAllowedOrigins(
        [env["WEB_APP_URL"], env["ADMIN_APP_URL"]],
        env["EXTRA_CORS_ORIGINS"],
        { allowWildcard: !isProd },
    );

    if (isProd) {
        const unsafe = allowedOrigins.filter((origin) => isLocalOrExampleHost(origin));
        if (unsafe.length > 0) {
            throw new Error(
                `Refusing to start in production with unsafe CORS origins: ${unsafe.join(", ")}`,
            );
        }
    }

    const apiOrigin = toOrigin(env["PUBLIC_API_URL"]);
    const trustedProxies = parseCsvSet(env["TRUSTED_PROXIES"]);

    return {
        allowedOrigins,
        apiOrigin,
        trustedProxies,
        validatedOn: Temporal.Now.plainDateISO().toString(),
    };
}
```

### 3. `ConfigStore` tipado entre archivos para caché y pruebas

```ts
import { createConfigStore, parseIntEnv, type ConfigStore } from "@co-company/utils/env";

type AppEnvKey = "API_BASE_URL" | "REQUEST_TIMEOUT_MS" | "FEATURE_FLAGS";

interface CachedFeatureState {
    readonly flags: ReadonlySet<string>;
    readonly loadedAt: string;
}

export function createAppConfigStore(
    envOverride?: Readonly<Record<string, string | undefined>>,
): ConfigStore<AppEnvKey> {
    return createConfigStore<AppEnvKey>(envOverride);
}

// Uso compartido entre módulos
const store = createAppConfigStore({
    API_BASE_URL: "https://api.cocompany.dev",
    REQUEST_TIMEOUT_MS: "4500",
    FEATURE_FLAGS: "billing-v2,dark-mode",
});

const timeoutMs = parseIntEnv(
    store.getEnv("REQUEST_TIMEOUT_MS"),
    "REQUEST_TIMEOUT_MS",
    { fallback: 5000, min: 100, max: 30000 },
);

const initialState: CachedFeatureState = {
    flags: new Set(store.getEnv("FEATURE_FLAGS").split(",").filter(Boolean)),
    loadedAt: Temporal.Now.instant().toString(),
};

store.setObject("featureState", initialState);
const current = store.getObject<CachedFeatureState>("featureState", initialState);
```

### 4. Manejo explícito de errores de validación

```ts
import { parsePort, parseEnumEnv, parseBoolean } from "@co-company/utils/env";

const MODES = ["strict", "lenient"] as const;

try {
    const port = parsePort("99999", 3000, "ADMIN_PORT");
    const mode = parseEnumEnv("STRICT", "VALIDATION_MODE", MODES, "strict");
    const dryRun = parseBoolean("maybe", false); // Valor desconocido -> devuelve fallback `false`
    console.log({ port, mode, dryRun });
} catch (error) {
    // Error: Invalid ADMIN_PORT environment variable: "99999". Expected an integer between 0 and 65535.
    console.error("Configuration error:", error instanceof Error ? error.message : error);
}
```

---

## Notas de entorno y SSR

- Seguro para importar en bundles de navegador y SSR; `createConfigStore()` verifica `typeof process !== "undefined"` antes de leer `process.env`.
- Todos los parsers aceptan `string | undefined`, alineándose con `noUncheckedIndexedAccess` de TypeScript y los tipos `NodeJS.ProcessEnv` de Node.
