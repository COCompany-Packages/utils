> **Idioma:** [English](./object.md) | **Español** · [README del paquete](../../README.es.md)

# Utilidades de Objetos (`@co-company/utils/object`)

Guardias de tipo en tiempo de ejecución, coerción segura a registros planos, parseo tolerante a fallos de cadenas JSON y serialización canónica determinista para huellas de solicitud (*fingerprinting*) e idempotencia.

```ts
import {
    isPlainObject,
    asRecord,
    parseJsonRecord,
    stableSerialize,
} from "@co-company/utils/object";
```

> Estas utilidades también se reexportan desde el punto de entrada raíz `@co-company/utils`. Importa desde `@co-company/utils/object` para minimizar el tamaño del *bundle*.

## Descripción General y Cuándo Usarlo

Usa `@co-company/utils/object` cuando trabajes con datos `unknown` no confiables (cuerpos HTTP, columnas JSON, *payloads* de *webhooks*, metadatos de consulta o entradas de caché) donde los tipos de TypeScript no garantizan la forma real en tiempo de ejecución:

- **`isPlainObject`** estrecha valores `unknown` a `Record<string, unknown>` rechazando `null`, arreglos, primitivos e instancias de clases o tipos integrados (como `Map`, `Set`, `RegExp` o `Temporal.Instant`).
- **`asRecord`** convierte de forma segura cualquier valor `unknown` en un objeto plano, devolviendo `{}` en lugar de lanzar errores o propagar arreglos/`null`.
- **`parseJsonRecord`** acepta una cadena JSON o un objeto plano existente y siempre devuelve un registro plano (nunca lanza excepciones).
- **`stableSerialize`** genera una cadena JSON determinista con las claves ordenadas lexicográficamente en cada nivel de profundidad, ideal para claves de idempotencia, *hashes* SHA-256 de solicitudes y claves de caché.

Al no tener dependencias de Node.js ni del DOM, es seguro en navegadores, entornos SSR, *edge runtimes* y Node.js (`>=26.0.0`).

## Referencia de la API

### Resumen

| Símbolo | Tipo | Firma | Descripción |
| :--- | :--- | :--- | :--- |
| `isPlainObject` | Función | `(value: unknown) => value is Record<string, unknown>` | Guardia de tipo que verifica si `value` es un objeto plano (`Object.prototype` o prototipo `null`). |
| `asRecord` | Función | `(value: unknown) => Record<string, unknown>` | Devuelve `value` si es un objeto plano; de lo contrario devuelve `{}`. |
| `parseJsonRecord` | Función | `(value: unknown) => Record<string, unknown>` | Devuelve un objeto plano existente o parsea una cadena JSON a objeto plano; de lo contrario devuelve `{}`. |
| `stableSerialize` | Función | `(value: unknown) => string` | Serializa un valor de forma determinista a JSON canónico con claves ordenadas lexicográficamente. |

---

### `isPlainObject(value)`

```ts
function isPlainObject(value: unknown): value is Record<string, unknown>;
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | — | Valor a evaluar en tiempo de ejecución. |

- **Retorna:** `boolean` (predicado de tipo que estrecha `value` a `Record<string, unknown>`).
- **Excepciones:** Nunca lanza errores.
- **Detalles de comportamiento:**
  - Devuelve `false` cuando `typeof value !== "object"`, `value === null` o `Array.isArray(value)`.
  - Inspecciona `Object.getPrototypeOf(value)` y devuelve `true` únicamente cuando el prototipo es estrictamente `Object.prototype` o `null` (por lo que `Object.create(null)` pasa, mientras que instancias de clase, `Map`, `Set`, `RegExp` y objetos `Temporal.*` devuelven `false`).

---

### `asRecord(value)`

```ts
function asRecord(value: unknown): Record<string, unknown>;
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | — | Valor no confiable a convertir en objeto plano. |

- **Retorna:** `Record<string, unknown>` — devuelve la referencia original de `value` cuando `isPlainObject(value)` es `true`; de lo contrario devuelve un nuevo objeto vacío `{}`.
- **Excepciones:** Nunca lanza errores.

---

### `parseJsonRecord(value)`

```ts
function parseJsonRecord(value: unknown): Record<string, unknown>;
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | — | Objeto plano existente, cadena JSON o cualquier otro valor desconocido. |

- **Retorna:** `Record<string, unknown>` — recurre a `{}` cuando el parseo falla o el resultado no es un objeto plano.
- **Excepciones:** Nunca lanza errores (los errores de sintaxis de `JSON.parse` se capturan internamente).
- **Detalles de comportamiento:**
  - Si `isPlainObject(value)` es `true`, devuelve `value` directamente sin volver a serializar ni clonar.
  - Si `typeof value !== "string"` o `value.trim().length === 0`, devuelve `{}`.
  - Parsea la cadena con `JSON.parse(value)` y devuelve el objeto solo si `isPlainObject(parsed)` es `true` (arreglos JSON como `"[1,2]"` o primitivos como `"42"`, `"true"` o `"null"` devuelven `{}`).

---

### `stableSerialize(value)`

```ts
function stableSerialize(value: unknown): string;
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | — | Valor a serializar de forma determinista. |

- **Retorna:** `string` — cadena JSON canónica con las claves de objetos ordenadas en cada nivel.
- **Excepciones:** `TypeError("Converting circular structure to JSON")` cuando detecta una referencia circular.
- **Reglas de serialización:**
  - **Claves de objetos:** Las claves enumerables propias obtenidas con `Object.keys(record)` se ordenan mediante `.sort()` (orden lexicográfico estándar por unidades de código UTF-16) en cada nivel.
  - **Valores omitidos en objetos:** Las propiedades cuyo valor serializado es `undefined` (por ejemplo `undefined`, funciones o símbolos sin `toJSON`) se omiten.
  - **Arreglos:** Se preserva el orden de los elementos; aquellos cuyo valor serializado es `undefined` (`undefined`, funciones, símbolos) se convierten en `"null"`.
  - **`bigint`:** Se serializa como cadena decimal entre comillas (`JSON.stringify(value.toString())`, p. ej. `42n` → `"\"42\""`).
  - **`toJSON` personalizado:** Si un objeto define un método `toJSON` (`typeof value.toJSON === "function"`), se invoca `toJSON()` y su resultado se canoniza recursivamente. Esto da soporte integrado a objetos TC39 `Temporal` (p. ej., `Temporal.Instant` se serializa a su cadena ISO 8601) y clases de dominio personalizadas.
  - **Referencias compartidas (no cíclicas):** Se rastrean con un `WeakSet<object>` y se eliminan en un bloque `finally`, de modo que los DAGs (el mismo objeto referenciado en múltiples campos hermanos) se serializan correctamente sin lanzar errores.
  - **Referencias circulares:** Lanzan `TypeError("Converting circular structure to JSON")`.
  - **Valores `undefined` / función / símbolo en el nivel raíz:** En tiempo de ejecución el serializador interno devuelve `undefined` (igual que `JSON.stringify`), aunque el tipo de retorno en TypeScript sea `string`. Valida valores raíz no confiables si pueden no ser representables en JSON.

## Ejemplos

### Inicio Rápido: Validación, Coerción y Canonización

```ts
import {
    isPlainObject,
    asRecord,
    parseJsonRecord,
    stableSerialize,
} from "@co-company/utils/object";

// 1. Guardia de tipo en tiempo de ejecución
const maybeConfig: unknown = { retries: 3, timeoutMs: 5000 };
if (isPlainObject(maybeConfig)) {
    console.log(maybeConfig["retries"]); // 3
}
console.log(isPlainObject([1, 2, 3])); // false
console.log(isPlainObject(Object.create(null))); // true

// 2. Coerción segura a objeto plano (nunca devuelve arreglos, null ni primitivos)
const meta = asRecord(JSON.parse("[1, 2, 3]")); // {}

// 3. Parseo JSON tolerante a fallos
const payload = parseJsonRecord('{"b":2,"a":1}'); // { b: 2, a: 1 }
const invalid = parseJsonRecord("{json invalido"); // {}

// 4. Ordenamiento determinista de claves sin importar el orden de inserción
const a = stableSerialize({ user: "ana", filters: { z: true, a: false } });
const b = stableSerialize({ filters: { a: false, z: true }, user: "ana" });
console.log(a === b); // true -> '{"filters":{"a":false,"z":true},"user":"ana"}'
```

### Manejo de Errores: Referencias Circulares y Tipos Mixtos en `stableSerialize`

```ts
import { stableSerialize } from "@co-company/utils/object";

// Las referencias compartidas (no cíclicas) funcionan correctamente
const sharedAddress = { zip: "10001", city: "New York" };
const orderJson = stableSerialize({
    billing: sharedAddress,
    shipping: sharedAddress,
    amountCents: 4999n,
    createdAt: Temporal.Instant.from("2026-06-15T14:30:00Z"),
    ignored: undefined,
    tags: ["vip", undefined, () => "noop", Symbol("local")],
});
console.log(orderJson);
// '{"amountCents":"4999","billing":{"city":"New York","zip":"10001"},"createdAt":"2026-06-15T14:30:00Z","shipping":{"city":"New York","zip":"10001"},"tags":["vip",null,null,null]}'

// Las estructuras circulares lanzan TypeError
const cyclic: Record<string, unknown> = { name: "root" };
cyclic["self"] = cyclic;

try {
    stableSerialize(cyclic);
} catch (error) {
    if (error instanceof TypeError) {
        console.error(error.message); // "Converting circular structure to JSON"
    }
}
```

### Composición: Normalización de Metadatos de un Webhook No Confiable

```ts
import { asRecord, parseJsonRecord, stableSerialize } from "@co-company/utils/object";

interface WebhookEnvelope {
    readonly eventId: string;
    readonly metadata?: unknown;
}

function normalizeWebhookMetadata(envelope: WebhookEnvelope): {
    readonly metadata: Record<string, unknown>;
    readonly fingerprint: string;
} {
    // Acepta tanto una cadena JSON como un objeto ya parseado
    const metadata = parseJsonRecord(envelope.metadata);
    const customer = asRecord(metadata["customer"]);

    const normalized = {
        eventId: envelope.eventId,
        customerId: typeof customer["id"] === "string" ? customer["id"] : "anonymous",
        receivedAt: Temporal.Now.instant(),
        raw: metadata,
    };

    // Temporal.Instant implementa toJSON(), así que stableSerialize lo canoniza automáticamente
    return {
        metadata: normalized,
        fingerprint: stableSerialize(normalized),
    };
}
```

### Integración entre Archivos: Huella de Solicitud para Idempotencia

```ts
// request-fingerprint.ts
import { createHash } from "node:crypto";
import { stableSerialize } from "@co-company/utils/object";
import { nowEpochMs } from "@co-company/utils/temporal";
import type { IdempotencyRecord } from "@co-company/utils/types";

export function buildIdempotencyRecord(
    key: string,
    method: string,
    path: string,
    body: unknown,
    ttlMs = 3_600_000,
): IdempotencyRecord {
    const canonical = stableSerialize({ method, path, body });
    const requestHash = createHash("sha256").update(canonical).digest("hex");
    const createdAtMs = nowEpochMs();

    return {
        key,
        requestHash,
        status: "processing",
        createdAtMs,
        expiresAtMs: createdAtMs + ttlMs,
    };
}
```

## Notas de Ejecución y SSR

- Cero dependencias externas y cero globales dependientes de plataforma: funciona igual en Node.js (`>=26.0.0`), navegadores, SSR y *edge runtimes*.
- `parseJsonRecord` devuelve la misma referencia del objeto cuando recibe un objeto plano; clónalo explícitamente si el consumidor muta el registro devuelto.
- `stableSerialize` invoca `value.toJSON()` en objetos que lo definan; pasa instancias TC39 `Temporal` directamente sin convertirlas manualmente.
