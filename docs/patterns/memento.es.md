# Memento (`memento.ts`)

> **Idioma:** [English](./memento.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

## Propósito y Cuándo Usarlo

El patrón **Memento** captura y restaura instantáneas inmutables del estado de un objeto en distintos puntos del tiempo sin exponer cómo se muta internamente. Cada instantánea se clona en profundidad, se congela (`Object.freeze`), admite una etiqueta opcional y se sella con un `Temporal.Instant` de TC39.

Usa este módulo cuando necesites:

- **Deshacer / rehacer basado en estado**: escenarios donde restaurar una copia completa del estado resulta más simple y seguro que programar comandos inversos (asistentes de formularios, filtros avanzados, paneles de configuración o editores visuales).
- **Viaje en el tiempo y puntos de control**: salta directamente a cualquier índice del historial con `restore(index)` e inspecciona sus marcas `Temporal.Instant` en `history`.
- **Aislamiento contra mutaciones**: las instantáneas se clonan y congelan al guardarse (`save()`), y se vuelven a clonar en `current`, `undo()`, `redo()` y `restore()`, evitando que mutar un estado restaurado altere el historial.
- **Historial independiente por entidad**: administra una línea temporal por ID de documento o borrador entre archivos usando `createMementoRegistry`.

---

## Referencia de API

### Tipos e Interfaces Exportados

| Exportación | Firma / Miembros | Por defecto | Comportamiento / Descripción |
| :--- | :--- | :--- | :--- |
| `MementoSnapshot<TState>` | `{ readonly state: Readonly<TState>; readonly label?: string \| undefined; readonly timestamp: Temporal.Instant }` | `label = undefined` | Instantánea congelada almacenada en `history`. `state` se clona y se congela superficialmente con `Object.freeze` (cuando es un objeto no nulo). `timestamp` se genera con `Temporal.Now.instant()`. |
| `CreateMementoOptions<TState>` | `{ readonly maxHistory?: number \| undefined; readonly clone?: ((state: TState) => TState) \| undefined }` | `maxHistory = 50`, `clone = structuredClone` | Opciones para `createMementoCaretaker` y `createMementoRegistry`. `maxHistory` se normaliza a un entero finito `>= 1` (valores no finitos usan `50`). |
| `MementoCaretaker<TState>` | `save(state, label?): MementoSnapshot<TState>`<br>`undo(): TState \| undefined`<br>`redo(): TState \| undefined`<br>`restore(index): TState \| undefined`<br>`readonly current: TState \| undefined`<br>`readonly currentIndex: number`<br>`readonly history: readonly MementoSnapshot<TState>[]`<br>`readonly canUndo: boolean`<br>`readonly canRedo: boolean`<br>`clear(): void` | — | Administra una línea temporal acotada de instantáneas con soporte de *undo*, *redo* y restauración directa por índice. |
| `MementoRegistry<TState>` | `getOrCreate(key, initialState?, options?): MementoCaretaker<TState>`<br>`get(key): MementoCaretaker<TState> \| undefined`<br>`has(key): boolean`<br>`keys(): readonly string[]`<br>`unregister(key): boolean`<br>`clear(): void` | — | Registro multiarchivo que mantiene instancias de `MementoCaretaker<TState>` indexadas por clave de texto (por ejemplo, IDs de documentos o formularios). |

### Funciones Exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createMementoCaretaker<TState>(initialState?, options?)` | `initialState?: TState`, `options?: CreateMementoOptions<TState>` | `initialState = undefined`, `options = {}` (`maxHistory = 50`, `clone = structuredClone`) | `MementoCaretaker<TState>` | Crea un gestor de instantáneas. Si `initialState !== undefined`, lo guarda de inmediato en el índice `0` con etiqueta `"initial"`. |
| `createMementoRegistry<TState>(defaultOptions?)` | `defaultOptions?: CreateMementoOptions<TState>` | `defaultOptions = {}` | `MementoRegistry<TState>` | Crea un registro multiarchivo de gestores que heredan `defaultOptions` salvo que se sobrescriban al llamar a `getOrCreate()`. |

### Detalle de Métodos y Propiedades de `MementoCaretaker`

| Miembro | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `save(state, label?)` | `state: TState`, `label?: string` | `label = undefined` | `MementoSnapshot<TState>` | Si `currentIndex` no está al final, descarta la rama de *redo* obsoleta. Clona y congela `state` con `Temporal.Now.instant()`, lo agrega, descarta el más antiguo si supera `maxHistory`, actualiza `currentIndex` y devuelve la instantánea congelada. |
| `undo()` | — | — | `TState \| undefined` | Retrocede `currentIndex` en 1 y devuelve una copia fresca del estado, o `undefined` si `currentIndex <= 0`. |
| `redo()` | — | — | `TState \| undefined` | Avanza `currentIndex` en 1 y devuelve una copia fresca del estado, o `undefined` si está vacío o ya se encuentra en la última instantánea. |
| `restore(index)` | `index: number` | — | `TState \| undefined` | Mueve `currentIndex` a `index` y devuelve una copia fresca de ese estado. Devuelve `undefined` si `index` no es un entero dentro de `[0, history.length - 1]`. |
| `current` | *(getter)* | — | `TState \| undefined` | Devuelve una copia fresca del estado en `currentIndex`, o `undefined` si el historial está vacío. |
| `currentIndex` | *(getter)* | — | `number` | Índice base 0 de la instantánea activa, o `-1` cuando está vacío. |
| `history` | *(getter)* | — | `readonly MementoSnapshot<TState>[]` | Vista de solo lectura de todas las instantáneas conservadas en orden cronológico. |
| `canUndo` | *(getter)* | — | `boolean` | `true` cuando `currentIndex > 0`. |
| `canRedo` | *(getter)* | — | `boolean` | `true` cuando `currentIndex >= 0 && currentIndex < history.length - 1`. |
| `clear()` | — | — | `void` | Elimina todas las instantáneas y reinicia `currentIndex` a `-1`. |

### Detalle de Métodos de `MementoRegistry`

| Método | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `getOrCreate(key, initialState?, options?)` | `key: string`, `initialState?: TState`, `options?: CreateMementoOptions<TState>` | `initialState = undefined`, `options = undefined` | `MementoCaretaker<TState>` | Devuelve el gestor existente para `key`, o crea y almacena uno nuevo combinando `{ ...defaultOptions, ...options }`. `initialState` y `options` solo se aplican al crearse por primera vez. |
| `get(key)` | `key: string` | — | `MementoCaretaker<TState> \| undefined` | Devuelve el gestor registrado bajo `key`, o `undefined` si no existe. |
| `has(key)` | `key: string` | — | `boolean` | Indica si existe un gestor para `key`. |
| `keys()` | — | — | `readonly string[]` | Devuelve todas las claves actualmente registradas. |
| `unregister(key)` | `key: string` | — | `boolean` | Vacía el historial del gestor y elimina `key`. Devuelve `true` si existía, `false` en caso contrario. |
| `clear()` | — | — | `void` | Invoca `clear()` en cada gestor y elimina todas las claves del registro. |

---

## Ejemplo de Uso Independiente

Seguimiento de filtros de facturación con instantáneas inmutables, *undo*, *redo*, truncado de ramas y salto directo por índice:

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

// El índice 0 se guarda automáticamente con la etiqueta "initial"
console.log(caretaker.history[0]?.label); // "initial"
console.log(caretaker.history[0]?.timestamp instanceof Temporal.Instant); // true

caretaker.save({ currency: "USD", status: "overdue", tags: ["enterprise"] }, "filter-overdue");
caretaker.save({ currency: "EUR", status: "overdue", tags: ["enterprise", "eu"] }, "switch-eur");

// Retrocede un paso (devuelve una copia segura)
const previous = caretaker.undo();
console.log(previous?.currency); // "USD"
console.log(caretaker.currentIndex); // 1
console.log(caretaker.canUndo, caretaker.canRedo); // true true

// Mutar la copia devuelta NO altera el historial almacenado
previous?.tags.push("mutated-locally");
console.log(caretaker.current?.tags); // ["enterprise"]

// Guardar un nuevo estado tras deshacer descarta la rama futura ("switch-eur")
caretaker.save({ currency: "COP", status: "paid", tags: ["latam"] }, "switch-cop");
console.log(caretaker.canRedo); // false
console.log(caretaker.history.map((snap) => snap.label)); // ["initial", "filter-overdue", "switch-cop"]

// Salta directamente al punto de control inicial
const initial = caretaker.restore(0);
console.log(initial?.status); // "all"
```

---

## Ejemplo Multiarchivo de Registro y Acceso

Administra una línea temporal independiente por cada borrador de factura entre distintos módulos usando `createMementoRegistry`.

### `registry.ts` — Registro Compartido de Memento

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

### `feature-a.ts` — Creación y Guardado de Instantáneas

```ts
import { invoiceHistoryRegistry, type InvoiceDraftState } from "./registry.js";

export function openInvoiceDraft(draftId: string, initial: InvoiceDraftState): void {
    // Inicializa un gestor exclusivo para `draftId` si aún no existe
    invoiceHistoryRegistry.getOrCreate(draftId, initial);
}

export function saveInvoiceEdit(draftId: string, nextState: InvoiceDraftState, label: string): void {
    const caretaker = invoiceHistoryRegistry.getOrCreate(draftId);
    caretaker.save(nextState, label);
}
```

### `feature-b.ts` — Restauración de Historial y Limpieza al Cerrar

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
        (snap, idx) => `#${idx} [${snap.label ?? "sin-etiqueta"}] en ${snap.timestamp.toString()}`,
    );
}

export function closeInvoiceDraft(draftId: string): boolean {
    // Limpia las instantáneas y libera memoria del borrador cerrado
    return invoiceHistoryRegistry.unregister(draftId);
}
```

---

## Ejemplo de Variante / Uso Avanzado

### Clonador Personalizado para Objetos `Temporal`, Desalojo Acotado e Inspección de `Temporal.Instant`

`structuredClone` no clona instancias de clases personalizadas ni ciertos objetos del dominio (y puedes preferir una copia explícita para `Temporal.PlainDate`). Define una función `clone` personalizada y mide intervalos entre instantáneas con `Temporal.Instant.since()`:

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

// Historial acotado a máximo 3 instantáneas usando el clonador personalizado
const timeline = createMementoCaretaker<ScheduleDraft>(
    {
        title: "Lanzamiento v1",
        publishDate: Temporal.PlainDate.from("2026-06-01"),
        reviewers: ["ana"],
    },
    { maxHistory: 3, clone: cloneSchedule },
);

timeline.save(
    {
        title: "Lanzamiento v2",
        publishDate: Temporal.PlainDate.from("2026-06-15"),
        reviewers: ["ana", "luis"],
    },
    "extend-date",
);
timeline.save(
    {
        title: "Lanzamiento v3",
        publishDate: Temporal.PlainDate.from("2026-07-01"),
        reviewers: ["ana", "luis", "maya"],
    },
    "add-maya",
);
// La 4.ª instantánea expulsa a la más antigua ("initial") porque maxHistory es 3
timeline.save(
    {
        title: "Lanzamiento Final",
        publishDate: Temporal.PlainDate.from("2026-07-01"),
        reviewers: ["ana", "luis", "maya"],
    },
    "finalize",
);

console.log(timeline.history.length); // 3
console.log(timeline.history[0]?.label); // "extend-date"

// Compara marcas Temporal.Instant entre instantáneas retenidas
const first = timeline.history[0]!;
const latest = timeline.history[timeline.history.length - 1]!;
const spanMs = latest.timestamp.since(first.timestamp).total({ unit: "milliseconds" });
console.log(`Duración del historial: ${spanMs.toFixed(2)} ms`);

// Sobrescribe opciones del registro para una clave específica de alta rotación
const drafts = createMementoRegistry<ScheduleDraft>({ maxHistory: 10, clone: cloneSchedule });
const heavyDraft = drafts.getOrCreate("schedule-hq", undefined, { maxHistory: 100 });
console.log(drafts.keys(), heavyDraft.currentIndex); // ["schedule-hq"], -1
```
