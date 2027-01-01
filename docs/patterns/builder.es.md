# Constructor (`builder.ts`)

> **Idioma:** [English](./builder.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Constructor fluido funcional e **inmutable** (`createBuilder`) con composición condicional (`.when()`), validación opcional en `.build()`, resultado congelado (`Object.freeze`) y registro entre archivos de *presets* con nombre (`createBuilderRegistry`).

```ts
import {
    createBuilder,
    createBuilderRegistry,
    type FluentBuilder,
    type BuilderMap,
    type CreateBuilderRegistryOptions,
    type BuilderRegistry,
} from "@co-company/utils/patterns";
```

---

## Propósito y Cuándo Usarlo

Construir paso a paso objetos complejos de configuración, consultas, peticiones HTTP o cargas de dominio suele derivar en constructores con demasiados parámetros, objetos mutables a medio inicializar o duplicación de valores por defecto y validaciones entre archivos.

Usa `builder.ts` cuando necesites:

- **Construcción fluida inmutable paso a paso** — cada llamada a `.with()`, `.merge()` y `.when()` devuelve un **nuevo** `FluentBuilder<T>` sin mutar el estado previo, permitiendo ramificar configuraciones de forma segura desde un constructor base.
- **Validación e inmutabilidad al finalizar** — `.build()` ejecuta una función opcional `validate(value)` y devuelve un objeto congelado `Readonly<T>` (`Object.freeze`).
- ***Presets* de constructores compartidos entre archivos** — `createBuilderRegistry` almacena fábricas de constructores con valores por defecto y reglas de validación compartidas para que cualquier módulo invoque `builders.use("http.internal")` y personalice solo los campos necesarios.

> **Consejo de TypeScript:** Dado que `FluentBuilder<T>` restringe `T extends Record<string, unknown>`, define los tipos objetivo usando alias `type` (p. ej. `type HttpRequestConfig = { ... }`) en lugar de `interface`, que no declara firma de índice implícita en TypeScript.

---

## Referencia Completa de la API

### Funciones Exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createBuilder<T>(defaults, validate?)` | `defaults: T` (`T extends Record<string, unknown>`)<br>`validate?: (value: T) => void` | `validate = undefined` | `FluentBuilder<T>` | Crea un constructor fluido inmutable inicializado con una copia superficial de `defaults` (`{ ...defaults }`). Si se provee `validate`, se ejecuta dentro de `.build()` antes de congelar el resultado. |
| `createBuilderRegistry<TBuilders>(options?)` | `options?: CreateBuilderRegistryOptions` | `options = {}` (`allowOverwrite: true`) | `BuilderRegistry<TBuilders>` | Crea un registro entre archivos fuertemente tipado de fábricas de *presets* `FluentBuilder`. |

### Tipos e Interfaces Exportados

| Símbolo | Definición / Propiedades | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `FluentBuilder<T>` | `with<K extends keyof T>(key: K, value: T[K]): FluentBuilder<T>`<br>`merge(patch: Partial<T>): FluentBuilder<T>`<br>`when(condition: boolean, apply: (builder: FluentBuilder<T>) => FluentBuilder<T>): FluentBuilder<T>`<br>`build(): Readonly<T>` | — | Interfaz de constructor fluido inmutable parametrizada por el registro `T`. |
| `BuilderMap<T>` | `{ readonly [K in keyof T]: Record<string, unknown> }` | — | Restricción de tipo que mapea nombres de *presets* de constructores a sus tipos objetivo. |
| `CreateBuilderRegistryOptions` | `readonly allowOverwrite?: boolean \| undefined` | `true` | Si es `false`, registrar una clave de *preset* que ya existe lanza `Error('Builder "<key>" is already registered')`. |

### Métodos de `FluentBuilder<T>`

| Método | Parámetros | Por defecto | Retorno | Comportamiento y Errores |
| :--- | :--- | :--- | :--- | :--- |
| `with(key, value)` | `key: K` (`K extends keyof T`), `value: T[K]` | *(obligatorio)* | `FluentBuilder<T>` | Devuelve un **nuevo** constructor con `{ ...state, [key]: value }`. El constructor anterior no se modifica. |
| `merge(patch)` | `patch: Partial<T>` | *(obligatorio)* | `FluentBuilder<T>` | Devuelve un **nuevo** constructor con `{ ...state, ...patch }`. El constructor anterior no se modifica. |
| `when(condition, apply)` | `condition: boolean`, `apply: (builder: FluentBuilder<T>) => FluentBuilder<T>` | *(obligatorio)* | `FluentBuilder<T>` | Si `condition` es `true`, invoca `apply` con un constructor inmutable del estado actual y devuelve el resultado; si es `false`, devuelve un constructor inmutable con el estado intacto. |
| `build()` | *(ninguno)* | — | `Readonly<T>` | Hace una copia superficial del estado actual, ejecuta `validate?.(result)` (propagando cualquier error lanzado) y devuelve `Object.freeze(result)`. |

### Métodos de `BuilderRegistry<TBuilders>`

| Método | Parámetros | Por defecto | Retorno | Comportamiento y Errores |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, factory)` | `key: K`, `factory: () => FluentBuilder<TBuilders[K]>` | *(obligatorio)* | `BuilderRegistry<TBuilders>` | Registra una fábrica de *preset* bajo `key`. Lanza `Error('Builder "<key>" is already registered')` si `allowOverwrite` es `false` y la clave ya existe. Devuelve `this` para encadenamiento. |
| `unregister(key)` | `key: K` | *(obligatorio)* | `boolean` | Elimina el *preset* registrado para `key`. Devuelve `true` si se eliminó, `false` si no existía. |
| `has(key)` | `key: K` | *(obligatorio)* | `boolean` | Devuelve `true` si existe un *preset* registrado para `key`. |
| `keys()` | *(ninguno)* | — | `readonly (keyof TBuilders & string)[]` | Devuelve un arreglo con todas las claves de *presets* registradas. |
| `use(key)` | `key: K` | *(obligatorio)* | `FluentBuilder<TBuilders[K]>` | Invoca la fábrica almacenada y devuelve un `FluentBuilder<TBuilders[K]>` limpio. Lanza `Error('No builder registered for key "<key>"')` si no existe. |
| `clear()` | *(ninguno)* | — | `void` | Elimina todos los *presets* registrados. |

---

## Ejemplo de Uso Independiente

```ts
import { createBuilder } from "@co-company/utils/patterns";

type ExportJobConfig = {
    readonly dataset: string;
    readonly format: "csv" | "xlsx";
    readonly maxRows: number;
    readonly includeArchived: boolean;
    readonly scheduledAt: Temporal.Instant;
};

const isAdminExport = true;

const jobConfig = createBuilder<ExportJobConfig>(
    {
        dataset: "invoices",
        format: "csv",
        maxRows: 1_000,
        includeArchived: false,
        scheduledAt: Temporal.Now.instant(),
    },
    (value) => {
        if (value.maxRows <= 0 || value.maxRows > 100_000) {
            throw new Error(`maxRows fuera de rango: ${value.maxRows}`);
        }
    },
)
    .with("format", "xlsx")
    .when(isAdminExport, (b) => b.merge({ maxRows: 25_000, includeArchived: true }))
    .build();

console.log(jobConfig.format, jobConfig.maxRows, jobConfig.scheduledAt.toString());
// Object.isFrozen(jobConfig) === true
```

---

## Ejemplo Multi-Archivo (Registro y Acceso)

Define un `BuilderRegistry` compartido en `registry.ts` (o almacénalo en un `PatternRegistry`), registra *presets* de dominio con valores por defecto y validaciones en `feature-a.ts` y construye configuraciones inmutables personalizadas en `feature-b.ts`.

### `registry.ts` (Registro Compartido de Constructores y Tipos)

```ts
import {
    createBuilderRegistry,
    createRegistry,
    createToken,
    type BuilderRegistry,
} from "@co-company/utils/patterns";

export type HttpCallConfig = {
    readonly baseUrl: string;
    readonly timeoutMs: number;
    readonly retries: number;
    readonly bearerToken: string | undefined;
};

export type AuditQueryConfig = {
    readonly tenantId: string;
    readonly from: Temporal.PlainDate;
    readonly limit: number;
};

export type AppBuilderMap = {
    readonly "http.internal": HttpCallConfig;
    readonly "audit.query": AuditQueryConfig;
};

export type AppBuilderRegistry = BuilderRegistry<AppBuilderMap>;

export const AppBuildersToken = createToken<AppBuilderRegistry>("core.builderRegistry");

export const appRegistry = createRegistry({ allowOverwrite: false });
appRegistry.register(
    AppBuildersToken,
    createBuilderRegistry<AppBuilderMap>({ allowOverwrite: false }),
);
```

### `feature-a.ts` (Registro de *Presets* de Constructores)

```ts
import { createBuilder } from "@co-company/utils/patterns";
import { appRegistry, AppBuildersToken, type AuditQueryConfig, type HttpCallConfig } from "./registry.js";

export function registerAppBuilders(): void {
    const builders = appRegistry.resolve(AppBuildersToken);

    builders
        .register("http.internal", () =>
            createBuilder<HttpCallConfig>(
                {
                    baseUrl: "https://internal.co-company.local",
                    timeoutMs: 5_000,
                    retries: 2,
                    bearerToken: undefined,
                },
                (cfg) => {
                    if (cfg.timeoutMs < 100) {
                        throw new Error("timeoutMs debe ser de al menos 100 ms");
                    }
                    if (!cfg.baseUrl.startsWith("https://")) {
                        throw new Error("Las llamadas HTTP internas requieren HTTPS");
                    }
                },
            ),
        )
        .register("audit.query", () =>
            createBuilder<AuditQueryConfig>(
                {
                    tenantId: "default",
                    from: Temporal.Now.plainDateISO().subtract({ days: 30 }),
                    limit: 50,
                },
                (query) => {
                    if (query.limit <= 0 || query.limit > 500) {
                        throw new Error("El límite de consulta debe estar entre 1 y 500");
                    }
                },
            ),
        );
}
```

### `feature-b.ts` (Consumo de *Presets* desde Otro Archivo)

```ts
import { appRegistry, AppBuildersToken } from "./registry.js";

export function createBillingClientConfig(token: string, highLatencyMode: boolean) {
    const builders = appRegistry.resolve(AppBuildersToken);

    return builders
        .use("http.internal")
        .with("bearerToken", token)
        .when(highLatencyMode, (b) => b.merge({ timeoutMs: 15_000, retries: 4 }))
        .build();
}
```

---

## Variantes y Uso Avanzado

### Ramificación Inmutable, Validación Personalizada, `allowOverwrite: false` y `unregister`

Como cada método del constructor devuelve una nueva instancia inmutable, puedes derivar múltiples variantes desde un mismo constructor intermedio sin contaminación cruzada.

```ts
import { createBuilder, createBuilderRegistry } from "@co-company/utils/patterns";

type WorkerJobSpec = {
    readonly queue: string;
    readonly priority: "low" | "normal" | "high";
    readonly maxAttempts: number;
    readonly enqueueAt: Temporal.Instant;
};

type JobBuilderMap = {
    readonly "jobs.email": WorkerJobSpec;
    readonly "jobs.temp": WorkerJobSpec;
};

const validateJobSpec = (spec: WorkerJobSpec): void => {
    if (spec.queue.trim().length === 0) {
        throw new Error("El nombre de la cola no puede estar vacío");
    }
    if (spec.maxAttempts < 1) {
        throw new Error("maxAttempts debe ser >= 1");
    }
};

const jobBuilders = createBuilderRegistry<JobBuilderMap>({ allowOverwrite: false });

jobBuilders.register("jobs.email", () =>
    createBuilder<WorkerJobSpec>(
        {
            queue: "mail-outbound",
            priority: "normal",
            maxAttempts: 3,
            enqueueAt: Temporal.Now.instant(),
        },
        validateJobSpec,
    ),
);

// Intentar sobrescribir "jobs.email" lanza:
// Error: Builder "jobs.email" is already registered

// Ramificación inmutable: baseBuilder nunca es mutado por las ramas derivadas
const baseBuilder = jobBuilders.use("jobs.email").with("maxAttempts", 5);

const newsletterJob = baseBuilder.with("priority", "low").build();
const passwordResetJob = baseBuilder.with("priority", "high").build();

// newsletterJob.priority === "low", newsletterJob.maxAttempts === 5
// passwordResetJob.priority === "high", passwordResetJob.maxAttempts === 5

// La validación se ejecuta de forma limpia al llamar a .build()
try {
    baseBuilder.with("maxAttempts", 0).build();
} catch (error) {
    console.error("Especificación rechazada:", error);
}

// Registro de preset temporal y eliminación con unregister()
jobBuilders.register("jobs.temp", () => baseBuilder);
jobBuilders.has("jobs.temp"); // true
jobBuilders.unregister("jobs.temp"); // true
jobBuilders.keys(); // ["jobs.email"]

// Limpieza total al finalizar
jobBuilders.clear();
```
