# `@co-company/utils/polling`

Máquina de estados de sondeo adaptativo de bajo consumo (`AdaptivePoller`) con dos velocidades (espera rápida y estado activo relajado), retroceso exponencial ante errores, deduplicación de ejecuciones en vuelo (*in-flight*) y pausa/reanudación automática con la **Page Visibility API** del navegador.

## Importación

```ts
import {
    AdaptivePoller,
    type PollOutcome,
    type AdaptivePollerOptions,
} from "@co-company/utils/polling";
```

---

## Tipos exportados

### `PollOutcome`

Estado retornado por el callback `onTick` para indicar cómo debe programarse el siguiente ciclo:
- `"waiting"`: usa el intervalo corto (`waitingIntervalMs`) mientras se espera disponibilidad o recuperación.
- `"active"` o `"live"`: usa el intervalo relajado (`activeIntervalMs`) cuando el recurso ya está estable o en vivo.
- `"stop"`: detiene el poller inmediatamente.

### `AdaptivePollerOptions`

Objeto de configuración pasado al constructor de `AdaptivePoller`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `waitingIntervalMs` | `number` | `5_000` | Intervalo en milisegundos mientras `onTick` devuelve `"waiting"`. |
| `activeIntervalMs` | `number` | `35_000` | Intervalo relajado en milisegundos mientras `onTick` devuelve `"active"` o `"live"`. |
| `liveIntervalMs` | `number` | `undefined` | Alias heredado de `activeIntervalMs` (se usa solo si `activeIntervalMs` no se proporciona). |
| `errorBaseIntervalMs` | `number` | `5_000` | Retardo base en milisegundos para el retroceso exponencial cuando `onTick` lanza una excepción (`errorBaseIntervalMs * 2^(errores - 1)`). |
| `maxBackoffMs` | `number` | `60_000` | Límite máximo en milisegundos del retroceso exponencial ante errores consecutivos. |
| `doc` | `Pick<Document, "visibilityState" \| "addEventListener" \| "removeEventListener"> \| null` | `null` | Objeto `document` opcional del navegador para pausar el sondeo cuando la pestaña pasa a `"hidden"` y reanudarlo automáticamente al volver a ser visible. |
| `onTick` | `() => Promise<PollOutcome>` | *(obligatorio)* | Callback asíncrono ejecutado en cada ciclo que devuelve el siguiente estado deseado (`"waiting" \| "active" \| "live" \| "stop"`). |
| `onNextDelayChange` | `(seconds: number \| null) => void` | `undefined` | Callback opcional que notifica la cuenta regresiva redondeada en segundos hasta el próximo ciclo, o `null` cuando el poller se pausa o detiene. |

---

## Clases exportadas

### `AdaptivePoller`

Gestiona el ciclo de vida del sondeo evitando llamadas solapadas (`inFlight`) y permitiendo re-ejecuciones inmediatas en cola si `triggerNow()` es invocado mientras un ciclo sigue en curso.

#### Constructor: `new AdaptivePoller(options)`

Recibe un objeto `AdaptivePollerOptions` (ver tabla superior).

#### Propiedades y métodos

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `isRunning` *(getter)* | `boolean` | `false` | Devuelve `true` si el poller está activo y no ha sido destruido. |
| `start(immediate?, initialState?)` | `(immediate?: boolean, initialState?: Exclude<PollOutcome, "stop">) => void` | `immediate = true`, `initialState = "waiting"` | Inicia el poller, registra el listener de `visibilitychange` (si hay `doc`) y ejecuta `onTick` al instante si `immediate` es `true`, o programa el primer ciclo según `initialState`. |
| `triggerNow()` | `() => void` | — | Fuerza un ciclo inmediato reiniciando el contador de errores. Si hay un `onTick` en curso, agenda una re-ejecución inmediata al terminar el actual. |
| `switchToWaiting(immediate?)` | `(immediate?: boolean) => void` | `immediate = true` | Cambia el ritmo a modo `"waiting"`. Si el poller estaba detenido, lo inicia; si estaba activo, dispara de inmediato o programa `waitingIntervalMs`. |
| `stop()` | `() => void` | — | Detiene el temporizador actual, reinicia los errores, quita el listener de visibilidad y notifica `onNextDelayChange(null)`. Permite volver a llamar a `start()`. |
| `destroy()` | `() => void` | — | Marca el poller como destruido de forma permanente y ejecuta `stop()`. Las llamadas posteriores a `start()`, `triggerNow()` o `switchToWaiting()` se ignoran. |

#### Ejemplo práctico

```ts
import { AdaptivePoller } from "@co-company/utils/polling";

const poller = new AdaptivePoller({
    waitingIntervalMs: 3_000, // Consulta cada 3 s mientras el proceso sigue iniciando
    activeIntervalMs: 30_000, // Baja la frecuencia a 30 s cuando el servicio está en vivo
    errorBaseIntervalMs: 4_000, // Primer reintento tras error a los 4 s (luego 8 s, 16 s...)
    maxBackoffMs: 60_000, // Nunca supera 60 s de espera entre errores consecutivos
    doc: typeof document !== "undefined" ? document : null, // Pausa automática si la pestaña está oculta
    onTick: async () => {
        const res = await fetch("/api/stream/health");
        if (!res.ok) throw new Error(`HTTP ${res.status}`); // Activa retroceso exponencial
        const data = (await res.json()) as { status: "booting" | "live" | "ended" };
        if (data.status === "ended") return "stop"; // Detiene el poller definitivamente
        return data.status === "live" ? "active" : "waiting";
    },
    onNextDelayChange: (seconds) => {
        const now = Temporal.Now.plainTimeISO().toString({ smallestUnit: "second" });
        console.log(`[${now}] Próximo sondeo en:`, seconds === null ? "pausado" : `${seconds}s`);
    },
});

// Inicia ejecutando el primer tick inmediatamente en estado inicial "waiting"
poller.start(true, "waiting");

// Fuerza una comprobación inmediata tras una acción del usuario (ej. botón "Reintentar")
poller.triggerNow();

// Limpieza al desmontar el componente
poller.destroy();
```
