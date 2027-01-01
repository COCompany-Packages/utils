# Memento (`memento.ts`)

> **Language:** **English** | [Español](./memento.es.md) · [All Patterns](../../src/patterns/README.md)

## Purpose & When to Use

The **Memento** pattern captures and restores immutable point-in-time snapshots of an object's state without exposing how that state is mutated internally. Each snapshot is deep-cloned, frozen, optionally labeled, and stamped with a TC39 `Temporal.Instant`.

Use this module when you need:

- **State-based undo / redo**: undo/redo where restoring a full snapshot is simpler and less error-prone than authoring inverse commands (e.g., form wizards, filter presets, rich settings panels, or visual layout editors).
- **Time-travel / checkpoint restoration**: jump directly to any historical snapshot index with `restore(index)` and inspect `Temporal.Instant` timestamps via `history`.
- **Mutation isolation**: snapshots are cloned on `save()` (and frozen) and cloned again on `current`, `undo()`, `redo()`, and `restore()`, so mutating a restored object never corrupts stored history.
- **Per-entity history management**: track independent history stacks by ID (such as document ID or draft form ID) across files via `createMementoRegistry`.

---

## API Reference

### Exported Types & Interfaces

| Export | Signature / Members | Default | Behavior / Description |
| :--- | :--- | :--- | :--- |
| `MementoSnapshot<TState>` | `{ readonly state: Readonly<TState>; readonly label?: string \| undefined; readonly timestamp: Temporal.Instant }` | `label = undefined` | Frozen snapshot entry stored in `history`. `state` is deep-cloned and shallow-frozen via `Object.freeze` (when it is a non-null object). `timestamp` is captured with `Temporal.Now.instant()`. |
| `CreateMementoOptions<TState>` | `{ readonly maxHistory?: number \| undefined; readonly clone?: ((state: TState) => TState) \| undefined }` | `maxHistory = 50`, `clone = structuredClone` | Options for `createMementoCaretaker` and `createMementoRegistry`. `maxHistory` is normalized to a finite integer `>= 1` (non-finite values fall back to `50`). |
| `MementoCaretaker<TState>` | `save(state, label?): MementoSnapshot<TState>`<br>`undo(): TState \| undefined`<br>`redo(): TState \| undefined`<br>`restore(index): TState \| undefined`<br>`readonly current: TState \| undefined`<br>`readonly currentIndex: number`<br>`readonly history: readonly MementoSnapshot<TState>[]`<br>`readonly canUndo: boolean`<br>`readonly canRedo: boolean`<br>`clear(): void` | — | Manages a single bounded timeline of state snapshots with undo, redo, and random-access index restoration. |
| `MementoRegistry<TState>` | `getOrCreate(key, initialState?, options?): MementoCaretaker<TState>`<br>`get(key): MementoCaretaker<TState> \| undefined`<br>`has(key): boolean`<br>`keys(): readonly string[]`<br>`unregister(key): boolean`<br>`clear(): void` | — | Cross-file registry storing named `MementoCaretaker<TState>` instances keyed by string (e.g., document or form IDs). |

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createMementoCaretaker<TState>(initialState?, options?)` | `initialState?: TState`, `options?: CreateMementoOptions<TState>` | `initialState = undefined`, `options = {}` (`maxHistory = 50`, `clone = structuredClone`) | `MementoCaretaker<TState>` | Creates a caretaker. If `initialState !== undefined`, immediately saves it as index `0` with label `"initial"`. |
| `createMementoRegistry<TState>(defaultOptions?)` | `defaultOptions?: CreateMementoOptions<TState>` | `defaultOptions = {}` | `MementoRegistry<TState>` | Creates a cross-file registry of named caretakers that inherit `defaultOptions` unless overridden per key in `getOrCreate()`. |

### `MementoCaretaker` Method & Property Details

| Member | Parameters | Default | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `save(state, label?)` | `state: TState`, `label?: string` | `label = undefined` | `MementoSnapshot<TState>` | If `currentIndex` is before the end of `history`, discards the obsolete redo branch. Clones & freezes `state` with `Temporal.Now.instant()`, appends it, evicts the oldest entry if exceeding `maxHistory`, updates `currentIndex`, and returns the frozen snapshot. |
| `undo()` | — | — | `TState \| undefined` | Moves `currentIndex` back by 1 and returns a fresh clone of that snapshot's state, or `undefined` if `currentIndex <= 0`. |
| `redo()` | — | — | `TState \| undefined` | Advances `currentIndex` forward by 1 and returns a fresh clone of that snapshot's state, or `undefined` if empty or already at the latest snapshot. |
| `restore(index)` | `index: number` | — | `TState \| undefined` | Jumps `currentIndex` to `index` and returns a fresh clone of that snapshot's state. Returns `undefined` if `index` is not an integer within `[0, history.length - 1]`. |
| `current` | *(getter)* | — | `TState \| undefined` | Returns a fresh clone of the snapshot at `currentIndex`, or `undefined` when history is empty. |
| `currentIndex` | *(getter)* | — | `number` | Zero-based pointer to the active snapshot, or `-1` when history is empty. |
| `history` | *(getter)* | — | `readonly MementoSnapshot<TState>[]` | Read-only view of all retained snapshots in chronological order. |
| `canUndo` | *(getter)* | — | `boolean` | `true` when `currentIndex > 0`. |
| `canRedo` | *(getter)* | — | `boolean` | `true` when `currentIndex >= 0 && currentIndex < history.length - 1`. |
| `clear()` | — | — | `void` | Removes all snapshots and resets `currentIndex` to `-1`. |

### `MementoRegistry` Method Details

| Method | Parameters | Default | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `getOrCreate(key, initialState?, options?)` | `key: string`, `initialState?: TState`, `options?: CreateMementoOptions<TState>` | `initialState = undefined`, `options = undefined` | `MementoCaretaker<TState>` | Returns the existing caretaker for `key`, or creates and stores a new one merging `{ ...defaultOptions, ...options }`. `initialState` and `options` are only applied on first creation. |
| `get(key)` | `key: string` | — | `MementoCaretaker<TState> \| undefined` | Returns the caretaker registered under `key`, or `undefined` if not present. |
| `has(key)` | `key: string` | — | `boolean` | Returns `true` if a caretaker exists for `key`. |
| `keys()` | — | — | `readonly string[]` | Returns an array of all active caretaker keys. |
| `unregister(key)` | `key: string` | — | `boolean` | Clears the caretaker's snapshots and deletes `key`. Returns `true` if found, `false` otherwise. |
| `clear()` | — | — | `void` | Calls `clear()` on every caretaker and removes all keys from the registry. |

---

## Standalone Usage Example

Tracking immutable snapshots of an invoice filter configuration with undo, redo, branch truncation, and direct checkpoint restoration:

```ts
import { createMementoCaretaker } from "@co-company/utils/patterns";

interface ReportFilters {
    currency: "USD" | "EUR" | "COP";
    status: "all" | "paid" | "overdue";
    tags: string[];
}

const caretaker = createMementoCaretaker<ReportFilters>(
    { currency: "USD", status: "all", tags: ["enterprise"] },
    { maxHistory: 25 },
);

// Index 0 was saved automatically with label "initial"
console.log(caretaker.history[0]?.label); // "initial"
console.log(caretaker.history[0]?.timestamp instanceof Temporal.Instant); // true

caretaker.save({ currency: "USD", status: "overdue", tags: ["enterprise"] }, "filter-overdue");
caretaker.save({ currency: "EUR", status: "overdue", tags: ["enterprise", "eu"] }, "switch-eur");

// Undo back one step (returns a safe deep clone)
const previous = caretaker.undo();
console.log(previous?.currency); // "USD"
console.log(caretaker.currentIndex); // 1
console.log(caretaker.canUndo, caretaker.canRedo); // true true

// Mutating the returned clone does NOT mutate stored history
previous?.tags.push("mutated-locally");
console.log(caretaker.current?.tags); // ["enterprise"]

// Saving a new state while undone discards the old redo branch ("switch-eur")
caretaker.save({ currency: "COP", status: "paid", tags: ["latam"] }, "switch-cop");
console.log(caretaker.canRedo); // false
console.log(caretaker.history.map((snap) => snap.label)); // ["initial", "filter-overdue", "switch-cop"]

// Jump directly back to the initial checkpoint
const initial = caretaker.restore(0);
console.log(initial?.status); // "all"
```

---

## Multi-File Registration & Access Example

Manage one history timeline per draft form or document ID across separate feature modules using `createMementoRegistry`.

### `registry.ts` — Shared Memento Registry

```ts
import { createMementoRegistry } from "@co-company/utils/patterns";

export interface InvoiceDraftState {
    readonly customerName: string;
    readonly lineItems: readonly { readonly sku: string; readonly qty: number }[];
    readonly notes: string;
}

export const invoiceHistoryRegistry = createMementoRegistry<InvoiceDraftState>({
    maxHistory: 30,
});
```

### `feature-a.ts` — Creating & Recording Draft Snapshots

```ts
import { invoiceHistoryRegistry, type InvoiceDraftState } from "./registry.js";

export function openInvoiceDraft(draftId: string, initial: InvoiceDraftState): void {
    // Initializes a dedicated caretaker for `draftId` if it does not exist yet
    invoiceHistoryRegistry.getOrCreate(draftId, initial);
}

export function saveInvoiceEdit(draftId: string, nextState: InvoiceDraftState, label: string): void {
    const caretaker = invoiceHistoryRegistry.getOrCreate(draftId);
    caretaker.save(nextState, label);
}
```

### `feature-b.ts` — Restoring History & Cleaning Up Closed Drafts

```ts
import { invoiceHistoryRegistry, type InvoiceDraftState } from "./registry.js";

export function undoInvoiceDraft(draftId: string): InvoiceDraftState | undefined {
    const caretaker = invoiceHistoryRegistry.get(draftId);
    if (!caretaker || !caretaker.canUndo) {
        return undefined;
    }
    return caretaker.undo();
}

export function getDraftAuditLog(draftId: string): readonly string[] {
    const caretaker = invoiceHistoryRegistry.get(draftId);
    if (!caretaker) return [];

    return caretaker.history.map(
        (snap, idx) => `#${idx} [${snap.label ?? "unlabeled"}] at ${snap.timestamp.toString()}`,
    );
}

export function closeInvoiceDraft(draftId: string): boolean {
    // Clears snapshots and releases memory for the closed draft
    return invoiceHistoryRegistry.unregister(draftId);
}
```

---

## Variant / Advanced Usage Example

### Custom `clone` for `Temporal` Objects, Bounded Eviction, and `Temporal.Instant` Timeline Inspection

`structuredClone` does not clone custom class instances or non-cloneable fields (and you may want deterministic cloning for `Temporal.PlainDate` or custom domain models). Supply a custom `clone` function and inspect elapsed durations between snapshots using `Temporal.Instant.since()`:

```ts
import { createMementoCaretaker, createMementoRegistry } from "@co-company/utils/patterns";

interface ScheduleDraft {
    readonly title: string;
    readonly publishDate: Temporal.PlainDate;
    readonly reviewers: string[];
}

const cloneSchedule = (state: ScheduleDraft): ScheduleDraft => ({
    title: state.title,
    publishDate: Temporal.PlainDate.from(state.publishDate),
    reviewers: [...state.reviewers],
});

// Bounded to at most 3 snapshots using the custom cloner
const timeline = createMementoCaretaker<ScheduleDraft>(
    {
        title: "Launch v1",
        publishDate: Temporal.PlainDate.from("2026-06-01"),
        reviewers: ["ana"],
    },
    { maxHistory: 3, clone: cloneSchedule },
);

timeline.save(
    {
        title: "Launch v2",
        publishDate: Temporal.PlainDate.from("2026-06-15"),
        reviewers: ["ana", "luis"],
    },
    "extend-date",
);
timeline.save(
    {
        title: "Launch v3",
        publishDate: Temporal.PlainDate.from("2026-07-01"),
        reviewers: ["ana", "luis", "maya"],
    },
    "add-maya",
);
// 4th snapshot evicts the oldest entry ("initial") because maxHistory is 3
timeline.save(
    {
        title: "Launch Final",
        publishDate: Temporal.PlainDate.from("2026-07-01"),
        reviewers: ["ana", "luis", "maya"],
    },
    "finalize",
);

console.log(timeline.history.length); // 3
console.log(timeline.history[0]?.label); // "extend-date"

// Compare Temporal.Instant timestamps across retained snapshots
const first = timeline.history[0]!;
const latest = timeline.history[timeline.history.length - 1]!;
const spanMs = latest.timestamp.since(first.timestamp).total({ unit: "milliseconds" });
console.log(`History span: ${spanMs.toFixed(2)} ms`);

// Override default registry options for one high-churn key
const drafts = createMementoRegistry<ScheduleDraft>({ maxHistory: 10, clone: cloneSchedule });
const heavyDraft = drafts.getOrCreate("schedule-hq", undefined, { maxHistory: 100 });
console.log(drafts.keys(), heavyDraft.currentIndex); // ["schedule-hq"], -1
```
