> **Language:** **English** | [Español](./polling.es.md) · [Package README](../../README.md)

# Adaptive Polling (`@co-company/utils/polling`)

Low-power adaptive polling state machine with dual waiting/active intervals, capped exponential error backoff, in-flight request deduplication, generation-based race protection, and optional Page Visibility API pause/resume.

```ts
import {
    AdaptivePoller,
    type PollOutcome,
    type AdaptivePollerOptions,
} from "@co-company/utils/polling";
```

---

## Overview & When to Use It

Naive `setInterval` polling wastes battery and hammers APIs: it overlaps slow requests, keeps firing in background browser tabs, polls just as aggressively when resources are idle or healthy, and retries immediately during outages.

`AdaptivePoller` solves each of these problems in a single zero-dependency class:

- **Adaptive intervals:** Polls faster while `"waiting"` for readiness/recovery (default `5000` ms) and relaxes when `"active"` or `"live"` (default `35000` ms).
- **Clean termination:** Returning `"stop"` from `onTick` stops the poller and detaches listeners automatically.
- **Exponential error backoff:** Caught exceptions trigger `min(maxBackoffMs, errorBaseIntervalMs * 2^(consecutiveErrors - 1))` without unhandled promise rejections.
- **In-flight deduplication:** Overlapping `triggerNow()` or `start(true)` calls coalesce into a single follow-up tick once the active request finishes.
- **Stale-tick protection:** An internal `generation` counter ensures responses resolving after `stop()`, `start()`, or `destroy()` never reschedule timers or overwrite state.
- **Page Visibility integration:** Pass `doc: document` in browsers to pause automatically when a tab is hidden and refresh immediately when it becomes visible again.

### When to Use It

- **Job / export status tracking:** Poll quickly while a background job is queued or running (`"waiting"`), then slow down or `"stop"` once completed.
- **Live dashboards & health banners:** Maintain low-overhead freshness checks that pause in background tabs and report countdown seconds via `onNextDelayChange`.
- **Reconnection loops:** Recover smoothly from transient server outages with capped exponential backoff.

### When Not to Use It

- For **server-push updates** where sub-second latency matters (prefer WebSockets or Server-Sent Events, using `AdaptivePoller` only as a fallback).
- For **one-shot retry loops** around a single async operation (use `retry` from `@co-company/utils/patterns` or `fetchWithRetry` from `@co-company/utils/http`).

---

## API Reference

### Summary

| Export | Kind | Purpose |
| :--- | :--- | :--- |
| `PollOutcome` | `type` | Desired next polling state returned by `onTick`. |
| `AdaptivePollerOptions` | `interface` | Intervals, backoff caps, optional `Document`, tick callback, and delay observer. |
| `AdaptivePoller` | `class` | Stateful polling controller with visibility pause/resume and deduplication. |

---

### Types & Interfaces

#### `PollOutcome`

```ts
export type PollOutcome = "active" | "waiting" | "live" | "stop";
```

| Value | Effect After Tick |
| :--- | :--- |
| `"waiting"` | Schedules the next tick after `waitingIntervalMs`. |
| `"active"` | Schedules the next tick after `activeIntervalMs`. |
| `"live"` | Alias for `"active"`; schedules the next tick after `activeIntervalMs`. |
| `"stop"` | Calls `stop()`, clears timers, detaches visibility listeners, and notifies `onNextDelayChange(null)`. |

#### `AdaptivePollerOptions`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `waitingIntervalMs` | `number \| undefined` | `5000` | Delay (ms) between ticks while waiting for readiness or recovery. |
| `activeIntervalMs` | `number \| undefined` | `35000` | Relaxed delay (ms) while `"active"` or `"live"`. Takes precedence over `liveIntervalMs`. |
| `liveIntervalMs` | `number \| undefined` | `undefined` | Backwards-compatibility alias for `activeIntervalMs` (used only when `activeIntervalMs` is `undefined`). |
| `errorBaseIntervalMs` | `number \| undefined` | `5000` | Base delay (ms) for exponential error backoff. |
| `maxBackoffMs` | `number \| undefined` | `60000` | Maximum delay cap (ms) for exponential error backoff. |
| `doc` | `Pick<Document, "visibilityState" \| "addEventListener" \| "removeEventListener"> \| null \| undefined` | `null` | Optional `Document`-like target enabling automatic `visibilitychange` pause/resume. Omit or pass `null` for SSR/Node. |
| `onTick` | `() => Promise<PollOutcome>` | — | Required async poll callback returning the next desired `PollOutcome`. Thrown errors are caught internally and trigger backoff. |
| `onNextDelayChange` | `((seconds: number \| null) => void) \| undefined` | `undefined` | Optional observer notified with `Math.max(1, Math.round(delayMs / 1000))` when a tick is scheduled, or `null` when paused/stopped/destroyed. |

---

### Class: `AdaptivePoller`

#### Constructor

```ts
new AdaptivePoller(options: AdaptivePollerOptions)
```

Stores configuration using `options.activeIntervalMs ?? options.liveIntervalMs ?? 35_000`. Does **not** start polling or attach event listeners until `start()`, `triggerNow()`, or `switchToWaiting()` is called.

#### Properties

| Property | Type | Access | Description |
| :--- | :--- | :--- | :--- |
| `isRunning` | `boolean` | Getter (read-only) | Returns `true` when active and not permanently destroyed (`active && !destroyed`). Becomes `false` after `stop()`, `destroy()`, or when `onTick` returns `"stop"`. |

#### Methods

| Method | Signature | Description |
| :--- | :--- | :--- |
| `start` | `start(immediate = true, initialState: Exclude<PollOutcome, "stop"> = "waiting"): void` | Starts polling, increments the internal generation counter, resets `rerunRequested` and `consecutiveErrors`, and attaches the visibility listener (if `doc` is set). If `doc.visibilityState === "hidden"`, emits `onNextDelayChange(null)` without running. When `immediate` is `true`, runs immediately (or queues a rerun if in flight); otherwise schedules using `initialState`. No-op if destroyed. |
| `triggerNow` | `triggerNow(): void` | Ensures polling is active, resets `consecutiveErrors = 0`, cancels any pending timer, attaches the visibility listener, and executes a tick immediately (or sets `rerunRequested = true` if one is already in flight). No-op if destroyed. |
| `switchToWaiting` | `switchToWaiting(immediate = true): void` | Switches to waiting cadence. If not active, delegates to `start(immediate, "waiting")`. Otherwise clears any pending timer, returns early if hidden, and either calls `triggerNow()` (`immediate = true`) or schedules `waitingIntervalMs`. No-op if destroyed. |
| `stop` | `stop(): void` | Increments `generation` (invalidating any in-flight tick), marks inactive, resets `rerunRequested` and `consecutiveErrors`, clears the pending timer, detaches the `visibilitychange` listener, and calls `onNextDelayChange?.(null)`. Can be restarted later with `start()`. |
| `destroy` | `destroy(): void` | Permanently disables the poller (`destroyed = true`) and calls `stop()`. Subsequent calls to `start()`, `triggerNow()`, or `switchToWaiting()` are no-ops. |

#### Error Backoff Formula

When `onTick()` rejects or throws (for the current generation):

$$\text{backoffMs} = \min\big(\text{maxBackoffMs},\ \text{errorBaseIntervalMs} \times 2^{\text{consecutiveErrors} - 1}\big)$$

With the default values (`errorBaseIntervalMs = 5000`, `maxBackoffMs = 60000`), consecutive failures wait: **5 s → 10 s → 20 s → 40 s → 60 s → 60 s ...** A successful tick resets `consecutiveErrors` back to `0`.

---

## Examples

### 1. Quick Start — Polling a Report Export Job Until Complete

```ts
import { AdaptivePoller } from "@co-company/utils/polling";

interface ExportStatusResponse {
    readonly state: "queued" | "processing" | "ready" | "failed";
    readonly downloadUrl?: string;
}

export function watchExportJob(
    jobId: string,
    onReady: (url: string) => void,
    onNextCheckIn?: (seconds: number | null) => void,
): AdaptivePoller {
    const poller = new AdaptivePoller({
        waitingIntervalMs: 3_000,
        activeIntervalMs: 30_000,
        errorBaseIntervalMs: 2_000,
        maxBackoffMs: 30_000,
        doc: typeof document !== "undefined" ? document : null,
        onNextDelayChange: onNextCheckIn,
        onTick: async () => {
            const res = await fetch(`/api/exports/${encodeURIComponent(jobId)}`);
            if (!res.ok) {
                throw new Error(`Export status HTTP ${res.status}`);
            }
            const status = (await res.json()) as ExportStatusResponse;

            if (status.state === "ready" && status.downloadUrl) {
                onReady(status.downloadUrl);
                return "stop";
            }
            if (status.state === "failed") {
                return "stop";
            }
            return "waiting";
        },
    });

    poller.start(true, "waiting");
    return poller;
}
```

### 2. Switching Between Active & Waiting Cadences with Manual Refresh

```ts
import { AdaptivePoller } from "@co-company/utils/polling";

let lastCheckedAt = Temporal.Now.instant().toString();

const streamPoller = new AdaptivePoller({
    waitingIntervalMs: 4_000,
    activeIntervalMs: 40_000,
    doc: typeof document !== "undefined" ? document : null,
    onTick: async () => {
        const res = await fetch("/api/stream/status");
        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as { readonly broadcasting: boolean };
        lastCheckedAt = Temporal.Now.instant().toString();
        return data.broadcasting ? "active" : "waiting";
    },
    onNextDelayChange: (seconds) => {
        if (seconds === null) {
            console.log(`Polling paused at ${lastCheckedAt}`);
        } else {
            console.log(`Next check in ${seconds}s (last: ${lastCheckedAt})`);
        }
    },
});

// Start quietly after an initial SSR/hydrated payload
streamPoller.start(false, "active");

// User clicks "Check now"
function onManualRefresh(): void {
    streamPoller.triggerNow();
}

// Upstream socket disconnects -> shift back to fast polling without immediate spike
function onDisconnect(): void {
    streamPoller.switchToWaiting(false);
}

// Teardown on route leave
function onDispose(): void {
    streamPoller.destroy();
}
```

### 3. Angular Zoneless / SSR Lifecycle Integration

```ts
import { DestroyRef, inject, signal, type OnInit } from "@angular/core";
import { DOCUMENT } from "@angular/common";
import { AdaptivePoller } from "@co-company/utils/polling";

// Inside a standalone component with OnPush / zoneless change detection:
export class HealthStatusController implements OnInit {
    private readonly doc = inject(DOCUMENT);
    private readonly destroyRef = inject(DestroyRef);

    readonly nextCheckSeconds = signal<number | null>(null);
    readonly lastUpdated = signal<string | null>(null);
    private poller?: AdaptivePoller;

    ngOnInit(): void {
        // Check for browser environment before attaching visibility listeners
        const browserDoc = typeof window !== "undefined" ? this.doc : null;

        this.poller = new AdaptivePoller({
            waitingIntervalMs: 5_000,
            activeIntervalMs: 35_000,
            doc: browserDoc,
            onNextDelayChange: (seconds) => this.nextCheckSeconds.set(seconds),
            onTick: async () => {
                const res = await fetch("/api/health");
                if (!res.ok) {
                    throw new Error("Health endpoint unavailable");
                }
                const payload = (await res.json()) as { readonly healthy: boolean };
                this.lastUpdated.set(Temporal.Now.instant().toString());
                return payload.healthy ? "live" : "waiting";
            },
        });

        this.destroyRef.onDestroy(() => {
            this.poller?.destroy();
        });

        if (browserDoc) {
            this.poller.start(true, "waiting");
        }
    }
}
```

### 4. Headless / Node.js Mock Visibility Document for Testing

```ts
import { AdaptivePoller } from "@co-company/utils/polling";

type VisibilityListener = () => void;

function createMockDocument() {
    let state: DocumentVisibilityState = "visible";
    const listeners = new Set<VisibilityListener>();

    return {
        get visibilityState() {
            return state;
        },
        addEventListener(_type: string, listener: EventListenerOrEventListenerObject) {
            if (typeof listener === "function") listeners.add(listener as VisibilityListener);
        },
        removeEventListener(_type: string, listener: EventListenerOrEventListenerObject) {
            if (typeof listener === "function") listeners.delete(listener as VisibilityListener);
        },
        setVisibility(next: DocumentVisibilityState) {
            state = next;
            for (const fn of listeners) fn();
        },
    };
}

const mockDoc = createMockDocument();
const poller = new AdaptivePoller({
    waitingIntervalMs: 1_000,
    doc: mockDoc,
    onTick: async () => "waiting",
});

poller.start(true);
mockDoc.setVisibility("hidden");  // Clears timer, calls onNextDelayChange(null)
mockDoc.setVisibility("visible"); // Calls triggerNow() immediately
poller.destroy();                 // Detaches listener permanently
```

---

## Runtime & SSR Notes

- `AdaptivePoller` never accesses global `document` or `window` on its own. During SSR (Angular SSR, Next.js, Node workers), omit `doc` or pass `null` so it safely skips visibility listeners.
- Always call `poller.destroy()` during component/service teardown so timers and `visibilitychange` listeners are released.
- In browser apps, only call `poller.start()` on the client (e.g., guarded by `typeof window !== "undefined"` or `afterNextRender`) to avoid keeping SSR processes alive with open timers.
