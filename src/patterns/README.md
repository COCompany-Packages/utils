# `@co-company/utils/patterns`

Catálogo completo de patrones de diseño y resilencia funcionales en TypeScript (cero dependencias externas y 100% compatibles con TC39 `Temporal`). El archivo barril `src/patterns/index.ts` re-exporta los 13 módulos de patrones que componen esta carpeta:

1. `result.ts` — Tipo `Result<T, E>` (Programación Orientada a Ferrocarril / *Railway-Oriented Programming*).
2. `pipeline.ts` — `Pipeline`, `ResultPipeline`, `executeObservablePipeline`, `runParallel` y `compose` (middleware).
3. `observer.ts` — `createObservable` (`Subject<T>` / `ReadonlyObservable<T>`).
4. `pubsub.ts` — `createEventEmitter`, `BaseEvent`, `InMemoryEventBus` y eventos de dominio.
5. `strategy.ts` — `createStrategyRegistry`.
6. `factory.ts` — `createFactory`.
7. `builder.ts` — `createBuilder` (constructor fluido inmutable).
8. `singleton.ts` — `createSingleton` (perezoso, seguro contra re-entrada y reiniciable en pruebas).
9. `command.ts` — `createCommandInvoker` (pilas acotadas de *undo/redo*).
10. `state-machine.ts` — `createStateMachine` (máquina de estados finitos con guardas, contexto e historial `Temporal.Instant`).
11. `chain-of-responsibility.ts` — `createChain`.
12. `decorator.ts` — `decorate`, `withBeforeAfter`, `withMemoize`, `withTiming` y tipos de decoradores TC39 Stage 3.
13. `retry.ts` — `retry` y `retryResult` (retroceso exponencial, *jitter*, `AbortSignal` y soporte de logger).

## Importación (`index.ts`)

Todos los símbolos se importan directamente desde `@co-company/utils/patterns`:

```ts
import {
    // result.ts
    ok, err, Ok, Err, isOk, isErr, unwrapOr, map, flatMap, mapErr, match, fromPromise, tryCatch, all,
    // pipeline.ts
    Pipeline, createPipeline, executeObservablePipeline, ResultPipeline, createResultPipeline, runParallel, compose,
    // observer.ts
    createObservable,
    // pubsub.ts
    createEventEmitter, BaseEvent, InMemoryEventBus,
    // strategy.ts
    createStrategyRegistry,
    // factory.ts
    createFactory,
    // builder.ts
    createBuilder,
    // singleton.ts
    createSingleton,
    // command.ts
    createCommandInvoker,
    // state-machine.ts
    createStateMachine,
    // chain-of-responsibility.ts
    createChain,
    // decorator.ts
    decorate, withBeforeAfter, withMemoize, withTiming,
    // retry.ts
    retry, retryResult,
} from "@co-company/utils/patterns";
```

---

## 1. Result (`result.ts`)

Representa operaciones que pueden fallar sin lanzar excepciones mediante la unión discriminada `Result<T, E = AppError> = OkResult<T> | ErrResult<E>` (`{ ok: true, value: T } | { ok: false, error: E }`).

### Funciones y alias exportados

| Nombre | Parámetros | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `ok(value)` / `Ok(value)` | `value: T` | *(obligatorio)* | `OkResult<T>` | Crea un resultado exitoso (`Ok` es alias PascalCase de `ok`). |
| `err(error)` / `Err(error)` | `error: E` | *(obligatorio)* | `ErrResult<E>` | Crea un resultado fallido (`Err` es alias PascalCase de `err`). |
| `isOk(result)` | `result: Result<T, E>` | *(obligatorio)* | `result is OkResult<T>` | *Type guard* que verifica éxito. |
| `isErr(result)` | `result: Result<T, E>` | *(obligatorio)* | `result is ErrResult<E>` | *Type guard* que verifica error. |
| `unwrapOr(result, fallback)` | `result: Result<T, E>`, `fallback: T` | *(obligatorios)* | `T` | Extrae `result.value` o devuelve `fallback` si es `Err`. |
| `map(result, fn)` | `result: Result<T, E>`, `fn: (value: T) => U` | *(obligatorios)* | `Result<U, E>` | Transforma el valor exitoso conservando los errores intactos. |
| `flatMap(result, fn)` | `result: Result<T, E>`, `fn: (value: T) => Result<U, E2>` | *(obligatorios)* | `Result<U, E \| E2>` | Encadena una operación que también devuelve `Result`. |
| `mapErr(result, fn)` | `result: Result<T, E>`, `fn: (error: E) => F` | *(obligatorios)* | `Result<T, F>` | Transforma el error conservando los éxitos intactos. |
| `match(result, handlers)` | `result: Result<T, E>`, `handlers: { ok: (v: T) => R; err: (e: E) => R }` | *(obligatorios)* | `R` | Coincidencia exhaustiva sobre ambas ramas (`ok` y `err`). |
| `fromPromise(promise, mapError?)` | `promise: Promise<T>`, `mapError?: (reason: unknown) => E` | `mapError = undefined` | `Promise<Result<T, E>>` | Envuelve una promesa en `Result` sin rechazar nunca. |
| `tryCatch(fn, mapError?)` | `fn: () => T`, `mapError?: (reason: unknown) => E` | `mapError = undefined` | `Result<T, E>` | Ejecuta una función síncrona capturando excepciones en `Err`. |
| `all(results)` | `results: TResults` | *(obligatorio)* | `Result<TupleOfValues, UnionOfErrors>` | Combina una tupla/arreglo de `Result`; falla al primer `Err`. |

#### Ejemplo práctico

```ts
import { AppError } from "@co-company/utils/errors";
import { ok, err, map, flatMap, match, tryCatch, all } from "@co-company/utils/patterns";

const parsePort = (raw: string) =>
    tryCatch(
        () => {
            const n = Number(raw);
            if (!Number.isInteger(n) || n <= 0) throw new Error("Puerto inválido");
            return n;
        },
        (reason) => AppError.validation(String(reason)), // Convierte excepción en AppError tipado
    );

const combined = all([parsePort("8080"), ok("https://api.co-company.com")]);
const summary = match(
    flatMap(combined, ([port, url]) =>
        port === 8080 ? map(ok(`${url}:${port}`), (u) => u.toLowerCase()) : err(AppError.badRequest("Puerto no permitido")),
    ),
    {
        ok: (endpoint) => `Conectado a ${endpoint}`, // Rama exitosa
        err: (error) => `Error ${error.code}: ${error.message}`, // Rama de error
    },
);
```

---

## 2. Pipeline y Middleware (`pipeline.ts`)

Composición secuencial, observable, orientada a `Result`, paralela y estilo *middleware*.

### Tipos exportados

| Tipo | Propiedades / Firma | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `PipelineContext` | `{ correlationId: string; startedAtMs: number; metadata: Record<string, unknown> }` | `correlationId = generateUuid()`, `startedAtMs = Temporal.Now.instant().epochMilliseconds`, `metadata = {}` | Contexto compartido entre etapas. |
| `Stage<TInput, TOutput>` | `(input: TInput, context: PipelineContext) => Promise<TOutput> \| TOutput` | — | Etapa síncrona o asíncrona. (`StageInput<S>` y `StageOutput<S>` extraen sus tipos). |
| `ResultStage<TInput, TOutput, E>` | `(input: TInput, context: PipelineContext) => Promise<Result<TOutput, E>> \| Result<TOutput, E>` | `E = AppError` | Etapa para `ResultPipeline`. |
| `PipelineStepStatus` | `"pending" \| "running" \| "completed" \| "error" \| "skipped"` | — | Estado de una etapa observable. |
| `NamedPipelineStage<TInput, TOutput>` | `{ id: string; label: string; description?: string; skip?: (input, ctx) => boolean; run: Stage<TInput, TOutput> }` | `description = undefined`, `skip = undefined` | Definición de una etapa con nombre y predicado opcional de omisión. |
| `PipelineStepSnapshot` | `{ id, label, description?, status, durationMs: number \| null, error?, output? }` | — | Instantánea de progreso emitida tras cada cambio de etapa. |
| `PipelineExecutionHooks` | `{ onStepUpdate?: (snapshot: PipelineStepSnapshot, index: number) => void }` | `onStepUpdate = undefined` | Hook en tiempo real para UI o logging. |
| `ParallelResults<T>` | Tupla de los tipos de salida de `T` | — | Tipo de retorno inferido de `runParallel`. |
| `Next` / `Middleware<TCtx>` | `() => Promise<void>` / `(ctx: TCtx, next: Next) => Promise<void> \| void` | — | Firmas de *middleware* tipo cebolla (Koa/Express async). |

### Clases y funciones exportadas

| Símbolo | Parámetros | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `Pipeline.create<TInput>()` / `createPipeline<TInput>()` | *(ninguno)* | — | `Pipeline<TInput, TInput>` | Crea un pipeline inmutable tipado. Métodos: `.pipe(stage)` y `.execute(input, contextInit?)`. |
| `ResultPipeline.create<TInput, E>()` / `createResultPipeline<TInput, E>()` | *(ninguno)* | `E = AppError` | `ResultPipeline<TInput, TInput, E>` | Pipeline inmutable que corta ejecución al primer `err(...)`. Métodos: `.pipe(stage)` y `.execute(input, contextInit?)`. |
| `executeObservablePipeline(stages, input, options?)` | `stages`, `input`, `options?: { contextInit?: Partial<PipelineContext>; hooks?: PipelineExecutionHooks; startFromIndex?: number }` | `startFromIndex = 0` | `Promise<{ ok, value?, error?, failedIndex?, steps }>` | Ejecuta etapas con nombre midiendo duración con `Temporal.Now.instant()` e invocando `hooks.onStepUpdate`. |
| `runParallel(input, stages, context?)` | `input: TInput`, `stages: TStages`, `context?: PipelineContext` | `context` generado automáticamente | `Promise<ParallelResults<TStages>>` | Ejecuta múltiples etapas en paralelo sobre la misma entrada preservando tipos de tupla. |
| `compose(middlewares)` | `middlewares: readonly Middleware<TCtx>[]` | *(obligatorio)* | `Middleware<TCtx>` | Compone middlewares secuenciales; lanza `Error` si un middleware invoca `next()` más de una vez. |

#### Ejemplo práctico

```ts
import {
    createPipeline,
    createResultPipeline,
    executeObservablePipeline,
    runParallel,
    compose,
    ok,
} from "@co-company/utils/patterns";

// 1. Pipeline inmutable y ResultPipeline
const textPipeline = createPipeline<string>()
    .pipe((s) => s.trim()) // Etapa 1: limpia espacios
    .pipe((s) => s.toUpperCase()); // Etapa 2: pasa a mayúsculas
const normalized = await textPipeline.execute("  hola mundo  ", { metadata: { source: "cli" } });

const safePipe = createResultPipeline<number, string>().pipe((n) => ok(n * 2));
const doubled = await safePipe.execute(21);

// 2. Pipeline observable con hooks y skip
const obsResult = await executeObservablePipeline(
    [
        { id: "validate", label: "Validar", run: (n: unknown) => Number(n) },
        { id: "bonus", label: "Bono", skip: (n) => Number(n) < 10, run: (n) => Number(n) + 5 },
    ],
    15,
    {
        startFromIndex: 0, // Permite reanudar desde un índice específico
        hooks: { onStepUpdate: (step, idx) => console.log(idx, step.id, step.status, step.durationMs) },
    },
);

// 3. Ejecución paralela y composición de middlewares
const [len, upper] = await runParallel("temporal", [(s) => s.length, (s) => s.toUpperCase()]);
const mw = compose<{ trace: string[] }>([
    async (ctx, next) => { ctx.trace.push("before"); await next(); ctx.trace.push("after"); },
]);
await mw({ trace: [] }, async () => undefined);
```

---

## 3. Observer (`observer.ts`)

Patrón Observador reactivo ligero (`createObservable<T>()`) con operadores `.map`, `.filter`, conteo de suscriptores y semántica de finalización (`.complete()`).

### Tipos e interfaces exportados

- `Observer<T> = (value: T) => void`
- `Unsubscribe = () => void`
- `ReadonlyObservable<T>`: `subscribe(observer)`, `map(project)`, `filter(predicate)`, `subscriberCount`.
- `Subject<T>` (extiende `ReadonlyObservable<T>`): añade `next(value)`, `complete()` y `completed: boolean`.

### `createObservable<T>()`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| *(sin parámetros)* | — | — | Crea un nuevo `Subject<T>` independiente. Una vez llamado `.complete()`, las emisiones futuras se ignoran y `subscribe` devuelve una función vacía. |

#### Ejemplo práctico

```ts
import { createObservable } from "@co-company/utils/patterns";

const prices$ = createObservable<number>();
const highPrices$ = prices$
    .filter((p) => p >= 100) // Solo propaga montos >= 100
    .map((p) => `$${p.toFixed(2)}`); // Formatea el valor derivado

const unsub = highPrices$.subscribe((formatted) => console.log("Alerta:", formatted));
prices$.next(50); // Filtrado
prices$.next(125.5); // Emite "Alerta: $125.50"
unsub(); // Cancela suscripción
prices$.complete(); // Marca el flujo como finalizado y limpia observadores
```

---

## 4. Pub/Sub y Bus de Eventos de Dominio (`pubsub.ts`)

Proporciona un emisor de eventos fuertemente tipado (`createEventEmitter`) y una arquitectura de eventos de dominio (`DomainEvent`, `BaseEvent`, `IEventBus`, `InMemoryEventBus`) con aislamiento de errores.

### `createEventEmitter<TEvents>(options?)`

| Parámetro / Opción | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `options` | `CreateEventEmitterOptions` | `{}` | Configuración opcional del emisor. |
| `options.onError` | `(error: unknown, eventName: string) => void` | `undefined` | Manejador invocado cuando un listener falla en `emit` o `emitAsync`, evitando que un listener roto bloquee a los demás. |

Métodos de `TypedEventEmitter<TEvents>`: `on(event, listener)`, `once(event, listener)`, `off(event, listener)`, `emit(event, payload)`, `emitAsync(event, payload)`, `listenerCount(event)`, `clear()`.

### `BaseEvent<TPayload>`, `DomainEvent<TPayload>`, `IEventBus` e `InMemoryEventBus`

| Clase / Opción | Parámetro / Propiedad | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `new BaseEvent(payload, meta?)` | `payload` | `TPayload` | *(obligatorio)* | Carga útil del evento de dominio. |
| `meta.version` | `number` | `1` | Versión del esquema del evento. |
| `meta.correlationId` | `string` | `undefined` | ID de correlación para trazabilidad. |
| `meta.tenantId` | `string` | `undefined` | Identificador del inquilino. |
| `meta.occurredAt` | `string` | `Temporal.Now.instant().toString()` | Marca temporal ISO del evento. |
| `new InMemoryEventBus(options?)` | `options.onError` | `(error: unknown, event: DomainEvent) => void` | `undefined` | Callback de aislamiento de errores al ejecutar `publish(event)`. |

#### Ejemplo práctico

```ts
import { createEventEmitter, BaseEvent, InMemoryEventBus } from "@co-company/utils/patterns";

// 1. TypedEventEmitter
type AppEvents = { "user:login": { userId: string; at: string } };
const emitter = createEventEmitter<AppEvents>({
    onError: (err, name) => console.error(`Error en evento ${name}:`, err),
});
const off = emitter.once("user:login", (e) => console.log("Login:", e.userId));
await emitter.emitAsync("user:login", { userId: "u1", at: Temporal.Now.instant().toString() });
off();

// 2. DomainEvent + InMemoryEventBus
class OrderCreatedEvent extends BaseEvent<{ orderId: string }> {
    public readonly eventName = "order.created";
}
const bus = new InMemoryEventBus({
    onError: (err, ev) => console.error(`Fallo manejando ${ev.eventName}:`, err),
});
bus.subscribe<{ orderId: string }>("order.created", (ev) => console.log(ev.eventId, ev.payload.orderId));
await bus.publish(new OrderCreatedEvent({ orderId: "ord_1" }, { version: 2, tenantId: "acme" }));
```

---

## 5. Strategy (`strategy.ts`)

Registro funcional de estrategias intercambiables (`StrategyFn<TInput, TOutput>`, `StrategyRegistry<TKey, TInput, TOutput>`) con soporte de estrategia de respaldo.

### `createStrategyRegistry(initial?, options?)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `initial` | `Partial<Record<TKey, StrategyFn<TInput, TOutput>>>` | `{}` | Mapa inicial de estrategias registradas. |
| `options` | `{ readonly fallback?: StrategyFn<TInput, TOutput> }` | `{}` | Configuración opcional. |
| `options.fallback` | `StrategyFn<TInput, TOutput>` | `undefined` | Estrategia usada por `resolve`/`execute` cuando la clave no está registrada; si se omite, lanza `Error`. |

Métodos: `register(key, strategy)`, `has(key)`, `keys()`, `resolve(key)`, `execute(key, input)`.

#### Ejemplo práctico

```ts
import { createStrategyRegistry } from "@co-company/utils/patterns";

type DiscountKind = "none" | "vip" | "seasonal";
const pricing = createStrategyRegistry<DiscountKind, number, number>(
    {
        vip: (amount) => amount * 0.8, // 20% de descuento para VIP
        seasonal: (amount) => amount * 0.9, // 10% de descuento por temporada
    },
    {
        fallback: (amount) => amount, // Sin descuento si la clave no existe
    },
);

const finalPrice = pricing.execute("vip", 200); // -> 160
```

---

## 6. Factory (`factory.ts`)

Registro tipado de creadores (`FactoryCreator<TArgs, TResult>`, `FactoryRegistry<TKey, TArgs, TResult>`) para desacoplar la instanciación de objetos.

### `createFactory(initial?)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `initial` | `Partial<Record<TKey, FactoryCreator<TArgs, TResult>>>` | `{}` | Mapa inicial de funciones creadoras registradas por clave. |

Métodos: `register(key, creator)`, `has(key)`, `keys()`, `create(key, ...args)` (lanza `Error` si la clave no existe).

#### Ejemplo práctico

```ts
import { createFactory } from "@co-company/utils/patterns";

const notifierFactory = createFactory<"email" | "sms", [to: string], { send(msg: string): string }>({
    email: (to) => ({ send: (msg) => `EMAIL -> ${to}: ${msg}` }),
});
notifierFactory.register("sms", (to) => ({ send: (msg) => `SMS -> ${to}: ${msg}` }));

const notifier = notifierFactory.create("email", "ops@co-company.com");
notifier.send("Despliegue completado");
```

---

## 7. Builder (`builder.ts`)

Constructor fluido **inmutable** (`FluentBuilder<T>`) con validación opcional en `.build()`, que devuelve un objeto congelado (`Object.freeze`).

### `createBuilder(defaults, validate?)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `defaults` | `T` (`Record<string, unknown>`) | *(obligatorio)* | Estado inicial base del objeto a construir. |
| `validate` | `(value: T) => void` | `undefined` | Función opcional ejecutada justo antes de congelar y devolver el resultado en `.build()`. |

Métodos de `FluentBuilder<T>`: `with(key, value)`, `merge(patch)`, `when(condition, apply)`, `build()`.

#### Ejemplo práctico

```ts
import { createBuilder } from "@co-company/utils/patterns";

const query = createBuilder(
    { table: "invoices", limit: 20, onlyActive: false }, // Valores iniciales
    (cfg) => {
        if (cfg.limit <= 0) throw new Error("limit debe ser positivo"); // Validación al llamar build()
    },
)
    .with("limit", 50) // Retorna un nuevo builder inmutable con limit = 50
    .when(true, (b) => b.merge({ onlyActive: true })) // Aplica cambios condicionalmente
    .build(); // Devuelve Readonly congelado
```

---

## 8. Singleton (`singleton.ts`)

Contenedor *singleton* perezoso (`SafeSingleton<T>`) protegido contra inicialización circular re-entrante y con método `.reset()` para aislamiento limpio en pruebas.

### `createSingleton(factory, options?)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `factory` | `() => T` | *(obligatorio)* | Función invocada una única vez en la primera llamada a `.get()`. Si se llama recursivamente antes de terminar, lanza `Error`. |
| `options` | `CreateSingletonOptions<T>` | `{}` | Opciones de ciclo de vida. |
| `options.onDispose` | `(instance: T) => void` | `undefined` | Hook ejecutado al llamar a `.reset()` si la instancia ya estaba inicializada. |

Métodos de `SafeSingleton<T>`: `get()`, `peek()`, `isInitialized()`, `reset()`.

#### Ejemplo práctico

```ts
import { createSingleton } from "@co-company/utils/patterns";

const metricsClient = createSingleton(
    () => ({ createdAt: Temporal.Now.instant().toString(), close: () => undefined }), // Fábrica perezosa
    {
        onDispose: (client) => client.close(), // Libera recursos automáticamente al llamar reset()
    },
);

const instance = metricsClient.get(); // Inicializa una sola vez
metricsClient.isInitialized(); // -> true
metricsClient.reset(); // Invoca onDispose y limpia la instancia
```

---

## 9. Command (`command.ts`)

Invocador de comandos (`Command<TResult>`, `CommandInvoker`) con pilas acotadas de deshacer (*undo*) y rehacer (*redo*).

### `createCommandInvoker(options?)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `options` | `CreateCommandInvokerOptions` | `{}` | Configuración del historial. |
| `options.maxHistory` | `number` | `100` | Máximo de comandos con método `undo` retenidos en la pila (`Math.max(1, ...)`). |

Propiedades y métodos de `CommandInvoker`: `execute(command)`, `undo()`, `redo()`, `canUndo`, `canRedo`, `historySize`, `clear()`.

#### Ejemplo práctico

```ts
import { createCommandInvoker, type Command } from "@co-company/utils/patterns";

let counter = 0;
const invoker = createCommandInvoker({
    maxHistory: 50, // Guarda hasta 50 operaciones reversibles
});

const incrementCmd: Command<number> = {
    name: "increment",
    execute: () => (counter += 1), // Acción principal
    undo: () => { counter -= 1; }, // Acción inversa para deshacer
};

await invoker.execute(incrementCmd); // counter === 1
await invoker.undo(); // counter === 0
await invoker.redo(); // counter === 1
```

---

## 10. State Machine (`state-machine.ts`)

Máquina de estados finitos fuertemente tipada (`StateMachine<TState, TEvent, TContext>`) con guardas condicionales, acciones de actualización de contexto, suscripciones e historial sellado con `Temporal.Instant`.

### Tipos y configuración (`StateMachineConfig`, `StateTransitionConfig`, `StateTransitionRecord`)

| Propiedad | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `config.initial` | `TState` | *(obligatorio)* | Estado inicial de la máquina. |
| `config.context` | `TContext` | `{}` | Contexto inicial copiado superficialmente al crear y al ejecutar `.reset()`. |
| `config.transitions` | `Record<TState, Partial<Record<TEvent, TransitionTarget<TState, TContext>>>>` | *(obligatorio)* | Mapa de transiciones permitidas desde cada estado (acepta un estado destino directo o `{ target, guard?, action? }`). |
| `transition.target` | `TState` | *(obligatorio)* | Estado destino de la transición. |
| `transition.guard` | `(context: Readonly<TContext>) => boolean` | `undefined` | Predicado que bloquea la transición si devuelve `false`. |
| `transition.action` | `(context: TContext) => TContext \| void` | `undefined` | Función opcional que recibe una copia del contexto y puede devolver un nuevo contexto actualizado. |

Propiedades y métodos de `StateMachine`: `state`, `context`, `history` (registros `{ from, to, event, timestamp: Temporal.Instant }`), `can(event)`, `send(event)`, `subscribe(listener)`, `reset()`.

#### Ejemplo práctico

```ts
import { createStateMachine } from "@co-company/utils/patterns";

type OrderState = "draft" | "submitted" | "approved";
type OrderEvent = "SUBMIT" | "APPROVE";

const fsm = createStateMachine<OrderState, OrderEvent, { items: number }>({
    initial: "draft", // Estado de partida
    context: { items: 2 }, // Contexto inicial
    transitions: {
        draft: {
            SUBMIT: {
                target: "submitted", // Estado destino
                guard: (ctx) => ctx.items > 0, // Solo permite enviar si hay artículos
                action: (ctx) => ({ ...ctx }), // Acción opcional de contexto
            },
        },
        submitted: { APPROVE: "approved" }, // Forma corta sin guarda ni acción
        approved: {},
    },
});

const unsub = fsm.subscribe((record) => {
    console.log(`${record.from} -> ${record.to} (${record.timestamp.toString()})`);
});
fsm.send("SUBMIT"); // { changed: true, state: "submitted", context: { items: 2 } }
unsub();
```

---

## 11. Chain of Responsibility (`chain-of-responsibility.ts`)

Compone manejadores ordenados (`ChainHandler<TInput, TOutput>`, `ChainNext<TInput, TOutput>`) donde cada manejador puede resolver directamente o delegar en `next(input)`.

### `createChain(handlers, fallback?)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `handlers` | `readonly ChainHandler<TInput, TOutput>[]` | *(obligatorio)* | Lista ordenada de manejadores `(input, next) => ...`. |
| `fallback` | `(input: TInput) => Promise<TOutput> \| TOutput` | `undefined` | Manejador final si ningún eslabón detuvo la cadena; si se omite, lanza `Error`. |

#### Ejemplo práctico

```ts
import { createChain } from "@co-company/utils/patterns";

const resolveAuth = createChain<{ token?: string }, string>(
    [
        (req, next) => (req.token === "admin" ? "role:admin" : next(req)), // Cortocircuita si es admin
        (req, next) => (req.token ? "role:user" : next(req)), // Segundo manejador
    ],
    () => "role:guest", // Respaldo si ningún manejador resolvió la petición
);

const role = await resolveAuth({ token: "admin" }); // -> "role:admin"
```

---

## 12. Decorator (`decorator.ts`)

Combinadores funcionales de decoración más tipos auxiliares para **decoradores TC39 Stage 3** (`ClassDecoratorFn`, `MethodDecoratorFn`, `FieldDecoratorFn`, `GetterDecoratorFn`, `SetterDecoratorFn`, `AccessorDecoratorFn`, `DecoratorFactory`, `DecoratorMetadata`, `AnyDecoratorContext`).

### Funciones exportadas

| Nombre | Parámetros | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `decorate(fn, ...decorators)` | `fn`, `...decorators: FunctionDecorator<TArgs, TResult>[]` | *(obligatorios)* | `(...args: TArgs) => TResult` | Aplica decoradores de izquierda a derecha (el último queda como capa más externa). |
| `withBeforeAfter(hooks)` | `hooks: { before?: (...args) => void; after?: (result, ...args) => void }` | `before = undefined`, `after = undefined` | `FunctionDecorator` | Envuelve `fn` con hooks previos y posteriores. |
| `withMemoize(keyOf?)` | `keyOf?: (...args: TArgs) => string` | `(...args) => JSON.stringify(args)` | `FunctionDecorator` | Cachea resultados en un `Map` por clave calculada. |
| `withTiming(onMeasured)` | `onMeasured: (durationMs: number, ...args: TArgs) => void` | *(obligatorio)* | `FunctionDecorator` | Mide duración (síncrona o `Promise`) usando `Temporal.Now.instant().epochNanoseconds` (cero `Date`). |

#### Ejemplo práctico

```ts
import { decorate, withBeforeAfter, withMemoize, withTiming } from "@co-company/utils/patterns";

const computeTax = decorate(
    (subtotal: number, rate: number) => subtotal * rate,
    withMemoize((subtotal, rate) => `${subtotal}:${rate}`), // Cachea por clave personalizada
    withBeforeAfter({
        before: (subtotal) => console.log("Calculando impuesto para:", subtotal),
        after: (tax) => console.log("Resultado:", tax),
    }),
    withTiming((durationMs) => console.log(`Duración: ${durationMs.toFixed(3)} ms`)), // Medido con Temporal
);

computeTax(1000, 0.19); // -> 190
```

---

## 13. Retry (`retry.ts`)

Reintento resiliente de operaciones asíncronas o síncronas con retroceso exponencial, *jitter* anti-avalanchas, cancelación con `AbortSignal` e integración opcional con `@co-company/logger`.

### `RetryLoggerLike` y `RetryOptions`

| Propiedad | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `maxRetries` | `number \| undefined` | `3` | Reintentos máximos tras el intento inicial (`0` = sin reintentos). |
| `baseDelayMs` | `number \| undefined` | `100` | Retardo base en milisegundos (`min(maxDelayMs, baseDelayMs * 2^attempt)`). |
| `maxDelayMs` | `number \| undefined` | `5000` | Techo máximo del retardo en milisegundos. |
| `jitter` | `boolean \| undefined` | `true` | Aplica factor aleatorio `[0.5, 1.0]` para evitar tormentas sincronizadas de reintentos. |
| `signal` | `AbortSignal \| undefined` | `undefined` | Permite abortar inmediatamente entre intentos o durante la espera. |
| `shouldRetry` | `(error: unknown, attempt: number) => boolean` | `() => true` | Predicado que decide si un error concreto amerita reintento. |
| `onRetry` | `(info: { attempt: number; delayMs: number; error: unknown }) => void` | `undefined` | Callback invocado justo antes de dormir para cada reintento. |
| `logger` | `RetryLoggerLike \| undefined` | `undefined` | Logger opcional con método `warn?(message, context)` compatible con `@co-company/logger`. |

### `retry(operation, options?)` y `retryResult(operation, options?)`

| Función | Parámetros | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `retry(operation, options?)` | `operation: (attempt: number) => Promise<T> \| T`, `options?: RetryOptions` | `options = {}` | `Promise<T>` | Ejecuta y reintenta `operation`; relanza el último error si agota los intentos o se aborta. |
| `retryResult(operation, options?)` | `operation`, `options?: RetryOptions & { mapError?: (error: unknown) => E }` | `options = {}` | `Promise<Result<T, E>>` | Igual que `retry`, pero devuelve `Ok`/`Err` en lugar de lanzar excepciones. |

#### Ejemplo práctico

```ts
import { AppError } from "@co-company/utils/errors";
import { retry, retryResult } from "@co-company/utils/patterns";

const controller = new AbortController();

const data = await retry(
    async (attempt) => {
        const res = await fetch(`https://api.co-company.com/status?try=${attempt}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
    },
    {
        maxRetries: 3, // Hasta 3 reintentos adicionales
        baseDelayMs: 200, // Retroceso base de 200 ms (200, 400, 800...)
        maxDelayMs: 3_000, // Tope máximo de 3 segundos
        jitter: true, // Añade aleatoriedad para evitar tormentas de tráfico
        signal: controller.signal, // Permite cancelación cooperativa
        shouldRetry: (err) => !(err instanceof AppError && err.statusCode === 400), // No reintenta 400
        onRetry: ({ attempt, delayMs }) => console.log(`Reintento #${attempt} en ${delayMs} ms`),
    },
);

const safeResult = await retryResult(
    async () => "ok",
    {
        maxRetries: 2,
        mapError: (err) => AppError.serviceUnavailable(String(err)), // Mapea el error final a AppError
    },
);
```
