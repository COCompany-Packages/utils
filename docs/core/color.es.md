> **Idioma:** [English](./color.md) | **Español** · [README del paquete](../../README.es.md)

# Utilidades de Color y Sanitización de URLs (`@co-company/utils/color`)

Helpers isomórficos para validar y normalizar colores hexadecimales CSS, calcular colores de texto accesibles según WCAG 2.1 y sanitizar URLs HTTP/HTTPS o rutas relativas permitidas.

```ts
import {
    sanitizeHexColor,
    getAccessibleOnColor,
    sanitizeHttpUrl,
} from "@co-company/utils/color";
```

> Estas utilidades también se reexportan desde el punto de entrada raíz `@co-company/utils`. Importa desde `@co-company/utils/color` para mantener el menor tamaño de *bundle*.

## Descripción General y Cuándo Usarlo

Usa `@co-company/utils/color` cuando colores de marca dinámicos, *tokens* de tema o enlaces proporcionados por usuarios ingresen a tu aplicación:

- **`sanitizeHexColor`** valida cadenas `#RGB` y `#RRGGBB` (rechazando colores por nombre, funciones CSS y entradas mal formadas) y las normaliza a `#RRGGBB` en mayúsculas.
- **`getAccessibleOnColor`** selecciona entre un color de texto oscuro y uno claro usando las fórmulas de luminancia relativa y relación de contraste de WCAG 2.1 — ideal para *badges*, avatares, botones dinámicos y paletas personalizables.
- **`sanitizeHttpUrl`** previene inyección XSS con esquemas peligrosos como `javascript:`, `data:` o `vbscript:`, permitiendo solo URLs `http:`/`https:` o rutas relativas explícitamente autorizadas.

Las tres funciones son puras, no tienen dependencias externas y funcionan de forma segura en navegadores, SSR, *edge runtimes* y Node.js (`>=26.0.0`).

## Referencia de la API

### Resumen

| Símbolo | Tipo | Firma | Descripción |
| :--- | :--- | :--- | :--- |
| `sanitizeHexColor` | Función | `(raw: string \| null \| undefined) => string \| null` | Valida y expande colores `#RGB` / `#RRGGBB` a `#RRGGBB` en mayúsculas. |
| `getAccessibleOnColor` | Función | `(hex: string, options?: { readonly darkColor?: string; readonly lightColor?: string }) => string` | Elige el color de primer plano con mayor contraste (WCAG 2.1) sobre `hex`. |
| `sanitizeHttpUrl` | Función | `(raw: string \| null \| undefined, allowedRelativePatterns?: readonly RegExp[]) => string \| null` | Valida una URL `http:`/`https:` o una ruta relativa permitida; bloquea esquemas inseguros. |

---

### `sanitizeHexColor(raw)`

```ts
function sanitizeHexColor(raw: string | null | undefined): string | null;
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| null \| undefined` | — | Cadena de color hexadecimal candidata (se recorta espacio en blanco al inicio y al final). |

- **Retorna:** Cadena `#RRGGBB` en mayúsculas si es válida; de lo contrario `null`.
- **Excepciones:** Nunca lanza errores.
- **Regla de validación:** Evalúa `/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i` después de `.trim()`.
  - El formato corto de 3 dígitos `#RGB` se expande a `#RRGGBB` (p. ej. `"#0f6"` → `"#00FF66"`).
  - El formato de 6 dígitos `#RRGGBB` se convierte a mayúsculas (p. ej. `"  #a1b2c3  "` → `"#A1B2C3"`).
  - Los colores con nombre (p. ej. `"red"`), hexadecimales con canal alfa (`#RGBA`, `#RRGGBBAA`), funciones RGB/HSL y cadenas sin `#` devuelven `null`.

---

### `getAccessibleOnColor(hex, options?)`

```ts
function getAccessibleOnColor(
    hex: string,
    options?: { readonly darkColor?: string; readonly lightColor?: string },
): string;
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `hex` | `string` | — | Color hexadecimal de fondo (`#RGB` o `#RRGGBB`). |
| `options` | `{ readonly darkColor?: string; readonly lightColor?: string }` | `{}` | Opciones para personalizar los colores candidatos oscuro y claro. |
| `options.darkColor` | `string` | `"#1D1D1B"` | Color devuelto cuando el texto oscuro logra mayor o igual contraste. |
| `options.lightColor` | `string` | `"#F6F6F6"` | Color devuelto cuando el texto claro logra mayor contraste (o si `hex` es inválido). |

- **Retorna:** `string` — `options.darkColor` (por defecto `"#1D1D1B"`) o `options.lightColor` (por defecto `"#F6F6F6"`), exactamente como fueron pasados (sin convertirlos a mayúsculas ni expandirlos).
- **Excepciones:** Nunca lanza errores.
- **Algoritmo y casos límite:**
  - Convierte cada canal sRGB a lineal mediante `channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4)`.
  - Calcula la luminancia relativa WCAG 2.1: `0.2126 * r + 0.7152 * g + 0.0722 * b`.
  - Calcula la relación de contraste: `(lighter + 0.05) / (darker + 0.05)`.
  - Compara `contrastRatio(bg, dark) >= contrastRatio(bg, light)`: en caso de empate exacto, se elige `darkColor`.
  - Si `hex` no pasa `sanitizeHexColor`, devuelve `lightColor`.
  - Si `darkColor` o `lightColor` no pasan `sanitizeHexColor`, recurre al umbral `bgLuminance > 0.179 ? darkColor : lightColor`.

---

### `sanitizeHttpUrl(raw, allowedRelativePatterns?)`

```ts
function sanitizeHttpUrl(
    raw: string | null | undefined,
    allowedRelativePatterns?: readonly RegExp[],
): string | null;
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| null \| undefined` | — | Cadena URL candidata (se recorta espacio en blanco). |
| `allowedRelativePatterns` | `readonly RegExp[]` | `[]` | Lista opcional de expresiones regulares para rutas relativas seguras (se evalúan antes de `new URL()`). |

- **Retorna:**
  - Si `trimmed` coincide con alguna expresión de `allowedRelativePatterns`, devuelve `trimmed` tal cual.
  - En caso contrario, si `new URL(trimmed)` tiene éxito y `parsed.protocol` es `"http:"` o `"https:"`, devuelve `parsed.toString()` (normalizado por el parser WHATWG `URL`).
  - Devuelve `null` para no cadenas, cadenas vacías o solo espacios, URLs mal formadas o protocolos no permitidos (`javascript:`, `data:`, `file:`, `ftp:`, etc.).
- **Excepciones:** Nunca lanza errores (los errores de parseo de URL se capturan internamente).
- **Consejo de seguridad:** Evita las banderas con estado `/g` o `/y` en `allowedRelativePatterns` y ancla siempre tus patrones con `^` y `$` (p. ej. `/^\/api\/uploads\/[a-zA-Z0-9._-]+$/`).

## Ejemplos

### Inicio Rápido: Sanitización de Colores y URLs

```ts
import {
    sanitizeHexColor,
    getAccessibleOnColor,
    sanitizeHttpUrl,
} from "@co-company/utils/color";

// Normalizar y validar colores hexadecimales
const primary = sanitizeHexColor("#0f6"); // "#00FF66"
const invalid = sanitizeHexColor("red"); // null
const alphaRejected = sanitizeHexColor("#00ff6680"); // null

// Elegir color de texto accesible (valores por defecto: #1D1D1B / #F6F6F6)
const onWhite = getAccessibleOnColor("#FFFFFF"); // "#1D1D1B"
const onBrand = getAccessibleOnColor("#0F6B57"); // "#F6F6F6"

// Sanitizar URLs externas y relativas
const safeExternal = sanitizeHttpUrl("https://cocompany.tech/logo.png");
// "https://cocompany.tech/logo.png"

const blockedXss = sanitizeHttpUrl("javascript:alert(1)"); // null
const blockedData = sanitizeHttpUrl("data:text/html,<script>alert(1)</script>"); // null

const safeUpload = sanitizeHttpUrl("/api/uploads/avatar.png", [
    /^\/api\/uploads\/[a-zA-Z0-9._/-]+$/,
]);
// "/api/uploads/avatar.png"
```

### Opciones Personalizadas: Contraste WCAG 2.1 con Tokens de Marca

```ts
import { getAccessibleOnColor, sanitizeHexColor } from "@co-company/utils/color";

interface BadgeTheme {
    readonly background: string;
    readonly foreground: string;
}

function resolveBadgeTheme(rawBackground: string | null | undefined): BadgeTheme {
    const fallbackBg = "#1F2937";
    const background = sanitizeHexColor(rawBackground) ?? fallbackBg;

    // Usa candidatos negro puro / blanco puro en lugar de los valores por defecto
    const foreground = getAccessibleOnColor(background, {
        darkColor: "#000000",
        lightColor: "#FFFFFF",
    });

    return { background, foreground };
}

console.log(resolveBadgeTheme("#757575")); // { background: "#757575", foreground: "#FFFFFF" }
console.log(resolveBadgeTheme("#777777")); // { background: "#777777", foreground: "#000000" }
console.log(resolveBadgeTheme("invalid")); // { background: "#1F2937", foreground: "#FFFFFF" }
```

### Comportamiento con Candidato Personalizado de Bajo Contraste

```ts
import { getAccessibleOnColor } from "@co-company/utils/color";

// A diferencia de un umbral simple de luminancia, compara la relación de contraste REAL WCAG.
// Sobre #808080, #FFFFFF ofrece mejor contraste que un darkColor tenue como #555555.
const textColor = getAccessibleOnColor("#808080", {
    darkColor: "#555555",
    lightColor: "#FFFFFF",
});
console.log(textColor); // "#FFFFFF"
```

### Uso entre Archivos: Normalización Segura de Marca por Tenant

```ts
// branding.ts
import {
    sanitizeHexColor,
    getAccessibleOnColor,
    sanitizeHttpUrl,
} from "@co-company/utils/color";
import { asRecord } from "@co-company/utils/object";

export interface TenantBranding {
    readonly primaryColor: string;
    readonly onPrimaryColor: string;
    readonly logoUrl: string | null;
    readonly websiteUrl: string | null;
}

const ALLOWED_ASSET_PATHS = [/^\/assets\/tenants\/[a-z0-9-]+\/[a-zA-Z0-9._-]+$/] as const;

export function normalizeTenantBranding(input: unknown): TenantBranding {
    const raw = asRecord(input);
    const primaryColor =
        sanitizeHexColor(typeof raw["primaryColor"] === "string" ? raw["primaryColor"] : null) ??
        "#0F6B57";
    const onPrimaryColor = getAccessibleOnColor(primaryColor);

    return {
        primaryColor,
        onPrimaryColor,
        logoUrl: sanitizeHttpUrl(
            typeof raw["logoUrl"] === "string" ? raw["logoUrl"] : null,
            ALLOWED_ASSET_PATHS,
        ),
        websiteUrl: sanitizeHttpUrl(
            typeof raw["websiteUrl"] === "string" ? raw["websiteUrl"] : null,
        ),
    };
}
```

## Notas de Ejecución y SSR

- Cero dependencias externas y cero llamadas al DOM: seguro en SSR (Angular Universal / Node.js) para generar estilos en línea (`background-color`, `color`) o validar URLs antes de renderizar `<a href>` / `<img src>`.
- `sanitizeHttpUrl` solo depende del constructor estándar WHATWG `URL` disponible en todos los navegadores modernos y Node.js (`>=26.0.0`).
- `getAccessibleOnColor` realiza aritmética pura WCAG 2.1, garantizando resultados idénticos en servidor y cliente.
