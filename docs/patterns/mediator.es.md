# Mediador (`mediator.ts`)

> **Idioma:** [English](./mediator.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Mediador fuertemente tipado que coordina manejadores desacoplados **1 a 1 de petición/respuesta**, **notificaciones/eventos de dominio 1 a N** y **middlewares de petición componibles** estilo cebolla, con marcas temporales nativas `Temporal.Instant` e identificadores de correlación.

```ts
import {
    createMediator,
    type Mediator,
    type MediatorRequestSpec,
    type MediatorRequestMap,
    type MediatorEventMap,
    type MediatorContext,
    type MediatorSendOptions,
    type MediatorHandler,
    type MediatorMiddleware,
    type CreateMediatorOptions,
} from "@co-company/utils/patterns";
```

---

## Propósito y Cuándo Usarlo

A medida que crecen los módulos de una aplicación, las importaciones directas entre servicios generan grafos de dependencias difíciles de mantener. El patrón Mediador introduce un concentrador tipado único que enruta cada petición a exactamente un manejador y difunde notificaciones a cualquier número de suscriptores.

Usa `mediator.ts` cuando necesites:

- **Despacho 1 a 1 estilo CQRS (petición/respuesta)** — los consumidores invocan `send("orders.create", payload)` y obtienen un `Promise<TResponse>` fuertemente tipado sin importar el módulo del manejador.
- **Middlewares transversales para peticiones** — añade registro, autorización, medición de tiempo (con `Temporal.Now.instant()`), validación o telemetría de forma uniforme con `use(...)`.
- **Notificaciones de dominio 1 a N desacopladas** — manejadores o consumidores ejecutan `publish("orders.created", payload)` para notificar a suscriptores independientes (`on`, `once`) con aislamiento de errores (`onEventError`).
- **Protección contra colisiones por defecto** — a diferencia de otros registros, `createMediator` usa `allowOverwrite: false` por defecto para evitar que dos archivos sobrescriban accidentalmente el manejador de la misma petición.

> **Mediador vs Pub/Sub:** Usa `mediator.ts` cuando necesites **manejadores de petición/respuesta con middleware** junto con notificaciones. Si solo necesitas difusión de eventos sin enrutamiento 1 a 1, utiliza `createEventEmitter` o `InMemoryEventBus` de `pubsub.ts`.

---

## Referencia Completa de la API

### Función Exportada

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createMediator<TRequests, TEvents>(options?)` | `options?: CreateMediatorOptions` | `{}` (`allowOverwrite: false`, `onEventError: undefined`) | `Mediator<TRequests, TEvents>` | Crea un mediador fuertemente tipado. `TEvents` toma `Record<string, never>` por defecto si solo necesitas petición/respuesta. |

### Tipos e Interfaces Exportados

| Símbolo | Definición / Propiedades | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `MediatorRequestSpec<TReq, TRes>` | `readonly request: TReq`<br>`readonly response: TRes` | `TReq = unknown`<br>`TRes = unknown` | Declara el tipo de entrada (`request`) y salida (`response`) para una clave de petición del mediador. |
| `MediatorRequestMap<T>` | `{ readonly [K in keyof T]: MediatorRequestSpec }` | — | Restricción de tipo que mapea claves de petición a entradas `MediatorRequestSpec`. |
| `MediatorEventMap<T>` | `{ readonly [K in keyof T]: unknown }` | — | Restricción de tipo que mapea nombres de evento a sus tipos de carga útil (*payload*). |
| `MediatorContext` | `readonly key: string`<br>`readonly correlationId: string`<br>`readonly timestamp: Temporal.Instant`<br>`readonly metadata: Record<string, unknown>` | `correlationId`: UUID automático (`generateUuid()`)<br>`timestamp`: `Temporal.Now.instant()`<br>`metadata`: copia superficial `{ ...(options.metadata ?? {}) }` | Contexto de ejecución por petición pasado a todos los middlewares y al manejador destino. |
| `MediatorSendOptions` | `readonly correlationId?: string \| undefined`<br>`readonly metadata?: Record<string, unknown> \| undefined` | `correlationId: undefined`<br>`metadata: undefined` | Opciones opcionales en `mediator.send(key, request, options)` para propagar identificadores de trazabilidad o metadatos. |
| `MediatorHandler<TReq, TRes>` | `(request: TReq, context: MediatorContext) => Promise<TRes> \| TRes` | — | Firma síncrona o asíncrona para un manejador de petición 1 a 1. |
| `MediatorMiddleware` | `(context: MediatorContext, request: unknown, next: () => Promise<unknown>) => Promise<unknown>` | — | Middleware estilo cebolla que envuelve la ejecución de peticiones. Debe invocar `next()` como máximo una vez (llamarlo más de una vez lanza `Error`). |
| `CreateMediatorOptions` | `readonly allowOverwrite?: boolean \| undefined`<br>`readonly onEventError?: ((error: unknown, eventName: string) => void) \| undefined` | `allowOverwrite: false`<br>`onEventError: undefined` | `allowOverwrite: false` evita registros duplicados accidentales. `onEventError` captura excepciones de listeners en `publish()` para que un listener fallido no bloquee a los demás. |

> **Tipos referenciados desde módulos hermanos:**
> - `Unsubscribe` (de `observer.ts`): `() => void`
> - `TypedEventListener<TPayload>` (de `pubsub.ts`): `(payload: TPayload) => void | Promise<void>`

### Métodos de `Mediator<TRequests, TEvents>`

| Método | Parámetros | Por defecto | Retorno | Comportamiento y Errores |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, handler)` | `key: K`, `handler: MediatorHandler<TRequests[K]["request"], TRequests[K]["response"]>` | *(obligatorio)* | `Unsubscribe` | Registra un manejador 1 a 1. Lanza `Error('Mediator handler already registered for request "<key>"')` si `allowOverwrite` es `false` y ya existe un manejador para `key`. El `Unsubscribe` devuelto solo elimina el manejador **si sigue siendo el manejador activo** para esa clave. |
| `unregister(key)` | `key: K` | *(obligatorio)* | `boolean` | Elimina el manejador asociado a `key`. Devuelve `true` si se eliminó, `false` si no existía. |
| `has(key)` | `key: K` | *(obligatorio)* | `boolean` | Devuelve `true` si existe un manejador registrado para `key`. |
| `keys()` | *(ninguno)* | — | `readonly (keyof TRequests & string)[]` | Lista todas las claves de petición registradas actualmente. |
| `use(middleware)` | `middleware: MediatorMiddleware` | *(obligatorio)* | `Unsubscribe` | Añade un middleware al pipeline de peticiones (en orden de registro, envolviendo al manejador). Devuelve un `Unsubscribe` para retirarlo. |
| `send(key, request, options?)` | `key: K`, `request: TRequests[K]["request"]`, `options?: MediatorSendOptions` | `options = {}` | `Promise<TRequests[K]["response"]>` | Toma una instantánea de los middlewares activos, crea `MediatorContext` (`Temporal.Now.instant()`), ejecuta middlewares y manejador y resuelve con la respuesta. Lanza `Error('No mediator handler registered for request "<key>"')` si no hay manejador, o `Error('Mediator middleware called next() multiple times')` si un middleware llama `next()` dos veces. |
| `on(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | *(obligatorio)* | `Unsubscribe` | Suscribe un listener persistente 1 a N; devuelve un callback `Unsubscribe`. |
| `once(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | *(obligatorio)* | `Unsubscribe` | Suscribe un listener de una sola ejecución que se desuscribe automáticamente antes de ejecutarse; devuelve `Unsubscribe`. |
| `off(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | *(obligatorio)* | `void` | Elimina un listener (incluyendo envoltorios pendientes de `once` para ese mismo listener). |
| `publish(event, payload)` | `event: K`, `payload: TEvents[K]` | *(obligatorio)* | `Promise<void>` | Entrega `payload` de forma asíncrona a todos los listeners de `event` mediante `Promise.allSettled` (usando `TypedEventEmitter.emitAsync`), derivando cualquier fallo a `onEventError`. |
| `listenerCount(event)` | `event: K` | *(obligatorio)* | `number` | Devuelve la cantidad de listeners activos para `event`. |
| `clear()` | *(ninguno)* | — | `void` | Elimina todos los manejadores de petición, middlewares y listeners de eventos. |

---

## Ejemplo de Uso Independiente

```ts
import { createMediator, type MediatorRequestSpec } from "@co-company/utils/patterns";

interface OrderRequests {
    readonly "orders.create": MediatorRequestSpec<
        { readonly customerId: string; readonly totalCents: number },
        { readonly orderId: string; readonly createdAt: Temporal.Instant }
    >;
}

interface OrderEvents {
    readonly "orders.created": {
        readonly orderId: string;
        readonly customerId: string;
        readonly correlationId: string;
    };
}

const mediator = createMediator<OrderRequests, OrderEvents>({
    onEventError: (error, eventName) => {
        console.error(`Falló un listener para "${eventName}":`, error);
    },
});

// 1. Registrar un manejador de petición 1 a 1
const unregisterCreate = mediator.register("orders.create", async (req, ctx) => {
    const orderId = `ord_${req.customerId}_001`;
    const createdAt = ctx.timestamp;

    // Publicar una notificación 1 a N al completar el comando
    await mediator.publish("orders.created", {
        orderId,
        customerId: req.customerId,
        correlationId: ctx.correlationId,
    });

    return { orderId, createdAt };
});

// 2. Suscribirse a la notificación de dominio
const unsubscribeAnalytics = mediator.on("orders.created", (event) => {
    console.log(`Pedido ${event.orderId} rastreado con correlación ${event.correlationId}`);
});

// 3. Enviar una petición
const receipt = await mediator.send(
    "orders.create",
    { customerId: "cust_42", totalCents: 12_500 },
    { correlationId: "req-9f2a", metadata: { channel: "checkout-web" } },
);

console.log(receipt.orderId, receipt.createdAt.toString());

// 4. Liberar suscripciones al cerrar
unsubscribeAnalytics();
unregisterCreate();
```

---

## Ejemplo Multi-Archivo (Registro y Acceso)

Compartir un único contrato de mediador desde `registry.ts` permite que `feature-a.ts` registre el manejador mientras `feature-b.ts` envía peticiones y escucha eventos de dominio sin importaciones directas entre funcionalidades.

### `registry.ts` (Contrato e Instancia Compartida del Mediador)

```ts
import {
    createMediator,
    createRegistry,
    createToken,
    type Mediator,
    type MediatorRequestSpec,
} from "@co-company/utils/patterns";

export interface AppRequests {
    readonly "inventory.reserve": MediatorRequestSpec<
        { readonly sku: string; readonly quantity: number },
        { readonly reservationId: string; readonly reservedUntil: Temporal.Instant }
    >;
}

export interface AppEvents {
    readonly "inventory.reserved": {
        readonly reservationId: string;
        readonly sku: string;
        readonly quantity: number;
    };
}

export type AppMediator = Mediator<AppRequests, AppEvents>;

export const AppMediatorToken = createToken<AppMediator>("core.appMediator");

export const appRegistry = createRegistry({ allowOverwrite: false });
appRegistry.register(
    AppMediatorToken,
    createMediator<AppRequests, AppEvents>({
        onEventError: (error, eventName) => {
            console.error(`[Mediator:${eventName}]`, error);
        },
    }),
);
```

### `feature-a.ts` (Registro del Manejador)

```ts
import { appRegistry, AppMediatorToken } from "./registry.js";

export function registerInventoryHandlers(): void {
    const mediator = appRegistry.resolve(AppMediatorToken);

    mediator.register("inventory.reserve", async (request, context) => {
        const reservationId = `rsv_${request.sku}_${context.correlationId.slice(0, 8)}`;
        const reservedUntil = context.timestamp.add({ minutes: 15 });

        await mediator.publish("inventory.reserved", {
            reservationId,
            sku: request.sku,
            quantity: request.quantity,
        });

        return { reservationId, reservedUntil };
    });
}
```

### `feature-b.ts` (Consumo de Peticiones y Suscripción a Eventos)

```ts
import { appRegistry, AppMediatorToken } from "./registry.js";

export function initCheckoutListeners(): () => void {
    const mediator = appRegistry.resolve(AppMediatorToken);
    return mediator.on("inventory.reserved", (payload) => {
        console.log(`Reservadas ${payload.quantity}x ${payload.sku} (${payload.reservationId})`);
    });
}

export async function checkoutItem(sku: string, quantity: number) {
    const mediator = appRegistry.resolve(AppMediatorToken);
    return mediator.send("inventory.reserve", { sku, quantity });
}
```

---

## Variantes y Uso Avanzado

### Middlewares Estilo Cebolla, Medición con `Temporal`, `Unsubscribe` Seguro y `allowOverwrite`

```ts
import { createMediator, type MediatorRequestSpec } from "@co-company/utils/patterns";

interface ReportRequests {
    readonly "reports.generate": MediatorRequestSpec<
        { readonly reportType: "daily" | "monthly" },
        { readonly generatedAt: Temporal.Instant; readonly rows: number }
    >;
}

interface ReportEvents {
    readonly "reports.completed": { readonly reportType: string; readonly durationMs: number };
}

const mediator = createMediator<ReportRequests, ReportEvents>({
    allowOverwrite: true, // Habilitación explícita para recarga en caliente o pruebas
    onEventError: (err, eventName) => {
        console.warn(`Error aislado en "${eventName}":`, err);
    },
});

// Middleware 1: Guardia de autorización usando context.metadata
const removeAuthMw = mediator.use(async (context, _request, next) => {
    if (context.metadata["role"] !== "analyst") {
        throw new Error(`Acceso no autorizado a "${context.key}"`);
    }
    return next();
});

// Middleware 2: Medición de duración en alta resolución usando Temporal.Instant
const removeTimingMw = mediator.use(async (context, _request, next) => {
    const started = Temporal.Now.instant();
    const response = await next();
    const elapsedNs = Temporal.Now.instant().epochNanoseconds - started.epochNanoseconds;
    context.metadata["durationMs"] = Number(elapsedNs) / 1_000_000;
    return response;
});

// Registro inicial del manejador v1
const unsubV1 = mediator.register("reports.generate", async (req, ctx) => {
    const rows = req.reportType === "daily" ? 120 : 3_400;
    await mediator.publish("reports.completed", {
        reportType: req.reportType,
        durationMs: Number(ctx.metadata["durationMs"] ?? 0),
    });
    return { generatedAt: ctx.timestamp, rows };
});

// Sobrescritura con manejador v2 (permitida por allowOverwrite: true)
mediator.register("reports.generate", async (_req, ctx) => ({
    generatedAt: ctx.timestamp,
    rows: 999,
}));

// Invocar el unsubV1 obsoleto NO elimina v2 porque el mediador valida identidad
unsubV1();
mediator.has("reports.generate"); // true

// Listener único + aislamiento de excepciones en notificaciones
mediator.once("reports.completed", () => {
    throw new Error("Fallo transitorio de webhook"); // Capturado y enviado a onEventError
});

const result = await mediator.send(
    "reports.generate",
    { reportType: "daily" },
    { metadata: { role: "analyst" } },
);
console.log(result.rows); // 999

// Limpieza de middlewares y manejadores
removeAuthMw();
removeTimingMw();
mediator.unregister("reports.generate"); // true
mediator.clear();
```
