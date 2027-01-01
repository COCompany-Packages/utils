# Patrón Decorator (`decorator.ts`)

> **Idioma:** [English](./decorator.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Combinadores funcionales de decoración (`decorate`, `withBeforeAfter`, `withMemoize`, `withTiming`), un registro de decoradores nombrados entre archivos (`createDecoratorRegistry`) y tipos estrictos para **decoradores TC39 Stage 3** (`ClassDecoratorFn`, `MethodDecoratorFn`, `FieldDecoratorFn`, `GetterDecoratorFn`, `SetterDecoratorFn`, `AccessorDecoratorFn`, `DecoratorFactory`, `DecoratorMetadata`, `AnyDecoratorContext`).

---

## Propósito y cuándo usarlo

El patrón Decorator envuelve dinámicamente funciones o miembros de clase con comportamientos transversales —como caché, medición de tiempos, trazabilidad, auditoría o validación— sin modificar la implementación original ni crear jerarquías rígidas de herencia.

`decorator.ts` cubre tres capas complementarias:
1. **Decoradores funcionales (`decorate`, `withBeforeAfter`, `withMemoize`, `withTiming`)** — Envoltorios de orden superior puros que preservan los tipos de parámetros y retorno, miden funciones síncronas y asíncronas (`Promise`) mediante TC39 `Temporal.Now.instant()` y ofrecen memoización segura contra colisiones.
2. **Registro de decoradores entre archivos (`createDecoratorRegistry`)** — Catálogo compartido de decoradores nombrados que distintos módulos registran de forma independiente y otros módulos aplican mediante `.apply(fn, ["memoize", "timing"])`.
3. **Tipos de decoradores TC39 Stage 3** — Alias de tipos TypeScript con costo cero en tiempo de ejecución alineados con los contextos estándar ECMAScript Stage 3.

**Usa este patrón cuando:**
- Quieras apilar responsabilidades transversales reutilizables (memoización, telemetría, auditoría, métricas) alrededor de funciones en un orden componible.
- Varios módulos aporten decoradores reutilizables a un registro central compartido.
- Escribas decoradores estándar TC39 Stage 3 para clases, métodos, campos, getters, setters o auto-accessors con firmas estrictas.

**Evítalo o combínalo con alternativas cuando:**
- Necesites interceptar lecturas, escrituras o eliminaciones arbitrarias de propiedades sobre un objeto completo — usa [`Proxy`](./proxy.es.md).
- Cada etapa transforme los datos hacia un tipo de salida distinto — usa `createPipeline` (`pipeline.ts`).

---

## Importación

```ts
import {
    // Combinadores funcionales de decoración
    decorate,
    withBeforeAfter,
    withMemoize,
    withTiming,
    type FunctionDecorator,
    // Registro de decoradores entre archivos
    createDecoratorRegistry,
    type AnyFunctionDecorator,
    type CreateDecoratorRegistryOptions,
    type DecoratorRegistry,
    // Tipos auxiliares para decoradores TC39 Stage 3
    type ClassDecoratorFn,
    type MethodDecoratorFn,
    type FieldDecoratorFn,
    type GetterDecoratorFn,
    type SetterDecoratorFn,
    type AccessorDecoratorFn,
    type DecoratorFactory,
    type DecoratorMetadata,
    type AnyDecoratorContext,
} from "@co-company/utils/patterns";
```

---

## Referencia de la API

### Tipos y combinadores funcionales

| Símbolo | Parámetros / Firma | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `FunctionDecorator<TArgs, TResult>` | `(fn: (...args: TArgs) => TResult) => (...args: TArgs) => TResult` | — | — | Firma de función de orden superior que envuelve una función preservando argumentos y tipo de retorno. |
| `decorate<TArgs, TResult>(fn, ...decorators)` | `fn: (...args: TArgs) => TResult`<br>`...decorators: readonly FunctionDecorator<TArgs, TResult>[]` | *(sin decoradores devuelve `fn`)* | `(...args: TArgs) => TResult` | Aplica decoradores de izquierda a derecha mediante `reduce`: `decorate(fn, d1, d2)` evalúa `d2(d1(fn))`, por lo que el **último** decorador es la capa más externa (entra primero, sale último). |
| `withBeforeAfter<TArgs, TResult>(hooks)` | `hooks: { readonly before?: (...args: TArgs) => void; readonly after?: (result: TResult, ...args: TArgs) => void }` | `before = undefined`<br>`after = undefined` | `FunctionDecorator<TArgs, TResult>` | Ejecuta `hooks.before?.(...args)` antes de `fn`, y `hooks.after?.(result, ...args)` de forma síncrona tras el retorno de `fn` (no se llama si `fn` lanza; en funciones async `result` es la `Promise` devuelta). |
| `withMemoize<TArgs, TResult>(keyOf?)` | `keyOf?: (...args: TArgs) => string` | Serializador estructural + por referencia integrado (`defaultMemoKey`) | `FunctionDecorator<TArgs, TResult>` | Cachea resultados en un `Map<string, TResult>` interno. El serializador por defecto soporta `undefined`, `null`, `NaN`, `-0`, `±Infinity`, `bigint`, `symbol`, objetos planos con claves ordenadas, arreglos, referencias circulares, objetos con `.toJSON()`, funciones e instancias de clase (por identidad `WeakMap`). |
| `withTiming<TArgs, TResult>(onMeasured)` | `onMeasured: (durationMs: number, ...args: TArgs) => void` | *(obligatorio)* | `FunctionDecorator<TArgs, TResult>` | Mide la duración en milisegundos con TC39 `Temporal.Now.instant().epochNanoseconds` (cero `Date`). Se dispara en `finally` para funciones síncronas (incluso si lanzan) y adjunta `.finally(...)` cuando `fn` devuelve una `Promise`, capturando el tiempo total hasta su resolución o rechazo. |

### Tipos auxiliares para decoradores TC39 Stage 3

| Tipo | Genéricos por defecto | Firma | Propósito |
| :--- | :--- | :--- | :--- |
| `ClassDecoratorFn<T>` | `T extends abstract new (...args: never[]) => unknown` | `(target: T, context: ClassDecoratorContext<T>) => T \| void` | Tipo para decoradores de clase Stage 3. |
| `MethodDecoratorFn<This, Args, Return>` | `This = unknown`, `Args = unknown[]`, `Return = unknown` | `(target: (this: This, ...args: Args) => Return, context: ClassMethodDecoratorContext<...>) => ((this: This, ...args: Args) => Return) \| void` | Tipo para decoradores de métodos de clase Stage 3. |
| `FieldDecoratorFn<This, Value>` | `This = unknown`, `Value = unknown` | `(target: undefined, context: ClassFieldDecoratorContext<This, Value>) => ((this: This, initialValue: Value) => Value) \| void` | Tipo para decoradores de inicializadores de campos Stage 3. |
| `GetterDecoratorFn<This, Value>` | `This = unknown`, `Value = unknown` | `(target: (this: This) => Value, context: ClassGetterDecoratorContext<This, Value>) => ((this: This) => Value) \| void` | Tipo para decoradores de getters Stage 3. |
| `SetterDecoratorFn<This, Value>` | `This = unknown`, `Value = unknown` | `(target: (this: This, value: Value) => void, context: ClassSetterDecoratorContext<This, Value>) => ((this: This, value: Value) => void) \| void` | Tipo para decoradores de setters Stage 3. |
| `AccessorDecoratorFn<This, Value>` | `This = unknown`, `Value = unknown` | `(target: ClassAccessorDecoratorTarget<This, Value>, context: ClassAccessorDecoratorContext<This, Value>) => ClassAccessorDecoratorResult<This, Value> \| void` | Tipo para decoradores de propiedades `accessor` Stage 3. |
| `DecoratorFactory<TArgs, TDecorator>` | *(obligatorio)* | `(...args: TArgs) => TDecorator` | Fábrica genérica que retorna un decorador configurado. |
| `DecoratorMetadata` | — | `Record<PropertyKey, unknown>` | Mapa de metadatos tipado compatible con `context.metadata`. |
| `AnyDecoratorContext` | — | Unión de las 6 interfaces `*DecoratorContext` de Stage 3 | Unión de contextos para utilidades genéricas de decoradores. |

### Tipos y fábrica del registro entre archivos

| Símbolo | Parámetros / Propiedades | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `AnyFunctionDecorator` | `FunctionDecorator<readonly unknown[], unknown>` | — | — | Alias con borrado de tipos almacenado internamente en `DecoratorRegistry`. |
| `CreateDecoratorRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined }` | `{}` (`allowOverwrite = true`) | — | Controla el manejo de claves duplicadas en `createDecoratorRegistry`. |
| `createDecoratorRegistry<TKey>(initial?, options?)` | `initial?: Partial<Record<TKey, AnyFunctionDecorator>>`<br>`options?: CreateDecoratorRegistryOptions` | `initial = {}`<br>`options = {}` (`allowOverwrite = true`) | `DecoratorRegistry<TKey>` | Crea un registro de decoradores funcionales con nombre para composición entre archivos. |

### Métodos de `DecoratorRegistry<TKey>`

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `register(key, decorator)` | `key: TKey`<br>`decorator: FunctionDecorator<TArgs, TResult>` | `DecoratorRegistry<TKey>` | Registra un decorador bajo `key` y devuelve el registro para encadenamiento. Lanza `Error('Decorator "<key>" is already registered')` si `allowOverwrite` es `false` y `key` ya existe. |
| `unregister(key)` | `key: TKey` | `boolean` | Elimina `key` del registro. Devuelve `true` si existía, `false` en caso contrario. |
| `has(key)` | `key: string` | `key is TKey` | *Type guard* que verifica si `key` está registrada. |
| `keys()` | *(ninguno)* | `readonly TKey[]` | Devuelve las claves registradas en orden de inserción. |
| `resolve(key)` | `key: TKey` | `AnyFunctionDecorator` | Devuelve el decorador registrado bajo `key`. Lanza `Error('No decorator registered for key "<key>"')` si no existe. |
| `apply(fn, keys)` | `fn: (...args: TArgs) => TResult`<br>`keys: readonly TKey[]` | `(...args: TArgs) => TResult` | Resuelve cada clave en `keys` (lanzando error si alguna falta) y envuelve `fn` con `decorate(fn, ...resolved)` (izquierda a derecha, última clave más externa). |
| `clear()` | *(ninguno)* | `void` | Elimina todos los decoradores registrados. |

---

## Ejemplo de uso independiente

```ts
import {
    decorate,
    withBeforeAfter,
    withMemoize,
    withTiming,
} from "@co-company/utils/patterns";

interface ShippingQuoteInput {
    readonly originZip: string;
    readonly destinationZip: string;
    readonly weightGrams: number;
}

const auditEvents: string[] = [];

// Orden de composición: withMemoize (más interna) -> withBeforeAfter -> withTiming (más externa)
// Al ser withTiming la capa más externa, mide tanto aciertos como fallos de caché.
const calculateShippingCents = decorate(
    (input: ShippingQuoteInput): number => {
        const zoneFactor = input.originZip.slice(0, 2) === input.destinationZip.slice(0, 2) ? 1 : 2;
        return 450 + Math.ceil(input.weightGrams / 100) * 75 * zoneFactor;
    },
    withMemoize((input) => `${input.originZip}->${input.destinationZip}:${input.weightGrams}`),
    withBeforeAfter({
        before: (input) => {
            auditEvents.push(`quote:start:${input.originZip}->${input.destinationZip}`);
        },
        after: (cents) => {
            auditEvents.push(`quote:done:${cents}c`);
        },
    }),
    withTiming((durationMs, input) => {
        auditEvents.push(
            `quote:timing:${input.weightGrams}g=${durationMs.toFixed(3)}ms@${Temporal.Now.instant().toString()}`,
        );
    }),
);

const firstCall = calculateShippingCents({
    originZip: "10001",
    destinationZip: "94107",
    weightGrams: 850,
}); // 1800 (calculado)

const secondCall = calculateShippingCents({
    originZip: "10001",
    destinationZip: "94107",
    weightGrams: 850,
}); // 1800 (servido desde la caché de memoize)
```

---

## Ejemplo de registro y acceso entre múltiples archivos

Centraliza decoradores reutilizables en un `DecoratorRegistry` compartido para que los módulos de observabilidad/caché los registren una sola vez y los módulos de negocio los apliquen por nombre.

### `registry.ts`

```ts
import { createDecoratorRegistry } from "@co-company/utils/patterns";

export type AppDecoratorKey = "memoize" | "timing" | "audit";

// Registro de decoradores compartido entre módulos
export const appDecorators = createDecoratorRegistry<AppDecoratorKey>();
```

### `feature-a.ts`

```ts
import { withBeforeAfter, withMemoize, withTiming } from "@co-company/utils/patterns";
import { appDecorators } from "./registry.js";

/** Registra decoradores transversales durante el arranque de la aplicación. */
export function registerObservabilityDecorators(
    emitMetric: (metric: { readonly name: string; readonly durationMs: number; readonly at: string }) => void,
    logAudit: (message: string) => void,
): void {
    appDecorators
        .register("memoize", withMemoize())
        .register(
            "audit",
            withBeforeAfter({
                before: (...args) => logAudit(`invoke args=${args.length}`),
                after: () => logAudit("invoke completed"),
            }),
        )
        .register(
            "timing",
            withTiming((durationMs) => {
                emitMetric({
                    name: "decorated.fn.duration_ms",
                    durationMs,
                    at: Temporal.Now.instant().toString(),
                });
            }),
        );
}
```

### `feature-b.ts`

```ts
import { appDecorators } from "./registry.js";

interface ExchangeRateQuery {
    readonly base: string;
    readonly quote: string;
}

/** Aplica decoradores registrados por nombre sin acoplarse a sus implementaciones. */
export function createExchangeRateLookup() {
    const rawLookup = async (query: ExchangeRateQuery): Promise<number> => {
        if (query.base === query.quote) return 1;
        return query.base === "USD" && query.quote === "EUR" ? 0.92 : 1.08;
    };

    // Aplicados de izquierda a derecha: memoize envuelve rawLookup, audit envuelve memoize, timing es la capa más externa
    return appDecorators.apply(rawLookup, ["memoize", "audit", "timing"]);
}
```

---

## Uso avanzado y variantes

### Medición asíncrona, memoización segura por defecto, registro estricto y decoradores Stage 3

```ts
import {
    createDecoratorRegistry,
    createRegistry,
    createToken,
    decorate,
    withMemoize,
    withTiming,
    type DecoratorFactory,
    type DecoratorRegistry,
    type MethodDecoratorFn,
} from "@co-company/utils/patterns";

// 1. withMemoize por defecto soporta bigint, NaN, -0, objetos con claves ordenadas y referencias circulares
const computeWeight = decorate(
    (payload: { readonly id: bigint; readonly factor: number }) =>
        Number(payload.id) * (Number.isNaN(payload.factor) ? 0 : payload.factor),
    withMemoize(), // Seguro incluso con bigint y NaN (sin TypeError de JSON.stringify)
);

computeWeight({ id: 42n, factor: Number.NaN }); // 0
computeWeight({ factor: Number.NaN, id: 42n }); // 0 (acierto en caché: claves ordenadas)

// 2. Medición asíncrona: withTiming espera a que la Promise finalice mediante .finally()
const durations: number[] = [];
const fetchInventory = decorate(
    async (sku: string): Promise<{ sku: string; checkedAt: string }> => {
        await Promise.resolve();
        return { sku, checkedAt: Temporal.Now.instant().toString() };
    },
    withTiming((durationMs) => {
        durations.push(durationMs);
    }),
);
await fetchInventory("SKU-778");

// 3. DecoratorRegistry estricto (allowOverwrite: false) + unregister + integración con PatternRegistry
type SecurityDecoratorKey = "trace" | "redact";
const securityDecorators = createDecoratorRegistry<SecurityDecoratorKey>(
    {},
    { allowOverwrite: false },
);

securityDecorators.register(
    "trace",
    withTiming((ms) => console.debug(`security call: ${ms.toFixed(2)}ms`)),
);

// Lanza: Error('Decorator "trace" is already registered')
// securityDecorators.register("trace", withMemoize());

// El reemplazo explícito requiere unregister() primero
securityDecorators.unregister("trace");
securityDecorators.register("trace", withMemoize());

const SecurityDecoratorsToken = createToken<DecoratorRegistry<SecurityDecoratorKey>>(
    "SecurityDecorators",
);
const container = createRegistry();
container.register(SecurityDecoratorsToken, securityDecorators);

// 4. Decorador de método TC39 Stage 3 tipado con DecoratorFactory y MethodDecoratorFn
const measureMethod: DecoratorFactory<[label: string], MethodDecoratorFn> =
    (label) =>
    (target, context) => {
        const methodName = String(context.name);
        return function (this: unknown, ...args: unknown[]) {
            const start = Temporal.Now.instant().epochNanoseconds;
            try {
                return target.apply(this, args);
            } finally {
                const elapsedMs =
                    Number(Temporal.Now.instant().epochNanoseconds - start) / 1_000_000;
                console.debug(`[${label}] ${methodName}: ${elapsedMs.toFixed(3)}ms`);
            }
        };
    };
```
