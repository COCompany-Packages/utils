> **Idioma:** [English](./pipeline.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

# Pipeline y Middleware (`@co-company/utils/patterns`)

Composición inmutable y fuertemente tipada de etapas (`Pipeline`, `createPipeline`), pipelines orientados a ferrocarril con `Result` (`ResultPipeline`, `createResultPipeline`), pipelines observables en tiempo real con métricas `Temporal` (`executeObservablePipeline`), ejecución paralela preservando tuplas (`runParallel`), composición de middlewares tipo cebolla (`compose`) y registro tipado entre archivos (`createPipelineRegistry`).

```ts
import {
    Pipeline,
    createPipeline,
    executeObservablePipeline,
    ResultPipeline,
    createResultPipeline,
    runParallel,
    compose,
    createPipelineRegistry,
    type PipelineContext,
    type Stage,
    type StageInput,
    type StageOutput,
    type ResultStage,
    type PipelineStepStatus,
    type NamedPipelineStage,
    type PipelineStepSnapshot,
    type PipelineExecutionHooks,
    type ParallelResults,
    type Next,
    type Middleware,
    type PipelineSpec,
    type PipelineMap,
    type CreatePipelineRegistryOptions,
    type PipelineRegistry,
} from "@co-company/utils/patterns";
```

---

## 1. Propósito y cuándo usarlo

El patrón **Pipeline** divide transformaciones complejas en etapas pequeñas, componibles y fáciles de probar donde el tipo de salida de la etapa $N$ alimenta estáticamente a la entrada de la etapa $N+1$.

### Herramientas complementarias incluidas

1. **`Pipeline` / `createPipeline`:** Cadena secuencial inmutable (síncrona o asíncrona). Cada `.pipe()` retorna una nueva instancia sin mutar la anterior, lo que permite ramificar pipelines con seguridad. Crea automáticamente un `PipelineContext` con `correlationId` UUID, `startedAtMs` desde `Temporal.Now.instant().epochMilliseconds` y copia superficial de `metadata`.
2. **`ResultPipeline` / `createResultPipeline`:** Pipeline inmutable orientado a `Result<TNext, E>` que corta inmediatamente la ejecución al primer `ErrResult<E>` sin ejecutar las etapas restantes.
3. **`executeObservablePipeline`:** Ejecuta etapas nombradas (`NamedPipelineStage`) con predicado opcional `skip`, reanudación mediante `startFromIndex`, duración medida con `Temporal` (`durationMs`) y notificaciones en tiempo real (`hooks.onStepUpdate`).
4. **`runParallel`:** Ejecuta varias etapas en paralelo sobre la misma entrada (`Promise.all`) conservando los tipos exactos de la tupla de salida con `ParallelResults<TStages>`.
5. **`compose`:** Compositor de *middleware* tipo cebolla (estilo Koa) alrededor de `next()`, con protección en tiempo de ejecución contra llamadas duplicadas a `next()`.
6. **`createPipelineRegistry`:** Registro entre archivos que asocia claves nombradas con instancias tipadas de `Pipeline<TInput, TOutput>` usando `PipelineMap`.

### Cuándo usarlo

- **Flujos de transformación e ingesta de datos:** Cadenas `parsear -> enriquecer -> validar -> persistir` con `correlationId` y metadatos compartidos.
- **Tareas con progreso visible en UI:** Monitorear transiciones `pending/running/skipped/completed/error` y duraciones con `executeObservablePipeline`.
- **Orquestación de dominio sin excepciones:** Usar `ResultPipeline` cuando los fallos esperados deben cortar el flujo limpiamente.
- **Interceptores HTTP/RPC/comandos:** Usar `compose` para *logging*, autenticación, trazabilidad y medición de tiempos.

### Cuándo no usarlo

- Si el flujo siempre obedece un único esqueleto fijo (`prepare -> validate -> execute -> format -> after`), prefiere [`Template Method`](./template-method.es.md).
- Si los manejadores deciden dinámicamente resolver o delegar sin transformar tipos etapa a etapa, prefiere `createChain`.

---

## 2. Referencia completa de la API

### Interfaces y tipos

#### `PipelineContext`

Contexto compartido creado automáticamente por `.execute()`, `executeObservablePipeline()` y `runParallel()`.

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `correlationId` | `readonly string` | `generateUuid()` | Identificador de correlación propagado a todas las etapas. |
| `startedAtMs` | `readonly number` | `Temporal.Now.instant().epochMilliseconds` | Marca temporal en milisegundos de época al iniciar la ejecución. |
| `metadata` | `readonly Record<string, unknown>` | `{}` (copia superficial de `contextInit.metadata`) | Diccionario de metadatos compartido entre etapas. |

#### Tipos de etapas y extracción de tipos

| Tipo | Definición | Descripción |
| :--- | :--- | :--- |
| `Stage<TInput, TOutput>` | `(input: TInput, context: PipelineContext) => Promise<TOutput> \| TOutput` | Etapa síncrona o asíncrona para `Pipeline`, `executeObservablePipeline` y `runParallel`. |
| `StageInput<S>` | `S extends Stage<infer I, unknown> ? I : never` | Utilidad que extrae el tipo de entrada de un `Stage`. |
| `StageOutput<S>` | `S extends Stage<unknown, infer O> ? O : never` | Utilidad que extrae el tipo de salida de un `Stage`. |
| `ResultStage<TInput, TOutput, E = AppError>` | `(input: TInput, context: PipelineContext) => Promise<Result<TOutput, E>> \| Result<TOutput, E>` | Etapa síncrona o asíncrona que retorna `Result` para `ResultPipeline`. |
| `ParallelResults<T extends readonly Stage<never, unknown>[]>` | `{ [K in keyof T]: StageOutput<T[K]> }` | Tipo tupla que preserva el tipo de salida de cada etapa pasada a `runParallel`. |

#### Tipos de pipeline observable

##### `PipelineStepStatus`

```ts
export type PipelineStepStatus = "pending" | "running" | "completed" | "error" | "skipped";
```

##### `NamedPipelineStage<TInput = unknown, TOutput = unknown>`

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `readonly string` | *(obligatorio)* | Identificador único de la etapa. |
| `label` | `readonly string` | *(obligatorio)* | Etiqueta legible de la etapa. |
| `description` | `readonly string \| undefined` | `undefined` | Descripción opcional incluida en las instantáneas si está definida. |
| `skip` | `readonly ((input: TInput, context: PipelineContext) => boolean) \| undefined` | `undefined` | Predicado opcional; si retorna `true`, la etapa se marca `"skipped"` (`durationMs: 0`) y el valor actual pasa intacto a la siguiente. |
| `run` | `readonly Stage<TInput, TOutput>` | *(obligatorio)* | Implementación de la etapa. |

##### `PipelineStepSnapshot`

| Propiedad | Tipo | Descripción |
| :--- | :--- | :--- |
| `id` | `readonly string` | Identificador de la etapa. |
| `label` | `readonly string` | Etiqueta de la etapa. |
| `description` | `readonly string \| undefined` | Presente si la etapa definió `description`. |
| `status` | `readonly PipelineStepStatus` | Estado actual (`"pending"`, `"running"`, `"completed"`, `"error"` o `"skipped"`). |
| `durationMs` | `readonly number \| null` | `null` en `"pending"`, `0` en `"running"` o `"skipped"`, milisegundos transcurridos (`>= 0`, medidos con `Temporal.Now.instant().epochMilliseconds`) en `"completed"` o `"error"`. |
| `error` | `readonly string \| undefined` | Presente cuando `status === "error"` (`error instanceof Error ? error.message : String(error)`). |
| `output` | `readonly unknown` | Presente con el valor devuelto por la etapa cuando `status === "completed"`. |

##### `PipelineExecutionHooks`

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `onStepUpdate` | `readonly ((snapshot: PipelineStepSnapshot, index: number) => void) \| undefined` | `undefined` | Invocado en cada transición de etapa a `"skipped"`, `"running"`, `"completed"` o `"error"`. |

#### Tipos de Middleware

| Tipo | Definición | Descripción |
| :--- | :--- | :--- |
| `Next` | `() => Promise<void>` | Continuación que invoca al siguiente middleware en la cadena. |
| `Middleware<TCtx>` | `(ctx: TCtx, next: Next) => Promise<void> \| void` | Middleware síncrono o asíncrono sobre el contexto compartido `TCtx`. |

#### Tipos de registro de Pipelines

##### `PipelineSpec<TInput = unknown, TOutput = unknown>`

| Propiedad | Tipo | Descripción |
| :--- | :--- | :--- |
| `input` | `readonly TInput` | Tipo de entrada aceptado por el `Pipeline` registrado. |
| `output` | `readonly TOutput` | Tipo de salida producido por el `Pipeline` registrado. |

##### `PipelineMap<T>`

```ts
export type PipelineMap<T> = {
    readonly [K in keyof T]: PipelineSpec;
};
```

##### `CreatePipelineRegistryOptions`

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `allowOverwrite` | `boolean \| undefined` | `true` | Si es `false`, registrar una clave ya existente lanza `Error('Pipeline "<key>" is already registered')`. |

##### `PipelineRegistry<TPipelines extends PipelineMap<TPipelines>>`

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `register` | `key: K`, `pipeline: Pipeline<TPipelines[K]["input"], TPipelines[K]["output"]>` | `PipelineRegistry<TPipelines>` | Registra un `Pipeline` tipado bajo `key`. Retorna el registro para encadenamiento. Lanza error si `allowOverwrite === false` y `key` ya existe. |
| `get` | `key: K` | `Pipeline<TPipelines[K]["input"], TPipelines[K]["output"]>` | Retorna el `Pipeline` registrado para `key`. Lanza `Error('No pipeline registered for key "<key>"')` si no existe. |
| `execute` | `key: K`, `input: TPipelines[K]["input"]`, `contextInit?: Partial<PipelineContext>` | `Promise<TPipelines[K]["output"]>` | Resuelve `key` e invoca `.execute(input, contextInit)`. |
| `has` | `key: K` | `boolean` | Devuelve `true` si `key` está registrada. |
| `keys` | *(ninguno)* | `readonly (keyof TPipelines & string)[]` | Retorna un arreglo con las claves registradas. |
| `unregister` | `key: K` | `boolean` | Elimina `key` del registro. Retorna `true` si existía, `false` en caso contrario. |
| `clear` | *(ninguno)* | `void` | Elimina todos los pipelines registrados. |

---

### Clases

#### `Pipeline<TInput, TOutput = TInput>`

Pipeline secuencial inmutable y fuertemente tipado (constructor privado).

| Miembro | Firma | Valores por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `Pipeline.create` *(estático)* | `Pipeline.create<TInput>()` | *(ninguno)* | `Pipeline<TInput, TInput>` | Crea un pipeline vacío para entradas `TInput`. |
| `pipe` | `pipe<TNext>(stage: Stage<TOutput, TNext>)` | *(obligatorio)* | `Pipeline<TInput, TNext>` | Devuelve un **nuevo** `Pipeline` inmutable con `stage` añadida al final. |
| `execute` | `execute(input: TInput, contextInit?: Partial<PipelineContext>)` | `contextInit = undefined` | `Promise<TOutput>` | Ejecuta todas las etapas secuencialmente con el `PipelineContext` compartido. |

#### `ResultPipeline<TInput, TOutput = TInput, E = AppError>`

Pipeline inmutable orientado a ferrocarril que corta en el primer `err(...)` (constructor privado).

| Miembro | Firma | Valores por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `ResultPipeline.create` *(estático)* | `ResultPipeline.create<TInput, E = AppError>()` | `E = AppError` | `ResultPipeline<TInput, TInput, E>` | Crea un `ResultPipeline` vacío. |
| `pipe` | `pipe<TNext>(stage: ResultStage<TOutput, TNext, E>)` | *(obligatorio)* | `ResultPipeline<TInput, TNext, E>` | Devuelve un **nuevo** `ResultPipeline` inmutable con `stage` añadida. |
| `execute` | `execute(input: TInput, contextInit?: Partial<PipelineContext>)` | `contextInit = undefined` | `Promise<Result<TOutput, E>>` | Ejecuta las etapas en orden; retorna el primer `ErrResult<E>` inmediatamente o `ok(finalOutput)` al terminar todas con éxito. |

---

### Funciones

| Función | Firma | Valores por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createPipeline` | `createPipeline<TInput>()` | *(ninguno)* | `Pipeline<TInput, TInput>` | Alias funcional de `Pipeline.create<TInput>()`. |
| `createResultPipeline` | `createResultPipeline<TInput, E = AppError>()` | `E = AppError` | `ResultPipeline<TInput, TInput, E>` | Alias funcional de `ResultPipeline.create<TInput, E>()`. |
| `executeObservablePipeline` | `executeObservablePipeline<TInput, TOutput = unknown>(stages: readonly NamedPipelineStage<unknown, unknown>[], input: TInput, options?: { readonly contextInit?: Partial<PipelineContext>; readonly hooks?: PipelineExecutionHooks; readonly startFromIndex?: number })` | `options = undefined`, `startFromIndex = 0` (entero finito `>= 0`) | `Promise<{ readonly ok: boolean; readonly value?: TOutput; readonly error?: unknown; readonly failedIndex?: number; readonly steps: readonly PipelineStepSnapshot[] }>` | Ejecuta etapas nombradas desde `startFromIndex`, emitiendo instantáneas `PipelineStepSnapshot` con tiempos `Temporal`. No lanza en fallos de etapa: devuelve `{ ok: false, error, failedIndex, steps }`. |
| `runParallel` | `runParallel<TInput, const TStages extends readonly Stage<TInput, unknown>[]>(input: TInput, stages: TStages, context?: PipelineContext)` | `context` autogenerado (`generateUuid()`, `Temporal.Now.instant().epochMilliseconds`, `{}`) | `Promise<ParallelResults<TStages>>` | Ejecuta todas las etapas en paralelo sobre la misma entrada y contexto devolviendo una tupla fuertemente tipada. |
| `compose` | `compose<TCtx>(middlewares: readonly Middleware<TCtx>[])` | *(obligatorio)* | `Middleware<TCtx>` | Compone middlewares estilo cebolla. Lanza `Error("next() called multiple times in middleware")` si algún middleware invoca `next()` más de una vez. |
| `createPipelineRegistry` | `createPipelineRegistry<TPipelines extends PipelineMap<TPipelines>>(options?: CreatePipelineRegistryOptions)` | `options = {}` (`allowOverwrite = true`) | `PipelineRegistry<TPipelines>` | Crea un registro entre archivos de instancias `Pipeline` nombradas y tipadas. |

---

## 3. Ejemplo de uso independiente

Construye un `Pipeline` inmutable que analiza un webhook, añade metadatos de trazabilidad y deriva una huella de idempotencia. Al ser `.pipe()` inmutable, ramificar desde un pipeline base es totalmente seguro.

```ts
import { createPipeline, type Stage, type StageOutput } from "@co-company/utils/patterns";

interface RawWebhook {
    readonly source: string;
    readonly body: string;
}

const parseJsonStage: Stage<RawWebhook, { readonly source: string; readonly eventId: string }> = (
    raw,
    ctx,
) => {
    const parsed = JSON.parse(raw.body) as { eventId: string };
    ctx.metadata["source"] = raw.source.trim().toLowerCase();
    return { source: raw.source.trim().toLowerCase(), eventId: parsed.eventId };
};

type ParsedWebhook = StageOutput<typeof parseJsonStage>;

const baseWebhookPipeline = createPipeline<RawWebhook>()
    .pipe(parseJsonStage)
    .pipe((parsed: ParsedWebhook, ctx) => ({
        ...parsed,
        correlationId: ctx.correlationId,
        receivedAt: Temporal.Instant.fromEpochMilliseconds(ctx.startedAtMs).toString(),
    }));

// Ramificación inmutable: añadir una etapa no modifica `baseWebhookPipeline`
const auditedWebhookPipeline = baseWebhookPipeline.pipe(async (enriched) => ({
    ...enriched,
    fingerprint: `${enriched.source}:${enriched.eventId}`,
}));

const record = await auditedWebhookPipeline.execute(
    { source: " Stripe ", body: '{"eventId":"evt_9821"}' },
    { metadata: { region: "us-east-1" } },
);
```

---

## 4. Ejemplo multiarchivo de registro y acceso

Declara un `PipelineMap` y un `PipelineRegistry` compartido en `registry.ts`, registra pipelines desde los módulos de dominio y ejecútalos desde cualquier otro módulo usando su clave tipada.

### `registry.ts`

```ts
import {
    createPipelineRegistry,
    createRegistry,
    createToken,
    type PipelineMap,
    type PipelineRegistry,
    type PipelineSpec,
} from "@co-company/utils/patterns";

export interface OrderDraft {
    readonly orderId: string;
    readonly lineTotalsCents: readonly number[];
}

export interface PricedOrder {
    readonly orderId: string;
    readonly subtotalCents: number;
    readonly taxCents: number;
    readonly totalCents: number;
    readonly pricedAt: string;
}

export interface AppPipelines extends PipelineMap<AppPipelines> {
    readonly "order.price": PipelineSpec<OrderDraft, PricedOrder>;
    readonly "text.slugify": PipelineSpec<string, string>;
}

// Registro dedicado de pipelines con protección contra sobrescritura
export const appPipelines = createPipelineRegistry<AppPipelines>({ allowOverwrite: false });

// Token opcional para integración con un PatternRegistry central
export const APP_PIPELINES_TOKEN = createToken<PipelineRegistry<AppPipelines>>("core.pipelines");

export const appPatternRegistry = createRegistry().register(APP_PIPELINES_TOKEN, appPipelines);
```

### `feature-a.ts` (Registro)

```ts
import { createPipeline } from "@co-company/utils/patterns";
import { appPipelines, type OrderDraft } from "./registry.js";

const priceOrderPipeline = createPipeline<OrderDraft>()
    .pipe((draft) => ({
        orderId: draft.orderId.trim(),
        subtotalCents: draft.lineTotalsCents.reduce((acc, cents) => acc + cents, 0),
    }))
    .pipe((partial) => {
        const taxCents = Math.round(partial.subtotalCents * 0.19);
        return {
            ...partial,
            taxCents,
            totalCents: partial.subtotalCents + taxCents,
            pricedAt: Temporal.Now.instant().toString(),
        };
    });

appPipelines.register("order.price", priceOrderPipeline);
```

### `feature-b.ts` (Consumo)

```ts
import { appPatternRegistry, APP_PIPELINES_TOKEN, type OrderDraft } from "./registry.js";

export async function calculateOrderTotal(draft: OrderDraft, requestId: string) {
    const pipelines = appPatternRegistry.resolve(APP_PIPELINES_TOKEN);

    if (!pipelines.has("order.price")) {
        throw new Error(
            `Falta el pipeline "order.price". Registrados: ${pipelines.keys().join(", ")}`,
        );
    }

    // Entrada y salida se validan estáticamente según `AppPipelines["order.price"]`
    return pipelines.execute("order.price", draft, {
        correlationId: requestId,
        metadata: { caller: "checkout-api" },
    });
}
```

---

## 5. Uso avanzado: `ResultPipeline`, `executeObservablePipeline`, `runParallel` y `compose`

Combina las demás utilidades del módulo para manejo de errores sin excepciones, seguimiento paso a paso en vivo, ejecución paralela con tuplas tipadas y middlewares tipo cebolla.

```ts
import { AppError } from "@co-company/utils/errors";
import {
    compose,
    createResultPipeline,
    err,
    executeObservablePipeline,
    ok,
    runParallel,
    type Middleware,
    type NamedPipelineStage,
} from "@co-company/utils/patterns";

// 1. ResultPipeline orientado a ferrocarril (corta en el primer `err(...)`)
const onboardAccount = createResultPipeline<
    { readonly email: string; readonly seatCount: number },
    AppError
>()
    .pipe((input) =>
        input.email.includes("@")
            ? ok({ ...input, email: input.email.trim().toLowerCase() })
            : err(AppError.validation("Correo electrónico inválido")),
    )
    .pipe((input) =>
        input.seatCount > 0
            ? ok({ ...input, activatedAt: Temporal.Now.instant().toString() })
            : err(AppError.badRequest("seatCount debe ser mayor que 0")),
    );

const accountOutcome = await onboardAccount.execute({ email: "ops@co-company.com", seatCount: 5 });

// 2. Pipeline observable con `skip`, `startFromIndex` e instantáneas en tiempo real
const deployStages: readonly NamedPipelineStage<unknown, unknown>[] = [
    {
        id: "lint",
        label: "Ejecutar Lint",
        description: "Análisis estático",
        run: (ctx) => ({ ...(ctx as Record<string, unknown>), linted: true }),
    },
    {
        id: "migrate",
        label: "Migraciones DB",
        skip: (_input, ctx) => ctx.metadata["skipMigrations"] === true,
        run: (ctx) => ({ ...(ctx as Record<string, unknown>), migrated: true }),
    },
    {
        id: "publish",
        label: "Publicar versión",
        run: (ctx) => ({
            ...(ctx as Record<string, unknown>),
            publishedAt: Temporal.Now.instant().toString(),
        }),
    },
];

const deployRun = await executeObservablePipeline(deployStages, { release: "v2.4.0" }, {
    startFromIndex: 0, // Permite reanudar desde un `failedIndex` previo
    contextInit: { metadata: { skipMigrations: true } },
    hooks: {
        onStepUpdate: (snapshot, index) => {
            console.log(`#${index} [${snapshot.id}] -> ${snapshot.status} (${snapshot.durationMs ?? 0}ms)`);
        },
    },
});

// 3. Ejecución paralela preservando tipos exactos de tupla (`[number, boolean, string]`)
const [charCount, isSecure, hostname] = await runParallel("https://api.co-company.com/v1", [
    (url) => url.length,
    (url) => url.startsWith("https://"),
    (url) => new URL(url).hostname,
]);

// 4. Composición de middlewares estilo cebolla
interface RequestTrace {
    readonly path: string;
    readonly events: string[];
}

const timingMiddleware: Middleware<RequestTrace> = async (ctx, next) => {
    const startNs = Temporal.Now.instant().epochNanoseconds;
    ctx.events.push(`start:${ctx.path}`);
    await next();
    const elapsedMs = Number((Temporal.Now.instant().epochNanoseconds - startNs) / 1_000_000n);
    ctx.events.push(`end:${elapsedMs.toFixed(2)}ms`);
};

const authMiddleware: Middleware<RequestTrace> = async (ctx, next) => {
    ctx.events.push("auth:ok");
    await next();
};

const handler = compose([timingMiddleware, authMiddleware]);
const trace: RequestTrace = { path: "/v1/orders", events: [] };
await handler(trace, async () => {
    trace.events.push("controller:executed");
});
```
