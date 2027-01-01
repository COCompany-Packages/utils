# Pub/Sub y Bus de Eventos de Dominio (`pubsub.ts`)

> **Idioma:** [English](./pubsub.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

## Propósito y Cuándo Usarlo

El módulo **Pub/Sub** ofrece dos arquitecturas complementarias orientadas a eventos con aislamiento completo de errores y cero dependencias externas:

1. **Emisor de Eventos Fuertemente Tipado (`createEventEmitter` y `createEventBusRegistry`)**: publicación/suscripción ligera por tópicos con `on`, `once`, `off`, despacho síncrono `emit`, despacho asíncrono concurrente `emitAsync` y captura aislada de errores (`onError`).
2. **Eventos de Dominio Estructurados (`DomainEvent`, `BaseEvent`, `IEventBus`, `InMemoryEventBus`)**: sobre de evento orientado a DDD con `eventId` UUID generado automáticamente, `version` de esquema, `occurredAt` con `Temporal.Now.instant().toString()`, y campos opcionales `correlationId` / `tenantId`.

Usa este módulo cuando necesites:

- **Notificaciones desacopladas 1-a-N**: difundir eventos entre capas (autenticación, facturación, interfaz) sin que el publicador conozca a los suscriptores.
- **Aislamiento de fallos entre listeners**: tanto `emit`/`emitAsync` como `InMemoryEventBus.publish` capturan excepciones síncronas y promesas rechazadas de forma independiente para que un suscriptor defectuoso no detenga a los demás.
- **Múltiples buses por contexto delimitado**: agrupa emisores tipados por dominio (por ejemplo `"auth"`, `"billing"`, `"ui"`) entre archivos con `createEventBusRegistry`.
- **Eventos de dominio auditables**: emite eventos versionados, con marca temporal TC39 `Temporal` y soporte multi-inquilino mediante `BaseEvent` e `InMemoryEventBus`.

---

## Referencia de API

### Tipos e Interfaces Exportados

| Exportación | Firma / Miembros | Por defecto | Comportamiento / Descripción |
| :--- | :--- | :--- | :--- |
| `EventMap` | `Record<string, unknown>` | — | Restricción base que mapea nombres de eventos a sus tipos de carga útil (*payload*). Prefiere alias `type` (en lugar de `interface`) para compatibilidad estricta con `Record<string, unknown>`. |
| `TypedEventListener<TPayload>` | `(payload: TPayload) => void \| Promise<void>` | — | Callback síncrono o asíncrono para `TypedEventEmitter`. |
| `TypedEventEmitter<TEvents>` | `on(event, listener): Unsubscribe`<br>`once(event, listener): Unsubscribe`<br>`off(event, listener): void`<br>`emit(event, payload): void`<br>`emitAsync(event, payload): Promise<void>`<br>`listenerCount(event): number`<br>`clear(): void` | — | Emisor Pub/Sub fuertemente tipado con aislamiento de errores. |
| `CreateEventEmitterOptions` | `{ readonly onError?: (error: unknown, eventName: string) => void }` | `onError = undefined` | Manejador opcional invocado cuando un listener lanza una excepción síncrona o devuelve una promesa rechazada. |
| `DomainEvent<TPayload = unknown>` | `{ readonly eventId: string; readonly eventName: string; readonly version: number; readonly payload: TPayload; readonly occurredAt: string; readonly correlationId?: string; readonly tenantId?: string }` | `TPayload = unknown` | Contrato inmutable estándar para eventos de dominio estructurados. |
| `EventHandler<TPayload = unknown>` | `(event: DomainEvent<TPayload>) => Promise<void> \| void` | `TPayload = unknown` | Manejador suscrito a un evento de dominio en un `IEventBus`. |
| `IEventBus` | `publish<T>(event: DomainEvent<T>): Promise<void>`<br>`subscribe<T>(eventName: string, handler: EventHandler<T>): void`<br>`unsubscribe<T>(eventName: string, handler: EventHandler<T>): void` | — | Interfaz agnóstica del transporte para buses de eventos de dominio, implementada por `InMemoryEventBus`. |
| `InMemoryEventBusOptions` | `{ readonly onError?: (error: unknown, event: DomainEvent) => void }` | `onError = undefined` | Callback opcional para aislamiento de errores en `InMemoryEventBus.publish()`. |
| `EventBusChannelMap<T>` | `{ readonly [K in keyof T]: EventMap }` | — | Restricción de tipo que mapea claves de buses (ej. `"auth"`, `"billing"`) a sus respectivos `EventMap` en `EventBusRegistry`. |
| `EventBusRegistry<TBuses>` | `register(key, emitter?): TypedEventEmitter<TBuses[K]>`<br>`get(key): TypedEventEmitter<TBuses[K]>`<br>`has(key): boolean`<br>`keys(): readonly (keyof TBuses & string)[]`<br>`unregister(key): boolean`<br>`clear(): void` | — | Registro multiarchivo fuertemente tipado de emisores `TypedEventEmitter` con nombre. |

### Clases Exportadas

| Clase | Constructor / Miembros | Por defecto | Comportamiento |
| :--- | :--- | :--- | :--- |
| `BaseEvent<TPayload = unknown>` *(abstracta, implementa `DomainEvent<TPayload>`)* | `abstract readonly eventName: string`<br>`constructor(payload: TPayload, meta?: { readonly version?: number; readonly correlationId?: string; readonly tenantId?: string; readonly occurredAt?: string })` | `eventId = generateUuid()`<br>`version = 1`<br>`occurredAt = Temporal.Now.instant().toString()`<br>`correlationId = undefined`<br>`tenantId = undefined` | Clase base abstracta para eventos de dominio concretos. Rellena automáticamente `eventId` y `occurredAt` ISO con TC39 `Temporal.Now.instant()`. Solo asigna `correlationId` y `tenantId` si fueron proporcionados. |
| `InMemoryEventBus` *(implementa `IEventBus`)* | `constructor(options?: InMemoryEventBusOptions)`<br>`publish<T>(event: DomainEvent<T>): Promise<void>`<br>`subscribe<T>(eventName: string, handler: EventHandler<T>): void`<br>`unsubscribe<T>(eventName: string, handler: EventHandler<T>): void` | `options = {}` (`onError = undefined`) | Implementación en memoria de `IEventBus`. `publish()` ejecuta concurrentemente todos los manejadores de `event.eventName` mediante `Promise.allSettled()`, enviando fallos a `options.onError(error, event)`. `unsubscribe()` limpia conjuntos vacíos automáticamente. |

### Funciones Exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createEventEmitter<TEvents>(options?)` | `options?: CreateEventEmitterOptions` | `options = {}` (`onError = undefined`) | `TypedEventEmitter<TEvents>` | Crea un emisor Pub/Sub fuertemente tipado. |
| `createEventBusRegistry<TBuses>(defaultOptions?)` | `defaultOptions?: CreateEventEmitterOptions` | `defaultOptions = {}` | `EventBusRegistry<TBuses>` | Crea un registro multiarchivo de emisores `TypedEventEmitter` que heredan `defaultOptions` al crearse perezosamente o al registrarse sin instancia explícita. |

### Detalle de Métodos de `TypedEventEmitter`

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `on(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | `Unsubscribe` | Registra `listener` en un `Set` para `event` y devuelve una función `Unsubscribe` que llama a `off(event, listener)`. |
| `once(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | `Unsubscribe` | Envuelve `listener` para que se desregistre *antes* de ejecutarse. También puede cancelarse antes de dispararse usando la función `Unsubscribe` devuelta o llamando a `off(event, listener)` con la referencia original. |
| `off(event, listener)` | `event: K`, `listener: TypedEventListener<TEvents[K]>` | `void` | Elimina `listener` (y cualquier envoltorio `once` asociado a esa referencia original) de `event`, limpiando mapas/conjuntos vacíos. |
| `emit(event, payload)` | `event: K`, `payload: TEvents[K]` | `void` | Despacha síncronamente sobre una copia de los listeners. Captura errores síncronos y adjunta `.catch()` a promesas/thenables devueltos, enviando fallos a `options.onError(error, String(event))`. |
| `emitAsync(event, payload)` | `event: K`, `payload: TEvents[K]` | `Promise<void>` | Ejecuta todos los listeners en paralelo mediante `Promise.allSettled()`, esperando a todos y canalizando fallos hacia `options.onError(error, String(event))`. |
| `listenerCount(event)` | `event: K` | `number` | Devuelve la cantidad de listeners activos registrados para `event`. |
| `clear()` | — | `void` | Elimina todos los listeners y envoltorios `once` de todos los eventos. |

### Detalle de Métodos de `EventBusRegistry`

| Método | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, emitter?)` | `key: K`, `emitter?: TypedEventEmitter<TBuses[K]>` | `emitter = createEventEmitter(defaultOptions)` | `TypedEventEmitter<TBuses[K]>` | Registra el `emitter` indicado (o crea uno nuevo con `defaultOptions`) bajo `key` y lo devuelve. |
| `get(key)` | `key: K` | — | `TypedEventEmitter<TBuses[K]>` | Devuelve el bus almacenado en `key`, o crea, guarda y devuelve uno nuevo perezosamente usando `defaultOptions`. |
| `has(key)` | `key: K` | — | `boolean` | Devuelve `true` si existe un bus registrado para `key`. |
| `keys()` | — | — | `readonly (keyof TBuses & string)[]` | Devuelve todas las claves de buses actualmente registrados. |
| `unregister(key)` | `key: K` | — | `boolean` | Limpia todos los listeners del bus en `key` y elimina la entrada. Devuelve `true` si existía, `false` en caso contrario. |
| `clear()` | — | — | `void` | Limpia cada bus registrado y vacía el registro. |

---

## Ejemplo de Uso Independiente

Uso de `createEventEmitter` con `on`, `once`, `off`, `emitAsync` y aislamiento de errores:

```ts
import { createEventEmitter } from "@co-company/utils/patterns";

type CheckoutEvents = {
    readonly "cart.updated": { readonly cartId: string; readonly itemCount: number };
    readonly "order.paid": { readonly orderId: string; readonly totalCents: number; readonly paidAt: string };
};

const errors: string[] = [];
const emitter = createEventEmitter<CheckoutEvents>({
    onError: (err, eventName) => {
        errors.push(`${eventName}: ${(err as Error).message}`);
    },
});

const stopCartSync = emitter.on("cart.updated", ({ cartId, itemCount }) => {
    console.log(`El carrito ${cartId} ahora tiene ${itemCount} artículo(s)`);
});

// Listener de una sola ejecución (se desregistra antes de ejecutarse)
emitter.once("order.paid", async ({ orderId, totalCents }) => {
    console.log(`Enviando recibo para ${orderId} ($${(totalCents / 100).toFixed(2)})`);
});

// Un listener con fallo queda aislado y se reporta en `onError`
emitter.on("order.paid", async () => {
    throw new Error("Tiempo de espera agotado en webhook de analítica");
});

emitter.emit("cart.updated", { cartId: "c-42", itemCount: 3 });

await emitter.emitAsync("order.paid", {
    orderId: "ord-9001",
    totalCents: 12_900,
    paidAt: Temporal.Now.instant().toString(),
});

console.log("Listeners restantes en order.paid:", emitter.listenerCount("order.paid")); // 1 (once ya salió)
console.log("Errores aislados:", errors); // ["order.paid: Tiempo de espera agotado en webhook de analítica"]

stopCartSync();
emitter.clear();
```

---

## Ejemplo Multiarchivo de Registro y Acceso

Organiza buses de eventos tipados por dominio entre módulos utilizando `createEventBusRegistry`.

### `registry.ts` — Registro Compartido de Múltiples Buses

```ts
import { createEventBusRegistry } from "@co-company/utils/patterns";

export type AppEventBuses = {
    readonly auth: {
        readonly "session.created": { readonly userId: string; readonly issuedAt: string };
        readonly "session.revoked": { readonly userId: string; readonly reason: string };
    };
    readonly billing: {
        readonly "invoice.settled": { readonly invoiceId: string; readonly amountCents: number };
    };
};

export const eventBuses = createEventBusRegistry<AppEventBuses>({
    onError: (error, eventName) => {
        console.error(`[EventBus:${eventName}] Fallo en listener:`, error);
    },
});
```

### `feature-a.ts` — Registro de Bus y Publicación de Eventos

```ts
import { createEventEmitter } from "@co-company/utils/patterns";
import { eventBuses } from "./registry.js";

export function configureBillingBus(): void {
    // Opcionalmente registra un emisor con enrutamiento de errores dedicado para facturación
    eventBuses.register(
        "billing",
        createEventEmitter({
            onError: (err, eventName) => console.error(`[BillingAlert:${eventName}]`, err),
        }),
    );
}

export async function completeUserLogin(userId: string): Promise<void> {
    // `get("auth")` crea perezosamente el bus "auth" heredando `defaultOptions`
    await eventBuses.get("auth").emitAsync("session.created", {
        userId,
        issuedAt: Temporal.Now.instant().toString(),
    });
}
```

### `feature-b.ts` — Suscripción desde Otros Módulos

```ts
import type { Unsubscribe } from "@co-company/utils/patterns";
import { eventBuses } from "./registry.js";

export function subscribeAuditListeners(): Unsubscribe {
    const offSession = eventBuses.get("auth").on("session.created", ({ userId, issuedAt }) => {
        console.log(`Auditoría: usuario ${userId} inició sesión en ${issuedAt}`);
    });

    const offInvoice = eventBuses.get("billing").on("invoice.settled", ({ invoiceId, amountCents }) => {
        console.log(`Auditoría: factura ${invoiceId} liquidada por ${amountCents} centavos`);
    });

    return () => {
        offSession();
        offInvoice();
    };
}
```

---

## Ejemplo de Variante / Uso Avanzado

### Eventos de Dominio (`BaseEvent` + `InMemoryEventBus`) y Cancelación Anticipada de `once()` con `off()`

Combina subclases DDD de `BaseEvent` con `InMemoryEventBus` incluyendo metadatos multi-inquilino (`version`, `correlationId`, `tenantId`), y muestra cómo cancelar un listener `once` antes de que se dispare usando `off()`:

```ts
import {
    BaseEvent,
    InMemoryEventBus,
    createEventEmitter,
    type DomainEvent,
    type EventHandler,
} from "@co-company/utils/patterns";

interface ShipmentDispatchedPayload {
    readonly shipmentId: string;
    readonly carrier: string;
}

class ShipmentDispatchedEvent extends BaseEvent<ShipmentDispatchedPayload> {
    public readonly eventName = "logistics.shipment.dispatched";
}

const domainBus = new InMemoryEventBus({
    onError: (error, event: DomainEvent) => {
        console.error(
            `Error manejando ${event.eventName} (id=${event.eventId}, tenant=${event.tenantId ?? "n/a"}):`,
            error,
        );
    },
});

const notifyCustomer: EventHandler<ShipmentDispatchedPayload> = async (event) => {
    console.log(
        `[${event.occurredAt}] v${event.version} (${event.correlationId}): Envío ${event.payload.shipmentId} vía ${event.payload.carrier}`,
    );
};

domainBus.subscribe<ShipmentDispatchedPayload>("logistics.shipment.dispatched", notifyCustomer);

await domainBus.publish(
    new ShipmentDispatchedEvent(
        { shipmentId: "shp-77", carrier: "DHL" },
        { version: 2, correlationId: "corr-401", tenantId: "tenant-acme" },
    ),
);

domainBus.unsubscribe("logistics.shipment.dispatched", notifyCustomer);

// Cancelación anticipada de un listener `once` con `off()` usando la referencia original
const uiEmitter = createEventEmitter<{ readonly "modal.close": { readonly id: string } }>();
const onClose = ({ id }: { readonly id: string }) => console.log("Cerrado:", id);

uiEmitter.once("modal.close", onClose);
uiEmitter.off("modal.close", onClose); // Elimina el envoltorio `once` antes de que se dispare
console.log("Listeners restantes:", uiEmitter.listenerCount("modal.close")); // 0
```
