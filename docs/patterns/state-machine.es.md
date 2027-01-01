# State Machine (`state-machine.ts`)

> **Idioma:** [English](./state-machine.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

## Propósito y Cuándo Usarlo

El módulo **State Machine** proporciona una máquina de estados finitos funcional fuertemente tipada (`StateMachine<TState, TEvent, TContext>`) con guardas condicionales, acciones de transformación de contexto, historial de transiciones sellado con TC39 `Temporal.Instant`, suscripciones reactivas y un registro multiarchivo de planos reutilizables (`StateMachineRegistry`).

Usa este módulo cuando necesites:

- **Ciclos de vida explícitos e imposibles de corromper**: pedidos, tickets de soporte, pagos, tareas en segundo plano, flujos de registro o estados de conexión donde solo son válidas las transiciones `(estado, evento)` declaradas.
- **Transiciones con guardas y contexto**: valida precondiciones de dominio mediante `guard(context)` y calcula actualizaciones limpias de contexto dentro de `action(context)`.
- **Historial auditable de transiciones**: cada transición exitosa agrega un `StateTransitionRecord` sellado con `Temporal.Now.instant()` y notifica a todos los suscriptores activos.
- **Planos reutilizables entre archivos**: registra un plano una vez en un módulo e instancia máquinas independientes por entidad (con sobrescrituras opcionales de `initial` o `context`) desde cualquier otro módulo mediante `createStateMachineRegistry`.

---

## Referencia de API

### Tipos e Interfaces Exportados

| Exportación | Firma / Miembros | Por defecto | Comportamiento / Descripción |
| :--- | :--- | :--- | :--- |
| `StateTransitionConfig<TState extends string, TContext>` | `{ readonly target: TState; readonly guard?: (context: Readonly<TContext>) => boolean; readonly action?: (context: TContext) => TContext \| void }` | `guard = undefined`, `action = undefined` | Definición detallada de una transición. `guard` bloquea la transición si devuelve `false`. `action` recibe una copia superficial `{ ...currentContext }` y, si devuelve un valor distinto de `undefined`, reemplaza `context`. |
| `TransitionTarget<TState extends string, TContext>` | `TState \| StateTransitionConfig<TState, TContext>` | — | Forma corta con el estado destino directo (sin guarda ni acción) o un objeto `StateTransitionConfig` completo. |
| `StateMachineConfig<TState, TEvent, TContext = Record<string, unknown>>` | `{ readonly initial: TState; readonly context?: TContext; readonly transitions: Readonly<Record<TState, Partial<Record<TEvent, TransitionTarget<TState, TContext>>>>> }` | `context = {} as TContext` | Plano declarativo que define el estado inicial, contexto inicial opcional (copiado superficialmente al crear y en `reset()`) y mapa de transiciones válidas por estado. |
| `StateTransitionRecord<TState, TEvent>` | `{ readonly from: TState; readonly to: TState; readonly event: TEvent; readonly timestamp: Temporal.Instant }` | — | Registro inmutable de auditoría añadido a `history` y entregado a los listeners de `subscribe`. |
| `StateMachine<TState, TEvent, TContext = Record<string, unknown>>` | `readonly state: TState`<br>`readonly context: Readonly<TContext>`<br>`readonly history: readonly StateTransitionRecord<TState, TEvent>[]`<br>`can(event: TEvent): boolean`<br>`send(event: TEvent): { readonly changed: boolean; readonly state: TState; readonly context: Readonly<TContext> }`<br>`subscribe(listener): Unsubscribe`<br>`reset(): void` | — | Instancia en ejecución de la máquina de estados con guardas, contexto, historial y suscripciones. |
| `StateMachineSpec<TState = string, TEvent = string, TContext = Record<string, unknown>>` | `{ readonly state: TState; readonly event: TEvent; readonly context: TContext }` | `TState = string`, `TEvent = string`, `TContext = Record<string, unknown>` | Declara la unión de estados, la unión de eventos y el tipo de contexto para un plano nombrado dentro de `StateMachineMap`. |
| `StateMachineMap<T>` | `{ readonly [K in keyof T]: StateMachineSpec }` | — | Restricción de tipo que mapea claves de planos a sus definiciones `StateMachineSpec` para `StateMachineRegistry`. |
| `CreateStateMachineRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined }` | `allowOverwrite = true` | Configuración de `createStateMachineRegistry`. Con `false`, volver a registrar una clave existente lanza `Error`. |
| `StateMachineRegistry<TMachines>` | `register(key, config): StateMachineRegistry<TMachines>`<br>`create(key, overrides?): StateMachine<...>`<br>`has(key): boolean`<br>`keys(): readonly (keyof TMachines & string)[]`<br>`unregister(key): boolean`<br>`clear(): void` | — | Registro multiarchivo de planos `StateMachineConfig` reutilizables que instancian máquinas `StateMachine` independientes bajo demanda. |

### Funciones Exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createStateMachine<TState, TEvent, TContext>(config)` | `config: StateMachineConfig<TState, TEvent, TContext>` | `config.context = {} as TContext` | `StateMachine<TState, TEvent, TContext>` | Crea una máquina de estados finitos funcional con búsquedas seguras (`Object.hasOwn`), guardas, acciones de contexto, historial `Temporal.Instant` y suscripciones. |
| `createStateMachineRegistry<TMachines>(options?)` | `options?: CreateStateMachineRegistryOptions` | `options = {}` (`allowOverwrite = true`) | `StateMachineRegistry<TMachines>` | Crea un registro multiarchivo de planos `StateMachineConfig` reutilizables. |

### Detalle de Miembros de `StateMachine`

| Miembro | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `state` | *(getter)* | `TState` | Estado actual activo. |
| `context` | *(getter)* | `Readonly<TContext>` | Objeto de contexto actual. |
| `history` | *(getter)* | `readonly StateTransitionRecord<TState, TEvent>[]` | Registro cronológico de todas las transiciones completadas con marcas `Temporal.Instant`. |
| `can(event)` | `event: TEvent` | `boolean` | Devuelve `true` si `event` tiene una transición propia desde el `state` actual y su `guard(context)` opcional devuelve `true`; `false` en caso contrario. |
| `send(event)` | `event: TEvent` | `{ readonly changed: boolean; readonly state: TState; readonly context: Readonly<TContext> }` | Evalúa la transición y la guarda. Si no es válida o está bloqueada, devuelve `{ changed: false, state, context }`. Si procede, ejecuta `action({ ...currentContext })`, actualiza `context` si el retorno no es `undefined`, cambia `state`, agrega un registro con `Temporal.Now.instant()` a `history`, notifica a una copia de los suscriptores y devuelve `{ changed: true, state, context }`. |
| `subscribe(listener)` | `listener: (record: StateTransitionRecord<TState, TEvent>, context: Readonly<TContext>) => void` | `Unsubscribe` | Registra un listener de transiciones y devuelve la función para desuscribirse. |
| `reset()` | — | `void` | Restaura `state` a `config.initial`, hace copia superficial del `config.context` original y vacía `history`. Los suscriptores activos permanecen registrados. |

### Detalle de Métodos de `StateMachineRegistry`

| Método | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, config)` | `key: K`, `config: StateMachineConfig<...>` | — | `StateMachineRegistry<TMachines>` | Registra el plano bajo `key` y devuelve el registro para encadenar llamadas. Lanza `Error` si `allowOverwrite` es `false` y `key` ya existe. |
| `create(key, overrides?)` | `key: K`, `overrides?: { readonly initial?: TState \| undefined; readonly context?: Partial<TContext> \| undefined }` | `overrides = undefined` | `StateMachine<...>` | Instancia una `StateMachine` nueva e independiente a partir del plano `key`. Combina superficialmente `overrides.context` sobre `config.context` y usa `overrides.initial ?? config.initial`. Lanza `Error` si `key` no está registrado. |
| `has(key)` | `key: K` | — | `boolean` | Indica si existe un plano registrado bajo `key`. |
| `keys()` | — | — | `readonly (keyof TMachines & string)[]` | Devuelve todas las claves de planos registrados. |
| `unregister(key)` | `key: K` | — | `boolean` | Elimina el plano `key`. Devuelve `true` si existía, `false` en caso contrario. |
| `clear()` | — | — | `void` | Elimina todos los planos registrados. |

---

## Ejemplo de Uso Independiente

Modelado de un ciclo de aprobación de pedidos con guardas, acciones sobre el contexto, suscripciones e historial `Temporal.Instant`:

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
            REOPEN: "draft", // Forma corta sin guarda ni acción
        },
        approved: {},
    },
});

const stopLogging = orderMachine.subscribe((record, ctx) => {
    console.log(
        `[${record.timestamp.toString()}] ${record.from} --(${record.event})--> ${record.to} (intentos=${ctx.attempts})`,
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

## Ejemplo Multiarchivo de Registro y Acceso

Registra planos de flujos de trabajo reutilizables una sola vez e instancia máquinas independientes por entidad desde otros módulos usando `createStateMachineRegistry`.

### `registry.ts` — Registro Compartido de Planos de Máquinas de Estado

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

### `feature-a.ts` — Registro de Planos de Flujos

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

### `feature-b.ts` — Instanciación de Máquinas Independientes por Entidad

```ts
import { workflowRegistry } from "./registry.js";

export function runExportJob(jobId: string): void {
    // Cada tarea recibe una instancia aislada combinando su contexto específico
    const job = workflowRegistry.create("export.job", {
        context: { jobId, maxRetries: 3 },
    });

    job.send("START");
    job.send("FAIL");

    if (job.can("RETRY")) {
        job.send("RETRY"); // retries pasa a 1
    }

    job.send("SUCCEED");
    console.log(`Tarea ${job.context.jobId} terminó en "${job.state}" tras ${job.history.length} transiciones`);
}
```

---

## Ejemplo de Variante / Uso Avanzado

### Rehidratación con `initial`, Rechazo por Guarda, Duraciones `Temporal.Instant`, `allowOverwrite: false` y `unregister()`

Muestra cómo rehidratar una entidad persistida en un estado intermedio, medir intervalos con `Temporal.Instant`, evitar sobrescrituras accidentales de planos y retirar un flujo obsoleto:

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

// 1. El registro duplicado lanza error cuando `allowOverwrite: false`
try {
    machines.register("ticket", {
        initial: "open",
        transitions: { open: {}, triaged: {}, resolved: {}, closed: {} },
    });
} catch (error) {
    console.warn((error as Error).message); // State machine "ticket" is already registered
}

// 2. La guarda rechaza la transición sin lanzar excepciones ni alterar el historial
const unassigned = machines.create("ticket", { context: { ticketId: "T-10" } });
const blocked = unassigned.send("ASSIGN");
console.log(blocked.changed, blocked.state, unassigned.history.length); // false, "open", 0

// 3. Rehidrata un ticket cargado desde base de datos que ya estaba en estado "triaged"
const rehydrated = machines.create("ticket", {
    initial: "triaged",
    context: { ticketId: "T-42", assignee: "agent-7" },
});
rehydrated.send("RESOLVE");
rehydrated.send("CLOSE");

const [firstStep, lastStep] = [rehydrated.history[0]!, rehydrated.history[rehydrated.history.length - 1]!];
const elapsedNs = lastStep.timestamp.since(firstStep.timestamp).total({ unit: "nanoseconds" });
console.log(`Duración T-42 resolved->closed: ${elapsedNs} ns`);

// 4. Desregistra un plano de flujo de trabajo retirado
console.log(machines.unregister("ticket"), machines.has("ticket")); // true, false
```
