> **Idioma:** [English](./string.md) | **Español** · [README del paquete](../../README.es.md)

# Utilidades de cadenas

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

## Descripción general y cuándo usarlo

`@co-company/utils/string` ofrece utilidades de texto sin dependencias de Node.js, seguras para navegadores y SSR: validación y generación de UUID, conversión de mayúsculas compatible con Unicode, generación de slugs para URL, escape HTML, normalización de cadenas opcionales y decodificación URI segura.

Usa este subpaquete cuando necesites:

- Validar o generar UUID de forma consistente en navegadores, SSR, runtimes edge y Node.js.
- Formatear nombres y títulos (`capitalize`, `toTitleCase`) o crear slugs limpios para URL (`slugify`).
- Neutralizar caracteres HTML especiales antes de interpolar texto no confiable en HTML (`escapeHtml`).
- Normalizar parámetros de consulta o formulario desconocidos en cadenas recortadas no vacías o `undefined` (`asOptionalString`).
- Decodificar segmentos de ruta o query codificados en porcentaje sin lanzar excepciones ante secuencias malformadas (`safeDecodeURIComponent`).

---

## Referencia de API

### Constantes

| Constante | Tipo | Valor | Descripción |
| :--- | :--- | :--- | :--- |
| `UUID_REGEX` | `RegExp` | `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i` | Expresión regular insensible a mayúsculas que coincide con UUID hexadecimales canónicos 8-4-4-4-12 (cualquier versión/variante). |

### Funciones

| Función | Firma | Valor(es) por defecto | Tipo de retorno | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `isUuid` | `isUuid(value: unknown)` | — | `value is string` | Devuelve `true` si `value` es una cadena cuyo texto recortado (`trim()`) coincide con `UUID_REGEX`. |
| `generateUuid` | `generateUuid()` | — | `string` | Genera un UUIDv4 RFC 4122 usando `globalThis.crypto.randomUUID()`, con respaldo en `getRandomValues()` y finalmente `Math.random()`. |
| `capitalize` | `capitalize(text: string)` | — | `string` | Pone el primer carácter en mayúscula y el resto en minúscula (`text.charAt(0).toUpperCase() + text.slice(1).toLowerCase()`). Devuelve `text` sin cambios si está vacío. |
| `toTitleCase` | `toTitleCase(text: string)` | — | `string` | Convierte a Title Case sensible a la configuración regional usando escapes de propiedades Unicode, preservando apóstrofos (`'` y `’`) dentro de palabras. Devuelve `""` si está vacío. |
| `slugify` | `slugify(input: string, maxLength?: number)` | `maxLength = 80` | `string` | Normaliza acentos (`NFD`), elimina marcas diacríticas, pasa a minúsculas, reemplaza secuencias fuera de `[a-z0-9]` por `-`, recorta guiones extremos, trunca a `maxLength` y elimina cualquier `-` final tras el truncado. |
| `escapeHtml` | `escapeHtml(input: string)` | — | `string` | Escapa `&`, `<`, `>`, `"`, y `'` a `&amp;`, `&lt;`, `&gt;`, `&quot;`, y `&#39;`. |
| `asOptionalString` | `asOptionalString(value: unknown)` | — | `string \| undefined` | Devuelve la cadena recortada no vacía si `typeof value === "string"` y `value.trim().length > 0`; en caso contrario devuelve `undefined`. |
| `safeDecodeURIComponent` | `safeDecodeURIComponent(value: string)` | — | `string` | Ejecuta `decodeURIComponent(value)` dentro de `try/catch`, devolviendo `value` sin cambios si se lanza un `URIError` (u otro error). |

### Notas de comportamiento y casos borde

- **Cadena de respaldo de `generateUuid()`:**
  1. `globalThis.crypto.randomUUID()` cuando está disponible (estándar en navegadores modernos, Node.js y edge).
  2. `globalThis.crypto.getRandomValues(new Uint8Array(16))` aplicando los bits de versión 4 (`0x40`) y variante RFC 4122 (`0x80`).
  3. Respaldo con `Math.random()` para entornos heredados sin Web Crypto (**no criptográficamente seguro**).
- **Apóstrofos en `toTitleCase()`:** Usa `/(^|[^\p{L}\p{N}'’])(\p{L})/gu`, de modo que contracciones y apellidos como `"don't"` o `"o’brien"` mantienen en minúscula la letra tras `'` / `’` (`"Don't"`, `"O’brien"`), mientras las letras acentuadas (`"café au lait"` → `"Café Au Lait"`) se transforman correctamente mediante escapes Unicode y `toLocaleLowerCase` / `toLocaleUpperCase`.
- **Normalización de `maxLength` en `slugify()`:** Se normaliza a un entero finito no negativo mediante un helper interno: `undefined` o valores no finitos (`NaN`, `Infinity`, `-Infinity`) usan `80`; los negativos se convierten en `0` (retornando `""`); los decimales se truncan hacia abajo (`Math.floor`).
- **Espacios en `isUuid()`:** Ejecuta `value.trim()` antes de evaluar `UUID_REGEX`. Si necesitas rechazar espacios iniciales o finales, usa `UUID_REGEX.test(value)` directamente.
- **No cadenas en `asOptionalString()`:** Números, booleanos, objetos, arreglos, `null`, `undefined` y cadenas con solo espacios devuelven `undefined`.

---

## Ejemplos

### Inicio rápido: identificadores, slugs y texto visible

```ts
import {
    capitalize,
    generateUuid,
    isUuid,
    slugify,
    toTitleCase,
} from "@co-company/utils/string";

const requestId = generateUuid();
console.log(isUuid(requestId)); // true
console.log(isUuid(`  ${requestId}  `)); // true (recortado antes de validar)
console.log(isUuid("no-es-uuid")); // false

const articleTitle = "guía rápida: diseño & café";
const urlSlug = slugify(articleTitle, 20);
console.log(urlSlug); // "guia-rapida-diseno"

console.log(capitalize("pENDIENTE")); // "Pendiente"
console.log(toTitleCase("MARÍA JOSÉ'S CAFÉ")); // "María José's Café"
```

### Renderizado HTML seguro y normalización de consultas

```ts
import {
    asOptionalString,
    escapeHtml,
    safeDecodeURIComponent,
} from "@co-company/utils/string";

export function buildWelcomeBanner(rawQuery: Record<string, unknown>): string {
    const rawName = asOptionalString(rawQuery["name"]);
    const decodedName = rawName ? safeDecodeURIComponent(rawName) : "Invitado";
    const safeName = escapeHtml(decodedName);
    return `<p>Bienvenido, <strong>${safeName}</strong>!</p>`;
}

// Maneja codificación válida, intentos XSS y percent-encoding roto:
console.log(buildWelcomeBanner({ name: "Ana%20L%C3%B3pez" }));
// "<p>Bienvenido, <strong>Ana López</strong>!</p>"

console.log(buildWelcomeBanner({ name: '<script>alert("x")</script>' }));
// "<p>Bienvenido, <strong>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</strong>!</p>"

console.log(buildWelcomeBanner({ name: "100%_off" }));
// "<p>Bienvenido, <strong>100%_off</strong>!</p>" (no lanza URIError)

console.log(buildWelcomeBanner({ name: "   " }));
// "<p>Bienvenido, <strong>Invitado</strong>!</p>"
```

### Validación de entrada de dominio con `AppError` y `UUID_REGEX`

```ts
import { AppError } from "@co-company/utils/errors";
import { asOptionalString, isUuid, slugify, UUID_REGEX } from "@co-company/utils/string";

export interface CreateCategoryInput {
    readonly parentId?: string;
    readonly name: string;
    readonly slug: string;
}

export function parseCreateCategoryInput(raw: Record<string, unknown>): CreateCategoryInput {
    const name = asOptionalString(raw["name"]);
    if (!name) {
        throw AppError.validation("El nombre de la categoría es obligatorio.");
    }

    const rawParentId = asOptionalString(raw["parentId"]);
    if (rawParentId !== undefined && !isUuid(rawParentId)) {
        throw AppError.validation("parentId debe ser un UUID válido.", {
            field: "parentId",
            expectedPattern: UUID_REGEX.source,
        });
    }

    const requestedSlug = asOptionalString(raw["slug"]) ?? name;
    const slug = slugify(requestedSlug, 60);
    if (!slug) {
        throw AppError.validation("No se pudo derivar un slug de URL válido a partir del valor enviado.");
    }

    return {
        ...(rawParentId ? { parentId: rawParentId } : {}),
        name,
        slug,
    };
}
```

### Notas para SSR y runtimes edge

- Todas las exportaciones son funciones puras (más una constante regex sin estado) sin importaciones `node:*`.
- `generateUuid()` verifica `typeof globalThis.crypto` antes de invocar `randomUUID()` o `getRandomValues()`, evitando `ReferenceError` en SSR o runtimes antiguos.
- `toTitleCase()` utiliza el locale predeterminado del runtime para `toLocaleLowerCase()` / `toLocaleUpperCase()`. Si los locales de servidor y cliente difieren durante la hidratación SSR (por ejemplo, reglas de `i` / `İ` en turco), evita depender de coincidencias exactas carácter por carácter entre locales distintos.
