> **Language:** **English** | [Español](./template-method.es.md) · [All Patterns](../../src/patterns/README.md)

# Template Method (`@co-company/utils/patterns`)

Functional Template Method pattern with an invariant lifecycle skeleton (`prepare -> validate -> execute -> format`, wrapped by `onError` recovery and `after` cleanup) that supports specialization via `.extend()` without class inheritance, plus a typed cross-file `TemplateRegistry`.

```ts
import {
    createTemplateMethod,
    createTemplateRegistry,
    type TemplateMethodHooks,
    type RunnableTemplate,
    type TemplateMethod,
    type CreateTemplateRegistryOptions,
    type TemplateRegistry,
} from "@co-company/utils/patterns";
```

---

## 1. Purpose & When to Use It

The **Template Method** pattern locks down the invariant ordering of a multi-step algorithm while letting callers customize individual steps. Unlike traditional OOP implementations that rely on abstract base classes and `protected` overrides, `@co-company/utils/patterns` provides a composable, immutable functional API (`createTemplateMethod`) paired with a cross-file lookup table (`createTemplateRegistry`).

### Lifecycle Execution Order

Every call to `template.run(input)` executes strictly in this order:

1. **`prepare(input)`** *(optional)* — normalizes or enriches `TInput` into `TPrepared`. When omitted, `input` passes through as `TPrepared`.
2. **`validate(prepared)`** *(optional)* — validates preconditions; throwing (or rejecting) aborts execution before `execute` runs.
3. **`execute(prepared)`** *(required)* — performs the core customizable algorithm and produces `TRaw`.
4. **`format(raw, prepared)`** *(optional)* — maps `(raw, prepared)` into `TOutput`. When omitted, `raw` passes through as `TOutput`.
5. **`onError(error, input)`** *(optional)* — catches any error thrown in steps 1–4; can return a fallback `TOutput` or rethrow. When omitted, the error propagates.
6. **`after(input)`** *(optional)* — runs inside `finally` regardless of success, recovery, or failure (ideal for releasing locks, closing handles, or recording `Temporal` telemetry).

### When to Use It

- **Enforcing invariants across variants:** Report generators, document exporters, webhook processors, or ETL jobs that always follow `normalize -> validate -> run -> format -> cleanup`.
- **Safe specialization without deep inheritance trees:** Derive specialized variants from a shared base workflow via `.extend(overrides)` without mutating the original template.
- **Cross-module workflow dispatch:** Share a `TemplateRegistry` across feature modules so each feature registers its own workflow under a typed key while consumers execute workflows uniformly.

### When Not to Use It

- If each step transforms data through arbitrary dynamic stages without a fixed skeleton, prefer [`Pipeline`](./pipeline.md) or [`ResultPipeline`](./pipeline.md).
- If you only need a single interchangeable function with no lifecycle hooks, prefer `createStrategyRegistry`.

---

## 2. Complete API Reference

### Interfaces & Types

#### `TemplateMethodHooks<TInput, TPrepared, TRaw, TOutput>`

Configuration object passed to `createTemplateMethod` (and partially to `.extend()`).

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `prepare` | `((input: TInput) => Promise<TPrepared> \| TPrepared) \| undefined` | `undefined` | Optional pre-processing or normalization step transforming `TInput` into `TPrepared`. When omitted, `input` is passed through unchanged as `TPrepared`. |
| `validate` | `((prepared: TPrepared) => Promise<void> \| void) \| undefined` | `undefined` | Optional validation guard executed after `prepare` and before `execute`. Throw or reject to abort execution. |
| `execute` | `(prepared: TPrepared) => Promise<TRaw> \| TRaw` | *(required)* | Core customizable algorithm step receiving `prepared` and returning `TRaw` (sync or async). |
| `format` | `((raw: TRaw, prepared: TPrepared) => Promise<TOutput> \| TOutput) \| undefined` | `undefined` | Optional post-processing step transforming `(raw, prepared)` into `TOutput`. When omitted, `raw` is returned unchanged as `TOutput`. |
| `onError` | `((error: unknown, input: TInput) => Promise<TOutput> \| TOutput) \| undefined` | `undefined` | Optional error recovery hook invoked if `prepare`, `validate`, `execute`, or `format` throws/rejects. Return a fallback `TOutput` to recover, or rethrow. |
| `after` | `((input: TInput) => Promise<void> \| void) \| undefined` | `undefined` | Optional cleanup hook always executed in `finally`, whether the run succeeded, recovered via `onError`, or threw. |

#### `RunnableTemplate<TInput, TOutput>`

Minimal runtime contract accepted by `TemplateRegistry` (satisfied by every `TemplateMethod` and by custom adapters).

| Member | Signature | Description |
| :--- | :--- | :--- |
| `run` | `(input: TInput) => Promise<TOutput>` | Executes the template workflow asynchronously and returns `Promise<TOutput>`. |

#### `TemplateMethod<TInput, TPrepared, TRaw, TOutput>`

Extends `RunnableTemplate<TInput, TOutput>` with immutable specialization.

| Member | Signature | Description |
| :--- | :--- | :--- |
| `run` | `(input: TInput) => Promise<TOutput>` | Runs the full lifecycle (`prepare -> validate -> execute -> format`, with `onError` and `after`). |
| `extend` | `(overrides: Partial<TemplateMethodHooks<TInput, TPrepared, TRaw, TOutput>>) => TemplateMethod<TInput, TPrepared, TRaw, TOutput>` | Returns a **new** `TemplateMethod` merging existing hooks with `overrides` (`{ ...hooks, ...overrides }`). Does not mutate the parent template. Passing `{ validate: undefined }` explicitly removes an inherited optional hook. |

#### `CreateTemplateRegistryOptions`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `allowOverwrite` | `boolean \| undefined` | `true` | When `false`, registering a key that already exists throws `Error('Template method "<key>" is already registered')`. |

#### `TemplateRegistry<TKey extends string, TInput, TOutput>`

Cross-file registry mapping typed keys `TKey` to `RunnableTemplate<TInput, TOutput>` instances.

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `register` | `key: TKey`, `template: RunnableTemplate<TInput, TOutput>` | `TemplateRegistry<TKey, TInput, TOutput>` | Registers (or overwrites, if `allowOverwrite !== false`) a template under `key`. Returns the registry for chaining. Throws if `allowOverwrite === false` and `key` is already registered. |
| `unregister` | `key: TKey` | `boolean` | Removes `key` from the registry. Returns `true` if the entry existed, `false` otherwise. |
| `has` | `key: string` | `key is TKey` | Type guard returning `true` when `key` is registered. |
| `keys` | *(none)* | `readonly TKey[]` | Returns a snapshot array of all currently registered keys in insertion order. |
| `resolve` | `key: TKey` | `RunnableTemplate<TInput, TOutput>` | Returns the template registered for `key`. Throws `Error('No template method registered for key "<key>"')` if missing. |
| `run` | `key: TKey`, `input: TInput` | `Promise<TOutput>` | Resolves `key` and immediately invokes `.run(input)`. Throws if `key` is not registered. |
| `clear` | *(none)* | `void` | Removes all registered templates from the registry. |

---

### Functions

| Function | Signature | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createTemplateMethod` | `createTemplateMethod<TInput, TOutput = TInput, TPrepared = TInput, TRaw = TOutput>(hooks: TemplateMethodHooks<TInput, TPrepared, TRaw, TOutput>)` | `TOutput = TInput`, `TPrepared = TInput`, `TRaw = TOutput` | `TemplateMethod<TInput, TPrepared, TRaw, TOutput>` | Creates an immutable functional Template Method enforcing `prepare -> validate -> execute -> format`, error recovery via `onError`, and guaranteed cleanup via `after`. |
| `createTemplateRegistry` | `createTemplateRegistry<TKey extends string, TInput, TOutput>(initial?: Partial<Record<TKey, RunnableTemplate<TInput, TOutput>>>, options?: CreateTemplateRegistryOptions)` | `initial = {}`, `options = {}` (`allowOverwrite = true`) | `TemplateRegistry<TKey, TInput, TOutput>` | Creates a named registry of `RunnableTemplate` workflows sharing `(TInput) => Promise<TOutput>`. Any `undefined` entries in `initial` are ignored. |

> **Note on generic parameter order:** `createTemplateMethod` orders its type parameters as `<TInput, TOutput, TPrepared, TRaw>` (most commonly overridden first), whereas `TemplateMethodHooks` and `TemplateMethod` order them in pipeline flow order `<TInput, TPrepared, TRaw, TOutput>`.

---

## 3. Standalone Usage Example

An invoice export workflow that normalizes input, validates business rules, computes line totals, formats the final payload with a `Temporal.Instant` timestamp, recovers gracefully on error, and always releases an active job lock.

```ts
import { createTemplateMethod } from "@co-company/utils/patterns";

interface RawInvoiceInput {
    readonly invoiceId: string;
    readonly customerEmail: string;
    readonly amountsCents: readonly number[];
}

interface PreparedInvoice {
    readonly invoiceId: string;
    readonly customerEmail: string;
    readonly amountsCents: readonly number[];
    readonly requestedAt: Temporal.Instant;
}

interface InvoiceCalculation {
    readonly subtotalCents: number;
    readonly taxCents: number;
    readonly totalCents: number;
}

interface InvoiceSummary {
    readonly invoiceId: string;
    readonly status: "issued" | "failed";
    readonly totalFormatted: string;
    readonly issuedAt: string;
}

const activeLocks = new Set<string>();

const issueInvoiceTemplate = createTemplateMethod<
    RawInvoiceInput,
    InvoiceSummary,
    PreparedInvoice,
    InvoiceCalculation
>({
    prepare(input) {
        activeLocks.add(input.invoiceId);
        return {
            invoiceId: input.invoiceId.trim().toUpperCase(),
            customerEmail: input.customerEmail.trim().toLowerCase(),
            amountsCents: input.amountsCents,
            requestedAt: Temporal.Now.instant(),
        };
    },
    validate(prepared) {
        if (!prepared.customerEmail.includes("@")) {
            throw new Error(`Invalid customer email for ${prepared.invoiceId}`);
        }
        if (prepared.amountsCents.length === 0 || prepared.amountsCents.some((v) => v <= 0)) {
            throw new Error(`Invoice ${prepared.invoiceId} must contain positive line amounts`);
        }
    },
    async execute(prepared) {
        const subtotalCents = prepared.amountsCents.reduce((sum, cents) => sum + cents, 0);
        const taxCents = Math.round(subtotalCents * 0.19);
        return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
    },
    format(raw, prepared) {
        return {
            invoiceId: prepared.invoiceId,
            status: "issued",
            totalFormatted: `$${(raw.totalCents / 100).toFixed(2)}`,
            issuedAt: prepared.requestedAt.toString(),
        };
    },
    onError(_error, input) {
        return {
            invoiceId: input.invoiceId.trim().toUpperCase(),
            status: "failed",
            totalFormatted: "$0.00",
            issuedAt: Temporal.Now.instant().toString(),
        };
    },
    after(input) {
        // Always runs whether execute succeeded or onError handled a failure
        activeLocks.delete(input.invoiceId);
    },
});

const summary = await issueInvoiceTemplate.run({
    invoiceId: " inv-2026-0042 ",
    customerEmail: "Billing@Co-Company.com ",
    amountsCents: [15_000, 4_500],
});
// summary => { invoiceId: "INV-2026-0042", status: "issued", totalFormatted: "$232.05", issuedAt: "..." }
```

---

## 4. Multi-File Registration & Access Example

Share a typed `TemplateRegistry` (and optional `PatternToken`) from a central module so independent features can register specialized workflows and consumers can run them by key without importing feature internals.

### `registry.ts`

```ts
import {
    createRegistry,
    createTemplateRegistry,
    createToken,
    type TemplateRegistry,
} from "@co-company/utils/patterns";

export type ReportFormatKey = "csv-sales" | "json-audit";

export interface ReportRequest {
    readonly tenantId: string;
    readonly fromDate: string; // ISO PlainDate, e.g. "2026-01-01"
}

export interface RenderedReport {
    readonly contentType: string;
    readonly body: string;
    readonly generatedAt: string;
}

// Shared dedicated template registry with overwrite protection enabled
export const reportTemplates = createTemplateRegistry<
    ReportFormatKey,
    ReportRequest,
    RenderedReport
>({}, { allowOverwrite: false });

// Optional: expose the same registry via a PatternToken if your app uses a central PatternRegistry
export const REPORT_TEMPLATES_TOKEN = createToken<
    TemplateRegistry<ReportFormatKey, ReportRequest, RenderedReport>
>("reports.templates");

export const appPatternRegistry = createRegistry().register(
    REPORT_TEMPLATES_TOKEN,
    reportTemplates,
);
```

### `feature-a.ts` (Registering)

```ts
import { createTemplateMethod } from "@co-company/utils/patterns";
import { reportTemplates, type RenderedReport, type ReportRequest } from "./registry.js";

const csvSalesTemplate = createTemplateMethod<
    ReportRequest,
    RenderedReport,
    { readonly tenantId: string; readonly fromDate: Temporal.PlainDate },
    readonly string[]
>({
    prepare(req) {
        return {
            tenantId: req.tenantId.trim(),
            fromDate: Temporal.PlainDate.from(req.fromDate),
        };
    },
    validate(prepared) {
        if (prepared.tenantId.length === 0) {
            throw new Error("tenantId is required");
        }
    },
    async execute(prepared) {
        return [
            "date,tenant,revenue_usd",
            `${prepared.fromDate.toString()},${prepared.tenantId},48250.00`,
        ];
    },
    format(rows) {
        return {
            contentType: "text/csv; charset=utf-8",
            body: rows.join("\n"),
            generatedAt: Temporal.Now.instant().toString(),
        };
    },
});

reportTemplates.register("csv-sales", csvSalesTemplate);
```

### `feature-b.ts` (Consuming)

```ts
import { appPatternRegistry, REPORT_TEMPLATES_TOKEN, type ReportFormatKey } from "./registry.js";

export async function exportReport(format: string, tenantId: string, fromDate: string) {
    const registry = appPatternRegistry.resolve(REPORT_TEMPLATES_TOKEN);

    if (!registry.has(format)) {
        const available = registry.keys().join(", ");
        throw new Error(`Unsupported report format "${format}". Registered: ${available}`);
    }

    // `format` is narrowed to `ReportFormatKey` by `registry.has(format)`
    const reportKey: ReportFormatKey = format;
    return registry.run(reportKey, { tenantId, fromDate });
}
```

---

## 5. Advanced Usage: Immutable Specialization with `.extend()`

Use `.extend(overrides)` to derive multiple concrete variants from a single base template without class hierarchies or mutating the parent workflow. Passing `undefined` for an optional hook removes that hook in the derived variant.

```ts
import { createTemplateMethod } from "@co-company/utils/patterns";

interface DocumentJob {
    readonly documentId: string;
    readonly markdown: string;
}

interface PreparedJob {
    readonly documentId: string;
    readonly markdown: string;
    readonly startedAt: Temporal.Instant;
}

interface ExportOutput {
    readonly documentId: string;
    readonly payload: string;
    readonly elapsedMs: number;
}

const auditTrail: string[] = [];

// Base template defines shared preparation, validation, formatting, and telemetry cleanup
const baseDocumentExporter = createTemplateMethod<
    DocumentJob,
    ExportOutput,
    PreparedJob,
    string
>({
    prepare: (job) => ({
        documentId: job.documentId.trim(),
        markdown: job.markdown.trim(),
        startedAt: Temporal.Now.instant(),
    }),
    validate(prepared) {
        if (prepared.markdown.length === 0) {
            throw new Error(`Document ${prepared.documentId} cannot be empty`);
        }
    },
    execute: (prepared) => prepared.markdown,
    format(raw, prepared) {
        const elapsedMs = Number(
            (Temporal.Now.instant().epochNanoseconds - prepared.startedAt.epochNanoseconds) /
                1_000_000n,
        );
        return { documentId: prepared.documentId, payload: raw, elapsedMs };
    },
    after(job) {
        auditTrail.push(`finished:${job.documentId}`);
    },
});

// Variant 1: HTML exporter overrides only `execute`
const htmlExporter = baseDocumentExporter.extend({
    execute: (prepared) => `<article>${prepared.markdown}</article>`,
});

// Variant 2: Draft preview exporter relaxes validation by explicitly setting `validate: undefined`
// and supplies a custom `onError` recovery hook
const draftPreviewExporter = htmlExporter.extend({
    validate: undefined,
    onError: (error, job) => ({
        documentId: job.documentId,
        payload: `<p class="error">${error instanceof Error ? error.message : String(error)}</p>`,
        elapsedMs: 0,
    }),
});

const renderedHtml = await htmlExporter.run({
    documentId: "doc-101",
    markdown: "# Release Notes",
});

// Base template remains completely untouched and still enforces `validate`
const emptyDraft = await draftPreviewExporter.run({
    documentId: "doc-draft",
    markdown: "",
});
```
