> **Idioma:** [English](./polling.md) | **Español** · [README del paquete](../../README.es.md)

# Polling Adaptativo (`@co-company/utils/polling`)

Máquina de estados de polling adaptativo de bajo consumo con intervalos diferenciados (espera/activo), backoff exponencial acotado ante errores, deduplicación de ejecuciones en vuelo, protección frente a respuestas obsoletas por generación y pausa/reanudación opcional mediante la Page Visibility API.

```ts
import {
    AdaptivePoller,
    type PollOutcome,
    type AdaptivePollerOptions,
} from "@co-company/utils/polling";
```

---

## Resumen y cuándo utilizarlo

Un polling ingenuo con `setInterval` consume batería y satura APIs: solapa solicitudes lentas, sigue ejecutándose en pestañas ocultas, consulta con la misma agresividad cuando el recurso ya está estable y reintenta de inmediato durante caídas del servidor.

`AdaptivePoller` resuelve todos estos puntos en una sola clase sin dependencias:

- **Intervalos adaptativos:** Consulta más rápido en estado `"waiting"` (por defecto `5000` ms) y reduce la frecuencia en `"active"` o `"live"` (por defecto `35000` ms).
- **Detención limpia:** Devolver `"stop"` desde `onTick` detiene el poller y libera los listeners automáticamente.
- **Backoff exponencial ante errores:** Las excepciones capturadas aplican `min(maxBackoffMs, errorBaseIntervalMs * 2^(consecutiveErrors - 1))` sin producir promesas rechazadas sin manejar.
- **Deduplicación en vuelo:** Llamadas solapadas a `triggerNow()` o `start(true)` se agrupan en una única re-ejecución al terminar la petición actual.
- **Protección contra carreras:** Un contador interno `generation` garantiza que respuestas que lleguen después de `stop()`, `start()` o `destroy()` nunca reprogramen temporizadores.
- **Integración con Page Visibility:** Al pasar `doc: document` en el navegador, se pausa automáticamente cuando la pestaña se oculta y refresca de inmediato al volver a ser visible.

### Cuándo utilizarlo

- **Seguimiento de trabajos o exportaciones:** Consultar con rapidez mientras el proceso está en cola o en curso (`"waiting"`), y bajar el ritmo o devolver `"stop"` al completarse.
- **Dashboards en vivo e indicadores de salud:** Mantener frescura de datos con bajo consumo, pausando en pestañas en segundo plano y mostrando la cuenta regresiva vía `onNextDelayChange`.
- **Bucles de reconexión:** Recuperarse suavemente de interrupciones temporales con backoff exponencial acotado.

### Cuándo no utilizarlo

- Para **actualizaciones push del servidor** con latencia inferior al segundo (prefiere WebSockets o Server-Sent Events, dejando `AdaptivePoller` como fallback).
- Para **reintentos puntuales** alrededor de una sola llamada asíncrona (usa `retry` de `@co-company/utils/patterns` o `fetchWithRetry` de `@co-company/utils/http`).

---

## Referencia de API

### Resumen

| Exportación | Tipo | Propósito |
| :--- | :--- | :--- |
| `PollOutcome` | `type` | Siguiente estado de polling deseado devuelto por `onTick`. |
| `AdaptivePollerOptions` | `interface` | Intervalos, límites de backoff, `Document` opcional, callback de tick y observador de retardo. |
| `AdaptivePoller` | `class` | Controlador de polling con estado, pausa por visibilidad y deduplicación en vuelo. |

---

### Tipos e Interfaces

#### `PollOutcome`

```ts
export type PollOutcome = "active" | "waiting" | "live" | "stop";
```

| Valor | Efecto tras el tick |
| :--- | :--- |
| `"waiting"` | Programa el siguiente tick tras `waitingIntervalMs`. |
| `"active"` | Programa el siguiente tick tras `activeIntervalMs`. |
| `"live"` | Alias de `"active"`; programa el siguiente tick tras `activeIntervalMs`. |
| `"stop"` | Llama a `stop()`, limpia temporizadores, desvincula listeners de visibilidad y notifica `onNextDelayChange(null)`. |

#### `AdaptivePollerOptions`

| Propiedad | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `waitingIntervalMs` | `number \| undefined` | `5000` | Retardo (ms) entre ticks mientras espera disponibilidad o recuperación. |
| `activeIntervalMs` | `number \| undefined` | `35000` | Retardo relajado (ms) en estado `"active"` o `"live"`. Tiene prioridad sobre `liveIntervalMs`. |
| `liveIntervalMs` | `number \| undefined` | `undefined` | Alias de compatibilidad para `activeIntervalMs` (solo se usa si `activeIntervalMs` es `undefined`). |
| `errorBaseIntervalMs` | `number \| undefined` | `5000` | Retardo base (ms) para el backoff exponencial ante errores. |
| `maxBackoffMs` | `number \| undefined` | `60000` | Límite máximo (ms) para el backoff exponencial ante errores. |
| `doc` | `Pick<Document, "visibilityState" \| "addEventListener" \| "removeEventListener"> \| null \| undefined` | `null` | Objeto similar a `Document` que habilita pausa/reanudación por `visibilitychange`. Omitir o pasar `null` en SSR/Node. |
| `onTick` | `() => Promise<PollOutcome>` | — | Callback asíncrono obligatorio que devuelve el siguiente `PollOutcome`. Los errores lanzados se capturan internamente y activan backoff. |
| `onNextDelayChange` | `((seconds: number \| null) => void) \| undefined` | `undefined` | Observador opcional notificado con `Math.max(1, Math.round(delayMs / 1000))` al programar un tick, o `null` cuando está pausado, detenido o destruido. |

---

### Clase: `AdaptivePoller`

#### Constructor

```ts
new AdaptivePoller(options: AdaptivePollerOptions)
```

Guarda la configuración usando `options.activeIntervalMs ?? options.liveIntervalMs ?? 35_000`. **No** inicia el polling ni adjunta listeners hasta llamar a `start()`, `triggerNow()` o `switchToWaiting()`.

#### Propiedades

| Propiedad | Tipo | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `isRunning` | `boolean` | Getter (solo lectura) | Devuelve `true` cuando está activo y no destruido (`active && !destroyed`). Pasa a `false` tras `stop()`, `destroy()` o cuando `onTick` devuelve `"stop"`. |

#### Métodos

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `start` | `start(immediate = true, initialState: Exclude<PollOutcome, "stop"> = "waiting"): void` | Inicia el polling, incrementa el contador interno `generation`, reinicia `rerunRequested` y `consecutiveErrors`, y adjunta el listener de visibilidad (si `doc` está presente). Si `doc.visibilityState === "hidden"`, emite `onNextDelayChange(null)` sin ejecutar. Cuando `immediate` es `true`, ejecuta al instante (o encola una re-ejecución si ya hay un tick en vuelo); en otro caso programa según `initialState`. No hace nada si está destruido. |
| `triggerNow` | `triggerNow(): void` | Asegura el estado activo, reinicia `consecutiveErrors = 0`, cancela el temporizador pendiente, adjunta el listener de visibilidad y ejecuta un tick inmediato (o marca `rerunRequested = true` si hay uno en vuelo). No hace nada si está destruido. |
| `switchToWaiting` | `switchToWaiting(immediate = true): void` | Cambia a la cadencia de espera. Si no está activo, delega en `start(immediate, "waiting")`. De lo contrario limpia el temporizador, sale si la pestaña está oculta y llama a `triggerNow()` (`immediate = true`) o programa `waitingIntervalMs`. No hace nada si está destruido. |
| `stop` | `stop(): void` | Incrementa `generation` (invalidando ticks en vuelo), desactiva el poller, reinicia `rerunRequested` y `consecutiveErrors`, limpia el temporizador pendiente, desvincula el listener `visibilitychange` e invoca `onNextDelayChange?.(null)`. Puede reiniciarse luego con `start()`. |
| `destroy` | `destroy(): void` | Desactiva permanentemente el poller (`destroyed = true`) y llama a `stop()`. Las llamadas posteriores a `start()`, `triggerNow()` o `switchToWaiting()` no tienen efecto. |

#### Fórmula de backoff ante errores

Cuando `onTick()` rechaza o lanza una excepción (para la generación vigente):

$$\text{backoffMs} = \min\big(\text{maxBackoffMs},\ \text{errorBaseIntervalMs} \times 2^{\text{consecutiveErrors} - 1}\big)$$

Con los valores por defecto (`errorBaseIntervalMs = 5000`, `maxBackoffMs = 60000`), los fallos consecutivos esperan: **5 s → 10 s → 20 s → 40 s → 60 s → 60 s ...** Un tick exitoso reinicia `consecutiveErrors` a `0`.

---

## Ejemplos

### 1. Inicio rápido — Seguimiento de un trabajo de exportación hasta finalizar

```ts
import { AdaptivePoller } from "@co-company/utils/polling";

interface ExportStatusResponse {
    readonly state: "queued" | "processing" | "ready" | "failed";
    readonly downloadUrl?: string;
}

export function watchExportJob(
    jobId: string,
    onReady: (url: string) => void,
    onNextCheckIn?: (seconds: number | null) => void,
): AdaptivePoller {
    const poller = new AdaptivePoller({
        waitingIntervalMs: 3_000,
        activeIntervalMs: 30_000,
        errorBaseIntervalMs: 2_000,
        maxBackoffMs: 30_000,
        doc: typeof document !== "undefined" ? document : null,
        onNextDelayChange: onNextCheckIn,
        onTick: async () => {
            const res = await fetch(`/api/exports/${encodeURIComponent(jobId)}`);
            if (!res.ok) {
                throw new Error(`Export status HTTP ${res.status}`);
            }
            const status = (await res.json()) as ExportStatusResponse;

            if (status.state === "ready" && status.downloadUrl) {
                onReady(status.downloadUrl);
                return "stop";
            }
            if (status.state === "failed") {
                return "stop";
            }
            return "waiting";
        },
    });

    poller.start(true, "waiting");
    return poller;
}
```

### 2. Alternar entre cadencia activa y de espera con refresco manual

```ts
import { AdaptivePoller } from "@co-company/utils/polling";

let lastCheckedAt = Temporal.Now.instant().toString();

const streamPoller = new AdaptivePoller({
    waitingIntervalMs: 4_000,
    activeIntervalMs: 40_000,
    doc: typeof document !== "undefined" ? document : null,
    onTick: async () => {
        const res = await fetch("/api/stream/status");
        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as { readonly broadcasting: boolean };
        lastCheckedAt = Temporal.Now.instant().toString();
        return data.broadcasting ? "active" : "waiting";
    },
    onNextDelayChange: (seconds) => {
        if (seconds === null) {
            console.log(`Polling paused at ${lastCheckedAt}`);
        } else {
            console.log(`Next check in ${seconds}s (last: ${lastCheckedAt})`);
        }
    },
});

// Arranca sin disparo inmediato tras datos iniciales hidratados por SSR
streamPoller.start(false, "active");

// El usuario pulsa "Actualizar ahora"
function onManualRefresh(): void {
    streamPoller.triggerNow();
}

// El socket se desconecta -> volver a sondeo rápido sin pico inmediato
function onDisconnect(): void {
    streamPoller.switchToWaiting(false);
}

// Limpieza al salir de la vista
function onDispose(): void {
    streamPoller.destroy();
}
```

### 3. Integración con ciclo de vida Angular zoneless / SSR

```ts
import { DestroyRef, inject, signal, type OnInit } from "@angular/core";
import { DOCUMENT } from "@angular/common";
import { AdaptivePoller } from "@co-company/utils/polling";

// Dentro de un componente standalone con detección de cambios OnPush / zoneless:
export class HealthStatusController implements OnInit {
    private readonly doc = inject(DOCUMENT);
    private readonly destroyRef = inject(DestroyRef);

    readonly nextCheckSeconds = signal<number | null>(null);
    readonly lastUpdated = signal<string | null>(null);
    private poller?: AdaptivePoller;

    ngOnInit(): void {
        // Verificar entorno navegador antes de adjuntar listeners de visibilidad
        const browserDoc = typeof window !== "undefined" ? this.doc : null;

        this.poller = new AdaptivePoller({
            waitingIntervalMs: 5_000,
            activeIntervalMs: 35_000,
            doc: browserDoc,
            onNextDelayChange: (seconds) => this.nextCheckSeconds.set(seconds),
            onTick: async () => {
                const res = await fetch("/api/health");
                if (!res.ok) {
                    throw new Error("Health endpoint unavailable");
                }
                const payload = (await res.json()) as { readonly healthy: boolean };
                this.lastUpdated.set(Temporal.Now.instant().toString());
                return payload.healthy ? "live" : "waiting";
            },
        });

        this.destroyRef.onDestroy(() => {
            this.poller?.destroy();
        });

        if (browserDoc) {
            this.poller.start(true, "waiting");
        }
    }
}
```

### 4. Documento de visibilidad simulado para pruebas en Node.js

```ts
import { AdaptivePoller } from "@co-company/utils/polling";

type VisibilityListener = () => void;

function createMockDocument() {
    let state: DocumentVisibilityState = "visible";
    const listeners = new Set<VisibilityListener>();

    return {
        get visibilityState() {
            return state;
        },
        addEventListener(_type: string, listener: EventListenerOrEventListenerObject) {
            if (typeof listener === "function") listeners.add(listener as VisibilityListener);
        },
        removeEventListener(_type: string, listener: EventListenerOrEventListenerObject) {
            if (typeof listener === "function") listeners.delete(listener as VisibilityListener);
        },
        setVisibility(next: DocumentVisibilityState) {
            state = next;
            for (const fn of listeners) fn();
        },
    };
}

const mockDoc = createMockDocument();
const poller = new AdaptivePoller({
    waitingIntervalMs: 1_000,
    doc: mockDoc,
    onTick: async () => "waiting",
});

poller.start(true);
mockDoc.setVisibility("hidden");  // Limpia el temporizador y llama a onNextDelayChange(null)
mockDoc.setVisibility("visible"); // Ejecuta triggerNow() inmediatamente
poller.destroy();                 // Desvincula el listener de forma permanente
```

---

## Notas de entorno y SSR

- `AdaptivePoller` nunca accede por sí mismo a las variables globales `document` ni `window`. Durante SSR (Angular SSR, Next.js, workers Node), omite `doc` o pasa `null` para evitar adjuntar listeners.
- Llama siempre a `poller.destroy()` en la limpieza del componente o servicio para liberar temporizadores y listeners de `visibilitychange`.
- En aplicaciones web, invoca `poller.start()` únicamente en el cliente (por ejemplo protegido con `typeof window !== "undefined"` o `afterNextRender`) para no dejar temporizadores abiertos en procesos SSR.
