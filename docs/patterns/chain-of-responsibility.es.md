# Patrón Chain of Responsibility (`chain-of-responsibility.ts`)

> **Idioma:** [English](./chain-of-responsibility.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Compositor funcional de Cadena de Responsabilidad listo para operaciones asíncronas (`createChain`) y un registro dinámico ordenado por prioridad entre archivos (`createChainRegistry`), donde cada manejador puede cortocircuitar, transformar la entrada antes de delegar en `next()`, posprocesar la salida o caer en un `fallback` configurado.

---

## Propósito y cuándo usarlo

El patrón Chain of Responsibility desacopla al emisor de una solicitud de los manejadores capaces de procesarla. La solicitud fluye secuencialmente por una cadena ordenada de eslabones hasta que alguno la resuelve (cortocircuito) o se ejecuta el manejador de respaldo (*fallback*).

`chain-of-responsibility.ts` cubre tanto cadenas estáticas como registros modulares entre archivos:
1. **Composición estática (`createChain`)** — Compone una lista fija de manejadores síncronos o asíncronos `ChainHandler<TInput, TOutput>` con un `fallback` opcional.
2. **Registro dinámico con prioridades (`createChainRegistry`)** — Permite que distintos módulos registren y eliminen manejadores de forma independiente usando prioridades numéricas (`priority`, menor número se ejecuta antes; empates conservan orden FIFO de registro) y ejecución centralizada mediante `.execute(input)`.

**Usa este patrón cuando:**
- Múltiples manejadores independientes puedan atender una solicitud (p. ej. resolución de autenticación, reglas de precios/descuentos, mapeo de errores, escalamiento de tickets, enrutamiento o fuentes de datos con respaldo).
- Los manejadores necesiten **cortocircuitar** sin ejecutar el resto de la cadena, o envolver `await next(input)` para enriquecer entradas y posprocesar resultados.
- Módulos o plugins deban aportar manejadores dinámicamente con un orden determinista de prioridad entre archivos.

**Evítalo o combínalo con alternativas cuando:**
- Todas las etapas deban ejecutarse siempre en secuencia cambiando el tipo del dato en cada paso — usa `createPipeline` / `createResultPipeline` (`pipeline.ts`).
- Exista una única estrategia seleccionable directamente por una clave conocida — usa `createStrategyRegistry` (`strategy.ts`).

---

## Importación

```ts
import {
    createChain,
    createChainRegistry,
    type ChainNext,
    type ChainHandler,
    type ChainHandlerRegistrationOptions,
    type CreateChainRegistryOptions,
    type ChainRegistry,
} from "@co-company/utils/patterns";
```

---

## Referencia de la API

### Tipos e interfaces exportados

| Símbolo | Definición / Propiedades | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `ChainNext<TInput, TOutput>` | `(input: TInput) => Promise<TOutput> \| TOutput` | — | Función de continuación recibida por cada manejador para delegar al siguiente eslabón (o al `fallback`). |
| `ChainHandler<TInput, TOutput>` | `(input: TInput, next: ChainNext<TInput, TOutput>) => Promise<TOutput> \| TOutput` | — | Función manejadora que devuelve un resultado directamente (cortocircuito) o invoca `next(nextInput)`. |
| `ChainHandlerRegistrationOptions` | `{ readonly priority?: number \| undefined }` | `{}` (`priority = 0`) | Opciones de registro para `ChainRegistry.register`. Números finitos menores corren antes; los empates respetan el orden FIFO de registro; valores no finitos se normalizan a `0`. |
| `CreateChainRegistryOptions<TInput, TOutput>` | `{ readonly fallback?: (input: TInput) => Promise<TOutput> \| TOutput; readonly allowOverwrite?: boolean \| undefined }` | `{}` (`fallback = undefined`, `allowOverwrite = true`) | Opciones de configuración para `createChainRegistry`. |
| `ChainRegistry<TInput, TOutput>` | Interfaz de registro dinámico ordenado por prioridad | — | Registro entre archivos con `.register()`, `.unregister()`, `.has()`, `.keys()`, `.execute()` y `.clear()`. |

### Funciones exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createChain<TInput, TOutput>(handlers, fallback?)` | `handlers: readonly ChainHandler<TInput, TOutput>[]`<br>`fallback?: (input: TInput) => Promise<TOutput> \| TOutput` | `fallback = undefined` | `(input: TInput) => Promise<TOutput>` | Devuelve un ejecutor asíncrono que recorre `handlers` por índice. Cada manejador puede cortocircuitar o llamar `next(nextInput)`. Si se llega al final sin resolver, invoca `fallback(currentInput)` si existe o lanza `Error("Chain of Responsibility reached end without a matching handler")`. |
| `createChainRegistry<TInput, TOutput>(options?)` | `options?: CreateChainRegistryOptions<TInput, TOutput>` | `options = {}` (`fallback = undefined`, `allowOverwrite = true`) | `ChainRegistry<TInput, TOutput>` | Crea un registro dinámico ordenado por prioridad para que múltiples módulos registren o eliminen manejadores independientemente. |

### Métodos de `ChainRegistry<TInput, TOutput>`

| Método | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `register(id, handler, options?)` | `id: string`<br>`handler: ChainHandler<TInput, TOutput>`<br>`options?: ChainHandlerRegistrationOptions` | `options = {}` (`priority = 0`) | `ChainRegistry<TInput, TOutput>` | Registra un manejador bajo `id` y devuelve el registro para encadenamiento. Lanza `Error('Chain handler "<id>" is already registered')` si `allowOverwrite` es `false` y `id` ya existe. Prioridades no finitas se normalizan a `0`. Sobrescribir un `id` existente asigna un nuevo número de secuencia (colocándolo al final de los empates de su banda de prioridad). |
| `unregister(id)` | `id: string` | *(obligatorio)* | `boolean` | Elimina el manejador `id`. Devuelve `true` si existía, `false` en caso contrario. |
| `has(id)` | `id: string` | *(obligatorio)* | `boolean` | Devuelve `true` si hay un manejador registrado bajo `id`. |
| `keys()` | *(ninguno)* | — | `readonly string[]` | Devuelve los IDs registrados ordenados en **orden de ejecución** (`priority` ascendente y, en empate, secuencia de registro ascendente). |
| `execute(input)` | `input: TInput` | *(obligatorio)* | `Promise<TOutput>` | Compila los manejadores actualmente registrados en orden de ejecución y los corre mediante `createChain` junto con el `fallback` configurado. |
| `clear()` | *(ninguno)* | — | `void` | Elimina todos los manejadores registrados. |

---

## Ejemplo de uso independiente

```ts
import { createChain, type ChainHandler } from "@co-company/utils/patterns";

interface SupportTicket {
    readonly id: string;
    readonly severity: "low" | "medium" | "critical";
    readonly enterpriseCustomer: boolean;
    readonly submittedAt: Temporal.Instant;
}

interface RoutingDecision {
    readonly queue: string;
    readonly slaMinutes: number;
    readonly decidedAt: string;
}

const criticalOutageHandler: ChainHandler<SupportTicket, RoutingDecision> = (ticket, next) => {
    if (ticket.severity === "critical") {
        // Cortocircuita inmediatamente sin invocar manejadores posteriores
        return {
            queue: "incident-response",
            slaMinutes: 15,
            decidedAt: Temporal.Now.instant().toString(),
        };
    }
    return next(ticket);
};

const enterpriseHandler: ChainHandler<SupportTicket, RoutingDecision> = (ticket, next) => {
    if (ticket.enterpriseCustomer) {
        return {
            queue: "enterprise-concierge",
            slaMinutes: 60,
            decidedAt: Temporal.Now.instant().toString(),
        };
    }
    return next(ticket);
};

const routeTicket = createChain<SupportTicket, RoutingDecision>(
    [criticalOutageHandler, enterpriseHandler],
    // Respaldo usado cuando ningún manejador cortocircuita
    () => ({
        queue: "standard-support",
        slaMinutes: 480,
        decidedAt: Temporal.Now.instant().toString(),
    }),
);

const decision = await routeTicket({
    id: "tkt_401",
    severity: "medium",
    enterpriseCustomer: true,
    submittedAt: Temporal.Now.instant(),
});
// { queue: "enterprise-concierge", slaMinutes: 60, decidedAt: "..." }
```

---

## Ejemplo de registro y acceso entre múltiples archivos

Comparte un `ChainRegistry` entre módulos para que cada funcionalidad registre manejadores con su prioridad sin acoplarse a los demás módulos, mientras un punto de entrada ejecuta la cadena resuelta.

### `registry.ts`

```ts
import { createChainRegistry } from "@co-company/utils/patterns";

export interface AuthRequest {
    readonly headers: Readonly<Record<string, string | undefined>>;
    readonly requestId: string;
}

export interface AuthPrincipal {
    readonly userId: string;
    readonly method: "api-key" | "bearer-jwt" | "anonymous";
    readonly authenticatedAt: string;
}

// Registro dinámico compartido de Chain of Responsibility con respaldo anónimo seguro
export const authChain = createChainRegistry<AuthRequest, AuthPrincipal>({
    fallback: () => ({
        userId: "guest",
        method: "anonymous",
        authenticatedAt: Temporal.Now.instant().toString(),
    }),
});
```

### `feature-a.ts`

```ts
import { authChain } from "./registry.js";

/** Registra los manejadores de autenticación con prioridades explícitas. */
export function registerAuthHandlers(): void {
    // Se ejecuta primero (priority -10): clave de API servicio a servicio
    authChain.register(
        "api-key",
        (req, next) => {
            const apiKey = req.headers["x-api-key"];
            if (apiKey?.startsWith("sk_live_")) {
                return {
                    userId: `svc:${apiKey.slice(-6)}`,
                    method: "api-key",
                    authenticatedAt: Temporal.Now.instant().toString(),
                };
            }
            return next(req);
        },
        { priority: -10 },
    );

    // Se ejecuta segundo (priority 0 por defecto): JWT Bearer de usuario
    authChain.register("bearer-jwt", async (req, next) => {
        const authHeader = req.headers["authorization"];
        if (authHeader?.startsWith("Bearer ")) {
            const token = authHeader.slice("Bearer ".length);
            return {
                userId: `usr:${token}`,
                method: "bearer-jwt",
                authenticatedAt: Temporal.Now.instant().toString(),
            };
        }
        return next(req);
    });
}
```

### `feature-b.ts`

```ts
import { authChain, type AuthRequest } from "./registry.js";

/** Resuelve el usuario autenticado mediante la cadena registrada sin importar feature-a. */
export async function authenticateIncomingRequest(request: AuthRequest) {
    // Inspecciona los manejadores activos en orden de ejecución: ["api-key", "bearer-jwt"]
    const activeHandlers = authChain.keys();
    const principal = await authChain.execute(request);

    return {
        principal,
        evaluatedHandlers: activeHandlers,
    };
}
```

---

## Uso avanzado y variantes

### Orden por prioridad, envoltura de entrada/salida, `allowOverwrite: false`, `unregister` y `createRegistry`

```ts
import {
    createChainRegistry,
    createRegistry,
    createToken,
    type ChainRegistry,
} from "@co-company/utils/patterns";

interface PriceQuery {
    readonly sku: string;
    readonly quantity: number;
    readonly couponCode?: string;
}

interface PriceQuote {
    readonly unitCents: number;
    readonly totalCents: number;
    readonly appliedBy: readonly string[];
    readonly quotedAt: string;
}

// 1. Registro estricto (allowOverwrite: false) con bandas de prioridad y decoración alrededor de next()
const pricingChain = createChainRegistry<PriceQuery, PriceQuote>({
    allowOverwrite: false,
    fallback: (query) => ({
        unitCents: 2_000,
        totalCents: 2_000 * query.quantity,
        appliedBy: ["catalog-base"],
        quotedAt: Temporal.Now.instant().toString(),
    }),
});

// Prioridad negativa (-100) actúa como envoltorio: normaliza la entrada Y posprocesa la salida
pricingChain.register(
    "normalize-and-audit",
    async (query, next) => {
        const normalized: PriceQuery = {
            ...query,
            sku: query.sku.trim().toUpperCase(),
            quantity: Math.max(1, Math.floor(query.quantity)),
        };
        const downstream = await next(normalized);
        return {
            ...downstream,
            appliedBy: ["normalize-and-audit", ...downstream.appliedBy],
        };
    },
    { priority: -100 },
);

// Misma prioridad (10) -> se respeta el orden FIFO de registro
pricingChain
    .register(
        "promo-coupon",
        async (query, next) => {
            if (query.couponCode === "SAVE20") {
                const base = await next(query);
                return {
                    ...base,
                    totalCents: Math.round(base.totalCents * 0.8),
                    appliedBy: [...base.appliedBy, "promo-coupon"],
                };
            }
            return next(query);
        },
        { priority: 10 },
    )
    .register(
        "bulk-tier",
        (query, next) => {
            if (query.quantity >= 10) {
                return {
                    unitCents: 1_500,
                    totalCents: 1_500 * query.quantity,
                    appliedBy: ["bulk-tier"],
                    quotedAt: Temporal.Now.instant().toString(),
                };
            }
            return next(query);
        },
        { priority: 10 },
    );

// keys() devuelve el orden exacto de ejecución: ["normalize-and-audit", "promo-coupon", "bulk-tier"]
console.log(pricingChain.keys());

const quote = await pricingChain.execute({ sku: " pro-seat ", quantity: 12, couponCode: "SAVE20" });
// totalCents: 14_400 (bulk-tier 18_000 -> promo-coupon 20% dto. -> normalize-and-audit)

// Intentar registrar un ID duplicado con allowOverwrite: false lanza error:
// pricingChain.register("bulk-tier", (_q, next) => next(_q));
// -> Error('Chain handler "bulk-tier" is already registered')

// Desactivar dinámicamente una promoción temporal con unregister()
pricingChain.unregister("promo-coupon");

// 2. Exponer un ChainRegistry mediante createRegistry + createToken (con createScope por solicitud)
const PricingChainToken = createToken<ChainRegistry<PriceQuery, PriceQuote>>("PricingChain");
const appContainer = createRegistry({ allowOverwrite: false });
appContainer.register(PricingChainToken, pricingChain);

const requestScope = appContainer.createScope();
const resolvedChain = requestScope.resolve(PricingChainToken);
await resolvedChain.execute({ sku: "PRO-SEAT", quantity: 1 });
```
