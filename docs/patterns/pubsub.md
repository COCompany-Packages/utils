# Pub/Sub & Domain Event Bus (`pubsub.ts`)

> **Language:** **English** | [Español](./pubsub.es.md) · [All Patterns](../../src/patterns/README.md)

## Purpose & When to Use

The **Pub/Sub** module offers two complementary event-driven architectures with full error isolation and zero external dependencies:

1. **Strongly-typed Event Emitter (`createEventEmitter` & `createEventBusRegistry`)**: lightweight topic-based publish/subscribe with `on`, `once`, `off`, synchronous `emit`, concurrent awaited `emitAsync`, and isolated error handling (`onError`).
2. **Structured Domain Events (`DomainEvent`, `BaseEvent`, `IEventBus`, `InMemoryEventBus`)**: DDD-oriented event envelope carrying an auto-generated UUID `eventId`, schema `version`, `Temporal.Now.instant().toString()` `occurredAt`, and optional `correlationId` / `tenantId`.

Use this module when you need:

- **Decoupled 1-to-N notifications**: broadcast events across application layers (auth, billing, UI notifications) where publishers do not know how many subscribers exist.
- **Fault isolation between listeners**: both `emit`/`emitAsync` and `InMemoryEventBus.publish` catch synchronous exceptions and asynchronous promise rejections per listener so a failing subscriber never blocks sibling subscribers.
- **Multi-domain event buses**: group strongly-typed emitters by bounded context (e.g., `"auth"`, `"billing"`, `"ui"`) across files with `createEventBusRegistry`.
- **Auditable domain events**: emit versioned, timestamped, multi-tenant events conforming to `DomainEvent<TPayload>` via `BaseEvent` and `InMemoryEventBus`.

---

## API Reference

### Exported Types & Interfaces

| Export | Signature / Members | Default | Behavior / Description |
| :--- | :--- | :--- | :--- |
| `EventMap` | `Record<string, unknown>` | — | Base constraint mapping event names to their payload types. Prefer `type` aliases (not `interface`) when declaring event maps for strict compatibility. |
| `TypedEventListener<TPayload>` | `(payload: TPayload) => void \| Promise<void>` | — | Synchronous or asynchronous listener callback for `TypedEventEmitter`. |
| `TypedEventEmitter<TEvents>` | `on(event, listener): Unsubscribe`<br>`once(event, listener): Unsubscribe`<br>`off(event, listener): void`<br>`emit(event, payload): void`<br>`emitAsync(event, payload): Promise<void>`<br>`listenerCount(event): number`<br>`clear(): void` | — | Strongly-typed publish/subscribe event emitter with error isolation. |
| `CreateEventEmitterOptions` | `{ readonly onError?: (error: unknown, eventName: string) => void }` | `onError = undefined` | Optional error handler invoked whenever a listener throws synchronously or returns a rejected promise. |
| `DomainEvent<TPayload = unknown>` | `{ readonly eventId: string; readonly eventName: string; readonly version: number; readonly payload: TPayload; readonly occurredAt: string; readonly correlationId?: string; readonly tenantId?: string }` | `TPayload = unknown` | Standard immutable envelope for structured domain events. |
| `EventHandler<TPayload = unknown>` | `(event: DomainEvent<TPayload>) => Promise<void> \| void` | `TPayload = unknown` | Handler callback subscribed to a named domain event on an `IEventBus`. |
| `IEventBus` | `publish<T>(event: DomainEvent<T>): Promise<void>`<br>`subscribe<T>(eventName: string, handler: EventHandler<T>): void`<br>`unsubscribe<T>(eventName: string, handler: EventHandler<T>): void` | — | Transport-agnostic domain event bus interface implemented by `InMemoryEventBus`. |
| `InMemoryEventBusOptions` | `{ readonly onError?: (error: unknown, event: DomainEvent) => void }` | `onError = undefined` | Optional error isolation callback for `InMemoryEventBus.publish()`. |
| `EventBusChannelMap<T>` | `{ readonly [K in keyof T]: EventMap }` | — | Type constraint mapping named bus keys (e.g., `"auth"`, `"billing"`) to their `EventMap` definitions for `EventBusRegistry`. |
| `EventBusRegistry<TBuses>` | `register(key, emitter?): TypedEventEmitter<TBuses[K]>`<br>`get(key): TypedEventEmitter<TBuses[K]>`<br>`has(key): boolean`<br>`keys(): readonly (keyof TBuses & string)[]`<br>`unregister(key): boolean`<br>`clear(): void` | — | Strongly-typed cross-file registry of named `TypedEventEmitter` buses. |

### Exported Classes

| Class | Constructor / Members | Defaults | Behavior |
| :--- | :--- | :--- | :--- |
| `BaseEvent<TPayload = unknown>` *(abstract, implements `DomainEvent<TPayload>`)* | `abstract readonly eventName: string`<br>`constructor(payload: TPayload, meta?: { readonly version?: number; readonly correlationId?: string; readonly tenantId?: string; readonly occurredAt?: string })` | `eventId = generateUuid()`<br>`version = 1`<br>`occurredAt = Temporal.Now.instant().toString()`<br>`correlationId = undefined`<br>`tenantId = undefined` | Abstract base class for concrete domain events. Automatically populates `eventId` and ISO `occurredAt` using TC39 `Temporal.Now.instant()`. Only assigns `correlationId` and `tenantId` when defined. |
| `InMemoryEventBus` *(implements `IEventBus`)* | `constructor(options?: InMemoryEventBusOptions)`<br>`publish<T>(event: DomainEvent<T>): Promise<void>`<br>`subscribe<T>(eventName: string, handler: EventHandler<T>): void`<br>`unsubscribe<T>(eventName: string, handler: EventHandler<T>): void` | `options = {}` (`onError = undefined`) | In-process `IEventBus`. `publish()` executes all handlers subscribed to `event.eventName` concurrently via `Promise.allSettled()`, routing any thrown or rejected error to `options.onError(error, event)`. `unsubscribe()` deletes empty handler sets automatically. |

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createEventEmitter<TEvents>(options?)` | `options?: CreateEventEmitterOptions` | `options = {}` (`onError = undefined`) | `TypedEventEmitter<TEvents>` | Creates a strongly-typed Pub/Sub event emitter. |
| `createEventBusRegistry<TBuses>(defaultOptions?)` | `defaultOptions?: CreateEventEmitterOptions` | `defaultOptions = {}` | `EventBusRegistry<TBuses>` | Creates a cross-file registry of named `TypedEventEmitter` instances that inherit `defaultOptions` when lazily created or registered without an explicit emitter. |

### `TypedEventEmitter` Method Details

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `on(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | `Unsubscribe` | Registers `listener` in a `Set` for `event` and returns an `Unsubscribe` function calling `off(event, listener)`. |
| `once(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | `Unsubscribe` | Wraps `listener` so it automatically unregisters *before* invoking `listener`. Can also be cancelled prior to firing via the returned `Unsubscribe` OR via `off(event, listener)` using the original listener reference. |
| `off(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | `void` | Removes `listener` (and any `once` wrappers mapped to that original listener) from `event`, pruning empty maps/sets. |
| `emit(event, payload)` | `event: K`, `payload: TEvents[K]` | `void` | Dispatches synchronously over a snapshot of listeners. Catches synchronous throws AND attaches `.catch()` to thenable/promise return values, forwarding errors to `options.onError(error, String(event))`. |
| `emitAsync(event, payload)` | `event: K`, `payload: TEvents[K]` | `Promise<void>` | Runs all listeners concurrently via `Promise.allSettled()`, awaiting every listener and routing failures to `options.onError(error, String(event))`. |
| `listenerCount(event)` | `event: K` | `number` | Returns the current number of active listeners registered for `event`. |
| `clear()` | — | `void` | Removes all listeners and `once` wrapper mappings for all events. |

### `EventBusRegistry` Method Details

| Method | Parameters | Default | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, emitter?)` | `key: K`, `emitter?: TypedEventEmitter<TBuses[K]>` | `emitter = createEventEmitter(defaultOptions)` | `TypedEventEmitter<TBuses[K]>` | Registers the provided `emitter` (or creates a new one using `defaultOptions`) under `key` and returns it. |
| `get(key)` | `key: K` | — | `TypedEventEmitter<TBuses[K]>` | Returns the bus stored at `key`, or lazily creates, stores, and returns one using `defaultOptions`. |
| `has(key)` | `key: K` | — | `boolean` | Returns `true` if a bus exists for `key`. |
| `keys()` | — | — | `readonly (keyof TBuses & string)[]` | Returns all currently registered bus keys. |
| `unregister(key)` | `key: K` | — | `boolean` | Clears all listeners on the bus at `key` and deletes it. Returns `true` if found, `false` otherwise. |
| `clear()` | — | — | `void` | Clears every registered bus and empties the registry. |

---

## Standalone Usage Example

Using `createEventEmitter` with `on`, `once`, `off`, `emitAsync`, and listener error isolation:

```ts
import { createEventEmitter } from "@co-company/utils/patterns";

type CheckoutEvents = {
    readonly "cart.updated": { readonly cartId: string; readonly itemCount: number };
    readonly "order.paid": { readonly orderId: string; readonly totalCents: number; readonly paidAt: string };
};

const errors: string[] = [];
const emitter = createEventEmitter<CheckoutEvents>({
    onError: (err, eventName) => {
        errors.push(`${eventName}: ${(err as Error).message}`);
    },
});

const stopCartSync = emitter.on("cart.updated", ({ cartId, itemCount }) => {
    console.log(`Cart ${cartId} now has ${itemCount} item(s)`);
});

// One-time listener (auto-unregisters before executing)
emitter.once("order.paid", async ({ orderId, totalCents }) => {
    console.log(`Sending receipt for ${orderId} ($${(totalCents / 100).toFixed(2)})`);
});

// Faulty listener will be isolated and reported to `onError`
emitter.on("order.paid", async () => {
    throw new Error("Analytics webhook timed out");
});

emitter.emit("cart.updated", { cartId: "c-42", itemCount: 3 });

await emitter.emitAsync("order.paid", {
    orderId: "ord-9001",
    totalCents: 12_900,
    paidAt: Temporal.Now.instant().toString(),
});

console.log("Remaining order.paid listeners:", emitter.listenerCount("order.paid")); // 1 (once removed itself)
console.log("Isolated errors:", errors); // ["order.paid: Analytics webhook timed out"]

stopCartSync();
emitter.clear();
```

---

## Multi-File Registration & Access Example

Organize typed domain-scoped event buses across modules using `createEventBusRegistry`.

### `registry.ts` — Shared Multi-Bus Registry

```ts
import { createEventBusRegistry } from "@co-company/utils/patterns";

export type AppEventBuses = {
    readonly auth: {
        readonly "session.created": { readonly userId: string; readonly issuedAt: string };
        readonly "session.revoked": { readonly userId: string; readonly reason: string };
    };
    readonly billing: {
        readonly "invoice.settled": { readonly invoiceId: string; readonly amountCents: number };
    };
};

export const eventBuses = createEventBusRegistry<AppEventBuses>({
    onError: (error, eventName) => {
        console.error(`[EventBus:${eventName}] Listener failure:`, error);
    },
});
```

### `feature-a.ts` — Registering Bus & Publishing Events

```ts
import { createEventEmitter } from "@co-company/utils/patterns";
import { eventBuses } from "./registry.js";

export function configureBillingBus(): void {
    // Optionally register a dedicated emitter with custom error routing for billing
    eventBuses.register(
        "billing",
        createEventEmitter({
            onError: (err, eventName) => console.error(`[BillingAlert:${eventName}]`, err),
        }),
    );
}

export async function completeUserLogin(userId: string): Promise<void> {
    // `get("auth")` lazily initializes the "auth" bus using registry `defaultOptions`
    await eventBuses.get("auth").emitAsync("session.created", {
        userId,
        issuedAt: Temporal.Now.instant().toString(),
    });
}
```

### `feature-b.ts` — Subscribing Across Modules

```ts
import type { Unsubscribe } from "@co-company/utils/patterns";
import { eventBuses } from "./registry.js";

export function subscribeAuditListeners(): Unsubscribe {
    const offSession = eventBuses.get("auth").on("session.created", ({ userId, issuedAt }) => {
        console.log(`Audit: user ${userId} signed in at ${issuedAt}`);
    });

    const offInvoice = eventBuses.get("billing").on("invoice.settled", ({ invoiceId, amountCents }) => {
        console.log(`Audit: invoice ${invoiceId} settled for ${amountCents} cents`);
    });

    return () => {
        offSession();
        offInvoice();
    };
}
```

---

## Variant / Advanced Usage Example

### Structured Domain Events (`BaseEvent` + `InMemoryEventBus`) & Cancelling `once()` via `off()`

Combine DDD `BaseEvent` subclasses and `InMemoryEventBus` with multi-tenant metadata (`version`, `correlationId`, `tenantId`) alongside early cancellation of a `once` listener using `off()`:

```ts
import {
    BaseEvent,
    InMemoryEventBus,
    createEventEmitter,
    type DomainEvent,
    type EventHandler,
} from "@co-company/utils/patterns";

interface ShipmentDispatchedPayload {
    readonly shipmentId: string;
    readonly carrier: string;
}

class ShipmentDispatchedEvent extends BaseEvent<ShipmentDispatchedPayload> {
    public readonly eventName = "logistics.shipment.dispatched";
}

const domainBus = new InMemoryEventBus({
    onError: (error, event: DomainEvent) => {
        console.error(
            `Handler failed for ${event.eventName} (id=${event.eventId}, tenant=${event.tenantId ?? "n/a"}):`,
            error,
        );
    },
});

const notifyCustomer: EventHandler<ShipmentDispatchedPayload> = async (event) => {
    console.log(
        `[${event.occurredAt}] v${event.version} (${event.correlationId}): Shipment ${event.payload.shipmentId} via ${event.payload.carrier}`,
    );
};

domainBus.subscribe<ShipmentDispatchedPayload>("logistics.shipment.dispatched", notifyCustomer);

await domainBus.publish(
    new ShipmentDispatchedEvent(
        { shipmentId: "shp-77", carrier: "DHL" },
        { version: 2, correlationId: "corr-401", tenantId: "tenant-acme" },
    ),
);

domainBus.unsubscribe("logistics.shipment.dispatched", notifyCustomer);

// Early cancellation of a `once` listener via `off()` using the original callback reference
const uiEmitter = createEventEmitter<{ readonly "modal.close": { readonly id: string } }>();
const onClose = ({ id }: { readonly id: string }) => console.log("Closed:", id);

uiEmitter.once("modal.close", onClose);
uiEmitter.off("modal.close", onClose); // Removes the wrapped once listener before it ever fires
console.log("Listeners left:", uiEmitter.listenerCount("modal.close")); // 0
```
