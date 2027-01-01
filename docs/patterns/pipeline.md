> **Language:** **English** | [Español](./pipeline.es.md) · [All Patterns](../../src/patterns/README.md)

# Pipeline & Middleware (`@co-company/utils/patterns`)

Immutable, strongly-typed stage composition (`Pipeline`, `createPipeline`), railway-oriented `Result` pipelines (`ResultPipeline`, `createResultPipeline`), real-time step-observable pipelines with `Temporal` timings (`executeObservablePipeline`), tuple-preserving parallel fan-out (`runParallel`), onion-style middleware composition (`compose`), and cross-file typed workflow lookup (`createPipelineRegistry`).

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

## 1. Purpose & When to Use It

The **Pipeline** pattern breaks complex multi-step data transformations into small, testable, composable stages where the output type of stage $N$ flows statically into the input type of stage $N+1$.

### Five Complementary Tools in One Module

1. **`Pipeline` / `createPipeline`:** Immutable sequential async/sync chain. Calling `.pipe()` always returns a new `Pipeline` instance without mutating earlier references, making branching safe. Automatically creates a `PipelineContext` with a UUID `correlationId`, `Temporal.Now.instant().epochMilliseconds` start time, and shallow-cloned `metadata`.
2. **`ResultPipeline` / `createResultPipeline`:** Railway-oriented immutable pipeline whose stages return `Result<TNext, E>`. Immediately short-circuits and returns the first `ErrResult<E>` without running remaining stages.
3. **`executeObservablePipeline`:** Runs named stages (`NamedPipelineStage`) with optional `skip` predicates, resumption via `startFromIndex`, per-step `Temporal`-measured `durationMs`, and real-time progress callbacks (`hooks.onStepUpdate`) — ideal for wizards, job runners, and UI progress trackers.
4. **`runParallel`:** Fans a single input out across multiple stages concurrently (`Promise.all`) while preserving exact tuple output types via `ParallelResults<TStages>`.
5. **`compose`:** Koa-style onion middleware composer wrapping before/after logic around an async `next()` call, with runtime protection against invoking `next()` more than once.
6. **`createPipelineRegistry`:** Cross-file registry mapping named keys to strongly-typed `Pipeline<TInput, TOutput>` instances via `PipelineMap`.

### When to Use It

- **Data transformation & ingestion workflows:** Parse -> enrich -> validate -> persist pipelines with shared correlation IDs and metadata.
- **UI-observable multi-step jobs:** Track pending/running/skipped/completed/error transitions and durations in real time using `executeObservablePipeline`.
- **Fail-safe domain orchestration:** Use `ResultPipeline` when expected domain errors should short-circuit without throwing.
- **HTTP/RPC/command interceptors:** Use `compose` for logging, auth, tracing, and timing wrappers.

### When Not to Use It

- If the workflow always has the exact same fixed lifecycle (`prepare -> validate -> execute -> format -> after`), prefer [`Template Method`](./template-method.md).
- If handlers dynamically decide whether to process or delegate a request without transforming its type at every step, prefer `createChain`.

---

## 2. Complete API Reference

### Interfaces & Types

#### `PipelineContext`

Shared execution context automatically populated on `.execute()` / `executeObservablePipeline()` / `runParallel()`.

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `correlationId` | `readonly string` | `generateUuid()` | Correlation identifier propagated across all stages. |
| `startedAtMs` | `readonly number` | `Temporal.Now.instant().epochMilliseconds` | Epoch millisecond timestamp when execution began. |
| `metadata` | `readonly Record<string, unknown>` | `{}` (shallow copy of `contextInit.metadata`) | Mutable bag of execution metadata shared across stages. |

#### Stage & Type-Extraction Types

| Type | Definition | Description |
| :--- | :--- | :--- |
| `Stage<TInput, TOutput>` | `(input: TInput, context: PipelineContext) => Promise<TOutput> \| TOutput` | Sync or async stage function for `Pipeline`, `executeObservablePipeline`, and `runParallel`. |
| `StageInput<S>` | `S extends Stage<infer I, unknown> ? I : never` | Utility type extracting the input type of a `Stage`. |
| `StageOutput<S>` | `S extends Stage<unknown, infer O> ? O : never` | Utility type extracting the output type of a `Stage`. |
| `ResultStage<TInput, TOutput, E = AppError>` | `(input: TInput, context: PipelineContext) => Promise<Result<TOutput, E>> \| Result<TOutput, E>` | Sync or async stage returning a `Result` for `ResultPipeline`. |
| `ParallelResults<T extends readonly Stage<never, unknown>[]>` | `{ [K in keyof T]: StageOutput<T[K]> }` | Mapped tuple type preserving the output type of every stage passed to `runParallel`. |

#### Observable Pipeline Types

##### `PipelineStepStatus`

```ts
export type PipelineStepStatus = "pending" | "running" | "completed" | "error" | "skipped";
```

##### `NamedPipelineStage<TInput = unknown, TOutput = unknown>`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `id` | `readonly string` | *(required)* | Unique identifier for the stage. |
| `label` | `readonly string` | *(required)* | Human-readable display label. |
| `description` | `readonly string \| undefined` | `undefined` | Optional stage description copied to snapshots when defined. |
| `skip` | `readonly ((input: TInput, context: PipelineContext) => boolean) \| undefined` | `undefined` | Optional predicate; when it returns `true`, the stage is marked `"skipped"` (`durationMs: 0`) and `current` passes unchanged to the next stage. |
| `run` | `readonly Stage<TInput, TOutput>` | *(required)* | Stage implementation. |

##### `PipelineStepSnapshot`

| Property | Type | Description |
| :--- | :--- | :--- |
| `id` | `readonly string` | Stage ID. |
| `label` | `readonly string` | Stage label. |
| `description` | `readonly string \| undefined` | Present if the stage defined a `description`. |
| `status` | `readonly PipelineStepStatus` | Current step status (`"pending"`, `"running"`, `"completed"`, `"error"`, or `"skipped"`). |
| `durationMs` | `readonly number \| null` | `null` while `"pending"`, `0` when `"running"` or `"skipped"`, elapsed milliseconds (`>= 0`, computed with `Temporal.Now.instant().epochMilliseconds`) when `"completed"` or `"error"`. |
| `error` | `readonly string \| undefined` | Set when `status === "error"` (`error instanceof Error ? error.message : String(error)`). |
| `output` | `readonly unknown` | Set to the stage's return value when `status === "completed"`. |

##### `PipelineExecutionHooks`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `onStepUpdate` | `readonly ((snapshot: PipelineStepSnapshot, index: number) => void) \| undefined` | `undefined` | Invoked whenever a stage transitions to `"skipped"`, `"running"`, `"completed"`, or `"error"`. |

#### Middleware Types

| Type | Definition | Description |
| :--- | :--- | :--- |
| `Next` | `() => Promise<void>` | Continuation function advancing execution to the next middleware. |
| `Middleware<TCtx>` | `(ctx: TCtx, next: Next) => Promise<void> \| void` | Async/sync middleware operating on shared context `TCtx`. |

#### Pipeline Registry Types

##### `PipelineSpec<TInput = unknown, TOutput = unknown>`

| Property | Type | Description |
| :--- | :--- | :--- |
| `input` | `readonly TInput` | Input type accepted by the registered `Pipeline`. |
| `output` | `readonly TOutput` | Output type produced by the registered `Pipeline`. |

##### `PipelineMap<T>`

```ts
export type PipelineMap<T> = {
    readonly [K in keyof T]: PipelineSpec;
};
```

##### `CreatePipelineRegistryOptions`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `allowOverwrite` | `boolean \| undefined` | `true` | When `false`, registering an existing key throws `Error('Pipeline "<key>" is already registered')`. |

##### `PipelineRegistry<TPipelines extends PipelineMap<TPipelines>>`

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `register` | `key: K`, `pipeline: Pipeline<TPipelines[K]["input"], TPipelines[K]["output"]>` | `PipelineRegistry<TPipelines>` | Registers a typed `Pipeline` under `key`. Returns the registry for chaining. Throws if `allowOverwrite === false` and `key` already exists. |
| `get` | `key: K` | `Pipeline<TPipelines[K]["input"], TPipelines[K]["output"]>` | Returns the registered `Pipeline` for `key`. Throws `Error('No pipeline registered for key "<key>"')` if missing. |
| `execute` | `key: K`, `input: TPipelines[K]["input"]`, `contextInit?: Partial<PipelineContext>` | `Promise<TPipelines[K]["output"]>` | Resolves `key` and invokes `.execute(input, contextInit)`. |
| `has` | `key: K` | `boolean` | Returns `true` if `key` is registered. |
| `keys` | *(none)* | `readonly (keyof TPipelines & string)[]` | Returns a snapshot array of registered keys. |
| `unregister` | `key: K` | `boolean` | Removes `key` from the registry. Returns `true` if removed, `false` otherwise. |
| `clear` | *(none)* | `void` | Removes all registered pipelines. |

---

### Classes

#### `Pipeline<TInput, TOutput = TInput>`

Strongly-typed immutable sequential async/sync stage pipeline (private constructor).

| Member | Signature | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `Pipeline.create` *(static)* | `Pipeline.create<TInput>()` | *(none)* | `Pipeline<TInput, TInput>` | Creates an empty pipeline accepting `TInput`. |
| `pipe` | `pipe<TNext>(stage: Stage<TOutput, TNext>)` | *(required)* | `Pipeline<TInput, TNext>` | Returns a **new** immutable `Pipeline` with `stage` appended. |
| `execute` | `execute(input: TInput, contextInit?: Partial<PipelineContext>)` | `contextInit = undefined` | `Promise<TOutput>` | Runs all stages sequentially, passing the shared `PipelineContext`. |

#### `ResultPipeline<TInput, TOutput = TInput, E = AppError>`

Railway-oriented immutable pipeline short-circuiting on the first `err(...)` (private constructor).

| Member | Signature | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `ResultPipeline.create` *(static)* | `ResultPipeline.create<TInput, E = AppError>()` | `E = AppError` | `ResultPipeline<TInput, TInput, E>` | Creates an empty `ResultPipeline`. |
| `pipe` | `pipe<TNext>(stage: ResultStage<TOutput, TNext, E>)` | *(required)* | `ResultPipeline<TInput, TNext, E>` | Returns a **new** immutable `ResultPipeline` with `stage` appended. |
| `execute` | `execute(input: TInput, contextInit?: Partial<PipelineContext>)` | `contextInit = undefined` | `Promise<Result<TOutput, E>>` | Runs stages sequentially; returns the first `ErrResult<E>` immediately or `ok(finalOutput)` on full success. |

---

### Functions

| Function | Signature | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createPipeline` | `createPipeline<TInput>()` | *(none)* | `Pipeline<TInput, TInput>` | Functional alias for `Pipeline.create<TInput>()`. |
| `createResultPipeline` | `createResultPipeline<TInput, E = AppError>()` | `E = AppError` | `ResultPipeline<TInput, TInput, E>` | Functional alias for `ResultPipeline.create<TInput, E>()`. |
| `executeObservablePipeline` | `executeObservablePipeline<TInput, TOutput = unknown>(stages: readonly NamedPipelineStage<unknown, unknown>[], input: TInput, options?: { readonly contextInit?: Partial<PipelineContext>; readonly hooks?: PipelineExecutionHooks; readonly startFromIndex?: number })` | `options = undefined`, `startFromIndex = 0` (clamped to finite int `>= 0`) | `Promise<{ readonly ok: boolean; readonly value?: TOutput; readonly error?: unknown; readonly failedIndex?: number; readonly steps: readonly PipelineStepSnapshot[] }>` | Executes named stages from `startFromIndex`, emitting live `PipelineStepSnapshot` updates with `Temporal` timings. Never throws on stage failure — returns `{ ok: false, error, failedIndex, steps }`. |
| `runParallel` | `runParallel<TInput, const TStages extends readonly Stage<TInput, unknown>[]>(input: TInput, stages: TStages, context?: PipelineContext)` | `context` auto-generated (`generateUuid()`, `Temporal.Now.instant().epochMilliseconds`, `{}`) | `Promise<ParallelResults<TStages>>` | Runs all stages concurrently on the same `input` and `context`, returning a strongly-typed result tuple. |
| `compose` | `compose<TCtx>(middlewares: readonly Middleware<TCtx>[])` | *(required)* | `Middleware<TCtx>` | Composes onion-style middlewares sequentially. Throws `Error("next() called multiple times in middleware")` if any middleware invokes `next()` more than once. |
| `createPipelineRegistry` | `createPipelineRegistry<TPipelines extends PipelineMap<TPipelines>>(options?: CreatePipelineRegistryOptions)` | `options = {}` (`allowOverwrite = true`) | `PipelineRegistry<TPipelines>` | Creates a cross-file registry of named typed `Pipeline` instances. |

---

## 3. Standalone Usage Example

Build an immutable `Pipeline` that normalizes an incoming webhook payload, derives an idempotency fingerprint, and attaches execution metadata. Because `.pipe()` is immutable, a shared base pipeline can branch safely.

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

// Immutable branching: adding a persistence stage does not affect `baseWebhookPipeline`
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

## 4. Multi-File Registration & Access Example

Declare a `PipelineMap` and shared `PipelineRegistry` in `registry.ts`, register pipelines in feature modules, and execute them anywhere by strongly-typed key.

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

// Dedicated typed pipeline registry with overwrite protection
export const appPipelines = createPipelineRegistry<AppPipelines>({ allowOverwrite: false });

// Optional DI token for container-managed access
export const APP_PIPELINES_TOKEN = createToken<PipelineRegistry<AppPipelines>>("core.pipelines");

export const appPatternRegistry = createRegistry().register(APP_PIPELINES_TOKEN, appPipelines);
```

### `feature-a.ts` (Registering)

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

### `feature-b.ts` (Consuming)

```ts
import { appPatternRegistry, APP_PIPELINES_TOKEN, type OrderDraft } from "./registry.js";

export async function calculateOrderTotal(draft: OrderDraft, requestId: string) {
    const pipelines = appPatternRegistry.resolve(APP_PIPELINES_TOKEN);

    if (!pipelines.has("order.price")) {
        throw new Error(`Missing "order.price" pipeline. Registered: ${pipelines.keys().join(", ")}`);
    }

    // Input & return types are statically enforced from `AppPipelines["order.price"]`
    return pipelines.execute("order.price", draft, {
        correlationId: requestId,
        metadata: { caller: "checkout-api" },
    });
}
```

---

## 5. Advanced Usage: `ResultPipeline`, `executeObservablePipeline`, `runParallel`, & `compose`

Combine the remaining pipeline primitives for railway-oriented error handling, real-time step progress tracking, concurrent fan-out, and onion-style middleware.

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

// 1. Railway-oriented ResultPipeline (short-circuits on first `err(...)`)
const onboardAccount = createResultPipeline<{ readonly email: string; readonly seatCount: number }, AppError>()
    .pipe((input) =>
        input.email.includes("@")
            ? ok({ ...input, email: input.email.trim().toLowerCase() })
            : err(AppError.validation("Invalid email address")),
    )
    .pipe((input) =>
        input.seatCount > 0
            ? ok({ ...input, activatedAt: Temporal.Now.instant().toString() })
            : err(AppError.badRequest("seatCount must be greater than 0")),
    );

const accountOutcome = await onboardAccount.execute({ email: "ops@co-company.com", seatCount: 5 });

// 2. Observable multi-step pipeline with `skip`, `startFromIndex`, and live UI snapshots
const deployStages: readonly NamedPipelineStage<unknown, unknown>[] = [
    {
        id: "lint",
        label: "Run Lint",
        description: "Static analysis check",
        run: (ctx) => ({ ...(ctx as Record<string, unknown>), linted: true }),
    },
    {
        id: "migrate",
        label: "Run DB Migrations",
        skip: (_input, ctx) => ctx.metadata["skipMigrations"] === true,
        run: (ctx) => ({ ...(ctx as Record<string, unknown>), migrated: true }),
    },
    {
        id: "publish",
        label: "Publish Release",
        run: (ctx) => ({ ...(ctx as Record<string, unknown>), publishedAt: Temporal.Now.instant().toString() }),
    },
];

const deployRun = await executeObservablePipeline(deployStages, { release: "v2.4.0" }, {
    startFromIndex: 0, // Set to a failedIndex to resume a partial run
    contextInit: { metadata: { skipMigrations: true } },
    hooks: {
        onStepUpdate: (snapshot, index) => {
            console.log(`#${index} [${snapshot.id}] -> ${snapshot.status} (${snapshot.durationMs ?? 0}ms)`);
        },
    },
});

// 3. Parallel fan-out preserving exact tuple types (`[number, boolean, string]`)
const [charCount, isSecure, hostname] = await runParallel("https://api.co-company.com/v1", [
    (url) => url.length,
    (url) => url.startsWith("https://"),
    (url) => new URL(url).hostname,
]);

// 4. Onion-style middleware composition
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
