# Fábrica (`factory.ts`)

> **Idioma:** [English](./factory.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Registro funcional de Fábricas fuertemente tipado para desacoplar la instanciación de objetos de sus consumidores, con estrechamiento de tipos en tiempo de ejecución (`has`), registro encadenable, eliminación dinámica (`unregister`) y protección configurable contra sobrescrituras.

```ts
import {
    createFactory,
    type FactoryCreator,
    type CreateFactoryOptions,
    type FactoryRegistry,
} from "@co-company/utils/patterns";
```

---

## Propósito y Cuándo Usarlo

Dispersar bloques `switch` con clases o constructores concretos por todo el código acopla a los consumidores y vulnera el principio Abierto/Cerrado. `createFactory` centraliza la creación de objetos tras claves de texto, garantizando una tupla uniforme de argumentos (`TArgs`) y un contrato de retorno común (`TResult`).

Usa `factory.ts` cuando necesites:

- **Implementaciones intercambiables bajo un contrato único** — p. ej. canales de notificación (`"email"`, `"sms"`, `"slack"`), pasarelas de pago (`"stripe"`, `"paypal"`) o exportadores de reportes (`"pdf"`, `"csv"`, `"xlsx"`).
- **Despacho seguro desde cadenas recibidas en tiempo de ejecución** — `has(key)` es un *type guard* (`key is TKey`) que valida configuración externa o entrada de usuario antes de llamar a `create(key, ...args)`.
- **Registro desacoplado por módulo** — cada funcionalidad o plugin registra su propio creador sin modificar un `switch` central.

> **Factory vs Abstract Factory vs Pattern Registry:**
> - Usa `factory.ts` cuando todos los creadores registrados comparten la **misma tupla de parámetros y el mismo tipo de retorno**.
> - Usa [`abstract-factory.ts`](./abstract-factory.es.md) cuando necesites **familias coherentes de múltiples creadores distintos** (p. ej. `"aws"` vs `"local"`, cada una proveyendo `{ storage, queue, mailer }`).
> - Usa [`registry.ts`](./registry.es.md) cuando necesites un contenedor IoC basado en tokens para singletons heterogéneos, fábricas perezosas y ámbitos hijos.

---

## Referencia Completa de la API

### Función Exportada

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createFactory<TKey, TArgs, TResult>(initial?, options?)` | `initial?: Partial<Record<TKey, FactoryCreator<TArgs, TResult>>>`<br>`options?: CreateFactoryOptions` | `initial = {}`<br>`options = {}` (`allowOverwrite: true`) | `FactoryRegistry<TKey, TArgs, TResult>` | Crea un registro tipado de fábricas precargado con los creadores definidos en `initial` (se omiten entradas con valor `undefined`). |

### Tipos e Interfaces Exportados

| Símbolo | Definición / Propiedades | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `FactoryCreator<TArgs, TResult>` | `(...args: TArgs) => TResult`<br>*(con `TArgs extends readonly unknown[]`)* | — | Firma de función creadora compartida por todas las entradas de un `FactoryRegistry`. |
| `CreateFactoryOptions` | `readonly allowOverwrite?: boolean \| undefined` | `true` | Si es `false`, registrar una clave ya existente lanza `Error('Factory creator "<key>" is already registered')`. |

### Métodos de `FactoryRegistry<TKey, TArgs, TResult>`

| Método | Parámetros | Por defecto | Retorno | Comportamiento y Errores |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, creator)` | `key: TKey`, `creator: FactoryCreator<TArgs, TResult>` | *(obligatorio)* | `FactoryRegistry<TKey, TArgs, TResult>` | Registra un creador bajo `key`. Lanza `Error('Factory creator "<key>" is already registered')` cuando `allowOverwrite` es `false` y la clave ya existe; de lo contrario la reemplaza. Devuelve `this` para encadenamiento fluido. |
| `unregister(key)` | `key: TKey` | *(obligatorio)* | `boolean` | Elimina el creador registrado para `key`. Devuelve `true` si se eliminó, `false` si no existía. |
| `has(key)` | `key: string` | *(obligatorio)* | `key is TKey` | *Type guard* que devuelve `true` si existe un creador registrado para `key`, estrechando `string` a `TKey`. |
| `keys()` | *(ninguno)* | — | `readonly TKey[]` | Devuelve un arreglo con todas las claves registradas actualmente. |
| `create(key, ...args)` | `key: TKey`, `...args: TArgs` | *(obligatorio)* | `TResult` | Invoca el creador registrado para `key` con `...args` y devuelve el producto creado. Lanza `Error('No factory creator registered for key "<key>"')` si la clave no está registrada. |
| `clear()` | *(ninguno)* | — | `void` | Elimina todos los creadores registrados en la fábrica. |

---

## Ejemplo de Uso Independiente

```ts
import { createFactory } from "@co-company/utils/patterns";

type ChannelKey = "email" | "sms" | "webhook";

interface NotificationDelivery {
    readonly channel: ChannelKey;
    readonly recipient: string;
    send(body: string): { readonly dispatchedAt: Temporal.Instant; readonly summary: string };
}

// 1. Crear una fábrica con creadores iniciales
const notifierFactory = createFactory<
    ChannelKey,
    [recipient: string],
    NotificationDelivery
>({
    email: (recipient) => ({
        channel: "email",
        recipient,
        send: (body) => ({
            dispatchedAt: Temporal.Now.instant(),
            summary: `EMAIL -> ${recipient}: ${body}`,
        }),
    }),
});

// 2. Registrar creadores adicionales mediante encadenamiento fluido
notifierFactory
    .register("sms", (recipient) => ({
        channel: "sms",
        recipient,
        send: (body) => ({
            dispatchedAt: Temporal.Now.instant(),
            summary: `SMS -> ${recipient}: ${body}`,
        }),
    }))
    .register("webhook", (recipient) => ({
        channel: "webhook",
        recipient,
        send: (body) => ({
            dispatchedAt: Temporal.Now.instant(),
            summary: `POST ${recipient} (${body.length} bytes)`,
        }),
    }));

// 3. Instanciar productos por clave
const mailer = notifierFactory.create("email", "ops@co-company.com");
const receipt = mailer.send("Respaldo nocturno completado");
console.log(receipt.summary, receipt.dispatchedAt.toString());

console.log(notifierFactory.keys()); // ["email", "sms", "webhook"]
```

---

## Ejemplo Multi-Archivo (Registro y Acceso)

Almacena un `FactoryRegistry` compartido en `registry.ts` (directamente o mediante `createRegistry` + `createToken`), registra los creadores en `feature-a.ts` y crea instancias desde `feature-b.ts` sin acoplamiento directo.

### `registry.ts` (Fábrica y Token Compartidos)

```ts
import {
    createFactory,
    createRegistry,
    createToken,
    type FactoryRegistry,
} from "@co-company/utils/patterns";

export type ExporterFormat = "csv" | "json" | "markdown";

export interface ReportExporter {
    readonly format: ExporterFormat;
    exportRows(rows: readonly Record<string, string>[]): string;
}

export type ReportExporterFactory = FactoryRegistry<
    ExporterFormat,
    [delimiter?: string],
    ReportExporter
>;

export const ReportExporterFactoryToken = createToken<ReportExporterFactory>(
    "reports.exporterFactory",
);

export const appRegistry = createRegistry({ allowOverwrite: false });
appRegistry.register(
    ReportExporterFactoryToken,
    createFactory<ExporterFormat, [delimiter?: string], ReportExporter>({}, { allowOverwrite: false }),
);
```

### `feature-a.ts` (Registro de Creadores)

```ts
import { appRegistry, ReportExporterFactoryToken } from "./registry.js";

export function registerReportExporters(): void {
    const exporters = appRegistry.resolve(ReportExporterFactoryToken);

    exporters
        .register("csv", (delimiter = ",") => ({
            format: "csv",
            exportRows(rows) {
                if (rows.length === 0) return "";
                const headers = Object.keys(rows[0]!);
                const lines = rows.map((row) =>
                    headers.map((header) => row[header] ?? "").join(delimiter),
                );
                return [headers.join(delimiter), ...lines].join("\n");
            },
        }))
        .register("json", () => ({
            format: "json",
            exportRows(rows) {
                return JSON.stringify(rows, null, 2);
            },
        }));
}
```

### `feature-b.ts` (Consumo desde Otro Archivo)

```ts
import { appRegistry, ReportExporterFactoryToken } from "./registry.js";

export function buildExportPayload(
    requestedFormat: string,
    rows: readonly Record<string, string>[],
): string {
    const exporters = appRegistry.resolve(ReportExporterFactoryToken);

    // Estrecha con seguridad una cadena externa mediante el type guard `has`
    if (!exporters.has(requestedFormat)) {
        throw new Error(
            `Formato no soportado "${requestedFormat}". Disponibles: ${exporters.keys().join(", ")}`,
        );
    }

    const exporter = exporters.create(requestedFormat, ";");
    return exporter.exportRows(rows);
}
```

---

## Variantes y Uso Avanzado

### Protección Contra Sobrescritura (`allowOverwrite: false`), `unregister`, Estrechamiento de Tipos y Combinación con `createMediator`

```ts
import {
    createFactory,
    createMediator,
    type MediatorRequestSpec,
} from "@co-company/utils/patterns";

type PaymentProvider = "stripe" | "adyen" | "sandbox";

interface PaymentGateway {
    readonly provider: PaymentProvider;
    charge(amountCents: number): { readonly transactionId: string; readonly chargedAt: Temporal.Instant };
}

// 1. Impedir sobrescrituras accidentales entre módulos
const gatewayFactory = createFactory<
    PaymentProvider,
    [apiKey: string],
    PaymentGateway
>(
    {
        stripe: (apiKey) => ({
            provider: "stripe",
            charge: (amountCents) => ({
                transactionId: `ch_stripe_${apiKey.slice(-4)}_${amountCents}`,
                chargedAt: Temporal.Now.instant(),
            }),
        }),
    },
    { allowOverwrite: false },
);

// Intentar sobrescribir "stripe" lanza:
// Error: Factory creator "stripe" is already registered

// Registrar un creador sandbox temporal y retirarlo luego con unregister()
gatewayFactory.register("sandbox", () => ({
    provider: "sandbox",
    charge: (amountCents) => ({
        transactionId: `ch_mock_${amountCents}`,
        chargedAt: Temporal.Now.instant(),
    }),
}));

const removed = gatewayFactory.unregister("sandbox"); // true
gatewayFactory.has("sandbox"); // false

// 2. Conectar la fábrica dentro de un manejador del Mediador
interface BillingRequests {
    readonly "payments.charge": MediatorRequestSpec<
        { readonly provider: string; readonly apiKey: string; readonly amountCents: number },
        { readonly transactionId: string; readonly chargedAt: Temporal.Instant }
    >;
}

const billingMediator = createMediator<BillingRequests>();
billingMediator.register("payments.charge", (request) => {
    if (!gatewayFactory.has(request.provider)) {
        throw new Error(`Proveedor de pagos desconocido: ${request.provider}`);
    }
    const gateway = gatewayFactory.create(request.provider, request.apiKey);
    return gateway.charge(request.amountCents);
});

const charge = await billingMediator.send("payments.charge", {
    provider: "stripe",
    apiKey: "sk_live_9942",
    amountCents: 4_900,
});
console.log(charge.transactionId);

// 3. Limpiar el estado de la fábrica en pruebas
gatewayFactory.clear();
```
