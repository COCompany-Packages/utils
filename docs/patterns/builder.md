# Builder (`builder.ts`)

> **Language:** **English** | [Español](./builder.es.md) · [All Patterns](../../src/patterns/README.md)

An **immutable**, functional fluent Builder (`createBuilder`) with conditional composition (`.when()`), optional `.build()` validation, frozen output (`Object.freeze`), and a cross-file named preset registry (`createBuilderRegistry`).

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

## Purpose & When to Use It

Constructing complex configuration objects, queries, HTTP requests, or domain payloads step-by-step often leads to telescoping parameter lists, mutable half-initialized objects, or duplicated default/validation boilerplate across files.

Use `builder.ts` when you need:

- **Immutable fluent step-by-step construction** — every `.with()`, `.merge()`, and `.when()` call returns a **new** `FluentBuilder<T>` without mutating prior steps, enabling safe branching from shared base builders.
- **Finalized validation & immutability** — `.build()` runs an optional `validate(value)` hook and returns a frozen `Readonly<T>` snapshot (`Object.freeze`).
- **Cross-file builder presets** — `createBuilderRegistry` stores named builder factories (with pre-configured defaults and validation rules) so any module can call `builders.use("http.internal")` and customize only the fields it cares about.

> **TypeScript tip:** Because `FluentBuilder<T>` constrains `T extends Record<string, unknown>`, define target shapes with `type` aliases (e.g. `type HttpRequestConfig = { ... }`) rather than `interface`, which lacks an implicit index signature in TypeScript.

---

## Complete API Reference

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createBuilder<T>(defaults, validate?)` | `defaults: T` (`T extends Record<string, unknown>`)<br>`validate?: (value: T) => void` | `validate = undefined` | `FluentBuilder<T>` | Creates an immutable fluent builder seeded with a shallow copy of `defaults` (`{ ...defaults }`). When provided, `validate` runs inside `.build()` before freezing the output. |
| `createBuilderRegistry<TBuilders>(options?)` | `options?: CreateBuilderRegistryOptions` | `options = {}` (`allowOverwrite: true`) | `BuilderRegistry<TBuilders>` | Creates a strongly-typed cross-file registry of named `FluentBuilder` preset factories. |

### Exported Types & Interfaces

| Symbol | Definition / Properties | Defaults | Description |
| :--- | :--- | :--- | :--- |
| `FluentBuilder<T>` | `with<K extends keyof T>(key: K, value: T[K]): FluentBuilder<T>`<br>`merge(patch: Partial<T>): FluentBuilder<T>`<br>`when(condition: boolean, apply: (builder: FluentBuilder<T>) => FluentBuilder<T>): FluentBuilder<T>`<br>`build(): Readonly<T>` | — | Immutable fluent builder interface parameterized by record type `T`. |
| `BuilderMap<T>` | `{ readonly [K in keyof T]: Record<string, unknown> }` | — | Type constraint mapping named builder preset keys to their target record shapes. |
| `CreateBuilderRegistryOptions` | `readonly allowOverwrite?: boolean \| undefined` | `true` | When `false`, registering a preset key that already exists throws `Error('Builder "<key>" is already registered')`. |

### `FluentBuilder<T>` Methods

| Method | Parameters | Defaults | Return Type | Behavior & Error Conditions |
| :--- | :--- | :--- | :--- | :--- |
| `with(key, value)` | `key: K` (`K extends keyof T`), `value: T[K]` | *(required)* | `FluentBuilder<T>` | Returns a **new** builder with `{ ...state, [key]: value }`. Original builder remains unchanged. |
| `merge(patch)` | `patch: Partial<T>` | *(required)* | `FluentBuilder<T>` | Returns a **new** builder with `{ ...state, ...patch }`. Original builder remains unchanged. |
| `when(condition, apply)` | `condition: boolean`, `apply: (builder: FluentBuilder<T>) => FluentBuilder<T>` | *(required)* | `FluentBuilder<T>` | When `condition` is `true`, invokes `apply` with an immutable builder holding the current state and returns the result; when `false`, returns an immutable builder with unchanged state. |
| `build()` | *(none)* | — | `Readonly<T>` | Shallow-copies current state, runs `validate?.(result)` (propagating any thrown validation error), and returns `Object.freeze(result)`. |

### `BuilderRegistry<TBuilders>` Methods

| Method | Parameters | Defaults | Return Type | Behavior & Error Conditions |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, factory)` | `key: K`, `factory: () => FluentBuilder<TBuilders[K]>` | *(required)* | `BuilderRegistry<TBuilders>` | Registers a preset factory under `key`. Throws `Error('Builder "<key>" is already registered')` when `allowOverwrite` is `false` and `key` already exists. Returns `this` for chaining. |
| `unregister(key)` | `key: K` | *(required)* | `boolean` | Removes the preset registered for `key`. Returns `true` if removed, `false` if absent. |
| `has(key)` | `key: K` | *(required)* | `boolean` | Returns `true` if a builder preset is registered for `key`. |
| `keys()` | *(none)* | — | `readonly (keyof TBuilders & string)[]` | Returns an array of all registered preset keys. |
| `use(key)` | `key: K` | *(required)* | `FluentBuilder<TBuilders[K]>` | Invokes the stored factory and returns a fresh `FluentBuilder<TBuilders[K]>`. Throws `Error('No builder registered for key "<key>"')` if unregistered. |
| `clear()` | *(none)* | — | `void` | Removes all registered builder presets. |

---

## Standalone Usage Example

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
            throw new Error(`maxRows out of range: ${value.maxRows}`);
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

## Multi-File Registration & Access Example

Define a shared `BuilderRegistry` in `registry.ts` (or store it inside a `PatternRegistry`), register domain presets with default values and validation rules in `feature-a.ts`, and consume customized immutable configurations in `feature-b.ts`.

### `registry.ts` (Shared Builder Registry & Types)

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

### `feature-a.ts` (Registering Named Builder Presets)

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
                        throw new Error("timeoutMs must be at least 100 ms");
                    }
                    if (!cfg.baseUrl.startsWith("https://")) {
                        throw new Error("Internal HTTP calls require HTTPS");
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
                        throw new Error("Audit query limit must be between 1 and 500");
                    }
                },
            ),
        );
}
```

### `feature-b.ts` (Consuming Presets Across Files)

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

## Variant & Advanced Usage

### Immutable Branching, Custom Validation Errors, `allowOverwrite: false`, and `unregister`

Because every builder method returns a new immutable instance, you can safely derive multiple specialized variants from a single intermediate builder without cross-contamination.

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
        throw new Error("Job queue name cannot be empty");
    }
    if (spec.maxAttempts < 1) {
        throw new Error("maxAttempts must be >= 1");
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

// Attempting to overwrite "jobs.email" throws:
// Error: Builder "jobs.email" is already registered

// Immutable branching: baseBuilder is never mutated by either derived branch
const baseBuilder = jobBuilders.use("jobs.email").with("maxAttempts", 5);

const newsletterJob = baseBuilder.with("priority", "low").build();
const passwordResetJob = baseBuilder.with("priority", "high").build();

// newsletterJob.priority === "low", newsletterJob.maxAttempts === 5
// passwordResetJob.priority === "high", passwordResetJob.maxAttempts === 5

// Validation executes cleanly on .build()
try {
    baseBuilder.with("maxAttempts", 0).build();
} catch (error) {
    console.error("Rejected invalid job spec:", error);
}

// Temporary preset registration + removal via unregister()
jobBuilders.register("jobs.temp", () => baseBuilder);
jobBuilders.has("jobs.temp"); // true
jobBuilders.unregister("jobs.temp"); // true
jobBuilders.keys(); // ["jobs.email"]

// Clear all presets on teardown
jobBuilders.clear();
```
