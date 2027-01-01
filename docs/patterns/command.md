# Command (`command.ts`)

> **Language:** **English** | [Español](./command.es.md) · [All Patterns](../../src/patterns/README.md)

## Purpose & When to Use

The **Command** pattern encapsulates a synchronous or asynchronous operation—along with its optional inverse (`undo`)—as a first-class object (`Command<TResult>`). Instead of invoking business mutations directly, callers hand command objects to a `CommandInvoker` (which manages bounded undo/redo stacks) or dispatch named commands through a strongly-typed `CommandRegistry`.

Use this module when you need:

- **Undo / Redo workflows**: document editors, canvas tools, spreadsheet actions, inventory adjustments, or multi-step form edits.
- **Decoupled action dispatch**: one module registers typed command factories by name while other modules invoke them without importing implementation details.
- **Per-session or shared history stacks**: bind a default `CommandInvoker` to a `CommandRegistry` or pass a per-request / per-user invoker on individual `execute()` calls.
- **Safe failure semantics**: `undo()` and `redo()` await the command's operation *before* updating stack pointers, so a failed undo or redo does not corrupt history.

---

## API Reference

### Exported Types & Interfaces

| Export | Signature / Members | Default | Behavior / Description |
| :--- | :--- | :--- | :--- |
| `Command<TResult = void>` | `{ readonly name?: string \| undefined; execute(): Promise<TResult> \| TResult; undo?(): Promise<void> \| void }` | `TResult = void`, `name = undefined`, `undo = undefined` | Encapsulates an executable operation. Commands that omit `undo` still run via `CommandInvoker.execute()`, returning their result without being pushed onto the undo stack. |
| `CommandInvoker` | `execute<TResult>(command: Command<TResult>): Promise<TResult>`<br>`undo(): Promise<boolean>`<br>`redo(): Promise<boolean>`<br>`readonly canUndo: boolean`<br>`readonly canRedo: boolean`<br>`readonly historySize: number`<br>`clear(): void` | — | Stateful invoker managing bounded undo and redo stacks. See method details below. |
| `CreateCommandInvokerOptions` | `{ readonly maxHistory?: number }` | `maxHistory = 100` | Configuration for `createCommandInvoker`. Clamped with `Math.max(1, options.maxHistory ?? 100)`. |
| `CommandSpec<TPayload = void, TResult = void>` | `{ readonly payload: TPayload; readonly result: TResult }` | `TPayload = void`, `TResult = void` | Declares the input payload type and return result type of a named command inside a `CommandMap`. |
| `CommandMap<T>` | `{ readonly [K in keyof T]: CommandSpec }` | — | Type constraint mapping string command names to their `CommandSpec` definitions for `CommandRegistry`. |
| `CommandFactory<TPayload, TResult>` | `(payload: TPayload) => Command<TResult>` | — | Factory function registered under a command name that builds a `Command<TResult>` from a typed `payload`. |
| `CreateCommandRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined; readonly invoker?: CommandInvoker \| undefined }` | `allowOverwrite = true`, `invoker = undefined` | Configuration for `createCommandRegistry`. When `allowOverwrite` is `false`, re-registering an existing name throws an `Error`. When `invoker` is provided, `registry.execute()` routes through it unless overridden per call. |
| `CommandRegistry<TCommands>` | `register(name, factory): CommandRegistry<TCommands>`<br>`unregister(name): boolean`<br>`has(name): boolean`<br>`keys(): readonly (keyof TCommands & string)[]`<br>`create(name, payload): Command<TCommands[K]["result"]>`<br>`execute(name, payload, invoker?): Promise<TCommands[K]["result"]>`<br>`clear(): void` | — | Strongly-typed cross-file registry mapping command names to `CommandFactory` functions. |

### Exported Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createCommandInvoker(options?)` | `options?: CreateCommandInvokerOptions` | `options = {}` (`maxHistory = 100`) | `CommandInvoker` | Creates a functional command invoker with bounded undo/redo stacks. Executing an undoable command appends it to the undo stack, evicts the oldest entry if `historySize > maxHistory`, and clears the redo stack. |
| `createCommandRegistry<TCommands>(options?)` | `options?: CreateCommandRegistryOptions` | `options = {}` (`allowOverwrite = true`, `invoker = undefined`) | `CommandRegistry<TCommands>` | Creates a cross-file typed command registry that instantiates and executes named commands directly or through a `CommandInvoker`. |

### `CommandInvoker` Method & Property Details

| Member | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `execute(command)` | `command: Command<TResult>` | `Promise<TResult>` | Awaits `command.execute()`. If `typeof command.undo === "function"`, pushes the command to the undo stack (evicting the oldest item if over `maxHistory`) and clears the redo stack. |
| `undo()` | — | `Promise<boolean>` | Inspects the top command on the undo stack. Returns `false` if empty. Otherwise awaits `cmd.undo()`, then moves `cmd` from the undo stack to the redo stack (only if it is still the top item) and returns `true`. |
| `redo()` | — | `Promise<boolean>` | Inspects the top command on the redo stack. Returns `false` if empty. Otherwise awaits `cmd.execute()`, then moves `cmd` back onto the undo stack (respecting `maxHistory`) and returns `true`. |
| `canUndo` | *(getter)* | `boolean` | `true` when at least one undoable command is in the undo stack. |
| `canRedo` | *(getter)* | `boolean` | `true` when at least one undone command is in the redo stack. |
| `historySize` | *(getter)* | `number` | Current number of entries in the undo stack. |
| `clear()` | — | `void` | Empties both the undo stack and the redo stack. |

### `CommandRegistry` Method Details

| Method | Parameters | Default | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `register(name, factory)` | `name: K`, `factory: CommandFactory<TCommands[K]["payload"], TCommands[K]["result"]>` | — | `CommandRegistry<TCommands>` | Registers a command factory and returns the registry for chaining. Throws `Error` if `allowOverwrite` is `false` and `name` is already registered. |
| `unregister(name)` | `name: K` | — | `boolean` | Removes the factory registered under `name`. Returns `true` if removed, `false` otherwise. |
| `has(name)` | `name: K` | — | `boolean` | Returns `true` if a factory is registered for `name`. |
| `keys()` | — | — | `readonly (keyof TCommands & string)[]` | Returns an array of all currently registered command names. |
| `create(name, payload)` | `name: K`, `payload: TCommands[K]["payload"]` | — | `Command<TCommands[K]["result"]>` | Instantiates a command using the registered factory. Throws `Error` if `name` is not registered. If the returned command has `name === undefined`, returns a shallow copy with `name` populated. |
| `execute(name, payload, invoker?)` | `name: K`, `payload: TCommands[K]["payload"]`, `invoker?: CommandInvoker` | `invoker = undefined` | `Promise<TCommands[K]["result"]>` | Creates the command via `create(name, payload)`. If an explicit `invoker` or default `options.invoker` exists, executes through `activeInvoker.execute(cmd)`; otherwise awaits `cmd.execute()` directly. |
| `clear()` | — | — | `void` | Removes all registered command factories. |

---

## Standalone Usage Example

Managing a budget ledger with reversible (undoable) line-item commands and non-reversible audit commands:

```ts
import { createCommandInvoker, type Command } from "@co-company/utils/patterns";

interface LedgerEntry {
    readonly id: string;
    readonly amountCents: number;
    readonly recordedAt: Temporal.Instant;
}

const ledger: LedgerEntry[] = [];
const auditTrail: string[] = [];

const invoker = createCommandInvoker({ maxHistory: 50 });

function addEntryCommand(id: string, amountCents: number): Command<LedgerEntry> {
    let inserted: LedgerEntry | undefined;

    return {
        name: "ledger.addEntry",
        execute() {
            // Re-use the same entry metadata on redo or create a fresh timestamped record
            inserted ??= {
                id,
                amountCents,
                recordedAt: Temporal.Now.instant(),
            };
            ledger.push(inserted);
            return inserted;
        },
        undo() {
            const index = ledger.findIndex((item) => item.id === id);
            if (index !== -1) {
                ledger.splice(index, 1);
            }
        },
    };
}

// Non-undoable command: executes normally without touching undo/redo history
const logAuditCommand: Command<void> = {
    name: "ledger.audit",
    execute() {
        auditTrail.push(`checked@${Temporal.Now.instant().toString()}`);
    },
};

const entry = await invoker.execute(addEntryCommand("tx-101", 45_000));
await invoker.execute(logAuditCommand);

console.log(entry.amountCents); // 45000
console.log(invoker.historySize); // 1 (only undoable commands are pushed)
console.log(invoker.canUndo); // true

await invoker.undo();
console.log(ledger.length); // 0
console.log(invoker.canRedo); // true

await invoker.redo();
console.log(ledger.length); // 1

invoker.clear();
console.log(invoker.canUndo, invoker.canRedo); // false false
```

---

## Multi-File Registration & Access Example

Share a strongly-typed `CommandRegistry` and `CommandInvoker` across feature modules without coupling consumers to command implementations.

### `registry.ts` — Shared Command Contract, Invoker & Registry

```ts
import {
    createCommandInvoker,
    createCommandRegistry,
    type CommandSpec,
} from "@co-company/utils/patterns";

export type InventoryCommands = {
    readonly "stock.adjust": CommandSpec<{ readonly sku: string; readonly delta: number }, number>;
    readonly "stock.reserve": CommandSpec<{ readonly sku: string; readonly qty: number }, boolean>;
};

export const inventoryInvoker = createCommandInvoker({ maxHistory: 200 });

export const inventoryCommands = createCommandRegistry<InventoryCommands>({
    invoker: inventoryInvoker,
    allowOverwrite: false,
});
```

### `feature-a.ts` — Registering Command Factories

```ts
import { inventoryCommands } from "./registry.js";

const stockBySku = new Map<string, number>([
    ["SKU-42", 25],
    ["SKU-99", 10],
]);

export function registerInventoryCommands(): void {
    inventoryCommands
        .register("stock.adjust", ({ sku, delta }) => ({
            execute() {
                const next = (stockBySku.get(sku) ?? 0) + delta;
                stockBySku.set(sku, next);
                return next;
            },
            undo() {
                const previous = (stockBySku.get(sku) ?? 0) - delta;
                stockBySku.set(sku, previous);
            },
        }))
        .register("stock.reserve", ({ sku, qty }) => {
            let reserved = false;
            return {
                execute() {
                    const available = stockBySku.get(sku) ?? 0;
                    if (available < qty) {
                        reserved = false;
                        return false;
                    }
                    stockBySku.set(sku, available - qty);
                    reserved = true;
                    return true;
                },
                undo() {
                    if (reserved) {
                        stockBySku.set(sku, (stockBySku.get(sku) ?? 0) + qty);
                    }
                },
            };
        });
}
```

### `feature-b.ts` — Consuming Commands & Driving Undo/Redo

```ts
import { inventoryCommands, inventoryInvoker } from "./registry.js";

export async function processWarehouseAdjustment(): Promise<void> {
    if (!inventoryCommands.has("stock.adjust")) {
        throw new Error("Inventory commands have not been bootstrapped");
    }

    // Executes through the registry's shared `inventoryInvoker`
    const updatedQty = await inventoryCommands.execute("stock.adjust", {
        sku: "SKU-42",
        delta: -5,
    });
    console.log("Remaining stock:", updatedQty); // 20

    // Revert the adjustment via the shared invoker
    if (inventoryInvoker.canUndo) {
        await inventoryInvoker.undo();
    }

    console.log("Registered commands:", inventoryCommands.keys()); // ["stock.adjust", "stock.reserve"]
}
```

---

## Variant / Advanced Usage Example

### Per-Session Invokers, `allowOverwrite: false`, Auto-Named `create()`, and `unregister()`

When multiple users edit documents simultaneously, share one `CommandRegistry` while supplying an isolated `CommandInvoker` per user session—and protect against accidental command overwrites:

```ts
import {
    createCommandInvoker,
    createCommandRegistry,
    type CommandSpec,
} from "@co-company/utils/patterns";

type DocumentCommands = {
    readonly "doc.rename": CommandSpec<{ readonly docId: string; readonly title: string }, string>;
};

const titles = new Map<string, string>([["doc-1", "Q1 Draft"]]);

const strictRegistry = createCommandRegistry<DocumentCommands>({
    allowOverwrite: false,
});

strictRegistry.register("doc.rename", ({ docId, title }) => {
    let previousTitle = "";
    return {
        // Notice `name` is omitted; `create()` automatically injects "doc.rename"
        execute() {
            previousTitle = titles.get(docId) ?? "";
            titles.set(docId, title);
            return title;
        },
        undo() {
            titles.set(docId, previousTitle);
        },
    };
});

// 1. Guard against duplicate registration when `allowOverwrite: false`
try {
    strictRegistry.register("doc.rename", () => ({ execute: () => "" }));
} catch (error) {
    console.warn((error as Error).message); // Command "doc.rename" is already registered
}

// 2. Inspect a created command (auto-populated `name`) before running it
const previewCmd = strictRegistry.create("doc.rename", { docId: "doc-1", title: "Q1 Final" });
console.log(previewCmd.name); // "doc.rename"

// 3. Isolate undo/redo per user session via the third `invoker` argument
const aliceInvoker = createCommandInvoker({ maxHistory: 20 });
const bobInvoker = createCommandInvoker({ maxHistory: 20 });

await strictRegistry.execute("doc.rename", { docId: "doc-1", title: "Q1 Final" }, aliceInvoker);
console.log(aliceInvoker.historySize, bobInvoker.historySize); // 1, 0

await aliceInvoker.undo();
console.log(titles.get("doc-1")); // "Q1 Draft"

// 4. Dynamically unregister a deprecated command before hot-reloading it
const removed = strictRegistry.unregister("doc.rename");
console.log(removed, strictRegistry.has("doc.rename")); // true, false
```
