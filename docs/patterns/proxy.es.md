# Patrón Proxy (`proxy.ts`)

> **Idioma:** [English](./proxy.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Envoltorios estructurales basados en `Proxy` nativo de JavaScript para **inicialización perezosa virtual** (`createLazyProxy`), **control de acceso y auditoría** (`createAccessProxy`), **caché de métodos con TTL basado en TC39 `Temporal`** (`createCachingProxy`) y un **registro componible entre archivos** (`createProxyRegistry`).

---

## Propósito y cuándo usarlo

El patrón Proxy proporciona un sustituto transparente de otro objeto que permite diferir su construcción, imponer políticas de acceso, auditar lecturas o mutaciones y cachear llamadas costosas a métodos sin alterar la interfaz del objeto ni el código consumidor.

`proxy.ts` ofrece cuatro primitivas componibles:
1. **Proxy virtual (`createLazyProxy`)** — Difiere la ejecución de `factory()` hasta el primer acceso a propiedad, escritura, llamada a método, operador `in`, enumeración de claves o consulta de prototipo, preservando el enlace `this` en los métodos.
2. **Proxy de protección y auditoría (`createAccessProxy`)** — Impone modo de solo lectura (`readOnly`), guardas por propiedad (`canRead`, `canWrite`) y hooks de auditoría (`onRead`, `onWrite`).
3. **Proxy de caché (`createCachingProxy`)** — Memoiza métodos síncronos y asíncronos (`Promise`) con lista opcional de métodos (`methods`), expiración TTL basada en TC39 `Temporal.Now.instant()` (`ttlMs`), invalidación manual (`.invalidate()`, `.clearCache()`) y desalojo automático de promesas rechazadas.
4. **Registro de envoltorios Proxy (`createProxyRegistry`)** — Catálogo compartido entre archivos de capas `ProxyWrapper` reutilizables que se aplican en orden con `.wrap(target, ["audit", "readOnly"])`.

**Usa este patrón cuando:**
- Los consumidores esperan directamente la interfaz del objeto `T` (sin llamar `.get()`), pero necesitas inicialización diferida.
- Necesitas guardas granulares de lectura/escritura/borrado o auditoría a nivel de campo sobre configuraciones u objetos de dominio.
- Deseas caché transparente a nivel de método con TTL y protección contra promesas rechazadas sobre repositorios o clientes de API.

**Evítalo o combínalo con alternativas cuando:**
- Solo necesitas envolver funciones individuales (no objetos completos) — usa [`Decorator`](./decorator.es.md).
- Necesitas reinicio explícito del ciclo de vida (`onDispose`, `.reset()`) en lugar de reenvío transparente de propiedades — usa [`Singleton`](./singleton.es.md).

---

## Importación

```ts
import {
    createLazyProxy,
    createAccessProxy,
    createCachingProxy,
    createProxyRegistry,
    type AccessProxyOptions,
    type CachingProxyOptions,
    type CachingProxyHandle,
    type ProxyWrapper,
    type CreateProxyRegistryOptions,
    type ProxyRegistry,
} from "@co-company/utils/patterns";
```

---

## Referencia de la API

### Tipos e interfaces exportados

| Símbolo | Propiedades / Firma | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `AccessProxyOptions<T>` | `{ readonly readOnly?: boolean; readonly canRead?: (prop, target) => boolean; readonly canWrite?: (prop, value, target) => boolean; readonly onRead?: (prop, value) => void; readonly onWrite?: (prop, value) => void }` | `{}` (todas las guardas/hooks `undefined`, `readOnly = false`) | Configuración de políticas y auditoría para `createAccessProxy`. |
| `CachingProxyOptions<T>` | `{ readonly methods?: readonly (keyof T & string)[]; readonly ttlMs?: number; readonly keyOf?: (method: string, args: readonly unknown[]) => string }` | `{}` (todos los métodos cacheados, sin TTL, clave `stableSerialize`) | Configuración de caché para `createCachingProxy`. |
| `CachingProxyHandle<T>` | `{ readonly proxy: T; invalidate(method?: keyof T & string): void; clearCache(): void; readonly cacheSize: number }` | — | Manejador devuelto que expone el proxy cacheado junto con controles de invalidación. |
| `ProxyWrapper<T = object>` | `(target: T) => T` | — | Función que envuelve un objeto objetivo en un proxy devolviendo la misma interfaz `T`. |
| `CreateProxyRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined }` | `{}` (`allowOverwrite = true`) | Configuración del registro para controlar claves duplicadas. |
| `ProxyRegistry<TKey>` | Registro entre archivos de funciones `ProxyWrapper` con nombre | — | Registra, resuelve y compone capas de proxy sobre cualquier objeto objetivo mediante `.wrap()`. |

### Funciones exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createLazyProxy<T extends object>(factory)` | `factory: () => T` | *(obligatorio)* | `T` | Devuelve un proxy transparente alrededor de un objetivo aún no construido. Invoca `factory()` una única vez en la primera trampa (`get`, `set`, `has`, `deleteProperty`, `ownKeys`, `getOwnPropertyDescriptor`, `getPrototypeOf`). Enlaza los métodos devueltos a la instancia real. |
| `createAccessProxy<T extends object>(target, options?)` | `target: T`<br>`options?: AccessProxyOptions<T>` | `options = {}` (`readOnly = false`) | `T` | Envuelve `target` con control de lectura/escritura/borrado y hooks de auditoría:<br>• Si `canRead` devuelve `false`, lanza `Error('Read access denied for property "<prop>"')`.<br>• Con `readOnly: true`, lanza `TypeError` en `set` y `deleteProperty`.<br>• Si `canWrite` devuelve `false`, lanza `Error('Write access denied for property "<prop>"')` en `set` o `Error('Delete access denied for property "<prop>"')` en `deleteProperty` (con `value = undefined`).<br>• `onRead` se ejecuta tras lecturas permitidas; `onWrite` tras escrituras exitosas (`Reflect.set`).<br>• Los métodos preservan `this = target`. |
| `createCachingProxy<T extends object>(target, options?)` | `target: T`<br>`options?: CachingProxyOptions<T>` | `options = {}` (`methods = undefined` [todos los métodos], `ttlMs = undefined`, ``keyOf = (m, args) => `${m}:${stableSerialize(args)}` ``) | `CachingProxyHandle<T>` | Memoiza llamadas síncronas y asíncronas a métodos de `target`. Las propiedades que no son funciones pasan directamente. Si `ttlMs` es finito y `> 0`, la expiración se calcula con TC39 `Temporal.Now.instant().epochMilliseconds`. Las promesas rechazadas se desalojan automáticamente si siguen almacenadas bajo esa clave. |
| `createProxyRegistry<TKey>(initial?, options?)` | `initial?: Partial<Record<TKey, ProxyWrapper>>`<br>`options?: CreateProxyRegistryOptions` | `initial = {}`<br>`options = {}` (`allowOverwrite = true`) | `ProxyRegistry<TKey>` | Crea un registro nombrado entre archivos de capas `ProxyWrapper` reutilizables. |

### Miembros de `CachingProxyHandle<T>`

| Miembro | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `proxy` *(readonly)* | — | — | `T` | El objeto envuelto cuyos métodos configurados se cachean. |
| `invalidate(method?)` | `method?: keyof T & string` | `method = undefined` | `void` | Elimina todas las entradas cacheadas de `method`, o vacía toda la caché si se omite `method`. |
| `clearCache()` | *(ninguno)* | — | `void` | Vacía todas las entradas de la caché interna. |
| `cacheSize` *(getter)* | — | — | `number` | Número actual de registros en caché (las entradas expiradas se limpian perezosamente en el siguiente acceso o mediante `invalidate`/`clearCache`). |

### Métodos de `ProxyRegistry<TKey>`

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `register(key, wrapper)` | `key: TKey`<br>`wrapper: ProxyWrapper<T>` | `ProxyRegistry<TKey>` | Registra un envoltorio con nombre y devuelve el registro para encadenamiento. Lanza `Error('Proxy wrapper "<key>" is already registered')` si `allowOverwrite` es `false` y `key` ya existe. |
| `unregister(key)` | `key: TKey` | `boolean` | Elimina `key` del registro. Devuelve `true` si existía, `false` en caso contrario. |
| `has(key)` | `key: string` | `key is TKey` | *Type guard* que verifica si `key` está registrada. |
| `keys()` | *(ninguno)* | `readonly TKey[]` | Devuelve las claves registradas en orden de inserción. |
| `wrap(target, keyOrKeys)` | `target: T`<br>`keyOrKeys: TKey \| readonly TKey[]` | `T` | Aplica un envoltorio o un arreglo ordenado de envoltorios (`["a", "b"]` produce `b(a(target))`, por lo que el último es la capa más externa). Lanza `Error('No proxy wrapper registered for key "<key>"')` si alguna clave falta. |
| `clear()` | *(ninguno)* | `void` | Elimina todos los envoltorios registrados. |

---

## Ejemplo de uso independiente

```ts
import {
    createAccessProxy,
    createCachingProxy,
    createLazyProxy,
} from "@co-company/utils/patterns";

// 1. Proxy virtual perezoso: el cliente costoso NO se construye hasta el primer uso
let constructed = false;
const searchIndex = createLazyProxy(() => {
    constructed = true;
    return {
        initializedAt: Temporal.Now.instant().toString(),
        search(term: string) {
            return [`doc:${term}:1`, `doc:${term}:2`];
        },
    };
});

console.log(constructed); // false
const hits = searchIndex.search("temporal"); // Dispara factory() perezosamente ahora
console.log(constructed, hits.length); // true, 2

// 2. Proxy de protección y auditoría
const auditLog: string[] = [];
const protectedConfig = createAccessProxy(
    { region: "us-east-1", apiKey: "secret_live_key", timeoutMs: 5_000 },
    {
        canRead: (prop) => prop !== "apiKey", // Bloquea la lectura directa de secretos
        canWrite: (prop, value) => prop === "timeoutMs" && typeof value === "number" && value >= 500,
        onRead: (prop) => auditLog.push(`READ:${String(prop)}@${Temporal.Now.instant().toString()}`),
        onWrite: (prop, value) => auditLog.push(`WRITE:${String(prop)}=${String(value)}`),
    },
);

console.log(protectedConfig.region); // "us-east-1" (auditado)
protectedConfig.timeoutMs = 8_000; // Permitido y auditado
// protectedConfig.apiKey -> lanza Error('Read access denied for property "apiKey"')

// 3. Proxy de caché con TTL basado en Temporal
let upstreamCalls = 0;
const pricingHandle = createCachingProxy(
    {
        async getPlanPrice(planId: string): Promise<number> {
            upstreamCalls += 1;
            return planId === "enterprise" ? 499 : 49;
        },
        describe(): string {
            return "PricingService";
        },
    },
    {
        methods: ["getPlanPrice"], // Cachea solo getPlanPrice; describe() no se cachea
        ttlMs: 30_000, // TTL de 30 segundos evaluado con TC39 Temporal.Now.instant()
    },
);

await pricingHandle.proxy.getPlanPrice("enterprise"); // upstreamCalls === 1
await pricingHandle.proxy.getPlanPrice("enterprise"); // upstreamCalls === 1 (acierto en caché)
pricingHandle.invalidate("getPlanPrice"); // Invalidación manual
```

---

## Ejemplo de registro y acceso entre múltiples archivos

Registra capas reutilizables de proxy (auditoría, solo lectura, ocultación de secretos) una sola vez en un `ProxyRegistry` compartido para que cualquier módulo aplique pilas estándar de protección.

### `registry.ts`

```ts
import { createProxyRegistry } from "@co-company/utils/patterns";

export type ProxyLayerKey = "audit" | "readOnly" | "hideSecrets";

// Registro compartido entre archivos de capas ProxyWrapper reutilizables
export const proxyLayers = createProxyRegistry<ProxyLayerKey>();
```

### `feature-a.ts`

```ts
import { createAccessProxy } from "@co-company/utils/patterns";
import { proxyLayers } from "./registry.js";

/** Registra envoltorios corporativos de seguridad y auditoría durante el arranque. */
export function registerSecurityProxyLayers(
    recordAudit: (entry: { readonly prop: string; readonly at: string }) => void,
): void {
    proxyLayers
        .register("hideSecrets", (target) =>
            createAccessProxy(target, {
                canRead: (prop) => !String(prop).toLowerCase().includes("secret"),
            }),
        )
        .register("readOnly", (target) =>
            createAccessProxy(target, {
                readOnly: true,
            }),
        )
        .register("audit", (target) =>
            createAccessProxy(target, {
                onRead: (prop) => {
                    recordAudit({
                        prop: String(prop),
                        at: Temporal.Now.instant().toString(),
                    });
                },
            }),
        );
}
```

### `feature-b.ts`

```ts
import { proxyLayers } from "./registry.js";

export interface TenantSettings {
    readonly tenantId: string;
    readonly locale: string;
    readonly webhookSecret: string;
}

/** Envuelve la configuración del inquilino con capas registradas sin importar feature-a. */
export function createSafeTenantView(raw: TenantSettings): TenantSettings {
    // Las capas se aplican de izquierda a derecha: hideSecrets -> readOnly -> audit (más externa)
    return proxyLayers.wrap(raw, ["hideSecrets", "readOnly", "audit"]);
}
```

---

## Uso avanzado y variantes

### Desalojo automático de promesas rechazadas, registro estricto (`allowOverwrite: false`), `unregister` y `createRegistry`

```ts
import {
    createCachingProxy,
    createLazyProxy,
    createProxyRegistry,
    createRegistry,
    createToken,
    type ProxyRegistry,
} from "@co-company/utils/patterns";

// 1. El proxy de caché desaloja automáticamente promesas rechazadas para no cachear fallos transitorios
let attempts = 0;
const { proxy: remoteCatalog, cacheSize, clearCache } = createCachingProxy(
    {
        async loadSku(sku: string): Promise<{ sku: string; fetchedAt: string }> {
            attempts += 1;
            if (attempts === 1) {
                throw new Error("Transient upstream 503");
            }
            return { sku, fetchedAt: Temporal.Now.instant().toString() };
        },
    },
    {
        ttlMs: 60_000,
        keyOf: (method, args) => `${method}::${String(args[0])}`,
    },
);

await remoteCatalog.loadSku("SKU-100").catch(() => undefined); // Promesa rechazada desalojada automáticamente
const recovered = await remoteCatalog.loadSku("SKU-100"); // Tiene éxito en el reintento (attempts === 2)
console.log(recovered.sku, cacheSize);
clearCache();

// 2. ProxyRegistry estricto (allowOverwrite: false) + unregister + integración con PatternRegistry
type StrictLayer = "frozenView" | "metrics";
const strictProxies = createProxyRegistry<StrictLayer>({}, { allowOverwrite: false });

strictProxies.register("frozenView", (target) =>
    createLazyProxy(() => target),
);

// Lanza: Error('Proxy wrapper "frozenView" is already registered')
// strictProxies.register("frozenView", (target) => target);

strictProxies.unregister("frozenView"); // Eliminación explícita antes de volver a registrar
strictProxies.register("frozenView", (target) => target);

// 3. Combinación de createLazyProxy + createRegistry para inyección diferida sin costo inicial
interface AnalyticsClient {
    track(name: string): void;
}

const AnalyticsToken = createToken<AnalyticsClient>("AnalyticsClient");
const ProxyLayersToken = createToken<ProxyRegistry<StrictLayer>>("StrictProxyLayers");

const container = createRegistry({ allowOverwrite: false });
container.register(ProxyLayersToken, strictProxies);

// Registra un proxy perezoso para entregar AnalyticsClient sin inicializarlo al arrancar
container.registerFactory(AnalyticsToken, () =>
    createLazyProxy<AnalyticsClient>(() => ({
        track(name) {
            console.log(`[analytics] ${name} @ ${Temporal.Now.instant().toString()}`);
        },
    })),
);

const analytics = container.resolve(AnalyticsToken);
analytics.track("checkout.completed");
```
