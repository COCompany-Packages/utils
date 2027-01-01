# Patrón Singleton (`singleton.ts`)

> **Idioma:** [English](./singleton.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Contenedores *Singleton* funcionales perezosos y seguros contra re-entrada (`createSingleton`) junto con registros tipados entre archivos (`createSingletonRegistry`), con liberación determinista del ciclo de vida (`onDispose`, `.reset()`, `.unregister()`, `.clear()`) para un aislamiento limpio en pruebas y una gestión segura de recursos.

---

## Propósito y cuándo usarlo

Los *singletons* clásicos basados en clases con campos estáticos globales se inicializan de forma temprana, son difíciles de reiniciar entre pruebas unitarias, resultan vulnerables a errores de inicialización circular y complican el cierre ordenado de recursos.

Este módulo sustituye los *singletons* estáticos por contenedores explícitos y perezosos que:
- Difieren la construcción hasta la primera llamada a `.get()`.
- Detectan llamadas re-entrantes circulares dentro de `factory()` y fallan inmediatamente con un `Error` descriptivo.
- Permiten inspección no destructiva mediante `.peek()` e `.isInitialized()` sin disparar la inicialización.
- Soportan limpieza determinista mediante hooks `onDispose` al llamar `.reset()`, `.unregister()`, `.clear()` o al sobrescribir una clave.
- Escalan entre módulos mediante `createSingletonRegistry` con un mapa tipado `SingletonMap`.

**Usa este patrón cuando:**
- Necesites un único cliente compartido, pool de conexiones, instantánea de configuración o colector de telemetría creado bajo demanda.
- Tus pruebas unitarias o de integración requieran reiniciar instancias compartidas entre casos sin filtrar recursos abiertos.
- Múltiples módulos necesiten registrar y resolver *singletons* con nombre y tipado estricto en tiempo de compilación.

**Evítalo o combínalo con alternativas cuando:**
- Necesites instancias aisladas por solicitud o por renderizado SSR — prefiere `createRegistry().createScope()` de `@co-company/utils/patterns`.
- Necesites múltiples instancias compartidas indexadas por estado intrínseco — usa [`createFlyweightPool`](./flyweight.es.md).

---

## Importación

```ts
import {
    createSingleton,
    createSingletonRegistry,
    type SafeSingleton,
    type CreateSingletonOptions,
    type SingletonMap,
    type CreateSingletonRegistryOptions,
    type SingletonRegistry,
} from "@co-company/utils/patterns";
```

---

## Referencia de la API

### Tipos e interfaces exportados

| Símbolo | Definición / Propiedades | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `SafeSingleton<T>` | `{ get(): T; peek(): T \| undefined; isInitialized(): boolean; reset(): void }` | — | Manejador devuelto por `createSingleton` que gestiona una única instancia perezosa de `T`. |
| `CreateSingletonOptions<T>` | `{ readonly onDispose?: (instance: T) => void }` | `{}` (`onDispose = undefined`) | Opciones de ciclo de vida para `createSingleton` y `SingletonRegistry.register`. |
| `SingletonMap<T>` | `{ readonly [K in keyof T]: unknown }` | — | Restricción de tipo que mapea claves de texto a tipos de instancia para `SingletonRegistry<TSingletons>`. |
| `CreateSingletonRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined }` | `{}` (`allowOverwrite = true`) | Configuración del registro que controla el comportamiento ante registros duplicados. |
| `SingletonRegistry<TSingletons>` | Interfaz de registro fuertemente tipada por `keyof TSingletons & string` | — | Registro entre archivos de instancias `SafeSingleton` con gestión centralizada del ciclo de vida. |

### Funciones exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createSingleton<T>(factory, options?)` | `factory: () => T`<br>`options?: CreateSingletonOptions<T>` | `options = {}` | `SafeSingleton<T>` | Crea un contenedor singleton perezoso y seguro contra re-entrada. `factory` se ejecuta una sola vez en el primer `.get()`. Si `factory` lanza una excepción, el estado permanece no inicializado para permitir reintentar en un `.get()` posterior. |
| `createSingletonRegistry<TSingletons>(options?)` | `options?: CreateSingletonRegistryOptions` | `options = {}` (`allowOverwrite = true`) | `SingletonRegistry<TSingletons>` | Crea un mapa entre archivos de `SafeSingleton` nombrados con `.reset()`, `.unregister()` y `.clear()` centralizados. |

### Métodos de `SafeSingleton<T>`

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `get()` | *(ninguno)* | `T` | Devuelve la instancia cacheada, invocando `factory()` de forma perezosa en la primera llamada. Lanza `Error("Circular re-entrant initialization detected in singleton factory")` si se llama re-entrantemente mientras `factory()` aún está ejecutándose. |
| `peek()` | *(ninguno)* | `T \| undefined` | Devuelve la instancia cacheada si ya está inicializada, o `undefined` sin disparar `factory()`. |
| `isInitialized()` | *(ninguno)* | `boolean` | Devuelve `true` si el singleton está actualmente inicializado, `false` en caso contrario (incluso tras `.reset()`). |
| `reset()` | *(ninguno)* | `void` | Si está inicializado y se configuró `options.onDispose`, invoca `onDispose(instance)`. Limpia la instancia cacheada y vuelve `isInitialized()` a `false`. Es una operación segura sin efecto si no estaba inicializado. |

### Métodos de `SingletonRegistry<TSingletons>`

| Método | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, factory, options?)` | `key: K`<br>`factory: () => TSingletons[K]`<br>`options?: CreateSingletonOptions<TSingletons[K]>` | `options = undefined` | `SingletonRegistry<TSingletons>` | Registra un singleton perezoso bajo `key` y devuelve el registro para encadenamiento fluido. Si `key` ya existe: lanza `Error('Singleton "<key>" is already registered')` si `allowOverwrite` es `false`; de lo contrario llama `.reset()` (ejecutando `onDispose` si estaba inicializado) sobre la entrada anterior antes de reemplazarla. |
| `get(key)` | `key: K` | *(obligatorio)* | `TSingletons[K]` | Inicializa perezosamente (si hace falta) y devuelve el singleton de `key`. Lanza `Error('No singleton registered for key "<key>"')` si no está registrada. |
| `peek(key)` | `key: K` | *(obligatorio)* | `TSingletons[K] \| undefined` | Devuelve la instancia inicializada de `key`, o `undefined` si no está registrada o aún no se ha inicializado. |
| `isInitialized(key)` | `key: K` | *(obligatorio)* | `boolean` | Devuelve `true` si `key` está registrada e inicializada; `false` en caso contrario. |
| `has(key)` | `key: K` | *(obligatorio)* | `boolean` | Devuelve `true` si existe una fábrica registrada bajo `key`. |
| `keys()` | *(ninguno)* | — | `readonly (keyof TSingletons & string)[]` | Devuelve todas las claves registradas en orden de inserción. |
| `reset(key?)` | `key?: K` | `key = undefined` | `void` | Reinicia una única entrada (invocando su `onDispose` si estaba inicializada) cuando se indica `key`; reinicia **todas** las entradas registradas cuando se omite. Las fábricas permanecen registradas para recreación perezosa. |
| `unregister(key)` | `key: K` | *(obligatorio)* | `boolean` | Reinicia la entrada (invocando `onDispose` si estaba inicializada) y elimina su registro. Devuelve `true` si existía, `false` en caso contrario. |
| `clear()` | *(ninguno)* | — | `void` | Reinicia todos los singletons registrados (invocando `onDispose` en los inicializados) y elimina todos los registros. |

---

## Ejemplo de uso independiente

```ts
import { createSingleton } from "@co-company/utils/patterns";

interface TelemetrySink {
    readonly startedAt: Temporal.Instant;
    readonly endpoint: string;
    track(event: string, metadata?: Record<string, unknown>): void;
    flushAndClose(): void;
}

const telemetrySingleton = createSingleton<TelemetrySink>(
    () => {
        const startedAt = Temporal.Now.instant();
        const buffer: Array<{ event: string; at: string; metadata?: Record<string, unknown> }> = [];

        return {
            startedAt,
            endpoint: "https://telemetry.co-company.internal/v1/ingest",
            track(event, metadata) {
                buffer.push({
                    event,
                    at: Temporal.Now.instant().toString(),
                    metadata,
                });
            },
            flushAndClose() {
                // Vacía los eventos pendientes antes de liberar recursos
                buffer.length = 0;
            },
        };
    },
    {
        // Se ejecuta automáticamente en reset() solo si el singleton fue inicializado
        onDispose: (sink) => sink.flushAndClose(),
    },
);

console.log(telemetrySingleton.isInitialized()); // false
console.log(telemetrySingleton.peek()); // undefined (NO dispara inicialización)

const telemetry = telemetrySingleton.get(); // Se inicializa perezosamente una sola vez
telemetry.track("invoice.issued", { invoiceId: "inv_9042" });

console.log(telemetrySingleton.isInitialized()); // true
console.log(telemetrySingleton.get() === telemetry); // true (misma instancia)

// Limpieza determinista en pruebas o apagado ordenado
telemetrySingleton.reset(); // Invoca flushAndClose() a través de onDispose
console.log(telemetrySingleton.isInitialized()); // false
```

---

## Ejemplo de registro y acceso entre múltiples archivos

Comparte un `SingletonRegistry` tipado entre módulos para que cada módulo de infraestructura registre sus fábricas perezosas mientras los consumidores resuelven instancias sin acoplarse a las implementaciones concretas.

### `registry.ts`

```ts
import {
    createSingletonRegistry,
    type SingletonMap,
} from "@co-company/utils/patterns";

export interface AppConfig {
    readonly region: string;
    readonly loadedAt: Temporal.Instant;
    readonly maxConnections: number;
}

export interface BillingClient {
    charge(accountId: string, amountCents: number): Promise<{ receiptId: string }>;
    close(): void;
}

export interface AppSingletons extends SingletonMap<AppSingletons> {
    readonly config: AppConfig;
    readonly billingClient: BillingClient;
}

// Registro compartido entre archivos
export const appSingletons = createSingletonRegistry<AppSingletons>();
```

### `feature-a.ts`

```ts
import { appSingletons } from "./registry.js";

/** Registra los singletons de infraestructura durante el arranque de la aplicación. */
export function registerInfrastructureSingletons(): void {
    appSingletons
        .register("config", () => ({
            region: "us-east-1",
            loadedAt: Temporal.Now.instant(),
            maxConnections: 20,
        }))
        .register(
            "billingClient",
            () => {
                // Puede resolver otro singleton perezosamente dentro de la fábrica
                const { region } = appSingletons.get("config");
                let closed = false;

                return {
                    async charge(accountId, amountCents) {
                        if (closed) {
                            throw new Error("BillingClient está cerrado");
                        }
                        return {
                            receiptId: `rcpt_${region}_${accountId}_${amountCents}`,
                        };
                    },
                    close() {
                        closed = true;
                    },
                };
            },
            {
                onDispose: (client) => client.close(),
            },
        );
}
```

### `feature-b.ts`

```ts
import { appSingletons } from "./registry.js";

/** Consume singletons registrados sin importar los módulos concretos de fábrica. */
export async function processSubscriptionRenewal(accountId: string, amountCents: number) {
    if (!appSingletons.has("billingClient")) {
        throw new Error("Los singletons de infraestructura no fueron inicializados");
    }

    // Instancia perezosamente billingClient (y config bajo demanda) en la primera llamada
    const billing = appSingletons.get("billingClient");
    const receipt = await billing.charge(accountId, amountCents);

    return {
        receiptId: receipt.receiptId,
        processedAt: Temporal.Now.instant().toString(),
    };
}
```

---

## Uso avanzado y variantes

### Protección contra sobrescritura, desregistro y seguridad ante re-entrada

```ts
import {
    createRegistry,
    createSingleton,
    createSingletonRegistry,
    createToken,
    type SingletonMap,
} from "@co-company/utils/patterns";

// 1. Evita registros duplicados accidentales con allowOverwrite: false
interface StrictServices extends SingletonMap<StrictServices> {
    readonly auditLog: { readonly entries: string[]; close(): void };
}

const strictRegistry = createSingletonRegistry<StrictServices>({
    allowOverwrite: false,
});

strictRegistry.register(
    "auditLog",
    () => ({ entries: [], close: () => undefined }),
    { onDispose: (log) => log.close() },
);

// Lanza: Error('Singleton "auditLog" is already registered')
// strictRegistry.register("auditLog", () => ({ entries: [], close: () => undefined }));

// Reemplazo explícito mediante unregister() (invoca onDispose si estaba inicializado)
strictRegistry.get("auditLog").entries.push(`boot@${Temporal.Now.instant().toString()}`);
strictRegistry.unregister("auditLog"); // Libera y elimina el registro
strictRegistry.register("auditLog", () => ({ entries: ["fresh"], close: () => undefined }));

// Reiniciar una sola clave vs reiniciar todas las claves en pruebas
strictRegistry.reset("auditLog"); // Libera solo "auditLog", conserva la fábrica registrada
strictRegistry.reset(); // Libera todos los singletons inicializados, conserva las fábricas

// 2. Protección contra re-entrada: las llamadas circulares fallan inmediatamente
const selfReferencing = createSingleton<string>(() => selfReferencing.get());
// selfReferencing.get() -> lanza Error("Circular re-entrant initialization detected in singleton factory")

// 3. Combinación de SafeSingleton con createRegistry + createToken para DI transversal
interface CacheClient {
    get(key: string): string | undefined;
    set(key: string, value: string): void;
    close(): void;
}

const CacheSingletonToken = createToken<ReturnType<typeof createSingleton<CacheClient>>>(
    "CacheSingleton",
);

const container = createRegistry({ allowOverwrite: false });

const cacheHandle = createSingleton<CacheClient>(
    () => {
        const store = new Map<string, string>();
        return {
            get: (k) => store.get(k),
            set: (k, v) => {
                store.set(k, v);
            },
            close: () => store.clear(),
        };
    },
    { onDispose: (c) => c.close() },
);

container.register(CacheSingletonToken, cacheHandle, {
    // Al liberar el contenedor raíz se reinicia y cierra automáticamente el singleton
    onDispose: (handle) => handle.reset(),
});

// Un ámbito hijo por solicitud puede resolver el manejador compartido o sobrescribirlo
const requestScope = container.createScope();
requestScope.resolve(CacheSingletonToken).get().set("currency", "USD");

// El apagado limpia tanto el contenedor como el recurso singleton
container.dispose();
```
