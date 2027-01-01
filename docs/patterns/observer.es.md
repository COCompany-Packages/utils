# Observer (`observer.ts`)

> **Idioma:** [English](./observer.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

## Propósito y Cuándo Usarlo

El patrón **Observer** proporciona flujos reactivos ligeros sin dependencias (`Subject<T>` / `ReadonlyObservable<T>`) con operadores derivados perezosos (`map`, `filter`), conexión/desconexión automática hacia la fuente, propagación de finalización (`.complete()`) y un registro multiarchivo de canales tipados (`ObservableRegistry`).

Usa este módulo cuando necesites:

- **Flujos reactivos sin librerías pesadas**: difundir actualizaciones continuas (telemetría, precios, notificaciones de estado o progreso de tareas) hacia cero o más suscriptores.
- **Vistas de solo lectura componibles**: exponer un `ReadonlyObservable<T>` (mediante `.map()`, `.filter()`, o tipando un `Subject<T>` como `ReadonlyObservable<T>`) para que los consumidores se suscriban sin poder emitir ni completar el flujo.
- **Gestión perezosa de recursos**: los flujos derivados con `.map()` y `.filter()` solo se suscriben a su fuente cuando tienen al menos un suscriptor activo, y se desuscriben automáticamente cuando sale el último.
- **Canales reactivos multiarchivo**: desacoplar productores y consumidores de flujos entre módulos mediante `createObservableRegistry`.

---

## Referencia de API

### Tipos e Interfaces Exportados

| Exportación | Firma / Miembros | Por defecto | Comportamiento / Descripción |
| :--- | :--- | :--- | :--- |
| `Observer<T>` | `(value: T) => void` | — | Callback suscriptor invocado de forma síncrona por cada valor emitido. |
| `Unsubscribe` | `() => void` | — | Función de limpieza idempotente devuelta por `subscribe()` que elimina al observador del flujo. |
| `ReadonlyObservable<T>` | `subscribe(observer: Observer<T>): Unsubscribe`<br>`map<U>(project: (value: T) => U): ReadonlyObservable<U>`<br>`filter(predicate: (value: T) => boolean): ReadonlyObservable<T>`<br>`readonly subscriberCount: number` | — | Contrato reactivo de solo lectura sin métodos de emisión ni finalización. |
| `Subject<T>` | *Extiende `ReadonlyObservable<T>`*:<br>`next(value: T): void`<br>`complete(): void`<br>`readonly completed: boolean` | — | Observable con escritura que emite valores a sus suscriptores y puede marcarse como completado de forma permanente. |
| `ObservableChannelMap<T>` | `{ readonly [K in keyof T]: unknown }` | — | Restricción de tipo que mapea claves de canales a sus tipos de datos emitidos para `ObservableRegistry`. |
| `ObservableRegistry<TChannels>` | `register(key, subject?): Subject<TChannels[K]>`<br>`get(key): Subject<TChannels[K]>`<br>`subscribe(key, observer): Unsubscribe`<br>`next(key, value): void`<br>`has(key): boolean`<br>`keys(): readonly (keyof TChannels & string)[]`<br>`unregister(key): boolean`<br>`completeAll(): void`<br>`clear(): void` | — | Registro multiarchivo fuertemente tipado que administra canales `Subject` con nombre. |

### Funciones Exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createObservable<T>()` | *(ninguno)* | — | `Subject<T>` | Crea un nuevo `Subject<T>` con operadores perezosos `map`/`filter` y propagación de finalización a través de cadenas derivadas. |
| `createObservableRegistry<TChannels>()` | *(ninguno)* | — | `ObservableRegistry<TChannels>` | Crea un registro multiarchivo de canales `Subject` con nombre. Los canales se crean perezosamente al llamar a `get()`, `subscribe()` o `next()` si no se registraron antes. |

### Detalle de Miembros de `Subject` y `ReadonlyObservable`

| Miembro | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `subscribe(observer)` | `observer: Observer<T>` | `Unsubscribe` | Registra `observer` en un `Set` y devuelve su función de desuscripción. Si el flujo ya fue completado, devuelve una función vacía sin agregar al observador. En flujos derivados, se conecta a la fuente solo con el primer suscriptor y se desconecta cuando sale el último. |
| `map(project)` | `project: (value: T) => U` | `ReadonlyObservable<U>` | Devuelve un flujo derivado perezoso que transforma cada valor emitido usando `project`. La finalización de la fuente se propaga al flujo derivado. |
| `filter(predicate)` | `predicate: (value: T) => boolean` | `ReadonlyObservable<T>` | Devuelve un flujo derivado perezoso que solo emite valores donde `predicate(value)` es `true`. |
| `subscriberCount` | *(getter)* | `number` | Número de suscriptores directos actualmente activos en este observable. |
| `next(value)` | `value: T` | `void` | Entrega `value` síncronamente sobre una copia (`Array.from`) de los observadores activos, permitiendo desuscribirse durante la emisión de forma segura. No hace nada tras `complete()`. |
| `complete()` | — | `void` | Marca el flujo como completado de forma permanente, limpia sus observadores y propaga la finalización a todos los flujos derivados suscritos. Llamadas posteriores no tienen efecto. |
| `completed` | *(getter)* | `boolean` | `true` una vez invocado `complete()`; `false` en caso contrario. |

### Detalle de Métodos de `ObservableRegistry`

| Método | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, subject?)` | `key: K`, `subject?: Subject<TChannels[K]>` | `subject = createObservable<TChannels[K]>()` | `Subject<TChannels[K]>` | Almacena el `subject` indicado (o crea uno nuevo) bajo `key`, reemplazando cualquier entrada previa, y lo devuelve. |
| `get(key)` | `key: K` | — | `Subject<TChannels[K]>` | Devuelve el `Subject` existente para `key`, o crea, guarda y devuelve uno nuevo de forma perezosa. |
| `subscribe(key, observer)` | `key: K`, `observer: Observer<TChannels[K]>` | — | `Unsubscribe` | Atajo equivalente a `get(key).subscribe(observer)`. |
| `next(key, value)` | `key: K`, `value: TChannels[K]` | — | `void` | Atajo equivalente a `get(key).next(value)`. |
| `has(key)` | `key: K` | — | `boolean` | Devuelve `true` si existe un canal creado o registrado bajo `key`. |
| `keys()` | — | — | `readonly (keyof TChannels & string)[]` | Devuelve el arreglo con todas las claves de canales actualmente registrados. |
| `unregister(key)` | `key: K` | — | `boolean` | Invoca `complete()` sobre el canal y elimina `key`. Devuelve `true` si existía, `false` en caso contrario. |
| `completeAll()` | — | — | `void` | Invoca `complete()` en todos los canales registrados manteniendo las claves en el registro. |
| `clear()` | — | — | `void` | Invoca `complete()` en todos los canales y vacía todas las claves del registro. |

---

## Ejemplo de Uso Independiente

Filtrado y transformación de lecturas de sensores térmicos con desconexión automática al cancelar suscripciones:

```ts
import { createObservable, type ReadonlyObservable } from "@co-company/utils/patterns";

interface SensorReading {
    readonly sensorId: string;
    readonly celsius: number;
    readonly sampledAt: Temporal.Instant;
}

const rawReadings$ = createObservable<SensorReading>();

// Expone solo una vista derivada de solo lectura (perezosa: sin carga hasta que haya suscriptores)
const overheatAlerts$: ReadonlyObservable<string> = rawReadings$
    .filter((reading) => reading.celsius >= 80)
    .map(
        (reading) =>
            `[${reading.sampledAt.toString()}] ${reading.sensorId} sobrecalentado a ${reading.celsius}°C`,
    );

console.log("Suscriptores en fuente antes de suscribir:", rawReadings$.subscriberCount); // 0

const stopAlerts = overheatAlerts$.subscribe((alert) => {
    console.warn(alert);
});

console.log("Suscriptores en fuente mientras está activo:", rawReadings$.subscriberCount); // 1

rawReadings$.next({ sensorId: "rack-a", celsius: 62, sampledAt: Temporal.Now.instant() }); // filtrado
rawReadings$.next({ sensorId: "rack-a", celsius: 86, sampledAt: Temporal.Now.instant() }); // dispara alerta

stopAlerts();
// Limpieza perezosa: al irse el último suscriptor derivado se desconecta de rawReadings$
console.log("Suscriptores en fuente tras desuscribir:", rawReadings$.subscriberCount); // 0

rawReadings$.complete();
console.log("Completado:", rawReadings$.completed); // true
```

---

## Ejemplo Multiarchivo de Registro y Acceso

Coordina canales reactivos entre distintos módulos mediante un `ObservableRegistry` compartido sin que productores y consumidores se importen entre sí.

### `registry.ts` — Registro Compartido de Canales Tipados

```ts
import { createObservableRegistry } from "@co-company/utils/patterns";

export type TelemetryChannels = {
    readonly "metrics.latency": { readonly route: string; readonly durationMs: number };
    readonly "alerts.critical": { readonly service: string; readonly message: string; readonly at: Temporal.Instant };
};

export const telemetryStreams = createObservableRegistry<TelemetryChannels>();
```

### `feature-a.ts` — Registro de Canales y Emisión de Valores

```ts
import { createObservable } from "@co-company/utils/patterns";
import { telemetryStreams } from "./registry.js";

export function initializeTelemetryChannels(): void {
    // Registro explícito de un Subject (opcional; `next`/`subscribe` también lo crean perezosamente)
    telemetryStreams.register("metrics.latency", createObservable());
}

export function recordRequestLatency(route: string, durationMs: number): void {
    telemetryStreams.next("metrics.latency", { route, durationMs });

    if (durationMs > 1_000) {
        telemetryStreams.next("alerts.critical", {
            service: "api-gateway",
            message: `Ruta lenta ${route} (${durationMs} ms)`,
            at: Temporal.Now.instant(),
        });
    }
}
```

### `feature-b.ts` — Suscripción a Canales Directos y Derivados

```ts
import type { Unsubscribe } from "@co-company/utils/patterns";
import { telemetryStreams } from "./registry.js";

export function attachLatencyDashboard(): Unsubscribe {
    // Suscripción a un flujo derivado a partir del Subject compartido
    const slowRequests$ = telemetryStreams
        .get("metrics.latency")
        .filter((metric) => metric.durationMs >= 250)
        .map((metric) => `${metric.route}: ${metric.durationMs}ms`);

    const stopSlow = slowRequests$.subscribe((line) => console.log("Lenta:", line));
    const stopCritical = telemetryStreams.subscribe("alerts.critical", (alert) => {
        console.error(`[${alert.at.toString()}] ${alert.service}: ${alert.message}`);
    });

    return () => {
        stopSlow();
        stopCritical();
    };
}
```

---

## Ejemplo de Variante / Uso Avanzado

### Propagación de Finalización Encadenada, `unregister()`, `completeAll()` y Desuscripción Durante Emisión

Muestra cómo `complete()` o `unregister()` limpian automáticamente cadenas `.filter().map()` profundas, y cómo un observador puede desuscribirse a sí mismo de forma segura durante una emisión:

```ts
import { createObservableRegistry } from "@co-company/utils/patterns";

type JobChannels = {
    readonly "export.progress": number;
    readonly "import.progress": number;
};

const jobStreams = createObservableRegistry<JobChannels>();

// Cadena derivada construida sobre el Subject compartido
const milestones$ = jobStreams
    .get("export.progress")
    .filter((pct) => pct % 25 === 0)
    .map((pct) => `${pct}%`);

const seenMilestones: string[] = [];
milestones$.subscribe((label) => {
    seenMilestones.push(label);
});

// Observador de un solo disparo que se desuscribe durante `next()` (seguro gracias a la copia interna)
const unsubOnce = jobStreams.subscribe("export.progress", (pct) => {
    if (pct >= 50) {
        console.log("¡Mitad alcanzada!");
        unsubOnce();
    }
});

jobStreams.next("export.progress", 25);
jobStreams.next("export.progress", 50);
jobStreams.next("export.progress", 75);

// Desregistrar completa el Subject subyacente y limpia automáticamente los suscriptores derivados
const removed = jobStreams.unregister("export.progress");
console.log(removed, jobStreams.has("export.progress")); // true, false
console.log("Suscriptores derivados tras unregister:", milestones$.subscriberCount); // 0
console.log("Hitos capturados:", seenMilestones); // ["25%", "50%", "75%"]

// Cierra los canales restantes sin eliminar claves y luego limpia el registro
jobStreams.next("import.progress", 10);
jobStreams.completeAll();
console.log(jobStreams.get("import.progress").completed); // true
jobStreams.clear();
console.log(jobStreams.keys()); // []
```
