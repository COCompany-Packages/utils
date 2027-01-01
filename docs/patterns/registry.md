# Pattern Registry (`registry.ts`)

> **Language:** **English** | [Español](./registry.es.md) · [All Patterns](../../src/patterns/README.md)

A strongly-typed, token-based Inversion of Control (IoC) container and cross-file pattern registry with lazy singletons, transient factories, circular dependency detection, deterministic reverse-order disposal, and hierarchical child scopes.

```ts
import {
    createToken,
    createRegistry,
    type PatternToken,
    type PatternRegistry,
    type PatternRegistryOptions,
    type PatternValueRegistrationOptions,
    type PatternFactoryRegistrationOptions,
    type PatternFactoryFn,
} from "@co-company/utils/patterns";
```

---

## Purpose & When to Use It

In modular TypeScript codebases, sharing pattern instances (factories, mediators, strategies, caches, or domain services) across files without tight circular imports or brittle global singletons is a recurring challenge. `registry.ts` solves this by pairing **unique symbol-backed typed tokens** (`createToken<T>`) with a **scoped registry container** (`createRegistry`).

Use `registry.ts` when you need:

- **Decoupled cross-file wiring** — feature modules register implementations against shared tokens, while consumer modules resolve them without importing concrete implementations.
- **Lazy initialization with dependency graphs** — `registerFactory` defers instantiation until first `resolve()`, passes the active registry to resolve upstream dependencies, and catches circular dependencies automatically.
- **Per-request or SSR isolation** — `createScope()` creates lightweight child registries that inherit root registrations while shadowing request-scoped overrides (e.g. tenant context, request logger, per-request mediator) and disposing them cleanly at request end.
- **Deterministic teardown** — `unregister()`, `clear()`, and `dispose()` invoke `onDispose` hooks for initialized entries in reverse registration order (LIFO), ensuring dependents shut down before their dependencies.

> **When not to use it:** If you only need a registry of same-signature creators or strategies keyed by string literals, prefer [`createFactory`](./factory.md), [`createAbstractFactory`](./abstract-factory.md), or [`createBuilderRegistry`](./builder.md). You can also store those specialized registries inside a root `PatternRegistry` under their own tokens.

---

## Complete API Reference

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createToken<T>(name)` | `name: string` | *(required)* | `PatternToken<T>` | Trims `name` (falls back to `"anonymous"` if blank) and returns a frozen token backed by a fresh `Symbol(label)`. Two calls with the same `name` produce distinct, non-colliding tokens. |
| `createRegistry(options?)` | `options?: PatternRegistryOptions` | `{}` (`allowOverwrite: true`) | `PatternRegistry` | Creates a root strongly-typed pattern registry container. |

### Exported Types & Interfaces

| Symbol | Definition / Properties | Defaults | Description |
| :--- | :--- | :--- | :--- |
| `PatternToken<T>` | `readonly id: symbol`<br>`readonly name: string`<br>*(phantom unique-symbol type brand carrying `T`)* | — | Immutable, unique typed key used to register and resolve values or factories of type `T`. |
| `PatternRegistryOptions` | `readonly allowOverwrite?: boolean \| undefined` | `true` | Controls overwrite policy within the same scope. When `false`, re-registering an already-registered token in the same scope throws an `Error`. Child scopes can still shadow parent tokens. |
| `PatternValueRegistrationOptions<T>` | `readonly onDispose?: ((value: T) => void) \| undefined` | `undefined` | Optional cleanup callback invoked when an initialized entry is overwritten in the same scope, unregistered, cleared, or disposed. |
| `PatternFactoryRegistrationOptions<T>` | Extends `PatternValueRegistrationOptions<T>`<br>`readonly singleton?: boolean \| undefined` | `singleton: true`<br>`onDispose: undefined` | Controls factory lifecycle. When `true`, the factory runs lazily once per scope and caches the instance (and `onDispose` runs on teardown if initialized). When `false`, a fresh instance is returned on every `resolve()` (transient; not cached and not auto-disposed). |
| `PatternFactoryFn<T>` | `(registry: PatternRegistry) => T` | — | Factory callback receiving the active `PatternRegistry` scope so it can resolve dependencies. |

### `PatternRegistry` Methods

| Method | Parameters | Defaults | Return Type | Behavior & Error Conditions |
| :--- | :--- | :--- | :--- | :--- |
| `register<T>(token, value, options?)` | `token: PatternToken<T>`, `value: T`, `options?: PatternValueRegistrationOptions<T>` | `options = {}` | `PatternRegistry` | Registers an eager value (`initialized = true`). If the token already exists in this scope: throws `Error('Pattern token "<name>" is already registered in this registry')` when `allowOverwrite` is `false`; otherwise disposes the prior entry before replacing it. Returns `this` for chaining. |
| `registerFactory<T>(token, factory, options?)` | `token: PatternToken<T>`, `factory: PatternFactoryFn<T>`, `options?: PatternFactoryRegistrationOptions<T>` | `options = {}` (`singleton: true`) | `PatternRegistry` | Registers a lazy singleton or transient factory. Enforces `allowOverwrite` in the same scope and disposes any replaced initialized entry. Returns `this` for chaining. |
| `resolve<T>(token)` | `token: PatternToken<T>` | *(required)* | `T` | Looks up `token` in the current scope first, then delegates to parent scopes. Lazily invokes factories on first resolution. Throws `Error('Circular dependency detected while resolving pattern token "<name>"')` on re-entrant factory resolution, or `Error('No pattern registered for token "<name>"')` if unregistered. |
| `tryResolve<T>(token)` | `token: PatternToken<T>` | *(required)* | `T \| undefined` | Returns `undefined` when `has(token)` is `false`; otherwise delegates to `resolve(token)` (factory or circular dependency errors still propagate). |
| `has(token)` | `token: PatternToken<unknown>` | *(required)* | `boolean` | Returns `true` if `token` is registered in the current scope or any parent scope. |
| `hasOwn(token)` | `token: PatternToken<unknown>` | *(required)* | `boolean` | Returns `true` only if `token` is registered directly in the current scope (ignores parent scopes). |
| `unregister(token)` | `token: PatternToken<unknown>` | *(required)* | `boolean` | Removes `token` from the **current** scope only, calling `onDispose` if initialized. Returns `true` if removed, `false` if not present in the current scope (never mutates parent scopes). |
| `tokens()` | *(none)* | — | `readonly PatternToken<unknown>[]` | Returns a deduplicated list of all visible tokens (own tokens first, followed by non-shadowed parent tokens). |
| `createScope(options?)` | `options?: PatternRegistryOptions` | `options = {}` (`allowOverwrite` inherits parent's setting) | `PatternRegistry` | Creates a child scope that reads from the parent as fallback and isolates its own registrations and disposal lifecycle. |
| `clear()` | *(none)* | — | `void` | Disposes all initialized entries in the **current** scope in reverse registration order (LIFO) and empties the scope. |
| `dispose()` | *(none)* | — | `void` | Alias for `clear()` for semantic symmetry with resource lifecycles. |

---

## Standalone Usage Example

```ts
import { createRegistry, createToken } from "@co-company/utils/patterns";

interface AppConfig {
    readonly environment: "production" | "staging";
    readonly region: string;
}

interface AuditWriter {
    readonly startedAt: Temporal.Instant;
    write(action: string): void;
    close(): void;
}

// 1. Define strongly-typed tokens
const ConfigToken = createToken<AppConfig>("app.config");
const AuditWriterToken = createToken<AuditWriter>("audit.writer");

// 2. Create a registry and wire values + lazy factories
const registry = createRegistry();

registry
    .register(ConfigToken, {
        environment: "production",
        region: "us-east-1",
    })
    .registerFactory(
        AuditWriterToken,
        (container) => {
            const config = container.resolve(ConfigToken);
            const buffer: string[] = [];

            return {
                startedAt: Temporal.Now.instant(),
                write(action: string) {
                    const entry = `[${config.environment}/${config.region}] ${action}`;
                    buffer.push(entry);
                },
                close() {
                    // Flush remaining audit records before shutdown
                    buffer.length = 0;
                },
            };
        },
        {
            singleton: true, // Instantiated lazily once on first resolve()
            onDispose: (writer) => writer.close(),
        },
    );

// 3. Resolve typed instances
const audit = registry.resolve(AuditWriterToken);
audit.write("invoice.exported");

// Safe optional lookup for unregistered tokens
const OptionalFeatureToken = createToken<string>("feature.banner");
const banner = registry.tryResolve(OptionalFeatureToken); // undefined

// 4. Clean teardown (invokes onDispose in LIFO order)
registry.dispose();
```

---

## Multi-File Registration & Access Example

This structure keeps feature modules completely decoupled: `registry.ts` defines the shared container and tokens, `feature-a.ts` registers concrete implementations, and `feature-b.ts` consumes them by token.

### `registry.ts` (Shared Container & Tokens)

```ts
import { createRegistry, createToken } from "@co-company/utils/patterns";

export interface TaxCalculator {
    calculate(subtotalCents: number): number;
}

export interface InvoiceMailer {
    sendReceipt(invoiceId: string, recipient: string, sentAt: Temporal.Instant): Promise<void>;
}

export const TaxCalculatorToken = createToken<TaxCalculator>("billing.taxCalculator");
export const InvoiceMailerToken = createToken<InvoiceMailer>("billing.invoiceMailer");

export const appRegistry = createRegistry({ allowOverwrite: false });
```

### `feature-a.ts` (Registering Implementations)

```ts
import {
    appRegistry,
    InvoiceMailerToken,
    TaxCalculatorToken,
} from "./registry.js";

export function registerBillingServices(): void {
    appRegistry
        .register(TaxCalculatorToken, {
            calculate(subtotalCents) {
                return Math.round(subtotalCents * 0.19);
            },
        })
        .registerFactory(
            InvoiceMailerToken,
            () => {
                const sentLog: string[] = [];
                return {
                    async sendReceipt(invoiceId, recipient, sentAt) {
                        sentLog.push(`${invoiceId}:${recipient}@${sentAt.toString()}`);
                    },
                };
            },
            {
                onDispose: () => {
                    // Release SMTP pool or transport resources on shutdown
                },
            },
        );
}
```

### `feature-b.ts` (Consuming Across Files)

```ts
import {
    appRegistry,
    InvoiceMailerToken,
    TaxCalculatorToken,
} from "./registry.js";

export async function finalizeInvoice(
    invoiceId: string,
    subtotalCents: number,
    customerEmail: string,
): Promise<{ readonly totalCents: number; readonly finalizedAt: Temporal.Instant }> {
    const taxCalculator = appRegistry.resolve(TaxCalculatorToken);
    const mailer = appRegistry.resolve(InvoiceMailerToken);

    const taxCents = taxCalculator.calculate(subtotalCents);
    const finalizedAt = Temporal.Now.instant();

    await mailer.sendReceipt(invoiceId, customerEmail, finalizedAt);

    return {
        totalCents: subtotalCents + taxCents,
        finalizedAt,
    };
}
```

---

## Variant & Advanced Usage

### Strict Overwrite Protection, Child Scopes (SSR / Per-Request), Transient Factories & Lifecycle Teardown

```ts
import { createRegistry, createToken } from "@co-company/utils/patterns";

interface TenantContext {
    readonly tenantId: string;
    readonly requestedAt: Temporal.Instant;
}

interface CorrelationStamp {
    readonly id: string;
    readonly issuedAt: Temporal.Instant;
}

const DatabasePoolToken = createToken<{ readonly name: string; close(): void }>("infra.dbPool");
const TenantContextToken = createToken<TenantContext>("request.tenantContext");
const CorrelationStampToken = createToken<CorrelationStamp>("request.correlationStamp");

// Root registry forbids accidental duplicate registrations in the same scope
const rootRegistry = createRegistry({ allowOverwrite: false });
const closedResources: string[] = [];

rootRegistry.register(
    DatabasePoolToken,
    {
        name: "primary-pool",
        close: () => closedResources.push("primary-pool"),
    },
    { onDispose: (pool) => pool.close() },
);

// Attempting to register DatabasePoolToken again in rootRegistry throws:
// Error: Pattern token "infra.dbPool" is already registered in this registry

// Transient factory: returns a brand-new object on every resolve()
let sequence = 0;
rootRegistry.registerFactory(
    CorrelationStampToken,
    () => ({
        id: `corr-${++sequence}`,
        issuedAt: Temporal.Now.instant(),
    }),
    { singleton: false },
);

// Child scope inherits root tokens and shadows per-request dependencies
const requestScope = rootRegistry.createScope({ allowOverwrite: true });
requestScope.register(
    TenantContextToken,
    {
        tenantId: "tenant-acme",
        requestedAt: Temporal.Now.instant(),
    },
    { onDispose: (ctx) => closedResources.push(`tenant:${ctx.tenantId}`) },
);

// Scope inspection
requestScope.has(DatabasePoolToken); // true (inherited from parent)
requestScope.hasOwn(DatabasePoolToken); // false (owned by parent, not child)
requestScope.hasOwn(TenantContextToken); // true

// Transient resolution creates distinct stamps each time
const firstStamp = requestScope.resolve(CorrelationStampToken);
const secondStamp = requestScope.resolve(CorrelationStampToken);
// firstStamp.id === "corr-1", secondStamp.id === "corr-2"

// Unregistering only affects the current scope
requestScope.unregister(DatabasePoolToken); // false (cannot remove parent's entry)

// Disposing the child scope cleans up tenant context without touching root pool
requestScope.dispose();
// closedResources === ["tenant:tenant-acme"]
// rootRegistry.has(DatabasePoolToken) === true

// Disposing root registry runs remaining onDispose hooks in reverse registration order
rootRegistry.dispose();
// closedResources === ["tenant:tenant-acme", "primary-pool"]
```

### Circular Dependency Detection

If factory `A` calls `registry.resolve(TokenB)` while factory `B` calls `registry.resolve(TokenA)`, `resolve()` detects the re-entrant initialization cycle immediately and throws:

```text
Error: Circular dependency detected while resolving pattern token "service.a"
```
