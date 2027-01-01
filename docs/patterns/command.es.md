# Command (`command.ts`)

> **Idioma:** [English](./command.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

## Propósito y Cuándo Usarlo

El patrón **Command** encapsula una operación síncrona o asíncrona —junto con su acción inversa opcional (`undo`)— como un objeto de primera clase (`Command<TResult>`). En lugar de invocar mutaciones de negocio directamente, los consumidores entregan comandos a un `CommandInvoker` (que administra pilas acotadas de deshacer/rehacer) o despachan comandos por nombre mediante un `CommandRegistry` fuertemente tipado.

Usa este módulo cuando necesites:

- **Flujos de deshacer y rehacer (*undo / redo*)**: editores de documentos, herramientas de lienzo, hojas de cálculo, ajustes de inventario o formularios multipaso.
- **Despacho desacoplado de acciones**: un módulo registra fábricas de comandos tipadas por nombre mientras otros módulos las ejecutan sin acoplarse a la implementación concreta.
- **Pilas de historial compartidas o por sesión**: vincula un `CommandInvoker` por defecto en `CommandRegistry` o pasa un invocador independiente por usuario/solicitud en cada llamada a `execute()`.
- **Semántica segura ante fallos**: `undo()` y `redo()` esperan a que termine la operación *antes* de mover los punteros de las pilas, evitando corromper el historial si la reversión falla.

---

## Referencia de API

### Tipos e Interfaces Exportados

| Exportación | Firma / Miembros | Por defecto | Comportamiento / Descripción |
| :--- | :--- | :--- | :--- |
| `Command<TResult = void>` | `{ readonly name?: string \| undefined; execute(): Promise<TResult> \| TResult; undo?(): Promise<void> \| void }` | `TResult = void`, `name = undefined`, `undo = undefined` | Encapsula una operación ejecutable. Los comandos sin `undo` igualmente se ejecutan con `CommandInvoker.execute()` y devuelven su resultado sin agregarse a la pila de deshacer. |
| `CommandInvoker` | `execute<TResult>(command: Command<TResult>): Promise<TResult>`<br>`undo(): Promise<boolean>`<br>`redo(): Promise<boolean>`<br>`readonly canUndo: boolean`<br>`readonly canRedo: boolean`<br>`readonly historySize: number`<br>`clear(): void` | — | Invocador con estado que gestiona pilas acotadas de *undo* y *redo*. Consulta el detalle de métodos abajo. |
| `CreateCommandInvokerOptions` | `{ readonly maxHistory?: number }` | `maxHistory = 100` | Configuración para `createCommandInvoker`. Se acota mediante `Math.max(1, options.maxHistory ?? 100)`. |
| `CommandSpec<TPayload = void, TResult = void>` | `{ readonly payload: TPayload; readonly result: TResult }` | `TPayload = void`, `TResult = void` | Declara el tipo de entrada (`payload`) y el tipo de retorno (`result`) de un comando con nombre dentro de un `CommandMap`. |
| `CommandMap<T>` | `{ readonly [K in keyof T]: CommandSpec }` | — | Restricción de tipo que mapea nombres de comandos a sus definiciones `CommandSpec` para `CommandRegistry`. |
| `CommandFactory<TPayload, TResult>` | `(payload: TPayload) => Command<TResult>` | — | Función fábrica registrada bajo un nombre que construye un `Command<TResult>` a partir de un `payload` tipado. |
| `CreateCommandRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined; readonly invoker?: CommandInvoker \| undefined }` | `allowOverwrite = true`, `invoker = undefined` | Configuración para `createCommandRegistry`. Con `allowOverwrite: false`, volver a registrar un nombre existente lanza `Error`. Si se provee `invoker`, `registry.execute()` lo usa por defecto salvo que se sobrescriba en la llamada. |
| `CommandRegistry<TCommands>` | `register(name, factory): CommandRegistry<TCommands>`<br>`unregister(name): boolean`<br>`has(name): boolean`<br>`keys(): readonly (keyof TCommands & string)[]`<br>`create(name, payload): Command<TCommands[K]["result"]>`<br>`execute(name, payload, invoker?): Promise<TCommands[K]["result"]>`<br>`clear(): void` | — | Registro tipado multiarchivo que asocia nombres de comandos con funciones `CommandFactory`. |

### Funciones Exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createCommandInvoker(options?)` | `options?: CreateCommandInvokerOptions` | `options = {}` (`maxHistory = 100`) | `CommandInvoker` | Crea un invocador funcional con pilas acotadas de *undo* y *redo*. Ejecutar un comando reversible lo apila, descarta el más antiguo si supera `maxHistory` y vacía la pila de *redo*. |
| `createCommandRegistry<TCommands>(options?)` | `options?: CreateCommandRegistryOptions` | `options = {}` (`allowOverwrite = true`, `invoker = undefined`) | `CommandRegistry<TCommands>` | Crea un registro multiarchivo tipado para instanciar y ejecutar comandos por nombre de forma directa o mediante un `CommandInvoker`. |

### Detalle de Métodos y Propiedades de `CommandInvoker`

| Miembro | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `execute(command)` | `command: Command<TResult>` | `Promise<TResult>` | Espera `command.execute()`. Si `typeof command.undo === "function"`, agrega el comando a la pila de *undo* (descartando el más antiguo si excede `maxHistory`) y vacía la pila de *redo*. |
| `undo()` | — | `Promise<boolean>` | Inspecciona el último comando en la pila de *undo*. Devuelve `false` si está vacía. Si existe, espera `cmd.undo()`, lo mueve a la pila de *redo* (verificando que siga en el tope) y devuelve `true`. |
| `redo()` | — | `Promise<boolean>` | Inspecciona el último comando en la pila de *redo*. Devuelve `false` si está vacía. Si existe, espera `cmd.execute()`, lo devuelve a la pila de *undo* (respetando `maxHistory`) y devuelve `true`. |
| `canUndo` | *(getter)* | `boolean` | `true` cuando hay al menos un comando reversible en la pila de *undo*. |
| `canRedo` | *(getter)* | `boolean` | `true` cuando hay al menos un comando deshecho en la pila de *redo*. |
| `historySize` | *(getter)* | `number` | Cantidad actual de comandos en la pila de *undo*. |
| `clear()` | — | `void` | Vacía por completo las pilas de *undo* y *redo*. |

### Detalle de Métodos de `CommandRegistry`

| Método | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `register(name, factory)` | `name: K`, `factory: CommandFactory<TCommands[K]["payload"], TCommands[K]["result"]>` | — | `CommandRegistry<TCommands>` | Registra una fábrica y devuelve el mismo registro para encadenar llamadas. Lanza `Error` si `allowOverwrite` es `false` y `name` ya existe. |
| `unregister(name)` | `name: K` | — | `boolean` | Elimina la fábrica asociada a `name`. Devuelve `true` si existía, `false` en caso contrario. |
| `has(name)` | `name: K` | — | `boolean` | Indica si existe una fábrica registrada bajo `name`. |
| `keys()` | — | — | `readonly (keyof TCommands & string)[]` | Devuelve la lista de todos los nombres de comandos registrados. |
| `create(name, payload)` | `name: K`, `payload: TCommands[K]["payload"]` | — | `Command<TCommands[K]["result"]>` | Instancia el comando con su fábrica. Lanza `Error` si `name` no está registrado. Si el comando creado tiene `name === undefined`, devuelve una copia superficial con `name` asignado. |
| `execute(name, payload, invoker?)` | `name: K`, `payload: TCommands[K]["payload"]`, `invoker?: CommandInvoker` | `invoker = undefined` | `Promise<TCommands[K]["result"]>` | Crea el comando vía `create(name, payload)`. Si se pasa `invoker` o existe `options.invoker`, ejecuta mediante `activeInvoker.execute(cmd)`; de lo contrario ejecuta `await cmd.execute()` directamente. |
| `clear()` | — | — | `void` | Elimina todas las fábricas de comandos registradas. |

---

## Ejemplo de Uso Independiente

Gestión de un libro contable con comandos reversibles (con `undo`) y comandos de auditoría no reversibles:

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
            // Reutiliza los mismos metadatos al rehacer o crea un registro con marca Temporal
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

// Comando no reversible: se ejecuta sin modificar las pilas de undo/redo
const logAuditCommand: Command<void> = {
    name: "ledger.audit",
    execute() {
        auditTrail.push(`checked@${Temporal.Now.instant().toString()}`);
    },
};

const entry = await invoker.execute(addEntryCommand("tx-101", 45_000));
await invoker.execute(logAuditCommand);

console.log(entry.amountCents); // 45000
console.log(invoker.historySize); // 1 (solo los comandos con `undo` entran al historial)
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

## Ejemplo Multiarchivo de Registro y Acceso

Comparte un `CommandRegistry` y un `CommandInvoker` fuertemente tipados entre distintos módulos sin acoplar al consumidor con las implementaciones concretas.

### `registry.ts` — Contrato, Invocador y Registro Compartido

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

### `feature-a.ts` — Registro de Fábricas de Comandos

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

### `feature-b.ts` — Consumo de Comandos y Control de Undo/Redo

```ts
import { inventoryCommands, inventoryInvoker } from "./registry.js";

export async function processWarehouseAdjustment(): Promise<void> {
    if (!inventoryCommands.has("stock.adjust")) {
        throw new Error("Los comandos de inventario aún no han sido registrados");
    }

    // Ejecuta automáticamente a través del `inventoryInvoker` compartido
    const updatedQty = await inventoryCommands.execute("stock.adjust", {
        sku: "SKU-42",
        delta: -5,
    });
    console.log("Stock restante:", updatedQty); // 20

    // Revierte el ajuste mediante el invocador compartido
    if (inventoryInvoker.canUndo) {
        await inventoryInvoker.undo();
    }

    console.log("Comandos registrados:", inventoryCommands.keys()); // ["stock.adjust", "stock.reserve"]
}
```

---

## Ejemplo de Variante / Uso Avanzado

### Invocadores por Sesión, `allowOverwrite: false`, Nombre Automático en `create()` y `unregister()`

Cuando varios usuarios editan documentos simultáneamente, comparte un único `CommandRegistry` pero pasa un `CommandInvoker` aislado por sesión de usuario, protegiendo además contra sobrescrituras accidentales:

```ts
import {
    createCommandInvoker,
    createCommandRegistry,
    type CommandSpec,
} from "@co-company/utils/patterns";

type DocumentCommands = {
    readonly "doc.rename": CommandSpec<{ readonly docId: string; readonly title: string }, string>;
};

const titles = new Map<string, string>([["doc-1", "Borrador Q1"]]);

const strictRegistry = createCommandRegistry<DocumentCommands>({
    allowOverwrite: false,
});

strictRegistry.register("doc.rename", ({ docId, title }) => {
    let previousTitle = "";
    return {
        // `name` se omite; `create()` inyecta automáticamente "doc.rename"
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

// 1. Protección frente a registros duplicados cuando `allowOverwrite: false`
try {
    strictRegistry.register("doc.rename", () => ({ execute: () => "" }));
} catch (error) {
    console.warn((error as Error).message); // Command "doc.rename" is already registered
}

// 2. Inspecciona un comando instanciado (`name` completado automáticamente) antes de ejecutarlo
const previewCmd = strictRegistry.create("doc.rename", { docId: "doc-1", title: "Final Q1" });
console.log(previewCmd.name); // "doc.rename"

// 3. Aísla las pilas de undo/redo por usuario usando el tercer parámetro `invoker`
const aliceInvoker = createCommandInvoker({ maxHistory: 20 });
const bobInvoker = createCommandInvoker({ maxHistory: 20 });

await strictRegistry.execute("doc.rename", { docId: "doc-1", title: "Final Q1" }, aliceInvoker);
console.log(aliceInvoker.historySize, bobInvoker.historySize); // 1, 0

await aliceInvoker.undo();
console.log(titles.get("doc-1")); // "Borrador Q1"

// 4. Desregistra dinámicamente un comando obsoleto antes de recargarlo
const removed = strictRegistry.unregister("doc.rename");
console.log(removed, strictRegistry.has("doc.rename")); // true, false
```
