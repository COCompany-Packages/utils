# `@co-company/utils/object`

Utilidades ligeras para validar objetos planos, convertir valores desconocidos o cadenas JSON a diccionarios seguros y serializar valores JSON de forma determinista con claves ordenadas lexicográficamente (ideal para *fingerprinting* e idempotencia).

## Importación

```ts
import {
    isPlainObject,
    asRecord,
    parseJsonRecord,
    stableSerialize,
} from "@co-company/utils/object";
```

---

## Funciones exportadas

### `isPlainObject(value)`

*Type guard* que determina si un valor es un objeto plano (`Object.prototype` o `null` como prototipo), excluyendo `null`, arreglos, primitivos e instancias de clases personalizadas.

**Valor de retorno:** `value is Record<string, unknown>`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | *(obligatorio)* | Valor arbitrario a evaluar. |

#### Ejemplo práctico

```ts
import { isPlainObject } from "@co-company/utils/object";

isPlainObject({ id: 1, active: true }); // true (objeto literal plano)
isPlainObject(Object.create(null)); // true (objeto con prototipo null)
isPlainObject([1, 2, 3]); // false (es un arreglo)
isPlainObject(Temporal.Now.instant()); // false (instancia de Temporal.Instant)
```

---

### `asRecord(value)`

Convierte de forma segura un valor desconocido en un diccionario `Record<string, unknown>`. Si el valor es un objeto plano, lo devuelve tal cual; si es `null`, un arreglo o un primitivo, devuelve `{}`.

**Valor de retorno:** `Record<string, unknown>`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | *(obligatorio)* | Valor de entrada a normalizar como diccionario plano. |

#### Ejemplo práctico

```ts
import { asRecord } from "@co-company/utils/object";

const metadata = asRecord({ role: "admin" }); // -> { role: "admin" }
const fallback = asRecord(null); // -> {} (evita errores al leer propiedades)
```

---

### `parseJsonRecord(value)`

Acepta un objeto plano o una cadena JSON y devuelve un `Record<string, unknown>`. Si la entrada ya es un objeto plano, lo devuelve directamente; si es una cadena JSON que representa un objeto plano, lo analiza con `JSON.parse`; ante JSON inválido, arreglos, primitivos o cadenas vacías devuelve `{}`.

**Valor de retorno:** `Record<string, unknown>`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | *(obligatorio)* | Cadena JSON o posible objeto plano a interpretar como registro seguro. |

#### Ejemplo práctico

```ts
import { parseJsonRecord } from "@co-company/utils/object";

const fromJson = parseJsonRecord('{"tenant":"acme","retries":3}'); // -> { tenant: "acme", retries: 3 }
const fromBroken = parseJsonRecord("{invalid-json"); // -> {} sin lanzar excepciones
const fromArrayJson = parseJsonRecord("[1, 2, 3]"); // -> {} porque el JSON raíz no es un objeto plano
```

---

### `stableSerialize(value)`

Serializa recursivamente cualquier valor compatible con JSON ordenando lexicográficamente las claves de los objetos en todos los niveles y omitiendo propiedades con valor `undefined`. Garantiza la misma salida textual sin importar el orden en que se construyeron las propiedades del objeto, ideal para generar *hashes* de idempotencia o firmas de payloads.

**Valor de retorno:** `string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | *(obligatorio)* | Valor (primitivo, arreglo u objeto anidado) a serializar de manera canónica y determinista. |

#### Ejemplo práctico

```ts
import { stableSerialize } from "@co-company/utils/object";

const payloadA = {
    b: 2,
    a: { z: true, m: "ok", ignored: undefined },
    createdAt: Temporal.Instant.from("2026-12-24T12:00:00Z").toString(),
};
const payloadB = {
    createdAt: Temporal.Instant.from("2026-12-24T12:00:00Z").toString(),
    a: { m: "ok", z: true },
    b: 2,
};

const canonicalA = stableSerialize(payloadA); // Claves ordenadas en todos los niveles
const canonicalB = stableSerialize(payloadB); // Produce exactamente la misma cadena
// canonicalA === canonicalB -> true
```
