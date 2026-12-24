# `@co-company/utils/string`

Utilidades para validación y generación universal de UUIDv4 (navegador, SSR y Node.js), transformación de texto (`capitalize`, `toTitleCase`, `slugify`), escape HTML contra XSS, normalización de cadenas opcionales y decodificación URI segura.

## Importación

```ts
import {
    UUID_REGEX,
    isUuid,
    generateUuid,
    capitalize,
    toTitleCase,
    slugify,
    escapeHtml,
    asOptionalString,
    safeDecodeURIComponent,
} from "@co-company/utils/string";
```

---

## Constantes exportadas

### `UUID_REGEX`

Expresión regular insensible a mayúsculas (`/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`) utilizada para validar cadenas con formato UUID estándar (8-4-4-4-12 dígitos hexadecimales).

---

## Funciones exportadas

### `isUuid(value)`

*Type guard* que verifica si un valor es una cadena que coincide con `UUID_REGEX` (tras recortar espacios en los extremos).

**Valor de retorno:** `value is string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | *(obligatorio)* | Valor arbitrario a validar como UUID. |

#### Ejemplo práctico

```ts
import { isUuid } from "@co-company/utils/string";

const valid = isUuid(" 550e8400-e29b-41d4-a716-446655440000 "); // -> true
const invalid = isUuid("not-a-uuid"); // -> false
```

---

### `generateUuid()`

Genera un identificador **RFC 4122 UUIDv4** compatible con navegadores, SSR y Node.js. Utiliza `globalThis.crypto.randomUUID()` cuando está disponible, con respaldo automático a `crypto.getRandomValues` o `Math.random` manteniendo los bits de versión `4` y variante RFC 4122.

**Valor de retorno:** `string`

#### Parámetros

Esta función no recibe parámetros.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| *(ninguno)* | — | — | Genera directamente un nuevo UUIDv4 aleatorio. |

#### Ejemplo práctico

```ts
import { generateUuid } from "@co-company/utils/string";

const correlationId = generateUuid(); // ej. "3f2504e0-4f89-41d3-9a0c-0305e82c3301"
```

---

### `capitalize(text)`

Convierte la primera letra de la cadena a mayúscula y el resto de caracteres a minúscula. Si la cadena está vacía, la devuelve sin cambios.

**Valor de retorno:** `string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `text` | `string` | *(obligatorio)* | Texto a capitalizar. |

#### Ejemplo práctico

```ts
import { capitalize } from "@co-company/utils/string";

const label = capitalize("pENDIENTE"); // -> "Pendiente"
```

---

### `toTitleCase(text)`

Convierte toda la cadena a minúsculas y pone en mayúscula el primer carácter alfanumérico de cada palabra (`/\b\w/g`). Devuelve `""` si `text` está vacío.

**Valor de retorno:** `string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `text` | `string` | *(obligatorio)* | Frase o título a formatear en *Title Case*. |

#### Ejemplo práctico

```ts
import { toTitleCase } from "@co-company/utils/string";

const heading = toTitleCase("reporte mensual de ventas"); // -> "Reporte Mensual De Ventas"
```

---

### `slugify(input, maxLength?)`

Genera un *slug* amigable para URLs eliminando tildes/diacríticos (`normalize("NFD")`), pasando a minúsculas, reemplazando secuencias no alfanuméricas por `-`, quitando guiones al inicio y al final y truncando al largo máximo indicado.

**Valor de retorno:** `string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `input` | `string` | *(obligatorio)* | Texto original (puede contener acentos, espacios o símbolos). |
| `maxLength` | `number` | `80` | Longitud máxima del *slug* resultante. |

#### Ejemplo práctico

```ts
import { slugify } from "@co-company/utils/string";

const slug = slugify(
    "¡Guía Rápida de Facturación Electrónica 2026!", // Texto con tildes y signos
    35, // Limita el slug resultante a 35 caracteres -> "guia-rapida-de-facturacion-electron"
);
```

---

### `escapeHtml(input)`

Escapa caracteres HTML sensibles (`&`, `<`, `>`, `"`, `'`) por sus entidades seguras (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`) para prevenir inyección HTML/XSS al interpolar texto en plantillas.

**Valor de retorno:** `string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `input` | `string` | *(obligatorio)* | Texto sin sanear que se insertará en un contexto HTML. |

#### Ejemplo práctico

```ts
import { escapeHtml } from "@co-company/utils/string";

const safeHtml = escapeHtml('<script>alert("xss")</script>');
// -> "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"
```

---

### `asOptionalString(value)`

Normaliza un valor desconocido a una cadena recortada no vacía. Si no es `string` o queda vacía tras aplicar `.trim()`, devuelve `undefined`.

**Valor de retorno:** `string | undefined`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | *(obligatorio)* | Valor arbitrario procedente de encabezados, parámetros *query* o formularios. |

#### Ejemplo práctico

```ts
import { asOptionalString } from "@co-company/utils/string";

const tag = asOptionalString("  urgente  "); // -> "urgente"
const empty = asOptionalString("   "); // -> undefined
const notStr = asOptionalString(42); // -> undefined
```

---

### `safeDecodeURIComponent(value)`

Ejecuta `decodeURIComponent(value)` de forma segura; si la cadena contiene secuencias `%` mal formadas que harían lanzar un `URIError`, devuelve la cadena original sin fallar.

**Valor de retorno:** `string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `string` | *(obligatorio)* | Segmento de URL o valor codificado en porcentaje a decodificar. |

#### Ejemplo práctico

```ts
import { safeDecodeURIComponent } from "@co-company/utils/string";

const ok = safeDecodeURIComponent("facturas%202026%2Fenero"); // -> "facturas 2026/enero"
const malformed = safeDecodeURIComponent("%E0%A4%A"); // -> "%E0%A4%A" (no lanza URIError)
```
