# Strategy (`strategy.ts`)

> **Idioma:** [English](./strategy.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

## Propósito y Cuándo Usarlo

El patrón **Strategy** encapsula una familia de algoritmos intercambiables bajo una única firma de función (`StrategyFn<TInput, TOutput>`) y selecciona la implementación activa en tiempo de ejecución mediante un `StrategyRegistry<TKey, TInput, TOutput>` fuertemente tipado.

Usa este módulo cuando necesites:

- **Eliminar cadenas extensas de `switch` / `if-else`**: reemplaza lógica condicional compleja (niveles de descuento, cálculo de envíos, reglas fiscales, exportadores de documentos o modos de ordenamiento) por funciones extensibles y fáciles de probar.
- **Extensibilidad multiarchivo (principio Abierto/Cerrado)**: define el `StrategyRegistry` compartido en un archivo y deja que cada módulo registre sus propias claves de estrategia sin modificar el despachador central.
- **Manejo elegante de respaldo (*fallback*)**: configura una estrategia `fallback` opcional para claves ausentes en lugar de lanzar excepciones.
- **Registro dinámico seguro y estrechamiento de tipos**: protege contra sobrescrituras accidentales con `allowOverwrite: false`, valida cadenas externas con el *type guard* `has(key): key is TKey`, y retira estrategias obsoletas mediante `unregister()`.

---

## Referencia de API

### Tipos e Interfaces Exportados

| Exportación | Firma / Miembros | Por defecto | Comportamiento / Descripción |
| :--- | :--- | :--- | :--- |
| `StrategyFn<TInput, TOutput>` | `(input: TInput) => TOutput` | — | Función pura o con efectos que representa un algoritmo intercambiable (`TOutput` puede ser `Promise<...>` para estrategias asíncronas). |
| `CreateStrategyRegistryOptions<TInput, TOutput>` | `{ readonly fallback?: StrategyFn<TInput, TOutput> \| undefined; readonly allowOverwrite?: boolean \| undefined }` | `fallback = undefined`, `allowOverwrite = true` | Configuración de `createStrategyRegistry`. `fallback` se devuelve en `resolve()` / ejecuta en `execute()` cuando falta la clave; si se omite, lanza `Error`. Cuando `allowOverwrite` es `false`, volver a registrar una clave existente lanza `Error`. |
| `StrategyRegistry<TKey extends string, TInput, TOutput>` | `register(key: TKey, strategy: StrategyFn<TInput, TOutput>): StrategyRegistry<TKey, TInput, TOutput>`<br>`unregister(key: TKey): boolean`<br>`has(key: string): key is TKey`<br>`keys(): readonly TKey[]`<br>`resolve(key: TKey): StrategyFn<TInput, TOutput>`<br>`execute(key: TKey, input: TInput): TOutput`<br>`clear(): void` | — | Registro fuertemente tipado que asocia claves `TKey` con implementaciones `StrategyFn<TInput, TOutput>`. |

### Funciones Exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createStrategyRegistry<TKey, TInput, TOutput>(initial?, options?)` | `initial?: Partial<Record<TKey, StrategyFn<TInput, TOutput>>>`, `options?: CreateStrategyRegistryOptions<TInput, TOutput>` | `initial = {}`, `options = {}` (`fallback = undefined`, `allowOverwrite = true`) | `StrategyRegistry<TKey, TInput, TOutput>` | Crea un registro funcional de estrategias precargado con las entradas definidas en `initial` y configurado con `fallback` y `allowOverwrite` opcionales. |

### Detalle de Métodos de `StrategyRegistry`

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `register(key, strategy)` | `key: TKey`, `strategy: StrategyFn<TInput, TOutput>` | `StrategyRegistry<TKey, TInput, TOutput>` | Registra `strategy` bajo `key` y devuelve el registro para encadenar llamadas. Lanza `Error` si `allowOverwrite` es `false` y `key` ya está registrada. |
| `unregister(key)` | `key: TKey` | `boolean` | Elimina `key` del registro. Devuelve `true` si existía y fue eliminada, `false` en caso contrario. |
| `has(key)` | `key: string` | `key is TKey` | Predicado de tipo (*type guard*) que devuelve `true` si `key` está registrada, estrechando cualquier `string` en tiempo de ejecución a `TKey`. |
| `keys()` | — | `readonly TKey[]` | Devuelve el arreglo con todas las claves de estrategias actualmente registradas. |
| `resolve(key)` | `key: TKey` | `StrategyFn<TInput, TOutput>` | Devuelve la estrategia asociada a `key`, o `options.fallback` si existe. Lanza `Error(\`No strategy registered for key "${key}"\`)` si ninguna está disponible. |
| `execute(key, input)` | `key: TKey`, `input: TInput` | `TOutput` | Resuelve la estrategia mediante `resolve(key)` y la invoca inmediatamente con `input`. |
| `clear()` | — | `void` | Elimina todas las estrategias registradas (manteniendo `options.fallback` si fue configurado). |

---

## Ejemplo de Uso Independiente

Selección en tiempo de ejecución de calculadoras regionales de envío con una estrategia de respaldo:

```ts
import { createStrategyRegistry } from "@co-company/utils/patterns";

type ShippingTier = "standard" | "express" | "overnight" | "pickup";

interface ParcelQuoteInput {
    readonly weightKg: number;
    readonly distanceKm: number;
}

const shippingRates = createStrategyRegistry<ShippingTier, ParcelQuoteInput, number>(
    {
        standard: ({ weightKg, distanceKm }) => 5 + weightKg * 1.2 + distanceKm * 0.02,
        express: ({ weightKg, distanceKm }) => 12 + weightKg * 2.1 + distanceKm * 0.04,
        overnight: ({ weightKg }) => 29 + weightKg * 4.5,
    },
    {
        // Se usa para "pickup" o cualquier modalidad no registrada en lugar de lanzar error
        fallback: () => 0,
    },
);

const expressCost = shippingRates.execute("express", { weightKg: 2.5, distanceKm: 300 });
const pickupCost = shippingRates.execute("pickup", { weightKg: 2.5, distanceKm: 300 });

console.log("Express:", expressCost.toFixed(2)); // "29.25"
console.log("Recogida en tienda (fallback):", pickupCost); // 0
console.log("Modalidades registradas:", shippingRates.keys()); // ["standard", "express", "overnight"]
```

---

## Ejemplo Multiarchivo de Registro y Acceso

Expón un `StrategyRegistry` compartido en un módulo, registra estrategias de precios desde módulos de negocio y consúmelas desde el flujo de cobro sin acoplamiento directo.

### `registry.ts` — Registro Compartido de Estrategias

```ts
import { createStrategyRegistry } from "@co-company/utils/patterns";

export type PricingStrategyKey = "standard" | "vip" | "enterprise" | "promo-black-friday";

export interface PricingContext {
    readonly subtotalCents: number;
    readonly seatCount: number;
    readonly evaluatedAt: Temporal.Instant;
}

export const pricingStrategies = createStrategyRegistry<PricingStrategyKey, PricingContext, number>(
    {
        standard: ({ subtotalCents }) => subtotalCents,
    },
    {
        allowOverwrite: false,
        fallback: ({ subtotalCents }) => subtotalCents,
    },
);
```

### `feature-a.ts` — Registro de Estrategias de Fidelización

```ts
import { pricingStrategies } from "./registry.js";

export function registerLoyaltyStrategies(): void {
    pricingStrategies
        .register("vip", ({ subtotalCents }) => Math.round(subtotalCents * 0.85))
        .register("enterprise", ({ subtotalCents, seatCount }) => {
            const discountRate = seatCount >= 50 ? 0.7 : 0.8;
            return Math.round(subtotalCents * discountRate);
        });
}
```

### `feature-b.ts` — Validación de Claves y Ejecución

```ts
import { pricingStrategies } from "./registry.js";

export function calculateCheckoutTotal(requestedTier: string, subtotalCents: number, seatCount: number): number {
    // Estrecha una cadena externa no confiable (ej. parámetro HTTP) con el type guard `has()`
    const tier = pricingStrategies.has(requestedTier) ? requestedTier : "standard";

    return pricingStrategies.execute(tier, {
        subtotalCents,
        seatCount,
        evaluatedAt: Temporal.Now.instant(),
    });
}
```

---

## Ejemplo de Variante / Uso Avanzado

### Modo Estricto `allowOverwrite: false`, Respaldo vs. Excepción, `resolve()` y `unregister()` Dinámico

Muestra cómo exigir registro único sin sobrescritura, resolver una estrategia una sola vez para procesar lotes, retirar una estrategia obsoleta con `unregister()` y contrastar el comportamiento con y sin `fallback`:

```ts
import { createStrategyRegistry } from "@co-company/utils/patterns";

type ExportFormat = "csv" | "json" | "legacy-xml";

interface ExportRow {
    readonly id: string;
    readonly total: number;
}

// 1. Registro estricto: sin fallback y sin sobrescrituras accidentales
const exporters = createStrategyRegistry<ExportFormat, readonly ExportRow[], string>(
    {
        json: (rows) => JSON.stringify(rows),
    },
    { allowOverwrite: false },
);

exporters
    .register("csv", (rows) => ["id,total", ...rows.map((r) => `${r.id},${r.total}`)].join("\n"))
    .register("legacy-xml", (rows) => `<rows>${rows.map((r) => `<r id="${r.id}">${r.total}</r>`).join("")}</rows>`);

// El registro duplicado falla inmediatamente con `allowOverwrite: false`
try {
    exporters.register("csv", () => "");
} catch (error) {
    console.warn((error as Error).message); // Strategy "csv" is already registered
}

// 2. Resuelve la función de estrategia una sola vez y reutilízala en múltiples lotes
const csvFormatter = exporters.resolve("csv");
const batchOutput = csvFormatter([
    { id: "inv-1", total: 120 },
    { id: "inv-2", total: 340 },
]);
console.log(batchOutput);

// 3. Retira una estrategia obsoleta y comprueba el error estricto al no haber fallback
const wasRemoved = exporters.unregister("legacy-xml");
console.log("Se eliminó legacy-xml:", wasRemoved); // true

try {
    exporters.execute("legacy-xml", []);
} catch (error) {
    console.warn((error as Error).message); // No strategy registered for key "legacy-xml"
}

// 4. Vaciar un registro con `fallback` mantiene operativo el respaldo
const resilient = createStrategyRegistry<"primary" | "backup", string, string>(
    { primary: (msg) => `[primary] ${msg}` },
    { fallback: (msg) => `[fallback] ${msg}` },
);
resilient.clear();
console.log(resilient.execute("primary", "ping")); // "[fallback] ping"
```
