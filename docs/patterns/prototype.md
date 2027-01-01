# Prototype (`prototype.ts`)

> **Language:** **English** | [Español](./prototype.es.md) · [All Patterns](../../src/patterns/README.md)

A strongly-typed Prototype registry (`createPrototypeRegistry`) that stores reusable template instances by key and produces **isolated deep clones** with optional partial overrides, customizable cloning logic, read-only peeking, and overwrite protection.

```ts
import {
    createPrototypeRegistry,
    type PrototypeCloner,
    type CreatePrototypeRegistryOptions,
    type PrototypeRegistry,
} from "@co-company/utils/patterns";
```

---

## Purpose & When to Use It

When creating deeply nested configurations, document templates, workflow blueprints, or simulation entities that share expensive or verbose baseline structures, repeatedly rebuilding them from scratch duplicates logic — while copying shallow references introduces subtle shared-mutation bugs.

Use `prototype.ts` when you need:

- **Mutation-safe template cloning** — both `register(key, prototype)` and `clone(key, overrides?)` run through the configured cloner (`structuredClone` by default), so mutating the original source object or any returned clone can never corrupt the stored prototype or sibling clones.
- **Per-clone customization** — `clone(key, overrides)` merges top-level `Partial<T>` overrides onto the freshly cloned instance via `Object.assign(copy, overrides)`.
- **Custom cloners for non-plain objects** — pass `options.clone` (`PrototypeCloner<T>`) when prototypes contain TC39 `Temporal` instances (e.g. `Temporal.Instant`, `Temporal.PlainDate`), class instances with methods, or callbacks that `structuredClone` cannot clone or would strip prototypes from.

> **Prototype vs Builder vs Factory:**
> - Use `prototype.ts` when you want to **clone pre-assembled object graphs** and apply light overrides.
> - Use [`builder.ts`](./builder.md) when you need **step-by-step fluent construction with validation** and frozen output.
> - Use [`factory.ts`](./factory.md) when instantiation requires **executing arbitrary constructor logic** from parameters.

---

## Complete API Reference

### Exported Function

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createPrototypeRegistry<TKey, T>(initial?, options?)` | `initial?: Partial<Record<TKey, T>>`<br>`options?: CreatePrototypeRegistryOptions<T>`<br>*(with `TKey extends string`, `T extends object`)* | `initial = {}`<br>`options = {}` (`clone: structuredClone`, `allowOverwrite: true`) | `PrototypeRegistry<TKey, T>` | Creates a typed prototype registry. Every defined entry in `initial` is immediately cloned via the configured cloner before storage so external mutations cannot affect stored templates. |

### Exported Types & Interfaces

| Symbol | Definition / Properties | Defaults | Description |
| :--- | :--- | :--- | :--- |
| `PrototypeCloner<T>` | `(prototype: Readonly<T>) => T` | `structuredClone` | Custom cloning function invoked both when storing prototypes (`initial` / `register`) and when producing clones (`clone`). |
| `CreatePrototypeRegistryOptions<T>` | `readonly clone?: PrototypeCloner<T> \| undefined`<br>`readonly allowOverwrite?: boolean \| undefined` | `clone: structuredClone`<br>`allowOverwrite: true` | Configures cloning strategy and overwrite protection. When `allowOverwrite` is `false`, registering an existing key throws `Error('Prototype "<key>" is already registered')`. |

### `PrototypeRegistry<TKey, T>` Methods

| Method | Parameters | Defaults | Return Type | Behavior & Error Conditions |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, prototype)` | `key: TKey`, `prototype: T` | *(required)* | `PrototypeRegistry<TKey, T>` | Clones `prototype` using the configured cloner and stores the isolated copy under `key`. Throws `Error('Prototype "<key>" is already registered')` when `allowOverwrite` is `false` and `key` already exists. Returns `this` for chaining. |
| `unregister(key)` | `key: TKey` | *(required)* | `boolean` | Removes the stored prototype for `key`. Returns `true` if removed, `false` if absent. |
| `has(key)` | `key: string` | *(required)* | `key is TKey` | Type guard checking whether a prototype is registered for `key`, narrowing `string` to `TKey`. |
| `keys()` | *(none)* | — | `readonly TKey[]` | Returns an array of all currently registered prototype keys. |
| `peek(key)` | `key: TKey` | *(required)* | `Readonly<T> \| undefined` | Returns a read-only reference to the stored prototype **without cloning**, or `undefined` if unregistered. Treat the returned object as strictly read-only. |
| `clone(key, overrides?)` | `key: TKey`, `overrides?: Partial<T>` | `overrides = undefined` | `T` | Produces an isolated deep clone via the configured cloner and, when `overrides` is provided, applies `Object.assign(copy, overrides)`. Throws `Error('No prototype registered for key "<key>"')` if unregistered. |
| `clear()` | *(none)* | — | `void` | Removes all stored prototypes from the registry. |

---

## Standalone Usage Example

```ts
import { createPrototypeRegistry } from "@co-company/utils/patterns";

type DocumentTemplateKey = "invoice" | "quote";

interface DocumentBlueprint {
    title: string;
    currency: "USD" | "EUR";
    sections: string[];
    metadata: {
        readonly department: string;
        tags: string[];
    };
    createdAtIso: string;
}

const sourceInvoice: DocumentBlueprint = {
    title: "Standard Invoice",
    currency: "USD",
    sections: ["header", "line-items", "tax-summary"],
    metadata: { department: "billing", tags: ["finance"] },
    createdAtIso: Temporal.Now.instant().toString(),
};

const templates = createPrototypeRegistry<DocumentTemplateKey, DocumentBlueprint>({
    invoice: sourceInvoice,
});

// Mutating the original source object does NOT affect the stored prototype
sourceInvoice.sections.push("mutated-outside");
console.log(templates.peek("invoice")?.sections); // ["header", "line-items", "tax-summary"]

// Clone with partial overrides and safely mutate nested arrays
const euInvoice = templates.clone("invoice", {
    title: "EU VAT Invoice",
    currency: "EUR",
    createdAtIso: Temporal.Now.instant().toString(),
});
euInvoice.metadata.tags.push("eu-vat");

// Stored prototype remains completely isolated
console.log(templates.peek("invoice")?.metadata.tags); // ["finance"]
console.log(euInvoice.metadata.tags); // ["finance", "eu-vat"]
```

---

## Multi-File Registration & Access Example

Expose a shared `PrototypeRegistry` via `registry.ts`, register baseline templates from `feature-a.ts`, and clone customized instances from `feature-b.ts` across module boundaries.

### `registry.ts` (Shared Prototype Registry & Token)

```ts
import {
    createPrototypeRegistry,
    createRegistry,
    createToken,
    type PrototypeRegistry,
} from "@co-company/utils/patterns";

export type WorkflowBlueprintKey = "onboarding" | "offboarding";

export interface WorkflowBlueprint {
    id: string;
    name: string;
    steps: Array<{ readonly code: string; required: boolean }>;
    notifyChannels: string[];
    updatedAtIso: string;
}

export type WorkflowPrototypeRegistry = PrototypeRegistry<WorkflowBlueprintKey, WorkflowBlueprint>;

export const WorkflowPrototypesToken = createToken<WorkflowPrototypeRegistry>(
    "workflows.prototypeRegistry",
);

export const appRegistry = createRegistry({ allowOverwrite: false });
appRegistry.register(
    WorkflowPrototypesToken,
    createPrototypeRegistry<WorkflowBlueprintKey, WorkflowBlueprint>({}, { allowOverwrite: false }),
);
```

### `feature-a.ts` (Registering Prototypes)

```ts
import { appRegistry, WorkflowPrototypesToken } from "./registry.js";

export function registerWorkflowBlueprints(): void {
    const prototypes = appRegistry.resolve(WorkflowPrototypesToken);
    const nowIso = Temporal.Now.instant().toString();

    prototypes
        .register("onboarding", {
            id: "tpl-onboarding",
            name: "Employee Onboarding",
            steps: [
                { code: "provision-sso", required: true },
                { code: "assign-hardware", required: true },
            ],
            notifyChannels: ["#people-ops"],
            updatedAtIso: nowIso,
        })
        .register("offboarding", {
            id: "tpl-offboarding",
            name: "Employee Offboarding",
            steps: [
                { code: "revoke-tokens", required: true },
                { code: "archive-mailbox", required: false },
            ],
            notifyChannels: ["#security-ops"],
            updatedAtIso: nowIso,
        });
}
```

### `feature-b.ts` (Cloning Prototypes Across Files)

```ts
import { appRegistry, WorkflowPrototypesToken, type WorkflowBlueprint } from "./registry.js";

export function instantiateWorkflow(
    templateKey: string,
    instanceId: string,
    extraChannel?: string,
): WorkflowBlueprint {
    const prototypes = appRegistry.resolve(WorkflowPrototypesToken);

    // Narrow runtime string safely using `has`
    if (!prototypes.has(templateKey)) {
        throw new Error(
            `Unknown workflow blueprint "${templateKey}". Available: ${prototypes.keys().join(", ")}`,
        );
    }

    const instance = prototypes.clone(templateKey, {
        id: instanceId,
        updatedAtIso: Temporal.Now.instant().toString(),
    });

    if (extraChannel) {
        instance.notifyChannels.push(extraChannel);
    }

    return instance;
}
```

---

## Variant & Advanced Usage

### Custom Cloner (`PrototypeCloner<T>`) for `Temporal` Objects & Functions, `allowOverwrite: false`, `peek`, and `unregister`

Because `structuredClone` cannot clone functions and may not preserve specialized class prototypes or `Temporal` objects directly, supplying a custom `clone` function gives full control over deep copying.

```ts
import {
    createPrototypeRegistry,
    type PrototypeCloner,
} from "@co-company/utils/patterns";

type PolicyKey = "standard" | "enterprise" | "trial";

interface RetentionPolicy {
    readonly tier: PolicyKey;
    effectiveFrom: Temporal.PlainDate;
    createdAt: Temporal.Instant;
    allowedRegions: string[];
    describe: () => string;
}

// Custom cloner preserves Temporal value objects, clones mutable arrays, and keeps functions
const clonePolicy: PrototypeCloner<RetentionPolicy> = (proto) => ({
    tier: proto.tier,
    effectiveFrom: Temporal.PlainDate.from(proto.effectiveFrom),
    createdAt: Temporal.Instant.fromEpochNanoseconds(proto.createdAt.epochNanoseconds),
    allowedRegions: [...proto.allowedRegions],
    describe: proto.describe,
});

const policies = createPrototypeRegistry<PolicyKey, RetentionPolicy>(
    {
        standard: {
            tier: "standard",
            effectiveFrom: Temporal.PlainDate.from("2026-01-01"),
            createdAt: Temporal.Now.instant(),
            allowedRegions: ["us-east-1"],
            describe: () => "30-day retention",
        },
    },
    {
        clone: clonePolicy,
        allowOverwrite: false,
    },
);

// Attempting to overwrite "standard" throws:
// Error: Prototype "standard" is already registered

policies.register("trial", {
    tier: "trial",
    effectiveFrom: Temporal.Now.plainDateISO(),
    createdAt: Temporal.Now.instant(),
    allowedRegions: ["us-east-1"],
    describe: () => "7-day trial retention",
});

// Inspect without allocating a clone
const inspected = policies.peek("standard");
console.log(inspected?.effectiveFrom.toString()); // "2026-01-01"

// Clone and extend regions without mutating the stored template
const tenantPolicy = policies.clone("standard", {
    createdAt: Temporal.Now.instant(),
});
tenantPolicy.allowedRegions.push("eu-central-1");
console.log(tenantPolicy.describe()); // "30-day retention"
console.log(policies.peek("standard")?.allowedRegions); // ["us-east-1"]

// Remove deprecated prototype and reset
policies.unregister("trial"); // true
policies.has("trial"); // false
policies.clear();
```
