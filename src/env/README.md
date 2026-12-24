# `@co-company/utils/env`

Utilidades estrictas (*fail-fast*) para analizar y validar variables de entorno (puertos, `NODE_ENV`, booleanos, enteros con límites, enumeraciones, listas CSV, orígenes CORS, detección de hosts locales/de prueba) y un almacén en memoria ligero `ConfigStore`.

## Importación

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

## Tipos exportados

### `NodeEnv`

Unión estricta de entornos soportados: `"development" | "test" | "staging" | "production"`.

### `DeriveOriginsOptions`

Opciones para `deriveAllowedOrigins`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `allowWildcard` | `boolean` | `false` | Cuando es `true`, permite y conserva un comodín `"*"` explícito en `extraCsv` (útil en desarrollo). Cuando es `false`, ignora cualquier `"*"`. |

### `ConfigStore<TKey extends string = string>`

Contrato de almacén de configuración híbrido para leer variables de entorno y guardar/recuperar objetos de configuración tipados en memoria.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `getEnv(key, fallback?)` | `(key: TKey, fallback?: string) => string` | `fallback = ""` | Devuelve el valor de la variable de entorno `key` o `fallback` si es `undefined`. |
| `getObject(key, fallback)` | `<T extends object>(key: string, fallback: T) => T` | *(obligatorio)* | Recupera el objeto guardado bajo `key` o devuelve `fallback` si no existe. |
| `setObject(key, value)` | `<T extends object>(key: string, value: T) => T` | *(obligatorio)* | Almacena el objeto `value` bajo `key` y lo devuelve. |

---

## Funciones exportadas

### `normalizeOptional(raw)`

Recorta espacios y devuelve la cadena si no está vacía, o `undefined` en caso contrario.

**Valor de retorno:** `string | undefined`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | *(obligatorio)* | Valor crudo de variable de entorno. |

#### Ejemplo práctico

```ts
import { normalizeOptional } from "@co-company/utils/env";

const apiKey = normalizeOptional(process.env.EXTERNAL_API_KEY); // undefined si está vacía o con solo espacios
```

---

### `normalizeBaseUrl(raw)`

Normaliza una URL base opcional recortando espacios y eliminando todas las barras inclinadas finales (`/`). Devuelve `undefined` si la entrada está vacía.

**Valor de retorno:** `string | undefined`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | *(obligatorio)* | URL base configurada en el entorno (ej. `"https://api.acme.com///"`). |

#### Ejemplo práctico

```ts
import { normalizeBaseUrl } from "@co-company/utils/env";

const apiUrl = normalizeBaseUrl("https://api.co-company.com///");
// -> "https://api.co-company.com"
```

---

### `parsePort(raw, fallback?, name?)`

Analiza un puerto TCP/UDP válido (entero en `[0, 65535]`). Si `raw` es `undefined` o vacío, devuelve `fallback`; si el valor es inválido, lanza un `Error` descriptivo mencionando `name`.

**Valor de retorno:** `number`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | *(obligatorio)* | Cadena del puerto leída de `process.env`. |
| `fallback` | `number` | `3000` | Puerto usado cuando `raw` no está definido o está vacío. |
| `name` | `string` | `"PORT"` | Nombre de la variable incluido en el mensaje de error si la validación falla. |

#### Ejemplo práctico

```ts
import { parsePort } from "@co-company/utils/env";

const httpPort = parsePort(
    process.env.API_PORT, // Valor de entorno crudo
    8080, // Puerto por defecto si API_PORT no está definido
    "API_PORT", // Nombre mostrado en el error si el valor no es un entero 0..65535
);
```

---

### `parseOptionalPort(raw, name?)`

Analiza un puerto opcional. Devuelve `undefined` cuando `raw` es `undefined` o vacío; si tiene contenido, valida que sea un entero en `[0, 65535]` mediante `parsePort`.

**Valor de retorno:** `number | undefined`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | *(obligatorio)* | Cadena del puerto opcional. |
| `name` | `string` | `"PORT"` | Nombre de la variable para el mensaje de error si es inválido. |

#### Ejemplo práctico

```ts
import { parseOptionalPort } from "@co-company/utils/env";

const metricsPort = parseOptionalPort(
    process.env.METRICS_PORT, // Si no está definido devuelve undefined
    "METRICS_PORT", // Etiqueta usada en caso de puerto inválido
);
```

---

### `parseNodeEnv(raw, fallback?)`

Valida y normaliza `NODE_ENV` a uno de los valores de `NodeEnv` (`"development"`, `"test"`, `"staging"`, `"production"`). Lanza un `Error` si el valor no pertenece al conjunto permitido.

**Valor de retorno:** `NodeEnv`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | *(obligatorio)* | Valor crudo de `NODE_ENV`. |
| `fallback` | `NodeEnv` | `"development"` | Entorno por defecto si `raw` es `undefined` o vacío. |

#### Ejemplo práctico

```ts
import { parseNodeEnv } from "@co-company/utils/env";

const env = parseNodeEnv(
    process.env.NODE_ENV, // Valor crudo (se normaliza a minúsculas)
    "development", // Entorno por defecto si NODE_ENV está ausente
);
```

---

### `parseBoolean(raw, fallback)`

Interpreta valores booleanos comunes de variables de entorno: `"true"`, `"1"`, `"yes"` -> `true`; `"false"`, `"0"`, `"no"` -> `false` (insensible a mayúsculas). Si `raw` está ausente o no coincide con ninguno de estos tokens, devuelve `fallback`.

**Valor de retorno:** `boolean`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | *(obligatorio)* | Cadena booleana de entorno. |
| `fallback` | `boolean` | *(obligatorio)* | Valor devuelto si `raw` está vacío o contiene un valor no reconocido. |

#### Ejemplo práctico

```ts
import { parseBoolean } from "@co-company/utils/env";

const enableSwagger = parseBoolean(
    process.env.ENABLE_SWAGGER, // Acepta "true"/"1"/"yes" o "false"/"0"/"no"
    false, // Deshabilitado por defecto si no se especifica
);
```

---

### `parseIntEnv(raw, name, options)`

Analiza un número entero desde una variable de entorno validando opcionalmente los límites mínimo y máximo. Lanza `Error` si el valor no es un entero o está fuera de `[min, max]`.

**Valor de retorno:** `number`

#### Parámetros y configuración

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | *(obligatorio)* | Cadena numérica de la variable de entorno. |
| `name` | `string` | *(obligatorio)* | Nombre de la variable para los mensajes de error. |
| `options` | `{ readonly fallback: number; readonly min?: number; readonly max?: number }` | *(obligatorio)* | Configuración de valor por defecto y rango permitido. |
| `options.fallback` | `number` | *(obligatorio)* | Entero devuelto cuando `raw` es `undefined` o vacío. |
| `options.min` | `number` | `Number.MIN_SAFE_INTEGER` | Límite inferior inclusivo permitido. |
| `options.max` | `number` | `Number.MAX_SAFE_INTEGER` | Límite superior inclusivo permitido. |

#### Ejemplo práctico

```ts
import { parseIntEnv } from "@co-company/utils/env";

const poolMax = parseIntEnv(
    process.env.DB_POOL_MAX, // Cadena de entorno
    "DB_POOL_MAX", // Nombre en caso de fallo de validación
    {
        fallback: 10, // Usa 10 conexiones si DB_POOL_MAX no está definido
        min: 1, // No permite menos de 1 conexión
        max: 100, // No permite más de 100 conexiones
    },
);
```

---

### `parseEnumEnv(raw, name, allowed, fallback)`

Valida una variable de entorno contra una lista cerrada de cadenas permitidas (comparación insensible a mayúsculas, devolviendo el elemento canónico tal como aparece en `allowed`). Lanza `Error` si no coincide.

**Valor de retorno:** `T`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | *(obligatorio)* | Cadena de entorno a validar. |
| `name` | `string` | *(obligatorio)* | Nombre de la variable para el mensaje de error. |
| `allowed` | `readonly T[]` | *(obligatorio)* | Lista de valores permitidos. |
| `fallback` | `T` | *(obligatorio)* | Valor devuelto si `raw` es `undefined` o vacío. |

#### Ejemplo práctico

```ts
import { parseEnumEnv } from "@co-company/utils/env";

const logLevel = parseEnumEnv(
    process.env.LOG_LEVEL, // Valor de entorno (ej. "INFO" -> "info")
    "LOG_LEVEL", // Nombre de la variable para errores
    ["debug", "info", "warn", "error"] as const, // Valores válidos permitidos
    "info", // Valor por defecto si LOG_LEVEL está vacío
);
```

---

### `parseCsvSet(raw)`

Divide una cadena separada por comas en un `ReadonlySet<string>` recortando espacios y descartando entradas vacías.

**Valor de retorno:** `ReadonlySet<string>`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | *(obligatorio)* | Cadena CSV (ej. `"read, write , admin"`). |

#### Ejemplo práctico

```ts
import { parseCsvSet } from "@co-company/utils/env";

const allowedRoles = parseCsvSet("admin, editor, , viewer");
// -> Set { "admin", "editor", "viewer" }
```

---

### `toOrigin(raw)`

Extrae el origen normalizado `esquema://host[:puerto]` de una URL. Devuelve `null` si la entrada está vacía, es inválida o produce `"null"` como origen.

**Valor de retorno:** `string | null`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined \| null` | *(obligatorio)* | URL completa a reducir a su origen HTTP. |

#### Ejemplo práctico

```ts
import { toOrigin } from "@co-company/utils/env";

toOrigin("https://app.co-company.com/dashboard?tab=1"); // -> "https://app.co-company.com"
toOrigin("not-a-url"); // -> null
```

---

### `isLocalOrExampleHost(raw)`

Devuelve `true` si una URL, origen o nombre de host apunta a un comodín `"*"`, dirección *loopback* (`localhost`, `127.0.0.1`, `0.0.0.0`, `::1`), dominio local (`*.localhost`, `*.local`) o dominio reservado de pruebas RFC 2606 (`*.test`, `example.com`, `*.example.com`, `example.org`, `example.net`). Útil para abortar el arranque en producción ante configuraciones inseguras.

**Valor de retorno:** `boolean`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined \| null` | *(obligatorio)* | URL, origen o nombre de host a inspeccionar. |

#### Ejemplo práctico

```ts
import { isLocalOrExampleHost } from "@co-company/utils/env";

if (isLocalOrExampleHost(process.env.PUBLIC_APP_URL)) {
    throw new Error("PUBLIC_APP_URL no puede apuntar a localhost o dominios de ejemplo en producción.");
}
```

---

### `deriveAllowedOrigins(urls, extraCsv?, options?)`

Construye una lista deduplicada de orígenes CORS a partir de una lista de URLs de servicios y una cadena CSV opcional adicional.

**Valor de retorno:** `string[]`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `urls` | `readonly (string \| undefined \| null)[]` | *(obligatorio)* | Lista de URLs de aplicaciones o servicios cuyos orígenes se extraen con `toOrigin`. |
| `extraCsv` | `string` | `undefined` | Cadena CSV opcional con orígenes adicionales (por ejemplo `CORS_EXTRA_ORIGINS`). |
| `options` | `DeriveOriginsOptions` | `{}` | Controla si se acepta el comodín `"*"` (`options.allowWildcard`, por defecto `false`). |

#### Ejemplo práctico

```ts
import { deriveAllowedOrigins } from "@co-company/utils/env";

const origins = deriveAllowedOrigins(
    ["https://web.co-company.com/app", "https://admin.co-company.com/login"], // URLs base de servicios
    "https://partner.acme.io, https://web.co-company.com", // Orígenes extra en CSV (deduplicados automáticamente)
    { allowWildcard: false }, // Rechaza "*" en producción
);
// -> ["https://web.co-company.com", "https://admin.co-company.com", "https://partner.acme.io"]
```

---

### `createConfigStore(envSource?)`

Fábrica que crea un almacén `ConfigStore<TKey>` respaldado por `envSource` para variables de entorno y un `Map` interno para objetos estructurados.

**Valor de retorno:** `ConfigStore<TKey>`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `envSource` | `Readonly<Record<string, string \| undefined>>` | `typeof process !== "undefined" ? process.env : {}` | Fuente de variables de entorno de solo lectura (fácil de sustituir en pruebas unitarias). |

#### Ejemplo práctico

```ts
import { createConfigStore } from "@co-company/utils/env";

type AppEnvKey = "SERVICE_NAME" | "TIMEZONE";

const store = createConfigStore<AppEnvKey>({
    SERVICE_NAME: "billing-api", // Variable inyectada para el almacén
    TIMEZONE: "America/Bogota",
});

const serviceName = store.getEnv("SERVICE_NAME", "unknown-service"); // -> "billing-api"

store.setObject("boot", {
    startedAt: Temporal.Now.zonedDateTimeISO(store.getEnv("TIMEZONE", "UTC")).toString(),
});
const bootMeta = store.getObject("boot", { startedAt: "" });
```
