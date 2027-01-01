# Chain of Responsibility Pattern (`chain-of-responsibility.ts`)

> **Language:** **English** | [Español](./chain-of-responsibility.es.md) · [All Patterns](../../src/patterns/README.md)

Async-ready functional Chain of Responsibility composer (`createChain`) and a dynamic, priority-ordered cross-file handler registry (`createChainRegistry`) where independent handlers can short-circuit, transform inputs before delegating to `next()`, post-process downstream outputs, or defer to a configured fallback.

---

## Purpose & When to Use

The Chain of Responsibility pattern decouples the sender of a request from the handlers capable of processing it. Requests flow sequentially through an ordered chain of handlers until one handles the request (short-circuiting) or the chain falls back to a default handler.

`chain-of-responsibility.ts` supports both static and modular multi-file chains:
1. **Static Composition (`createChain`)** — Composes a fixed array of synchronous or asynchronous `ChainHandler<TInput, TOutput>` functions with an optional `fallback`.
2. **Dynamic Priority Registry (`createChainRegistry`)** — Allows feature modules to register and unregister handlers independently with numeric `priority` ordering (lower runs earlier; ties preserve FIFO registration order) and centralized `.execute(input)`.

**Use this pattern when:**
- Multiple independent handlers may satisfy a request (e.g., authentication resolvers, discount/pricing rules, error mappers, support ticket escalation, HTTP/RPC routing, or fallback data sources).
- Handlers need the ability to **short-circuit** without invoking remaining links, or wrap `await next(input)` to enrich inputs and post-process outputs.
- Plugins or feature modules must contribute handlers dynamically in deterministic priority order across files.

**Avoid or combine with alternatives when:**
- Every stage must always execute sequentially and change the value's type at each step — use `createPipeline` / `createResultPipeline` (`pipeline.ts`).
- Exactly one algorithm is chosen directly by a known key — use `createStrategyRegistry` (`strategy.ts`).

---

## Import

```ts
import {
    createChain,
    createChainRegistry,
    type ChainNext,
    type ChainHandler,
    type ChainHandlerRegistrationOptions,
    type CreateChainRegistryOptions,
    type ChainRegistry,
} from "@co-company/utils/patterns";
```

---

## API Reference

### Exported Types & Interfaces

| Symbol | Definition / Properties | Default | Description |
| :--- | :--- | :--- | :--- |
| `ChainNext<TInput, TOutput>` | `(input: TInput) => Promise<TOutput> \| TOutput` | — | Continuation callback passed to each handler to delegate to the next handler (or fallback) in the chain. |
| `ChainHandler<TInput, TOutput>` | `(input: TInput, next: ChainNext<TInput, TOutput>) => Promise<TOutput> \| TOutput` | — | Handler function that either returns a result directly (short-circuiting) or calls `next(nextInput)`. |
| `ChainHandlerRegistrationOptions` | `{ readonly priority?: number \| undefined }` | `{}` (`priority = 0`) | Registration options for `ChainRegistry.register`. Lower finite numbers run earlier; ties preserve FIFO registration order; non-finite numbers fall back to `0`. |
| `CreateChainRegistryOptions<TInput, TOutput>` | `{ readonly fallback?: (input: TInput) => Promise<TOutput> \| TOutput; readonly allowOverwrite?: boolean \| undefined }` | `{}` (`fallback = undefined`, `allowOverwrite = true`) | Configuration options for `createChainRegistry`. |
| `ChainRegistry<TInput, TOutput>` | Dynamic priority-ordered handler registry interface | — | Cross-file registry supporting `.register()`, `.unregister()`, `.has()`, `.keys()`, `.execute()`, and `.clear()`. |

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createChain<TInput, TOutput>(handlers, fallback?)` | `handlers: readonly ChainHandler<TInput, TOutput>[]`<br>`fallback?: (input: TInput) => Promise<TOutput> \| TOutput` | `fallback = undefined` | `(input: TInput) => Promise<TOutput>` | Returns an async executor that runs `handlers` in index order. Each handler may short-circuit or invoke `next(nextInput)`. If the end of the chain is reached, calls `fallback(currentInput)` if provided, or throws `Error("Chain of Responsibility reached end without a matching handler")`. |
| `createChainRegistry<TInput, TOutput>(options?)` | `options?: CreateChainRegistryOptions<TInput, TOutput>` | `options = {}` (`fallback = undefined`, `allowOverwrite = true`) | `ChainRegistry<TInput, TOutput>` | Creates a dynamic priority-ordered registry where multiple modules can add/remove handlers independently. |

### `ChainRegistry<TInput, TOutput>` Methods

| Method | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `register(id, handler, options?)` | `id: string`<br>`handler: ChainHandler<TInput, TOutput>`<br>`options?: ChainHandlerRegistrationOptions` | `options = {}` (`priority = 0`) | `ChainRegistry<TInput, TOutput>` | Registers a handler under `id` and returns the registry for chaining. Throws `Error('Chain handler "<id>" is already registered')` when `allowOverwrite` is `false` and `id` exists. Non-finite priorities normalize to `0`. Overwriting an existing `id` assigns a fresh sequence number (moving ties to the end of its priority band). |
| `unregister(id)` | `id: string` | *(required)* | `boolean` | Removes handler `id`. Returns `true` if removed, `false` if not found. |
| `has(id)` | `id: string` | *(required)* | `boolean` | Returns `true` if a handler is registered under `id`. |
| `keys()` | *(none)* | — | `readonly string[]` | Returns registered handler IDs sorted in **execution order** (ascending `priority`, then ascending registration sequence). |
| `execute(input)` | `input: TInput` | *(required)* | `Promise<TOutput>` | Compiles the currently registered handlers in execution order and executes them via `createChain` with the configured `fallback`. |
| `clear()` | *(none)* | — | `void` | Removes all registered handlers from the registry. |

---

## Standalone Usage Example

```ts
import { createChain, type ChainHandler } from "@co-company/utils/patterns";

interface SupportTicket {
    readonly id: string;
    readonly severity: "low" | "medium" | "critical";
    readonly enterpriseCustomer: boolean;
    readonly submittedAt: Temporal.Instant;
}

interface RoutingDecision {
    readonly queue: string;
    readonly slaMinutes: number;
    readonly decidedAt: string;
}

const criticalOutageHandler: ChainHandler<SupportTicket, RoutingDecision> = (ticket, next) => {
    if (ticket.severity === "critical") {
        // Short-circuits immediately without invoking downstream handlers
        return {
            queue: "incident-response",
            slaMinutes: 15,
            decidedAt: Temporal.Now.instant().toString(),
        };
    }
    return next(ticket);
};

const enterpriseHandler: ChainHandler<SupportTicket, RoutingDecision> = (ticket, next) => {
    if (ticket.enterpriseCustomer) {
        return {
            queue: "enterprise-concierge",
            slaMinutes: 60,
            decidedAt: Temporal.Now.instant().toString(),
        };
    }
    return next(ticket);
};

const routeTicket = createChain<SupportTicket, RoutingDecision>(
    [criticalOutageHandler, enterpriseHandler],
    // Fallback used when no handler short-circuits
    () => ({
        queue: "standard-support",
        slaMinutes: 480,
        decidedAt: Temporal.Now.instant().toString(),
    }),
);

const decision = await routeTicket({
    id: "tkt_401",
    severity: "medium",
    enterpriseCustomer: true,
    submittedAt: Temporal.Now.instant(),
});
// { queue: "enterprise-concierge", slaMinutes: 60, decidedAt: "..." }
```

---

## Multi-File Registration & Access Example

Share a `ChainRegistry` across feature modules so independent features register priority-ordered handlers without knowing about one another, while an entrypoint executes the resolved chain.

### `registry.ts`

```ts
import { createChainRegistry } from "@co-company/utils/patterns";

export interface AuthRequest {
    readonly headers: Readonly<Record<string, string | undefined>>;
    readonly requestId: string;
}

export interface AuthPrincipal {
    readonly userId: string;
    readonly method: "api-key" | "bearer-jwt" | "anonymous";
    readonly authenticatedAt: string;
}

// Shared dynamic Chain of Responsibility registry with safe anonymous fallback
export const authChain = createChainRegistry<AuthRequest, AuthPrincipal>({
    fallback: () => ({
        userId: "guest",
        method: "anonymous",
        authenticatedAt: Temporal.Now.instant().toString(),
    }),
});
```

### `feature-a.ts`

```ts
import { authChain } from "./registry.js";

/** Registers authentication handlers with explicit priority ordering. */
export function registerAuthHandlers(): void {
    // Runs first (priority -10): service-to-service API key
    authChain.register(
        "api-key",
        (req, next) => {
            const apiKey = req.headers["x-api-key"];
            if (apiKey?.startsWith("sk_live_")) {
                return {
                    userId: `svc:${apiKey.slice(-6)}`,
                    method: "api-key",
                    authenticatedAt: Temporal.Now.instant().toString(),
                };
            }
            return next(req);
        },
        { priority: -10 },
    );

    // Runs second (priority 0, default): user Bearer JWT
    authChain.register("bearer-jwt", async (req, next) => {
        const authHeader = req.headers["authorization"];
        if (authHeader?.startsWith("Bearer ")) {
            const token = authHeader.slice("Bearer ".length);
            return {
                userId: `usr:${token}`,
                method: "bearer-jwt",
                authenticatedAt: Temporal.Now.instant().toString(),
            };
        }
        return next(req);
    });
}
```

### `feature-b.ts`

```ts
import { authChain, type AuthRequest } from "./registry.js";

/** Resolves the caller principal through the registered auth chain without importing feature-a. */
export async function authenticateIncomingRequest(request: AuthRequest) {
    // Inspect active handlers in execution order: ["api-key", "bearer-jwt"]
    const activeHandlers = authChain.keys();
    const principal = await authChain.execute(request);

    return {
        principal,
        evaluatedHandlers: activeHandlers,
    };
}
```

---

## Advanced / Variant Usage

### Priority Ordering, Input/Output Wrapping, `allowOverwrite: false`, `unregister` & `createRegistry`

```ts
import {
    createChainRegistry,
    createRegistry,
    createToken,
    type ChainRegistry,
} from "@co-company/utils/patterns";

interface PriceQuery {
    readonly sku: string;
    readonly quantity: number;
    readonly couponCode?: string;
}

interface PriceQuote {
    readonly unitCents: number;
    readonly totalCents: number;
    readonly appliedBy: readonly string[];
    readonly quotedAt: string;
}

// 1. Strict registry (allowOverwrite: false) with priority bands and input/output decoration
const pricingChain = createChainRegistry<PriceQuery, PriceQuote>({
    allowOverwrite: false,
    fallback: (query) => ({
        unitCents: 2_000,
        totalCents: 2_000 * query.quantity,
        appliedBy: ["catalog-base"],
        quotedAt: Temporal.Now.instant().toString(),
    }),
});

// Negative priority (-100) acts as an around-wrapper: normalizes input AND post-processes output
pricingChain.register(
    "normalize-and-audit",
    async (query, next) => {
        const normalized: PriceQuery = {
            ...query,
            sku: query.sku.trim().toUpperCase(),
            quantity: Math.max(1, Math.floor(query.quantity)),
        };
        const downstream = await next(normalized);
        return {
            ...downstream,
            appliedBy: ["normalize-and-audit", ...downstream.appliedBy],
        };
    },
    { priority: -100 },
);

// Same priority (10) -> FIFO registration order is preserved
pricingChain
    .register(
        "promo-coupon",
        async (query, next) => {
            if (query.couponCode === "SAVE20") {
                const base = await next(query);
                return {
                    ...base,
                    totalCents: Math.round(base.totalCents * 0.8),
                    appliedBy: [...base.appliedBy, "promo-coupon"],
                };
            }
            return next(query);
        },
        { priority: 10 },
    )
    .register(
        "bulk-tier",
        (query, next) => {
            if (query.quantity >= 10) {
                return {
                    unitCents: 1_500,
                    totalCents: 1_500 * query.quantity,
                    appliedBy: ["bulk-tier"],
                    quotedAt: Temporal.Now.instant().toString(),
                };
            }
            return next(query);
        },
        { priority: 10 },
    );

// keys() reflects exact execution order: ["normalize-and-audit", "promo-coupon", "bulk-tier"]
console.log(pricingChain.keys());

const quote = await pricingChain.execute({ sku: " pro-seat ", quantity: 12, couponCode: "SAVE20" });
// totalCents: 14_400 (bulk-tier 18_000 -> promo-coupon 20% off -> normalize-and-audit)

// Attempting duplicate registration with allowOverwrite: false throws:
// pricingChain.register("bulk-tier", (_q, next) => next(_q));
// -> Error('Chain handler "bulk-tier" is already registered')

// Disable seasonal promotion dynamically via unregister()
pricingChain.unregister("promo-coupon");

// 2. Exposing a ChainRegistry via createRegistry + createToken (with per-request createScope)
const PricingChainToken = createToken<ChainRegistry<PriceQuery, PriceQuote>>("PricingChain");
const appContainer = createRegistry({ allowOverwrite: false });
appContainer.register(PricingChainToken, pricingChain);

const requestScope = appContainer.createScope();
const resolvedChain = requestScope.resolve(PricingChainToken);
await resolvedChain.execute({ sku: "PRO-SEAT", quantity: 1 });
```
