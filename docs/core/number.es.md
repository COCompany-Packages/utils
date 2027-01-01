> **Idioma:** [English](./number.md) | **Español** · [README del paquete](../../README.es.md)

# Utilidades numéricas y de formato

```ts
import {
    clamp,
    formatBytes,
    formatCentsAmount,
    formatTransferGb,
    formatNumberCount,
    parsePositiveInt,
} from "@co-company/utils/number";
```

## Descripción general y cuándo usarlo

`@co-company/utils/number` proporciona acotamiento numérico seguro, formateadores legibles para tamaños en bytes, importes monetarios en centavos, cuotas de transferencia y conteos localizados, además de validación estricta de enteros positivos seguros para parámetros de entrada o query.

Usa este subpaquete cuando necesites:

- Acotar valores numéricos de forma segura dentro del intervalo `[min, max]` (`clamp`).
- Mostrar tamaños de archivo (`formatBytes`), cuotas de transferencia (`formatTransferGb`), precios expresados en centavos (`formatCentsAmount`) o contadores (`formatNumberCount`) sin repetir guardas manuales para `NaN`/`Infinity`.
- Parsear parámetros de paginación o límites no confiables desde query strings y fallar rápido con `AppError(400)` (`parsePositiveInt`).

---

## Referencia de API

### Funciones

| Función | Firma | Valor(es) por defecto | Tipo de retorno | Errores lanzados | Descripción |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `clamp` | `clamp(value: number, min: number, max: number)` | — | `number` | `RangeError` si `min > max` | Acota `value` al rango inclusivo `[min, max]` mediante `Math.min(max, Math.max(min, value))`. |
| `formatBytes` | `formatBytes(bytes: number \| null \| undefined, decimals?: number)` | `decimals = 1` | `string` | — | Formatea tamaños binarios usando base `1024` y unidades `B`, `KB`, `MB`, `GB`, `TB`, `PB`. Devuelve `"0 B"` para `null`, `undefined`, no finitos o `<= 0`. |
| `formatCentsAmount` | `formatCentsAmount(cents: number, options?: { readonly currency?: string; readonly locale?: string })` | `options = {}` (`currency = "USD"`, `locale = "en-US"`) | `string` | `RangeError` (de `Intl.NumberFormat` si moneda/locale es inválido) | Convierte centavos a unidades principales (`cents / 100`) y formatea con `Intl.NumberFormat` usando `0` decimales para montos enteros y `2` en caso contrario. |
| `formatTransferGb` | `formatTransferGb(gb: number)` | — | `string` | — | Formatea volúmenes de transferencia en GB (menores a `1000`) o TB decimales (`gb / 1000`, `>= 1000`). Devuelve `"0 GB"` para no finitos o `<= 0`. |
| `formatNumberCount` | `formatNumberCount(value: number, locale?: string)` | `locale = "en-US"` | `string` | `RangeError` (de `Intl.NumberFormat` si el locale es inválido) | Formatea números finitos con `new Intl.NumberFormat(locale).format(value)`. Devuelve `"0"` para valores no finitos. |
| `parsePositiveInt` | `parsePositiveInt(raw: unknown, fieldName: string, fallback: number)` | — | `number` | `AppError<"BAD_REQUEST">` (estado `400`) | Devuelve `fallback` para `undefined`, `null` o `""`; en caso contrario valida estrictamente un entero seguro positivo (`>= 1`). |

### Notas de comportamiento y casos borde

- **`clamp(value, min, max)`:**
  - Lanza `RangeError(\`clamp: min (${min}) cannot exceed max (${max})\`)` cuando `min > max`.
- **`formatBytes(bytes, decimals)`:**
  - Usa potencias binarias de `1024` (`1024` bytes → `"1.0 KB"` con `decimals = 1` por defecto; `1024` con `decimals = 0` → `"1 KB"`).
  - Los exponentes superiores a `PB` (`1024^5`) se acotan a `PB`.
  - `decimals` se normaliza a un entero finito no negativo (valores inválidos o no finitos vuelven a `1`, los negativos pasan a `0`, los decimales se truncan hacia abajo).
  - Para valores enteros en bytes (`exponent === 0 && Number.isInteger(value)`), la precisión se fuerza a `0` (por ejemplo, `formatBytes(512, 2)` → `"512 B"`).
- **`formatCentsAmount(cents, options)`:**
  - Si `cents` no es finito (`NaN`, `Infinity`, `-Infinity`), se trata como `0`.
  - Usa `minimumFractionDigits: amount % 1 === 0 ? 0 : 2` y `maximumFractionDigits: 2`, por lo que `1500` produce `"$15"` y `1550` produce `"$15.50"` en `"en-US"` / `"USD"`.
- **`formatTransferGb(gb)`:**
  - Usa base decimal `1000` (no `1024`): `1000` → `"1 TB"`, `1500` → `"1.5 TB"`, `250` → `"250 GB"`.
  - Valores no finitos o `<= 0` devuelven `"0 GB"`.
- **`parsePositiveInt(raw, fieldName, fallback)`:**
  - Devuelve `fallback` únicamente cuando `raw === undefined || raw === null || raw === ""` (cadenas con solo espacios como `"   "` **no** se consideran vacías y lanzan `AppError(400)`).
  - Para entradas `number`: debe cumplirse `Number.isSafeInteger(raw) && raw >= 1`; de lo contrario lanza `AppError.badRequest(\`Invalid ${fieldName}: expected a positive integer.\`)`.
  - Para entradas que no son `string` ni `number` (booleanos, objetos, arreglos): lanza el mismo mensaje.
  - Para entradas `string`: recorta espacios, exige coincidencia exacta con `/^\d+$/` (rechaza `"+1"`, `"-1"`, `"1.5"`, `"1e3"`, `"10px"`), convierte con `Number(trimmed)` y comprueba `Number.isSafeInteger(parsed) && parsed >= 1`; de lo contrario lanza `AppError.badRequest(\`Invalid ${fieldName}: "${raw}". Expected a positive integer.\`)`.

---

## Ejemplos

### Inicio rápido: formateo de métricas y precios

```ts
import {
    clamp,
    formatBytes,
    formatCentsAmount,
    formatNumberCount,
    formatTransferGb,
} from "@co-company/utils/number";

const progress = clamp(128, 0, 100); // 100
const fileSize = formatBytes(1_572_864); // "1.5 MB"
const exactBytes = formatBytes(512, 2); // "512 B"
const priceWhole = formatCentsAmount(4900); // "$49"
const priceCents = formatCentsAmount(4999, { currency: "EUR", locale: "es-ES" }); // "49,99 €"
const bandwidth = formatTransferGb(2500); // "2.5 TB"
const views = formatNumberCount(1_234_567, "en-US"); // "1,234,567"

console.log({ progress, fileSize, exactBytes, priceWhole, priceCents, bandwidth, views });
```

### Parseo estricto de query con manejo de errores

```ts
import { isAppError } from "@co-company/utils/errors";
import { clamp, parsePositiveInt } from "@co-company/utils/number";

export interface PaginationQuery {
    readonly page: number;
    readonly limit: number;
    readonly offset: number;
}

export function parsePaginationQuery(params: URLSearchParams): PaginationQuery {
    const page = parsePositiveInt(params.get("page"), "page", 1);
    const rawLimit = parsePositiveInt(params.get("limit"), "limit", 25);
    const limit = clamp(rawLimit, 1, 100);
    return {
        page,
        limit,
        offset: (page - 1) * limit,
    };
}

try {
    const ok = parsePaginationQuery(new URLSearchParams("page=3&limit=50"));
    console.log(ok); // { page: 3, limit: 50, offset: 100 }

    parsePaginationQuery(new URLSearchParams("page=-2"));
} catch (error) {
    if (isAppError(error)) {
        console.error(error.statusCode, error.code, error.message);
        // 400 "BAD_REQUEST" 'Invalid page: "-2". Expected a positive integer.'
    }
}
```

### Resumen de consumo de almacenamiento y facturación

```ts
import {
    clamp,
    formatBytes,
    formatCentsAmount,
    formatNumberCount,
    formatTransferGb,
} from "@co-company/utils/number";

export interface UsageSnapshot {
    readonly usedBytes: number;
    readonly quotaBytes: number;
    readonly transferGb: number;
    readonly assetCount: number;
    readonly monthlyPriceCents: number;
    readonly measuredAt: Temporal.Instant;
}

export function formatUsageSummary(snapshot: UsageSnapshot, locale = "es-CO") {
    const pct =
        snapshot.quotaBytes > 0
            ? clamp((snapshot.usedBytes / snapshot.quotaBytes) * 100, 0, 100)
            : 0;

    return {
        storage: `${formatBytes(snapshot.usedBytes)} / ${formatBytes(snapshot.quotaBytes)} (${pct.toFixed(1)}%)`,
        transfer: formatTransferGb(snapshot.transferGb),
        assets: formatNumberCount(snapshot.assetCount, locale),
        planPrice: formatCentsAmount(snapshot.monthlyPriceCents, { locale, currency: "USD" }),
        measuredAt: snapshot.measuredAt.toString(),
    };
}

console.log(
    formatUsageSummary({
        usedBytes: 750 * 1024 * 1024,
        quotaBytes: 5 * 1024 * 1024 * 1024,
        transferGb: 1000,
        assetCount: 4820,
        monthlyPriceCents: 2900,
        measuredAt: Temporal.Now.instant(),
    }),
);
```

### Manejo de `RangeError` en `clamp` y consistencia de locale en SSR

- Asegúrate siempre de que `min <= max` al calcular límites dinámicamente, o protege `clamp` cuando los límites provienen del usuario (lanza `RangeError`).
- `formatCentsAmount` y `formatNumberCount` delegan en `Intl.NumberFormat`. En SSR, pasa un `locale` explícito (como `"en-US"` o `"es-CO"`) para que el HTML renderizado en servidor coincida con la hidratación del cliente independientemente de la configuración regional del sistema operativo.
