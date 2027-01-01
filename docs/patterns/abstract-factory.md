# Abstract Factory (`abstract-factory.ts`)

> **Language:** **English** | [Español](./abstract-factory.es.md) · [All Patterns](../../src/patterns/README.md)

A strongly-typed Abstract Factory registry for grouping coherent **families** of related product creators (for example `"aws"` vs `"local"` providing `{ storage, queue, mailer }`) where every product keeps its own exact parameter tuple and return type.

```ts
import {
    createAbstractFactory,
    type ProductCreator,
    type ProductFactoryMap,
    type ProductArgs,
    type ProductReturn,
    type CreateAbstractFactoryOptions,
    type AbstractFactoryRegistry,
} from "@co-company/utils/patterns";
```

---

## Purpose & When to Use It

While a regular Factory creates a single product type under one shared signature, real applications frequently depend on **suites of collaborating objects** that must match one another — such as cloud infrastructure adapters (`storage` + `queue` + `mailer` for `"aws"`, `"gcp"`, or `"local"`), UI theme component kits, or multi-database driver suites.

Use `abstract-factory.ts` when you need:

- **Coherent product families** — switching a single `family` key switches every related product creator together, eliminating accidental mismatches (e.g. mixing an AWS queue with a local storage adapter).
- **Per-product strict typing** — unlike `createFactory`, each product key in `TProducts` can accept completely different arguments and return a completely different type, inferred automatically via `ProductArgs<TProducts[K]>` and `ProductReturn<TProducts[K]>`.
- **Immutable family kits** — every registered family object is shallowly frozen (`Object.freeze({ ...creators })`) so callers inspecting `getFamily(family)` cannot accidentally mutate registered creators.

> **Abstract Factory vs Factory:** Use [`factory.ts`](./factory.md) when instantiating one kind of product with a single signature. Use `abstract-factory.ts` when instantiating **multiple distinct, related products grouped by environment, provider, or theme family**.

---

## Complete API Reference

### Exported Function

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createAbstractFactory<TFamily, TProducts>(initial?, options?)` | `initial?: Partial<Record<TFamily, TProducts>>`<br>`options?: CreateAbstractFactoryOptions` | `initial = {}`<br>`options = {}` (`allowOverwrite: true`) | `AbstractFactoryRegistry<TFamily, TProducts>` | Creates an abstract factory registry pre-populated with any defined families in `initial`. Each family kit is stored as a frozen shallow clone (`Object.freeze({ ...creators })`). |

### Exported Types & Interfaces

| Symbol | Definition / Properties | Defaults | Description |
| :--- | :--- | :--- | :--- |
| `ProductCreator<TArgs, TProduct>` | `(...args: TArgs) => TProduct`<br>*(with `TArgs extends readonly unknown[]`)* | `TArgs = readonly unknown[]`<br>`TProduct = unknown` | Generic creator function type for a single product inside a family. |
| `ProductFactoryMap<TProducts>` | `{ readonly [K in keyof TProducts]: ProductCreator<never, unknown> }` | — | Structural map constraint describing a record of product creator functions. |
| `ProductArgs<TCreator>` | `TCreator extends (...args: infer TArgs) => unknown ? TArgs : never` | — | Utility conditional type extracting the exact parameter tuple of a product creator. |
| `ProductReturn<TCreator>` | `TCreator extends (...args: never[]) => infer TResult ? TResult : never` | — | Utility conditional type extracting the exact return type of a product creator. |
| `CreateAbstractFactoryOptions` | `readonly allowOverwrite?: boolean \| undefined` | `true` | When `false`, registering a family key that already exists throws `Error('Abstract factory family "<family>" is already registered')`. |

### `AbstractFactoryRegistry<TFamily, TProducts>` Methods

| Method | Parameters | Defaults | Return Type | Behavior & Error Conditions |
| :--- | :--- | :--- | :--- | :--- |
| `registerFamily(family, creators)` | `family: TFamily`, `creators: TProducts` | *(required)* | `AbstractFactoryRegistry<TFamily, TProducts>` | Stores `Object.freeze({ ...creators })` under `family`. Throws `Error('Abstract factory family "<family>" is already registered')` when `allowOverwrite` is `false` and `family` already exists. Returns `this` for chaining. |
| `unregisterFamily(family)` | `family: TFamily` | *(required)* | `boolean` | Removes `family` from the registry. Returns `true` if removed, `false` if not registered. |
| `hasFamily(family)` | `family: string` | *(required)* | `family is TFamily` | Type guard checking whether `family` is registered, narrowing `string` to `TFamily`. |
| `families()` | *(none)* | — | `readonly TFamily[]` | Returns an array of all currently registered family keys. |
| `getFamily(family)` | `family: TFamily` | *(required)* | `Readonly<TProducts>` | Returns the frozen creator kit for `family`. Throws `Error('No abstract factory family registered for "<family>"')` if unregistered. |
| `create(family, product, ...args)` | `family: TFamily`, `product: K`, `...args: ProductArgs<TProducts[K]>` | *(required)* | `ProductReturn<TProducts[K]>` | Resolves `family` via `getFamily(family)` and calls `creators[product](...args)`. Throws `Error('No abstract factory family registered for "<family>"')` if family is missing, or `Error('No product creator "<product>" found in abstract factory family "<family>"')` if `creators[product]` is not a function. |
| `clear()` | *(none)* | — | `void` | Removes all registered families from the registry. |

---

## Standalone Usage Example

```ts
import { createAbstractFactory } from "@co-company/utils/patterns";

type InfraFamily = "aws" | "local";

interface StorageAdapter {
    readonly bucket: string;
    put(key: string, payload: string): string;
}

interface QueueAdapter {
    readonly queueName: string;
    enqueue(message: string): { readonly queuedAt: Temporal.Instant; readonly id: string };
}

interface InfraProducts {
    readonly storage: (bucket: string) => StorageAdapter;
    readonly queue: (queueName: string, fifo: boolean) => QueueAdapter;
}

// Each product ("storage" vs "queue") has its own distinct parameters and return type
const infraFactory = createAbstractFactory<InfraFamily, InfraProducts>({
    local: {
        storage: (bucket) => ({
            bucket,
            put: (key, payload) => `file://./.data/${bucket}/${key} (${payload.length} chars)`,
        }),
        queue: (queueName, fifo) => ({
            queueName,
            enqueue: (message) => ({
                queuedAt: Temporal.Now.instant(),
                id: `local-${fifo ? "fifo" : "std"}-${queueName}-${message.length}`,
            }),
        }),
    },
});

infraFactory.registerFamily("aws", {
    storage: (bucket) => ({
        bucket,
        put: (key, payload) => `s3://${bucket}/${key} (${payload.length} chars)`,
    }),
    queue: (queueName, fifo) => ({
        queueName,
        enqueue: (message) => ({
            queuedAt: Temporal.Now.instant(),
            id: `sqs-${fifo ? "fifo" : "std"}-${queueName}-${message.length}`,
        }),
    }),
});

// Strongly typed per-product arguments and return values:
const s3 = infraFactory.create("aws", "storage", "co-invoices");
const sqs = infraFactory.create("aws", "queue", "billing-jobs", true);

console.log(s3.put("2026/inv-01.json", "{}"));
console.log(sqs.enqueue("render-invoice").queuedAt.toString());
```

---

## Multi-File Registration & Access Example

Define the family contract and shared abstract factory in `registry.ts`, register provider families in `feature-a.ts`, and consume coherent adapters in `feature-b.ts`.

### `registry.ts` (Shared Abstract Factory & Token)

```ts
import {
    createAbstractFactory,
    createRegistry,
    createToken,
    type AbstractFactoryRegistry,
} from "@co-company/utils/patterns";

export type CloudProvider = "aws" | "gcp" | "local";

export interface BlobStore {
    upload(path: string, bytes: Uint8Array): Promise<string>;
}

export interface SecretVault {
    readSecret(secretName: string): Promise<string>;
}

export interface CloudProductKit {
    readonly blobStore: (container: string) => BlobStore;
    readonly secretVault: (namespace: string) => SecretVault;
}

export type CloudAbstractFactory = AbstractFactoryRegistry<CloudProvider, CloudProductKit>;

export const CloudFactoryToken = createToken<CloudAbstractFactory>("infra.cloudAbstractFactory");

export const appRegistry = createRegistry({ allowOverwrite: false });
appRegistry.register(
    CloudFactoryToken,
    createAbstractFactory<CloudProvider, CloudProductKit>({}, { allowOverwrite: false }),
);
```

### `feature-a.ts` (Registering Provider Families)

```ts
import { appRegistry, CloudFactoryToken } from "./registry.js";

export function registerCloudProviders(): void {
    const cloudFactory = appRegistry.resolve(CloudFactoryToken);

    cloudFactory
        .registerFamily("local", {
            blobStore: (container) => ({
                async upload(path, bytes) {
                    return `local://${container}/${path}?size=${bytes.byteLength}`;
                },
            }),
            secretVault: (namespace) => ({
                async readSecret(secretName) {
                    return `dev-secret:${namespace}:${secretName}`;
                },
            }),
        })
        .registerFamily("gcp", {
            blobStore: (container) => ({
                async upload(path, bytes) {
                    return `gs://${container}/${path}?size=${bytes.byteLength}`;
                },
            }),
            secretVault: (namespace) => ({
                async readSecret(secretName) {
                    return `projects/${namespace}/secrets/${secretName}/versions/latest`;
                },
            }),
        });
}
```

### `feature-b.ts` (Consuming a Family Across Files)

```ts
import { appRegistry, CloudFactoryToken } from "./registry.js";

export async function archiveSignedDocument(
    providerEnv: string,
    documentPath: string,
    content: Uint8Array,
): Promise<{ readonly uri: string; readonly keyRef: string; readonly archivedAt: Temporal.Instant }> {
    const cloudFactory = appRegistry.resolve(CloudFactoryToken);

    if (!cloudFactory.hasFamily(providerEnv)) {
        throw new Error(
            `Unknown cloud provider "${providerEnv}". Registered: ${cloudFactory.families().join(", ")}`,
        );
    }

    // Grab the entire frozen family kit so both products belong to the same provider
    const kit = cloudFactory.getFamily(providerEnv);
    const blobs = kit.blobStore("signed-contracts");
    const vault = kit.secretVault("prod-billing");

    const keyRef = await vault.readSecret("doc-signing-key");
    const uri = await blobs.upload(documentPath, content);

    return {
        uri,
        keyRef,
        archivedAt: Temporal.Now.instant(),
    };
}
```

---

## Variant & Advanced Usage

### Strict Overwrite Protection (`allowOverwrite: false`), `unregisterFamily`, and `ProductArgs` / `ProductReturn` Type Utilities

```ts
import {
    createAbstractFactory,
    type ProductArgs,
    type ProductReturn,
} from "@co-company/utils/patterns";

type ThemeFamily = "corporate" | "high-contrast" | "preview";

interface ThemeProducts {
    readonly button: (label: string, primary: boolean) => { readonly html: string };
    readonly badge: (count: number) => { readonly text: string; readonly renderedAt: Temporal.Instant };
}

// Derive exact helper types directly from the product map
type ButtonArgs = ProductArgs<ThemeProducts["button"]>; // [label: string, primary: boolean]
type BadgeOutput = ProductReturn<ThemeProducts["badge"]>; // { readonly text: string; readonly renderedAt: Temporal.Instant }

const uiFactory = createAbstractFactory<ThemeFamily, ThemeProducts>(
    {
        corporate: {
            button: (label, primary) => ({
                html: `<button class="${primary ? "btn-primary" : "btn-ghost"}">${label}</button>`,
            }),
            badge: (count) => ({
                text: `${count} items`,
                renderedAt: Temporal.Now.instant(),
            }),
        },
    },
    { allowOverwrite: false },
);

// Attempting to overwrite "corporate" throws:
// Error: Abstract factory family "corporate" is already registered

// Dynamically register and later tear down a preview theme family
uiFactory.registerFamily("preview", {
    button: (label, primary) => ({
        html: `<button data-preview="true" data-primary="${String(primary)}">${label}</button>`,
    }),
    badge: (count) => ({
        text: `[PREVIEW] ${count}`,
        renderedAt: Temporal.Now.instant(),
    }),
});

const buttonParams: ButtonArgs = ["Confirm", true];
const renderedButton = uiFactory.create("preview", "button", ...buttonParams);
const renderedBadge: BadgeOutput = uiFactory.create("preview", "badge", 4);
console.log(renderedButton.html, renderedBadge.text);

// Remove temporary family when preview mode ends
uiFactory.unregisterFamily("preview"); // true
uiFactory.hasFamily("preview"); // false

// Clear all families during test teardown
uiFactory.clear();
```
