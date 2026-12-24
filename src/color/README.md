# `@co-company/utils/color`

Utilidades de saneamiento de colores hexadecimales, cálculo de contraste accesible según luminancia relativa **WCAG 2.1** y validación de URLs HTTP/HTTPS para prevenir inyecciones XSS (`javascript:`, `data:`, etc.).

## Importación

```ts
import {
    sanitizeHexColor,
    getAccessibleOnColor,
    sanitizeHttpUrl,
} from "@co-company/utils/color";
```

---

## Funciones exportadas

### `sanitizeHexColor(raw)`

Valida y normaliza una cadena de color hexadecimal en formato corto `#RGB` o largo `#RRGGBB` devolviéndola en mayúsculas con el formato canónico `#RRGGBB`. Si la entrada es nula, indefinida o inválida, devuelve `null`.

**Valor de retorno:** `string | null`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| null \| undefined` | *(obligatorio)* | Cadena de color a validar (se recortan espacios iniciales/finales; acepta `#RGB` o `#RRGGBB` sin distinguir mayúsculas). |

#### Ejemplo práctico

```ts
import { sanitizeHexColor } from "@co-company/utils/color";

const expanded = sanitizeHexColor(" #0af "); // Valor corto con espacios -> "#00AAFF"
const canonical = sanitizeHexColor("#1d4ed8"); // Valor largo en minúsculas -> "#1D4ED8"
const invalid = sanitizeHexColor("rgb(0,0,0)"); // Formato no hexadecimal -> null
```

---

### `getAccessibleOnColor(hex, options?)`

Calcula un color de primer plano accesible (texto o íconos) sobre un color de fondo hexadecimal usando la fórmula de luminancia relativa de **WCAG 2.1**. Si la luminancia del fondo supera `0.42`, devuelve `darkColor`; en caso contrario (o si el color `hex` es inválido), devuelve `lightColor`.

**Valor de retorno:** `string`

#### Parámetros y configuración

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `hex` | `string` | *(obligatorio)* | Color de fondo en formato `#RGB` o `#RRGGBB` sobre el que se renderizará el contenido. |
| `options` | `{ readonly darkColor?: string; readonly lightColor?: string }` | `{}` | Objeto opcional para personalizar los colores de texto oscuro y claro devueltos. |
| `options.darkColor` | `string` | `"#1D1D1B"` | Color devuelto cuando el fondo es claro (luminancia relativa `> 0.42`). |
| `options.lightColor` | `string` | `"#F6F6F6"` | Color devuelto cuando el fondo es oscuro (luminancia relativa `<= 0.42`) o cuando `hex` no es un color hexadecimal válido. |

#### Ejemplo práctico

```ts
import { getAccessibleOnColor } from "@co-company/utils/color";

// Fondo claro: devolverá el color oscuro personalizado
const textOnYellow = getAccessibleOnColor(
    "#FFE600", // Color de fondo amarillo brillante (alta luminancia)
    {
        darkColor: "#111827", // Texto oscuro elegido para fondos claros
        lightColor: "#FFFFFF", // Texto claro de respaldo para fondos oscuros
    },
); // -> "#111827"

// Fondo oscuro con colores por defecto
const textOnNavy = getAccessibleOnColor(
    "#0F172A", // Fondo azul marino oscuro (baja luminancia)
); // -> "#F6F6F6"
```

---

### `sanitizeHttpUrl(raw, allowedRelativePatterns?)`

Valida que una URL utilice exclusivamente los protocolos seguros `http:` o `https:` (normalizándola con `new URL(...)`) o que coincida con alguno de los patrones relativos explícitamente permitidos. Bloquea vectores XSS como `javascript:alert(1)` o `data:text/html,...` devolviendo `null`.

**Valor de retorno:** `string | null`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| null \| undefined` | *(obligatorio)* | URL o ruta candidata a sanear (se eliminan espacios en los extremos). |
| `allowedRelativePatterns` | `readonly RegExp[]` | `[]` | Lista opcional de expresiones regulares que autorizan rutas relativas seguras (por ejemplo, `/uploads/...` o `/assets/...`). Si una ruta coincide, se devuelve recortada tal cual. |

#### Ejemplo práctico

```ts
import { sanitizeHttpUrl } from "@co-company/utils/color";

const allowedRelative = [/^\/uploads\/public\/[\w/-]+\.(png|webp)$/i];

const safeExternal = sanitizeHttpUrl(
    "https://portal.co-company.com/docs", // URL HTTPS válida -> "https://portal.co-company.com/docs"
    allowedRelative, // Lista de patrones relativos aceptados
);

const safeRelative = sanitizeHttpUrl(
    "/uploads/public/logos/brand.webp", // Coincide con allowedRelative -> "/uploads/public/logos/brand.webp"
    allowedRelative,
);

const blockedXss = sanitizeHttpUrl(
    "javascript:alert(document.cookie)", // Protocolo peligroso -> null
    allowedRelative,
);
```
