# State Machine (`state-machine.ts`)

> **Language:** **English** | [Español](./state-machine.es.md) · [All Patterns](../../src/patterns/README.md)

## Purpose & When to Use

The **State Machine** module provides a strongly-typed functional Finite State Machine (`StateMachine<TState, TEvent, TContext>`) with conditional transition guards, context update actions, TC39 `Temporal.Instant` transition history, reactive transition subscriptions, and a cross-file blueprint registry (`StateMachineRegistry`).

Use this module when you need:

- **Explicit, impossible-to-corrupt lifecycles**: orders, support tickets, payment intents, background jobs, onboarding flows, or connection states where only declared `(state, event)` transitions are valid.
- **Guarded transitions & context transitions**: validate domain preconditions with `guard(context)` and derive updated state context cleanly inside `action(context)`.
- **Auditable transition timelines**: every successful transition appends a `StateTransitionRecord` stamped with `Temporal.Now.instant()` and notifies all active subscribers.
- **Reusable cross-file blueprints**: register a state machine blueprint once in one feature module and instantiate independent, entity-specific machine instances (with custom `initial` state or `context` overrides) from any other module via `createStateMachineRegistry`.

---

## API Reference

### Exported Types & Interfaces

| Export | Signature / Members | Default | Behavior / Description |
| :--- | :--- | :--- | :--- |
| `StateTransitionConfig<TState extends string, TContext>` | `{ readonly target: TState; readonly guard?: (context: Readonly<TContext>) => boolean; readonly action?: (context: TContext) => TContext \| void }` | `guard = undefined`, `action = undefined` | Detailed transition definition. `guard` blocks the transition when returning `false`. `action` receives a shallow copy `{ ...currentContext }` and, if it returns a non-`undefined` value, replaces `context` with it. |
| `TransitionTarget<TState extends string, TContext>` | `TState \| StateTransitionConfig<TState, TContext>` | — | Shorthand target state string (no guard or action) or a full `StateTransitionConfig` object. |
| `StateMachineConfig<TState, TEvent, TContext = Record<string, unknown>>` | `{ readonly initial: TState; readonly context?: TContext; readonly transitions: Readonly<Record<TState, Partial<Record<TEvent, TransitionTarget<TState, TContext>>>>> }` | `context = {} as TContext` | Declarative blueprint defining initial state, optional initial context (shallow-copied at creation and on `reset()`), and allowed transitions per state. |
| `StateTransitionRecord<TState, TEvent>` | `{ readonly from: TState; readonly to: TState; readonly event: TEvent; readonly timestamp: Temporal.Instant }` | — | Immutable transition audit entry appended to `history` and passed to `subscribe` listeners. |
| `StateMachine<TState, TEvent, TContext = Record<string, unknown>>` | `readonly state: TState`<br>`readonly context: Readonly<TContext>`<br>`readonly history: readonly StateTransitionRecord<TState, TEvent>[]`<br>`can(event: TEvent): boolean`<br>`send(event: TEvent): { readonly changed: boolean; readonly state: TState; readonly context: Readonly<TContext> }`<br>`subscribe(listener): Unsubscribe`<br>`reset(): void` | — | Running state machine instance with guarded transitions, context, history, and subscriptions. |
| `StateMachineSpec<TState = string, TEvent = string, TContext = Record<string, unknown>>` | `{ readonly state: TState; readonly event: TEvent; readonly context: TContext }` | `TState = string`, `TEvent = string`, `TContext = Record<string, unknown>` | Declares the state union, event union, and context type for a named blueprint in `StateMachineMap`. |
| `StateMachineMap<T>` | `{ readonly [K in keyof T]: StateMachineSpec }` | — | Type constraint mapping string blueprint keys to their `StateMachineSpec` definitions for `StateMachineRegistry`. |
| `CreateStateMachineRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined }` | `allowOverwrite = true` | Configuration for `createStateMachineRegistry`. When `false`, re-registering an existing blueprint key throws an `Error`. |
| `StateMachineRegistry<TMachines>` | `register(key, config): StateMachineRegistry<TMachines>`<br>`create(key, overrides?): StateMachine<...>`<br>`has(key): boolean`<br>`keys(): readonly (keyof TMachines & string)[]`<br>`unregister(key): boolean`<br>`clear(): void` | — | Cross-file registry storing reusable `StateMachineConfig` blueprints that instantiate isolated `StateMachine` instances on demand. |

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createStateMachine<TState, TEvent, TContext>(config)` | `config: StateMachineConfig<TState, TEvent, TContext>` | `config.context = {} as TContext` | `StateMachine<TState, TEvent, TContext>` | Creates a functional finite state machine using `Object.hasOwn` lookups (prototype-pollution safe), guards, context actions, `Temporal.Instant` history, and subscriptions. |
| `createStateMachineRegistry<TMachines>(options?)` | `options?: CreateStateMachineRegistryOptions` | `options = {}` (`allowOverwrite = true`) | `StateMachineRegistry<TMachines>` | Creates a cross-file registry of reusable `StateMachineConfig` blueprints. |

### `StateMachine` Member Details

| Member | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `state` | *(getter)* | `TState` | Current active state. |
| `context` | *(getter)* | `Readonly<TContext>` | Current context object. |
| `history` | *(getter)* | `readonly StateTransitionRecord<TState, TEvent>[]` | Chronological log of all completed transitions with `Temporal.Instant` timestamps. |
| `can(event)` | `event: TEvent` | `boolean` | Returns `true` if `event` has an own transition from the current `state` and its optional `guard(context)` passes; `false` otherwise. |
| `send(event)` | `event: TEvent` | `{ readonly changed: boolean; readonly state: TState; readonly context: Readonly<TContext> }` | Evaluates transition + guard. If invalid or blocked, returns `{ changed: false, state, context }`. Otherwise runs optional `action({ ...currentContext })`, updates `context` if `action` returned a non-`undefined` value, transitions `state`, appends a `Temporal.Now.instant()` record to `history`, notifies a snapshot of subscribers, and returns `{ changed: true, state, context }`. |
| `subscribe(listener)` | `listener: (record: StateTransitionRecord<TState, TEvent>, context: Readonly<TContext>) => void` | `Unsubscribe` | Registers a transition listener and returns an unsubscribe cleanup function. |
| `reset()` | — | `void` | Restores `state` to `config.initial`, shallow-copies original `config.context`, and clears `history`. Active subscribers remain attached. |

### `StateMachineRegistry` Method Details

| Method | Parameters | Default | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, config)` | `key: K`, `config: StateMachineConfig<...>` | — | `StateMachineRegistry<TMachines>` | Stores the blueprint under `key` and returns the registry for chaining. Throws `Error` if `allowOverwrite` is `false` and `key` is already registered. |
| `create(key, overrides?)` | `key: K`, `overrides?: { readonly initial?: TState \| undefined; readonly context?: Partial<TContext> \| undefined }` | `overrides = undefined` | `StateMachine<...>` | Instantiates a fresh, independent `StateMachine` from blueprint `key`. Shallow-merges `overrides.context` onto `config.context` and uses `overrides.initial ?? config.initial`. Throws `Error` if `key` is not registered. |
| `has(key)` | `key: K` | — | `boolean` | Returns `true` if a blueprint exists for `key`. |
| `keys()` | — | — | `readonly (keyof TMachines & string)[]` | Returns an array of all registered blueprint keys. |
| `unregister(key)` | `key: K` | — | `boolean` | Removes blueprint `key`. Returns `true` if removed, `false` otherwise. |
| `clear()` | — | — | `void` | Removes all registered blueprints. |

---

## Standalone Usage Example

Modeling an order approval lifecycle with guards, context updates, subscriptions, and `Temporal.Instant` history:

```ts
import { createStateMachine } from "@co-company/utils/patterns";

type OrderState = "draft" | "submitted" | "approved" | "rejected";
type OrderEvent = "SUBMIT" | "APPROVE" | "REJECT" | "REOPEN";
type OrderContext = {
    readonly itemCount: number;
    readonly attempts: number;
    readonly lastDecisionAt?: Temporal.Instant;
};

const orderMachine = createStateMachine<OrderState, OrderEvent, OrderContext>({
    initial: "draft",
    context: { itemCount: 3, attempts: 0 },
    transitions: {
        draft: {
            SUBMIT: {
                target: "submitted",
                guard: (ctx) => ctx.itemCount > 0,
                action: (ctx) => ({ ...ctx, attempts: ctx.attempts + 1 }),
            },
        },
        submitted: {
            APPROVE: {
                target: "approved",
                action: (ctx) => ({ ...ctx, lastDecisionAt: Temporal.Now.instant() }),
            },
            REJECT: {
                target: "rejected",
                action: (ctx) => ({ ...ctx, lastDecisionAt: Temporal.Now.instant() }),
            },
        },
        rejected: {
            REOPEN: "draft", // Shorthand target without guard or action
        },
        approved: {},
    },
});

const stopLogging = orderMachine.subscribe((record, ctx) => {
    console.log(
        `[${record.timestamp.toString()}] ${record.from} --(${record.event})--> ${record.to} (attempts=${ctx.attempts})`,
    );
});

console.log(orderMachine.can("SUBMIT")); // true
console.log(orderMachine.can("APPROVE")); // false

const submitResult = orderMachine.send("SUBMIT");
console.log(submitResult.changed, submitResult.state, submitResult.context.attempts); // true, "submitted", 1

orderMachine.send("APPROVE");
console.log(orderMachine.history.length); // 2
console.log(orderMachine.history[0]?.timestamp instanceof Temporal.Instant); // true

stopLogging();
orderMachine.reset();
console.log(orderMachine.state, orderMachine.context.attempts, orderMachine.history.length); // "draft", 0, 0
```

---

## Multi-File Registration & Access Example

Register reusable workflow blueprints once and create isolated entity-level state machines across independent feature modules using `createStateMachineRegistry`.

### `registry.ts` — Shared State Machine Blueprint Registry

```ts
import {
    createStateMachineRegistry,
    type StateMachineSpec,
} from "@co-company/utils/patterns";

export type JobContext = {
    readonly jobId: string;
    readonly retries: number;
    readonly maxRetries: number;
};

export type WorkflowMachines = {
    readonly "export.job": StateMachineSpec<
        "queued" | "running" | "completed" | "failed",
        "START" | "SUCCEED" | "FAIL" | "RETRY",
        JobContext
    >;
};

export const workflowRegistry = createStateMachineRegistry<WorkflowMachines>({
    allowOverwrite: false,
});
```

### `feature-a.ts` — Registering Workflow Blueprints

```ts
import { workflowRegistry } from "./registry.js";

export function registerWorkflowBlueprints(): void {
    workflowRegistry.register("export.job", {
        initial: "queued",
        context: { jobId: "unassigned", retries: 0, maxRetries: 2 },
        transitions: {
            queued: { START: "running" },
            running: {
                SUCCEED: "completed",
                FAIL: "failed",
            },
            failed: {
                RETRY: {
                    target: "running",
                    guard: (ctx) => ctx.retries < ctx.maxRetries,
                    action: (ctx) => ({ ...ctx, retries: ctx.retries + 1 }),
                },
            },
            completed: {},
        },
    });
}
```

### `feature-b.ts` — Creating Independent Entity Machines

```ts
import { workflowRegistry } from "./registry.js";

export function runExportJob(jobId: string): void {
    // Each job gets its own isolated instance with merged per-entity context overrides
    const job = workflowRegistry.create("export.job", {
        context: { jobId, maxRetries: 3 },
    });

    job.send("START");
    job.send("FAIL");

    if (job.can("RETRY")) {
        job.send("RETRY"); // retries becomes 1
    }

    job.send("SUCCEED");
    console.log(`Job ${job.context.jobId} finished in state "${job.state}" after ${job.history.length} transitions`);
}
```

---

## Variant / Advanced Usage Example

### Hydrating Existing Entities with `initial` Overrides, Guard Rejection, `Temporal.Instant` Durations, `allowOverwrite: false`, and `unregister()`

Demonstrates rehydrating a persisted entity into an intermediate state, measuring step durations with `Temporal.Instant`, protecting against duplicate blueprint registration, and removing a retired workflow:

```ts
import {
    createStateMachineRegistry,
    type StateMachineSpec,
} from "@co-company/utils/patterns";

type TicketContext = {
    readonly ticketId: string;
    readonly assignee: string | null;
};

type SupportMachines = {
    readonly ticket: StateMachineSpec<
        "open" | "triaged" | "resolved" | "closed",
        "ASSIGN" | "RESOLVE" | "CLOSE",
        TicketContext
    >;
};

const machines = createStateMachineRegistry<SupportMachines>({ allowOverwrite: false });

machines.register("ticket", {
    initial: "open",
    context: { ticketId: "", assignee: null },
    transitions: {
        open: {
            ASSIGN: {
                target: "triaged",
                guard: (ctx) => ctx.assignee !== null,
            },
        },
        triaged: { RESOLVE: "resolved" },
        resolved: { CLOSE: "closed" },
        closed: {},
    },
});

// 1. Duplicate registration throws when `allowOverwrite: false`
try {
    machines.register("ticket", {
        initial: "open",
        transitions: { open: {}, triaged: {}, resolved: {}, closed: {} },
    });
} catch (error) {
    console.warn((error as Error).message); // State machine "ticket" is already registered
}

// 2. Guard rejects transition cleanly without throwing or mutating history
const unassigned = machines.create("ticket", { context: { ticketId: "T-10" } });
const blocked = unassigned.send("ASSIGN");
console.log(blocked.changed, blocked.state, unassigned.history.length); // false, "open", 0

// 3. Rehydrate a ticket loaded from a database already in "triaged" state
const rehydrated = machines.create("ticket", {
    initial: "triaged",
    context: { ticketId: "T-42", assignee: "agent-7" },
});
rehydrated.send("RESOLVE");
rehydrated.send("CLOSE");

const [firstStep, lastStep] = [rehydrated.history[0]!, rehydrated.history[rehydrated.history.length - 1]!];
const elapsedNs = lastStep.timestamp.since(firstStep.timestamp).total({ unit: "nanoseconds" });
console.log(`T-42 resolved->closed duration: ${elapsedNs} ns`);

// 4. Unregister a deprecated workflow blueprint
console.log(machines.unregister("ticket"), machines.has("ticket")); // true, false
```
