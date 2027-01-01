# Patrón Flyweight (`flyweight.ts`)

> **Idioma:** [English](./flyweight.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Pool *Flyweight* fuertemente tipado (`createFlyweightPool`) que comparte instancias de estado intrínseco inmutable por clave canónica, con desalojo LRU acotado opcional (`maxSize`), protección automática con `Object.freeze` (`freeze`), hooks de limpieza (`onEvict`) y métricas de aciertos/fallos/desalojos (`stats`).

---

## Propósito y cuándo usarlo

Cuando una aplicación crea miles de objetos lógicamente idénticos —como formateadores `Intl.NumberFormat` / `Intl.DateTimeFormat`, expresiones regulares compiladas, estilos tipográficos, descriptores de permisos o tablas de impuestos— duplicar el mismo estado intrínseco desperdicia memoria y ciclos de CPU.

`createFlyweightPool` separa el **estado intrínseco** (compartido, inmutable y agrupado por clave) del **estado extrínseco** (datos específicos de cada llamada):
- Usa serialización determinista con claves ordenadas (`stableSerialize`) por defecto, de modo que `{ locale: "en-US", currency: "USD" }` y `{ currency: "USD", locale: "en-US" }` comparten exactamente la misma instancia.
- Congela las instancias de objetos recién creadas por defecto (`freeze: true`) para evitar mutaciones accidentales del estado compartido.
- Soporta capacidad acotada con política LRU (`maxSize`) para mantener controlado el uso de memoria ante entradas de alta cardinalidad.
- Expone telemetría de efectividad de caché en tiempo real mediante `.stats` (`size`, `hits`, `misses`, `evictions`).

**Usa este patrón cuando:**
- Múltiples partes de la aplicación solicitan repetidamente objetos idénticos, costosos de construir e inmutables, indexados por configuración o atributos intrínsecos.
- Necesites memoria acotada (desalojo LRU) y métricas observables de aciertos/fallos.

**Evítalo o combínalo con alternativas cuando:**
- Exista una sola instancia compartida sin clave parametrizada — usa [`createSingleton`](./singleton.es.md).
- Necesites expiración por tiempo (TTL) sobre llamadas a métodos de un objeto arbitrario — usa [`createCachingProxy`](./proxy.es.md).

---

## Importación

```ts
import {
    createFlyweightPool,
    type FlyweightPoolStats,
    type CreateFlyweightPoolOptions,
    type FlyweightPool,
} from "@co-company/utils/patterns";
```

---

## Referencia de la API

### Tipos e interfaces exportados

| Símbolo | Propiedades | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `FlyweightPoolStats` | `{ readonly size: number; readonly hits: number; readonly misses: number; readonly evictions: number }` | — | Instantánea de telemetría devuelta por `pool.stats`. |
| `CreateFlyweightPoolOptions<TState, TInstance>` | `{ readonly keyOf?: (state: TState) => string; readonly maxSize?: number; readonly freeze?: boolean; readonly onEvict?: (instance: TInstance, key: string) => void }` | `{}` (ver detalles abajo) | Opciones de configuración para `createFlyweightPool`. |
| `FlyweightPool<TState, TInstance>` | `{ get(state); has(state); delete(state); clear(); keys(); readonly size; readonly stats }` | — | Interfaz fuertemente tipada del pool flyweight. |

### Detalles de `CreateFlyweightPoolOptions<TState, TInstance>`

| Opción | Tipo | Por defecto | Comportamiento |
| :--- | :--- | :--- | :--- |
| `keyOf` | `(state: TState) => string` | `(state) => stableSerialize(state)` | Calcula la clave canónica de texto para `state`. Por defecto usa serialización JSON determinista con claves ordenadas lexicográficamente. |
| `maxSize` | `number \| undefined` | `undefined` *(sin límite)* | Tope opcional de capacidad LRU. Si se especifica, se normaliza a un entero `>= 1` (valores no finitos usan `Number.MAX_SAFE_INTEGER`). Si una inserción excede `maxSize`, se desaloja la entrada usada menos recientemente, `evictions` aumenta en `1` y se invoca `onEvict`. |
| `freeze` | `boolean \| undefined` | `true` | Cuando es `true`, aplica `Object.freeze(created)` sobre instancias de objeto no nulas devueltas por `factory` para proteger el estado intrínseco compartido. |
| `onEvict` | `(instance: TInstance, key: string) => void` | `undefined` | Callback opcional invocado al desalojar una entrada por límite `maxSize`, al borrarla manualmente con `.delete()` o al vaciar con `.clear()`. |

### Funciones exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createFlyweightPool<TState, TInstance>(factory, options?)` | `factory: (state: TState) => TInstance`<br>`options?: CreateFlyweightPoolOptions<TState, TInstance>` | `options = {}` | `FlyweightPool<TState, TInstance>` | Crea un nuevo pool flyweight respaldado por un `Map<string, TInstance>` que mantiene el orden de recencia LRU. |

### Métodos y propiedades de `FlyweightPool<TState, TInstance>`

| Miembro | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `get(state)` | `state: TState` | `TInstance` | Calcula `key = keyOf(state)`. **En acierto:** incrementa `hits`, promueve la entrada a la posición más reciente y devuelve la instancia cacheada. **En fallo:** incrementa `misses`, ejecuta `factory(state)`, congela el resultado si `freeze` es `true` y es un objeto no nulo, lo guarda y desaloja la entrada más antigua si se supera `maxSize`. |
| `has(state)` | `state: TState` | `boolean` | Devuelve `true` si existe una instancia para `keyOf(state)`. **No** actualiza la recencia LRU ni modifica `hits`/`misses`. |
| `delete(state)` | `state: TState` | `boolean` | Elimina la entrada para `keyOf(state)`. Si existía, invoca `onEvict?.(instance, key)` y devuelve `true` (**no** incrementa `stats.evictions`). Devuelve `false` si no existía. |
| `clear()` | *(ninguno)* | `void` | Invoca `onEvict(instance, key)` para cada entrada almacenada (si está definido) y vacía el pool (**no** incrementa `stats.evictions` ni reinicia los contadores acumulados `hits`/`misses`). |
| `keys()` | *(ninguno)* | `readonly string[]` | Devuelve las claves canónicas actualmente almacenadas en orden LRU (la menos usada primero, la más reciente al final). |
| `size` *(getter)* | — | `number` | Número actual de instancias en el pool. |
| `stats` *(getter)* | — | `FlyweightPoolStats` | Devuelve una instantánea nueva `{ size, hits, misses, evictions }`. |

---

## Ejemplo de uso independiente

```ts
import { createFlyweightPool } from "@co-company/utils/patterns";

interface MoneyFormatSpec {
    readonly locale: string;
    readonly currency: "USD" | "EUR" | "COP";
    readonly fractionDigits: number;
}

interface MoneyFormatterFlyweight {
    readonly spec: MoneyFormatSpec;
    readonly createdAt: Temporal.Instant;
    format(amount: number): string;
}

// El estado intrínseco (locale + moneda + decimales) se comparte;
// El estado extrínseco (el monto) se pasa en cada invocación.
const formatterPool = createFlyweightPool<MoneyFormatSpec, MoneyFormatterFlyweight>(
    (spec) => {
        const intl = new Intl.NumberFormat(spec.locale, {
            style: "currency",
            currency: spec.currency,
            minimumFractionDigits: spec.fractionDigits,
            maximumFractionDigits: spec.fractionDigits,
        });

        return {
            spec,
            createdAt: Temporal.Now.instant(),
            format: (amount) => intl.format(amount),
        };
    },
);

// Aunque el orden de claves cambia, stableSerialize produce exactamente la misma clave
const usdA = formatterPool.get({ locale: "en-US", currency: "USD", fractionDigits: 2 });
const usdB = formatterPool.get({ fractionDigits: 2, currency: "USD", locale: "en-US" });

console.log(usdA === usdB); // true (misma instancia congelada)
console.log(Object.isFrozen(usdA)); // true
console.log(usdA.format(1499.5)); // "$1,499.50"
console.log(formatterPool.stats); // { size: 1, hits: 1, misses: 1, evictions: 0 }
```

---

## Ejemplo de registro y acceso entre múltiples archivos

Dado que `flyweight.ts` expone la primitiva pura del pool, combínalo con `createRegistry` y `createToken` de `@co-company/utils/patterns` para compartir pools entre archivos con limpieza automática.

### `registry.ts`

```ts
import {
    createRegistry,
    createToken,
    type FlyweightPool,
} from "@co-company/utils/patterns";

export interface BadgeStyleSpec {
    readonly variant: "info" | "warning" | "danger" | "success";
    readonly compact: boolean;
}

export interface BadgeStyle {
    readonly className: string;
    readonly iconName: string;
    readonly ariaRole: "status" | "alert";
}

export const BadgeStylePoolToken = createToken<FlyweightPool<BadgeStyleSpec, BadgeStyle>>(
    "BadgeStylePool",
);

// PatternRegistry compartido entre módulos
export const uiRegistry = createRegistry({ allowOverwrite: false });
```

### `feature-a.ts`

```ts
import { createFlyweightPool } from "@co-company/utils/patterns";
import {
    BadgeStylePoolToken,
    uiRegistry,
    type BadgeStyle,
    type BadgeStyleSpec,
} from "./registry.js";

/** Registra el pool compartido de estilos de etiquetas durante la inicialización de la UI. */
export function registerDesignSystemPools(): void {
    const pool = createFlyweightPool<BadgeStyleSpec, BadgeStyle>(
        ({ variant, compact }) => ({
            className: `badge badge--${variant}${compact ? " badge--compact" : ""}`,
            iconName: variant === "danger" ? "octagon-alert" : `badge-${variant}`,
            ariaRole: variant === "danger" || variant === "warning" ? "alert" : "status",
        }),
        { maxSize: 32, freeze: true },
    );

    uiRegistry.register(BadgeStylePoolToken, pool, {
        onDispose: (registeredPool) => registeredPool.clear(),
    });
}
```

### `feature-b.ts`

```ts
import { BadgeStylePoolToken, uiRegistry } from "./registry.js";

/** Resuelve estilos inmutables compartidos sin reservar objetos de estilo duplicados por fila. */
export function renderAlertBadges(items: ReadonlyArray<{ id: string; severity: "info" | "warning" | "danger" }>) {
    const badgePool = uiRegistry.resolve(BadgeStylePoolToken);

    return items.map((item) => {
        const style = badgePool.get({ variant: item.severity, compact: true });
        return {
            id: item.id,
            renderedAt: Temporal.Now.instant().toString(),
            ...style,
        };
    });
}
```

---

## Uso avanzado y variantes

### Desalojo LRU acotado (`maxSize`), `onEvict`, `keyOf` personalizado, `freeze: false` y aislamiento por ámbito

```ts
import {
    createFlyweightPool,
    createRegistry,
    createToken,
    type FlyweightPool,
} from "@co-company/utils/patterns";

// 1. Pool LRU acotado con keyOf personalizado, limpieza en onEvict y telemetría stats
interface TemplateKey {
    readonly tenantId: string;
    readonly templateId: string;
    readonly version: number;
}

interface CompiledTemplate {
    readonly id: string;
    readonly compiledAt: Temporal.Instant;
    renderCount: number; // Contador mutable -> requiere freeze: false
    render(vars: Record<string, string>): string;
    release(): void;
}

const evictedKeys: string[] = [];

const templatePool = createFlyweightPool<TemplateKey, CompiledTemplate>(
    ({ tenantId, templateId, version }) => ({
        id: `${tenantId}/${templateId}@v${version}`,
        compiledAt: Temporal.Now.instant(),
        renderCount: 0,
        render(vars) {
            this.renderCount += 1;
            return `[${this.id}] ${JSON.stringify(vars)}`;
        },
        release() {
            // Libera buffers externos o referencias a árboles compilados
        },
    }),
    {
        // Formato explícito y rápido en lugar de stableSerialize
        keyOf: ({ tenantId, templateId, version }) => `${tenantId}:${templateId}:v${version}`,
        maxSize: 2, // Conserva únicamente las 2 plantillas usadas más recientemente
        freeze: false, // Permite mutar renderCount internamente en instancias del pool
        onEvict: (instance, key) => {
            instance.release();
            evictedKeys.push(key);
        },
    },
);

const t1 = templatePool.get({ tenantId: "acme", templateId: "welcome", version: 1 }); // fallo
const t2 = templatePool.get({ tenantId: "acme", templateId: "receipt", version: 1 }); // fallo
templatePool.get({ tenantId: "acme", templateId: "welcome", version: 1 }); // acierto -> t1 pasa a MRU

// Insertar una 3.ª entrada desaloja la menos usada ("acme:receipt:v1"), NO "welcome"
const t3 = templatePool.get({ tenantId: "acme", templateId: "reset", version: 2 }); // fallo + desalojo

t1.render({ user: "ana" });
console.log(templatePool.keys()); // ["acme:welcome:v1", "acme:reset:v2"]
console.log(evictedKeys); // ["acme:receipt:v1"]
console.log(templatePool.stats); // { size: 2, hits: 1, misses: 3, evictions: 1 }

// delete() manual invoca onEvict sin incrementar stats.evictions
templatePool.delete({ tenantId: "acme", templateId: "reset", version: 2 }); // true
console.log(t2.id, t3.id);

// 2. Aislamiento por inquilino mediante PatternRegistry.createScope()
const TenantTemplatePoolToken = createToken<FlyweightPool<TemplateKey, CompiledTemplate>>(
    "TenantTemplatePool",
);

const rootRegistry = createRegistry();
const tenantScope = rootRegistry.createScope();
tenantScope.register(TenantTemplatePoolToken, templatePool, {
    onDispose: (pool) => pool.clear(),
});

// Al liberar el ámbito del inquilino se ejecuta pool.clear() y dispara onEvict en todas las entradas restantes
tenantScope.dispose();
```
