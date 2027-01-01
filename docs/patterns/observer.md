# Observer (`observer.ts`)

> **Language:** **English** | [Español](./observer.es.md) · [All Patterns](../../src/patterns/README.md)

## Purpose & When to Use

The **Observer** pattern implements a lightweight, zero-dependency reactive stream (`Subject<T>` / `ReadonlyObservable<T>`) with lazy derived operators (`map`, `filter`), automatic upstream attach/detach, completion propagation, and a strongly-typed cross-file channel registry (`ObservableRegistry`).

Use this module when you need:

- **Reactive value streams without heavy dependencies**: push continuous updates (telemetry readings, prices, UI state notifications, job progress) to zero or more subscribers.
- **Composable read-only views**: expose a `ReadonlyObservable<T>` (via `.map()` or `.filter()`, or by typing a `Subject<T>` as `ReadonlyObservable<T>`) so consumers can subscribe without being able to call `.next()` or `.complete()`.
- **Lazy resource management**: derived streams created with `.map()` and `.filter()` only subscribe upstream while they have at least one active subscriber, and automatically unsubscribe upstream when their last subscriber leaves.
- **Cross-file reactive channels**: decouple stream producers and consumers across modules using `createObservableRegistry`.

---

## API Reference

### Exported Types & Interfaces

| Export | Signature / Members | Default | Behavior / Description |
| :--- | :--- | :--- | :--- |
| `Observer<T>` | `(value: T) => void` | — | Subscriber callback invoked synchronously for each emitted value. |
| `Unsubscribe` | `() => void` | — | Idempotent cleanup function returned by `subscribe()` that removes the observer from the stream. |
| `ReadonlyObservable<T>` | `subscribe(observer: Observer<T>): Unsubscribe`<br>`map<U>(project: (value: T) => U): ReadonlyObservable<U>`<br>`filter(predicate: (value: T) => boolean): ReadonlyObservable<T>`<br>`readonly subscriberCount: number` | — | Read-only reactive stream contract without write/completion controls. |
| `Subject<T>` | *Extends `ReadonlyObservable<T>`*:<br>`next(value: T): void`<br>`complete(): void`<br>`readonly completed: boolean` | — | Writable observable that emits values to subscribers and can be permanently completed. |
| `ObservableChannelMap<T>` | `{ readonly [K in keyof T]: unknown }` | — | Type constraint mapping named channel keys to their emitted payload types for `ObservableRegistry`. |
| `ObservableRegistry<TChannels>` | `register(key, subject?): Subject<TChannels[K]>`<br>`get(key): Subject<TChannels[K]>`<br>`subscribe(key, observer): Unsubscribe`<br>`next(key, value): void`<br>`has(key): boolean`<br>`keys(): readonly (keyof TChannels & string)[]`<br>`unregister(key): boolean`<br>`completeAll(): void`<br>`clear(): void` | — | Strongly-typed cross-file registry managing named `Subject` channels. |

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createObservable<T>()` | *(none)* | — | `Subject<T>` | Creates a fresh `Subject<T>` with lazy `map`/`filter` operators and completion propagation down derived pipelines. |
| `createObservableRegistry<TChannels>()` | *(none)* | — | `ObservableRegistry<TChannels>` | Creates a cross-file registry of named `Subject` channels. Channels are lazily initialized on first `get()`, `subscribe()`, or `next()` if not explicitly registered first. |

### `Subject` & `ReadonlyObservable` Member Details

| Member | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `subscribe(observer)` | `observer: Observer<T>` | `Unsubscribe` | Registers `observer` in a `Set` and returns an unsubscribe handle. If the stream is already completed, returns a no-op function without adding the observer. On derived streams, attaches upstream lazily on the first subscriber and detaches when the last subscriber leaves. |
| `map(project)` | `project: (value: T) => U` | `ReadonlyObservable<U>` | Returns a lazy derived stream transforming each emitted value with `project`. Completion of the upstream source propagates to the derived stream. |
| `filter(predicate)` | `predicate: (value: T) => boolean` | `ReadonlyObservable<T>` | Returns a lazy derived stream emitting only values where `predicate(value)` returns `true`. |
| `subscriberCount` | *(getter)* | `number` | Number of active direct subscribers currently attached to this observable. |
| `next(value)` | `value: T` | `void` | Synchronously delivers `value` to a snapshot (`Array.from`) of active observers so unsubscribing mid-emission is safe. No-op after `complete()`. |
| `complete()` | — | `void` | Permanently marks the subject completed, clears all observers, and propagates completion to all active derived streams. Subsequent calls are no-ops. |
| `completed` | *(getter)* | `boolean` | `true` once `complete()` has been called; `false` otherwise. |

### `ObservableRegistry` Method Details

| Method | Parameters | Default | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, subject?)` | `key: K`, `subject?: Subject<TChannels[K]>` | `subject = createObservable<TChannels[K]>()` | `Subject<TChannels[K]>` | Stores the supplied `subject` (or creates a new one) under `key`, replacing any prior entry, and returns it. |
| `get(key)` | `key: K` | — | `Subject<TChannels[K]>` | Returns the existing `Subject` for `key`, or lazily creates, stores, and returns a new one. |
| `subscribe(key, observer)` | `key: K`, `observer: Observer<TChannels[K]>` | — | `Unsubscribe` | Convenience shortcut for `get(key).subscribe(observer)`. |
| `next(key, value)` | `key: K`, `value: TChannels[K]` | — | `void` | Convenience shortcut for `get(key).next(value)`. |
| `has(key)` | `key: K` | — | `boolean` | Returns `true` if a channel has been created or registered under `key`. |
| `keys()` | — | — | `readonly (keyof TChannels & string)[]` | Returns an array of all currently registered channel keys. |
| `unregister(key)` | `key: K` | — | `boolean` | Calls `complete()` on the channel and removes `key`. Returns `true` if removed, `false` if absent. |
| `completeAll()` | — | — | `void` | Calls `complete()` on every registered channel while retaining the keys in the registry. |
| `clear()` | — | — | `void` | Calls `complete()` on every registered channel and removes all keys from the registry. |

---

## Standalone Usage Example

Filtering and projecting sensor temperature readings with automatic cleanup on unsubscribe:

```ts
import { createObservable, type ReadonlyObservable } from "@co-company/utils/patterns";

interface SensorReading {
    readonly sensorId: string;
    readonly celsius: number;
    readonly sampledAt: Temporal.Instant;
}

const rawReadings$ = createObservable<SensorReading>();

// Expose only a read-only derived alert stream (lazy: zero upstream load until subscribed)
const overheatAlerts$: ReadonlyObservable<string> = rawReadings$
    .filter((reading) => reading.celsius >= 80)
    .map(
        (reading) =>
            `[${reading.sampledAt.toString()}] ${reading.sensorId} overheated at ${reading.celsius}°C`,
    );

console.log("Upstream subscribers before subscribe:", rawReadings$.subscriberCount); // 0

const stopAlerts = overheatAlerts$.subscribe((alert) => {
    console.warn(alert);
});

console.log("Upstream subscribers while active:", rawReadings$.subscriberCount); // 1

rawReadings$.next({ sensorId: "rack-a", celsius: 62, sampledAt: Temporal.Now.instant() }); // filtered out
rawReadings$.next({ sensorId: "rack-a", celsius: 86, sampledAt: Temporal.Now.instant() }); // triggers alert

stopAlerts();
// Lazy teardown: removing the last downstream subscriber detaches from rawReadings$
console.log("Upstream subscribers after unsubscribe:", rawReadings$.subscriberCount); // 0

rawReadings$.complete();
console.log("Completed:", rawReadings$.completed); // true
```

---

## Multi-File Registration & Access Example

Coordinate reactive streams across modules with a shared `ObservableRegistry` so producers and consumers never import each other.

### `registry.ts` — Shared Typed Channel Registry

```ts
import { createObservableRegistry } from "@co-company/utils/patterns";

export type TelemetryChannels = {
    readonly "metrics.latency": { readonly route: string; readonly durationMs: number };
    readonly "alerts.critical": { readonly service: string; readonly message: string; readonly at: Temporal.Instant };
};

export const telemetryStreams = createObservableRegistry<TelemetryChannels>();
```

### `feature-a.ts` — Registering Channels & Emitting Values

```ts
import { createObservable } from "@co-company/utils/patterns";
import { telemetryStreams } from "./registry.js";

export function initializeTelemetryChannels(): void {
    // Explicitly register a pre-created Subject (optional; `next`/`subscribe` also auto-create)
    telemetryStreams.register("metrics.latency", createObservable());
}

export function recordRequestLatency(route: string, durationMs: number): void {
    telemetryStreams.next("metrics.latency", { route, durationMs });

    if (durationMs > 1_000) {
        telemetryStreams.next("alerts.critical", {
            service: "api-gateway",
            message: `Slow route ${route} (${durationMs} ms)`,
            at: Temporal.Now.instant(),
        });
    }
}
```

### `feature-b.ts` — Subscribing to Raw & Derived Channels

```ts
import type { Unsubscribe } from "@co-company/utils/patterns";
import { telemetryStreams } from "./registry.js";

export function attachLatencyDashboard(): Unsubscribe {
    // Subscribe to a derived view built from the shared channel Subject
    const slowRequests$ = telemetryStreams
        .get("metrics.latency")
        .filter((metric) => metric.durationMs >= 250)
        .map((metric) => `${metric.route}: ${metric.durationMs}ms`);

    const stopSlow = slowRequests$.subscribe((line) => console.log("Slow:", line));
    const stopCritical = telemetryStreams.subscribe("alerts.critical", (alert) => {
        console.error(`[${alert.at.toString()}] ${alert.service}: ${alert.message}`);
    });

    return () => {
        stopSlow();
        stopCritical();
    };
}
```

---

## Variant / Advanced Usage Example

### Chained Completion Propagation, `unregister()`, `completeAll()`, and Safe Mid-Emission Unsubscribe

Demonstrates how calling `complete()` or `unregister()` cleans up deep `.filter().map()` chains automatically, and how an observer can safely unsubscribe itself during an emission:

```ts
import { createObservableRegistry } from "@co-company/utils/patterns";

type JobChannels = {
    readonly "export.progress": number;
    readonly "import.progress": number;
};

const jobStreams = createObservableRegistry<JobChannels>();

// Build a chained derived pipeline off the shared subject
const milestones$ = jobStreams
    .get("export.progress")
    .filter((pct) => pct % 25 === 0)
    .map((pct) => `${pct}%`);

const seenMilestones: string[] = [];
milestones$.subscribe((label) => {
    seenMilestones.push(label);
});

// One-shot observer that unsubscribes itself during emission (safe because next() snapshots observers)
const unsubOnce = jobStreams.subscribe("export.progress", (pct) => {
    if (pct >= 50) {
        console.log("Halfway reached!");
        unsubOnce();
    }
});

jobStreams.next("export.progress", 25);
jobStreams.next("export.progress", 50);
jobStreams.next("export.progress", 75);

// Unregistering completes the underlying Subject and automatically clears derived subscribers
const removed = jobStreams.unregister("export.progress");
console.log(removed, jobStreams.has("export.progress")); // true, false
console.log("Derived subscriber count after unregister:", milestones$.subscriberCount); // 0
console.log("Milestones collected:", seenMilestones); // ["25%", "50%", "75%"]

// Shutdown all remaining channels without deleting keys, then clear the registry
jobStreams.next("import.progress", 10);
jobStreams.completeAll();
console.log(jobStreams.get("import.progress").completed); // true
jobStreams.clear();
console.log(jobStreams.keys()); // []
```
