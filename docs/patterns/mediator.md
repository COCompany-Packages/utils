# Mediator (`mediator.ts`)

> **Language:** **English** | [Español](./mediator.es.md) · [All Patterns](../../src/patterns/README.md)

A strongly-typed Mediator coordinating decoupled **1-to-1 request/response** commands & queries, **1-to-N domain notifications/events**, and composable onion-style **request middleware** with TC39 `Temporal.Instant` timestamps and correlation IDs.

```ts
import {
    createMediator,
    type Mediator,
    type MediatorRequestSpec,
    type MediatorRequestMap,
    type MediatorEventMap,
    type MediatorContext,
    type MediatorSendOptions,
    type MediatorHandler,
    type MediatorMiddleware,
    type CreateMediatorOptions,
} from "@co-company/utils/patterns";
```

---

## Purpose & When to Use It

As feature modules grow, direct service-to-service imports quickly create an entangled dependency graph. The Mediator pattern introduces a single typed hub that routes requests to exactly one handler while broadcasting notifications to any number of subscribers.

Use `mediator.ts` when you need:

- **CQRS-style 1-to-1 request/response dispatch** — callers `send("orders.create", payload)` and receive a strongly-typed `Promise<TResponse>` without importing the handler module.
- **Cross-cutting request middleware** — add logging, authorization, timing (via `Temporal.Now.instant()`), validation, or telemetry uniformly around every request with `use(...)`.
- **Decoupled 1-to-N domain notifications** — handlers or callers `publish("orders.created", payload)` to notify independent subscribers (`on`, `once`) with isolated error handling (`onEventError`).
- **Collision protection by default** — unlike most registries, `createMediator` defaults to `allowOverwrite: false` so two files cannot accidentally overwrite each other's request handler.

> **Mediator vs Pub/Sub:** Use `mediator.ts` when you need **request/response handlers with middleware** alongside notifications. If you only need pure event broadcasting without 1-to-1 request routing, use `createEventEmitter` or `InMemoryEventBus` from `pubsub.ts`.

---

## Complete API Reference

### Exported Function

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createMediator<TRequests, TEvents>(options?)` | `options?: CreateMediatorOptions` | `{}` (`allowOverwrite: false`, `onEventError: undefined`) | `Mediator<TRequests, TEvents>` | Creates a strongly-typed mediator. `TEvents` defaults to `Record<string, never>` when you only need request/response dispatch. |

### Exported Types & Interfaces

| Symbol | Definition / Properties | Defaults | Description |
| :--- | :--- | :--- | :--- |
| `MediatorRequestSpec<TReq, TRes>` | `readonly request: TReq`<br>`readonly response: TRes` | `TReq = unknown`<br>`TRes = unknown` | Declares the request input type and response output type for a single mediator request key. |
| `MediatorRequestMap<T>` | `{ readonly [K in keyof T]: MediatorRequestSpec }` | — | Type constraint mapping string request keys to `MediatorRequestSpec` entries. |
| `MediatorEventMap<T>` | `{ readonly [K in keyof T]: unknown }` | — | Type constraint mapping string event names to their payload types. |
| `MediatorContext` | `readonly key: string`<br>`readonly correlationId: string`<br>`readonly timestamp: Temporal.Instant`<br>`readonly metadata: Record<string, unknown>` | `correlationId`: auto UUID (`generateUuid()`)<br>`timestamp`: `Temporal.Now.instant()`<br>`metadata`: shallow copy `{ ...(options.metadata ?? {}) }` | Per-request execution context passed to every middleware and the target handler. |
| `MediatorSendOptions` | `readonly correlationId?: string \| undefined`<br>`readonly metadata?: Record<string, unknown> \| undefined` | `correlationId: undefined`<br>`metadata: undefined` | Optional overrides supplied to `mediator.send(key, request, options)` to propagate trace IDs or attach request metadata. |
| `MediatorHandler<TReq, TRes>` | `(request: TReq, context: MediatorContext) => Promise<TRes> \| TRes` | — | Sync or async handler signature for a 1-to-1 request. |
| `MediatorMiddleware` | `(context: MediatorContext, request: unknown, next: () => Promise<unknown>) => Promise<unknown>` | — | Onion-style middleware wrapping request execution. Must call `next()` at most once (calling `next()` multiple times throws an `Error`). |
| `CreateMediatorOptions` | `readonly allowOverwrite?: boolean \| undefined`<br>`readonly onEventError?: ((error: unknown, eventName: string) => void) \| undefined` | `allowOverwrite: false`<br>`onEventError: undefined` | `allowOverwrite: false` prevents accidental duplicate handler registration. `onEventError` forwards listener exceptions from `publish()` so one failing listener never blocks others. |

> **Referenced types from sibling pattern modules:**
> - `Unsubscribe` (from `observer.ts`): `() => void`
> - `TypedEventListener<TPayload>` (from `pubsub.ts`): `(payload: TPayload) => void | Promise<void>`

### `Mediator<TRequests, TEvents>` Methods

| Method | Parameters | Defaults | Return Type | Behavior & Error Conditions |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, handler)` | `key: K`, `handler: MediatorHandler<TRequests[K]["request"], TRequests[K]["response"]>` | *(required)* | `Unsubscribe` | Registers a 1-to-1 request handler. Throws `Error('Mediator handler already registered for request "<key>"')` when `allowOverwrite` is `false` and `key` already has a handler. The returned `Unsubscribe` removes the handler **only if it is still the active handler** for `key`. |
| `unregister(key)` | `key: K` | *(required)* | `boolean` | Removes the handler for `key`. Returns `true` if removed, `false` if none was registered. |
| `has(key)` | `key: K` | *(required)* | `boolean` | Returns `true` if a request handler is registered for `key`. |
| `keys()` | *(none)* | — | `readonly (keyof TRequests & string)[]` | Lists all currently registered request keys. |
| `use(middleware)` | `middleware: MediatorMiddleware` | *(required)* | `Unsubscribe` | Appends middleware to the request pipeline (executed in registration order, wrapping the handler). Returns an `Unsubscribe` function that removes that middleware. |
| `send(key, request, options?)` | `key: K`, `request: TRequests[K]["request"]`, `options?: MediatorSendOptions` | `options = {}` | `Promise<TRequests[K]["response"]>` | Snapshots active middlewares, builds a `MediatorContext` (`Temporal.Now.instant()`), executes middlewares and the handler, and resolves with the handler result. Throws `Error('No mediator handler registered for request "<key>"')` if unregistered, or `Error('Mediator middleware called next() multiple times')` if a middleware calls `next()` twice. |
| `on(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | *(required)* | `Unsubscribe` | Subscribes a persistent 1-to-N event listener; returns an `Unsubscribe` callback. |
| `once(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | *(required)* | `Unsubscribe` | Subscribes a one-time event listener automatically removed before invocation; returns an `Unsubscribe` callback. |
| `off(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | *(required)* | `void` | Unsubscribes a listener (also removes pending `once` wrappers for that listener). |
| `publish(event, payload)` | `event: K`, `payload: TEvents[K]` | *(required)* | `Promise<void>` | Asynchronously delivers `payload` to all listeners for `event` using `Promise.allSettled` (via internal `TypedEventEmitter.emitAsync`), routing listener failures to `onEventError`. |
| `listenerCount(event)` | `event: K` | *(required)* | `number` | Returns the active listener count for `event`. |
| `clear()` | *(none)* | — | `void` | Removes all registered request handlers, middlewares, and event listeners. |

---

## Standalone Usage Example

```ts
import { createMediator, type MediatorRequestSpec } from "@co-company/utils/patterns";

interface OrderRequests {
    readonly "orders.create": MediatorRequestSpec<
        { readonly customerId: string; readonly totalCents: number },
        { readonly orderId: string; readonly createdAt: Temporal.Instant }
    >;
}

interface OrderEvents {
    readonly "orders.created": {
        readonly orderId: string;
        readonly customerId: string;
        readonly correlationId: string;
    };
}

const mediator = createMediator<OrderRequests, OrderEvents>({
    onEventError: (error, eventName) => {
        console.error(`Notification listener failed for "${eventName}":`, error);
    },
});

// 1. Register a 1-to-1 request handler
const unregisterCreate = mediator.register("orders.create", async (req, ctx) => {
    const orderId = `ord_${req.customerId}_001`;
    const createdAt = ctx.timestamp;

    // Broadcast a 1-to-N notification after completing the command
    await mediator.publish("orders.created", {
        orderId,
        customerId: req.customerId,
        correlationId: ctx.correlationId,
    });

    return { orderId, createdAt };
});

// 2. Subscribe to the domain notification
const unsubscribeAnalytics = mediator.on("orders.created", (event) => {
    console.log(`Order ${event.orderId} tracked under correlation ${event.correlationId}`);
});

// 3. Dispatch a request
const receipt = await mediator.send(
    "orders.create",
    { customerId: "cust_42", totalCents: 12_500 },
    { correlationId: "req-9f2a", metadata: { channel: "checkout-web" } },
);

console.log(receipt.orderId, receipt.createdAt.toString());

// 4. Clean up subscriptions when shutting down
unsubscribeAnalytics();
unregisterCreate();
```

---

## Multi-File Registration & Access Example

Sharing a single mediator contract from `registry.ts` lets `feature-a.ts` own the request handler while `feature-b.ts` invokes it and listens to domain events with zero direct imports between features.

### `registry.ts` (Shared Mediator Contract & Instance)

```ts
import {
    createMediator,
    createRegistry,
    createToken,
    type Mediator,
    type MediatorRequestSpec,
} from "@co-company/utils/patterns";

export interface AppRequests {
    readonly "inventory.reserve": MediatorRequestSpec<
        { readonly sku: string; readonly quantity: number },
        { readonly reservationId: string; readonly reservedUntil: Temporal.Instant }
    >;
}

export interface AppEvents {
    readonly "inventory.reserved": {
        readonly reservationId: string;
        readonly sku: string;
        readonly quantity: number;
    };
}

export type AppMediator = Mediator<AppRequests, AppEvents>;

export const AppMediatorToken = createToken<AppMediator>("core.appMediator");

export const appRegistry = createRegistry({ allowOverwrite: false });
appRegistry.register(
    AppMediatorToken,
    createMediator<AppRequests, AppEvents>({
        onEventError: (error, eventName) => {
            console.error(`[Mediator:${eventName}]`, error);
        },
    }),
);
```

### `feature-a.ts` (Registering the Handler)

```ts
import { appRegistry, AppMediatorToken } from "./registry.js";

export function registerInventoryHandlers(): void {
    const mediator = appRegistry.resolve(AppMediatorToken);

    mediator.register("inventory.reserve", async (request, context) => {
        const reservationId = `rsv_${request.sku}_${context.correlationId.slice(0, 8)}`;
        const reservedUntil = context.timestamp.add({ minutes: 15 });

        await mediator.publish("inventory.reserved", {
            reservationId,
            sku: request.sku,
            quantity: request.quantity,
        });

        return { reservationId, reservedUntil };
    });
}
```

### `feature-b.ts` (Consuming Requests & Subscribing to Events)

```ts
import { appRegistry, AppMediatorToken } from "./registry.js";

export function initCheckoutListeners(): () => void {
    const mediator = appRegistry.resolve(AppMediatorToken);
    return mediator.on("inventory.reserved", (payload) => {
        console.log(`Reserved ${payload.quantity}x ${payload.sku} (${payload.reservationId})`);
    });
}

export async function checkoutItem(sku: string, quantity: number) {
    const mediator = appRegistry.resolve(AppMediatorToken);
    return mediator.send("inventory.reserve", { sku, quantity });
}
```

---

## Variant & Advanced Usage

### Onion-Style Middleware, Timing with `Temporal`, Safe `Unsubscribe`, and `allowOverwrite`

```ts
import { createMediator, type MediatorRequestSpec } from "@co-company/utils/patterns";

interface ReportRequests {
    readonly "reports.generate": MediatorRequestSpec<
        { readonly reportType: "daily" | "monthly" },
        { readonly generatedAt: Temporal.Instant; readonly rows: number }
    >;
}

interface ReportEvents {
    readonly "reports.completed": { readonly reportType: string; readonly durationMs: number };
}

const mediator = createMediator<ReportRequests, ReportEvents>({
    allowOverwrite: true, // Explicit opt-in for hot-reloading or test stubbing
    onEventError: (err, eventName) => {
        console.warn(`Isolated error in "${eventName}":`, err);
    },
});

// Middleware 1: Authorization guard using context.metadata
const removeAuthMw = mediator.use(async (context, _request, next) => {
    if (context.metadata["role"] !== "analyst") {
        throw new Error(`Unauthorized access to "${context.key}"`);
    }
    return next();
});

// Middleware 2: High-resolution duration measurement via Temporal.Instant
const removeTimingMw = mediator.use(async (context, _request, next) => {
    const started = Temporal.Now.instant();
    const response = await next();
    const elapsedNs = Temporal.Now.instant().epochNanoseconds - started.epochNanoseconds;
    context.metadata["durationMs"] = Number(elapsedNs) / 1_000_000;
    return response;
});

// Initial handler registration
const unsubV1 = mediator.register("reports.generate", async (req, ctx) => {
    const rows = req.reportType === "daily" ? 120 : 3_400;
    await mediator.publish("reports.completed", {
        reportType: req.reportType,
        durationMs: Number(ctx.metadata["durationMs"] ?? 0),
    });
    return { generatedAt: ctx.timestamp, rows };
});

// Overwriting handler with v2 (allowed because allowOverwrite: true)
mediator.register("reports.generate", async (_req, ctx) => ({
    generatedAt: ctx.timestamp,
    rows: 999,
}));

// Calling stale unsubV1 will NOT remove v2 because mediator verifies handler identity!
unsubV1();
mediator.has("reports.generate"); // true

// One-time listener + failing listener isolation
mediator.once("reports.completed", () => {
    throw new Error("Transient webhook failure"); // Caught and sent to onEventError
});

const result = await mediator.send(
    "reports.generate",
    { reportType: "daily" },
    { metadata: { role: "analyst" } },
);
console.log(result.rows); // 999

// Tear down middlewares and handlers
removeAuthMw();
removeTimingMw();
mediator.unregister("reports.generate"); // true
mediator.clear();
```
