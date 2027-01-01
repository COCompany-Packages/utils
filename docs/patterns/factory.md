# Factory (`factory.ts`)

> **Language:** **English** | [Español](./factory.es.md) · [All Patterns](../../src/patterns/README.md)

A strongly-typed functional Factory registry for decoupling object instantiation from consumers, with runtime key narrowing (`has`), fluent registration chaining, dynamic unregistration, and configurable overwrite protection.

```ts
import {
    createFactory,
    type FactoryCreator,
    type CreateFactoryOptions,
    type FactoryRegistry,
} from "@co-company/utils/patterns";
```

---

## Purpose & When to Use It

Hard-coding `switch` statements over concrete classes or constructors scatters instantiation logic across the codebase and violates the Open/Closed Principle. `createFactory` centralizes object creation behind string keys while enforcing identical constructor argument tuples (`TArgs`) and return contracts (`TResult`).

Use `factory.ts` when you need:

- **Pluggable implementations under a unified contract** — e.g. notification channels (`"email"`, `"sms"`, `"slack"`), payment gateways (`"stripe"`, `"paypal"`), or document exporters (`"pdf"`, `"csv"`, `"xlsx"`).
- **Safe dynamic dispatch from runtime strings** — `has(key)` is a TypeScript type guard (`key is TKey`) that validates external configuration or user input before calling `create(key, ...args)`.
- **Decoupled feature registration** — each plugin or feature module registers its own creator without editing a central `switch` statement.

> **Factory vs Abstract Factory vs Pattern Registry:**
> - Use `factory.ts` when every registered creator shares the **same argument tuple and return type**.
> - Use [`abstract-factory.ts`](./abstract-factory.md) when you need coherent **families of multiple distinct product creators** (e.g. `"aws"` vs `"local"` each supplying `{ storage, queue, mailer }`).
> - Use [`registry.ts`](./registry.md) when you need a token-based IoC container storing heterogeneous singletons, lazy factories, and child scopes.

---

## Complete API Reference

### Exported Function

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createFactory<TKey, TArgs, TResult>(initial?, options?)` | `initial?: Partial<Record<TKey, FactoryCreator<TArgs, TResult>>>`<br>`options?: CreateFactoryOptions` | `initial = {}`<br>`options = {}` (`allowOverwrite: true`) | `FactoryRegistry<TKey, TArgs, TResult>` | Creates a typed factory registry pre-populated with any defined creators from `initial` (entries with `undefined` values are skipped). |

### Exported Types & Interfaces

| Symbol | Definition / Properties | Defaults | Description |
| :--- | :--- | :--- | :--- |
| `FactoryCreator<TArgs, TResult>` | `(...args: TArgs) => TResult`<br>*(with `TArgs extends readonly unknown[]`)* | — | Creator function signature shared by all entries registered in a `FactoryRegistry`. |
| `CreateFactoryOptions` | `readonly allowOverwrite?: boolean \| undefined` | `true` | When `false`, registering a key that already exists throws `Error('Factory creator "<key>" is already registered')`. |

### `FactoryRegistry<TKey, TArgs, TResult>` Methods

| Method | Parameters | Defaults | Return Type | Behavior & Error Conditions |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, creator)` | `key: TKey`, `creator: FactoryCreator<TArgs, TResult>` | *(required)* | `FactoryRegistry<TKey, TArgs, TResult>` | Registers a creator under `key`. Throws `Error('Factory creator "<key>" is already registered')` when `allowOverwrite` is `false` and `key` already exists; otherwise replaces it. Returns `this` for fluent chaining. |
| `unregister(key)` | `key: TKey` | *(required)* | `boolean` | Deletes the creator registered for `key`. Returns `true` if removed, `false` if not present. |
| `has(key)` | `key: string` | *(required)* | `key is TKey` | Type guard returning `true` if a creator is registered for `key`, narrowing `string` to `TKey`. |
| `keys()` | *(none)* | — | `readonly TKey[]` | Returns an array of all currently registered factory keys. |
| `create(key, ...args)` | `key: TKey`, `...args: TArgs` | *(required)* | `TResult` | Invokes the creator registered for `key` with `...args` and returns the created instance. Throws `Error('No factory creator registered for key "<key>"')` if `key` is unregistered. |
| `clear()` | *(none)* | — | `void` | Removes all registered creators from the factory. |

---

## Standalone Usage Example

```ts
import { createFactory } from "@co-company/utils/patterns";

type ChannelKey = "email" | "sms" | "webhook";

interface NotificationDelivery {
    readonly channel: ChannelKey;
    readonly recipient: string;
    send(body: string): { readonly dispatchedAt: Temporal.Instant; readonly summary: string };
}

// 1. Create a factory with initial creators
const notifierFactory = createFactory<
    ChannelKey,
    [recipient: string],
    NotificationDelivery
>({
    email: (recipient) => ({
        channel: "email",
        recipient,
        send: (body) => ({
            dispatchedAt: Temporal.Now.instant(),
            summary: `EMAIL -> ${recipient}: ${body}`,
        }),
    }),
});

// 2. Register additional creators fluently
notifierFactory
    .register("sms", (recipient) => ({
        channel: "sms",
        recipient,
        send: (body) => ({
            dispatchedAt: Temporal.Now.instant(),
            summary: `SMS -> ${recipient}: ${body}`,
        }),
    }))
    .register("webhook", (recipient) => ({
        channel: "webhook",
        recipient,
        send: (body) => ({
            dispatchedAt: Temporal.Now.instant(),
            summary: `POST ${recipient} (${body.length} bytes)`,
        }),
    }));

// 3. Instantiate products by key
const mailer = notifierFactory.create("email", "ops@co-company.com");
const receipt = mailer.send("Nightly backup succeeded");
console.log(receipt.summary, receipt.dispatchedAt.toString());

console.log(notifierFactory.keys()); // ["email", "sms", "webhook"]
```

---

## Multi-File Registration & Access Example

Store a shared `FactoryRegistry` in `registry.ts` (directly or via `createRegistry` + `createToken`), register creators from `feature-a.ts`, and instantiate products from `feature-b.ts` without tight coupling.

### `registry.ts` (Shared Factory & Token)

```ts
import {
    createFactory,
    createRegistry,
    createToken,
    type FactoryRegistry,
} from "@co-company/utils/patterns";

export type ExporterFormat = "csv" | "json" | "markdown";

export interface ReportExporter {
    readonly format: ExporterFormat;
    exportRows(rows: readonly Record<string, string>[]): string;
}

export type ReportExporterFactory = FactoryRegistry<
    ExporterFormat,
    [delimiter?: string],
    ReportExporter
>;

export const ReportExporterFactoryToken = createToken<ReportExporterFactory>(
    "reports.exporterFactory",
);

export const appRegistry = createRegistry({ allowOverwrite: false });
appRegistry.register(
    ReportExporterFactoryToken,
    createFactory<ExporterFormat, [delimiter?: string], ReportExporter>({}, { allowOverwrite: false }),
);
```

### `feature-a.ts` (Registering Creators)

```ts
import { appRegistry, ReportExporterFactoryToken } from "./registry.js";

export function registerReportExporters(): void {
    const exporters = appRegistry.resolve(ReportExporterFactoryToken);

    exporters
        .register("csv", (delimiter = ",") => ({
            format: "csv",
            exportRows(rows) {
                if (rows.length === 0) return "";
                const headers = Object.keys(rows[0]!);
                const lines = rows.map((row) =>
                    headers.map((header) => row[header] ?? "").join(delimiter),
                );
                return [headers.join(delimiter), ...lines].join("\n");
            },
        }))
        .register("json", () => ({
            format: "json",
            exportRows(rows) {
                return JSON.stringify(rows, null, 2);
            },
        }));
}
```

### `feature-b.ts` (Consuming Across Files)

```ts
import { appRegistry, ReportExporterFactoryToken } from "./registry.js";

export function buildExportPayload(
    requestedFormat: string,
    rows: readonly Record<string, string>[],
): string {
    const exporters = appRegistry.resolve(ReportExporterFactoryToken);

    // Narrow untrusted string safely via the `has` type guard
    if (!exporters.has(requestedFormat)) {
        throw new Error(
            `Unsupported format "${requestedFormat}". Available: ${exporters.keys().join(", ")}`,
        );
    }

    const exporter = exporters.create(requestedFormat, ";");
    return exporter.exportRows(rows);
}
```

---

## Variant & Advanced Usage

### Strict Overwrite Protection (`allowOverwrite: false`), `unregister`, Runtime Narrowing, and Combining with `createMediator`

```ts
import {
    createFactory,
    createMediator,
    type MediatorRequestSpec,
} from "@co-company/utils/patterns";

type PaymentProvider = "stripe" | "adyen" | "sandbox";

interface PaymentGateway {
    readonly provider: PaymentProvider;
    charge(amountCents: number): { readonly transactionId: string; readonly chargedAt: Temporal.Instant };
}

// 1. Disallow accidental overwrites across modules
const gatewayFactory = createFactory<
    PaymentProvider,
    [apiKey: string],
    PaymentGateway
>(
    {
        stripe: (apiKey) => ({
            provider: "stripe",
            charge: (amountCents) => ({
                transactionId: `ch_stripe_${apiKey.slice(-4)}_${amountCents}`,
                chargedAt: Temporal.Now.instant(),
            }),
        }),
    },
    { allowOverwrite: false },
);

// Attempting to overwrite "stripe" throws:
// Error: Factory creator "stripe" is already registered

// Register a temporary sandbox creator and remove it later via unregister()
gatewayFactory.register("sandbox", () => ({
    provider: "sandbox",
    charge: (amountCents) => ({
        transactionId: `ch_mock_${amountCents}`,
        chargedAt: Temporal.Now.instant(),
    }),
}));

const removed = gatewayFactory.unregister("sandbox"); // true
gatewayFactory.has("sandbox"); // false

// 2. Wire the factory into a Mediator request handler
interface BillingRequests {
    readonly "payments.charge": MediatorRequestSpec<
        { readonly provider: string; readonly apiKey: string; readonly amountCents: number },
        { readonly transactionId: string; readonly chargedAt: Temporal.Instant }
    >;
}

const billingMediator = createMediator<BillingRequests>();
billingMediator.register("payments.charge", (request) => {
    if (!gatewayFactory.has(request.provider)) {
        throw new Error(`Unknown payment provider: ${request.provider}`);
    }
    const gateway = gatewayFactory.create(request.provider, request.apiKey);
    return gateway.charge(request.amountCents);
});

const charge = await billingMediator.send("payments.charge", {
    provider: "stripe",
    apiKey: "sk_live_9942",
    amountCents: 4_900,
});
console.log(charge.transactionId);

// 3. Reset factory state in tests
gatewayFactory.clear();
```
