# `@co-company/utils/number`

Utilidades numéricas para acotar valores (`clamp`), formatear tamaños en bytes, importes monetarios en centavos, volúmenes de transferencia, contadores localizados y validar enteros positivos estrictos desde entradas externas.

## Importación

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

---

## Funciones exportadas

### `clamp(value, min, max)`

Restringe un número al intervalo cerrado `[min, max]`. Lanza un `RangeError` si `min > max`.

**Valor de retorno:** `number`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `number` | *(obligatorio)* | Número de entrada que se desea acotar. |
| `min` | `number` | *(obligatorio)* | Límite inferior permitido. |
| `max` | `number` | *(obligatorio)* | Límite superior permitido (debe ser mayor o igual que `min`). |

#### Ejemplo práctico

```ts
import { clamp } from "@co-company/utils/number";

const volume = clamp(
    125, // Valor recibido fuera de rango
    0, // Límite mínimo permitido
    100, // Límite máximo permitido
); // -> 100
```

---

### `formatBytes(bytes, decimals?)`

Formatea un tamaño en bytes a una cadena legible en base binaria (`1024`) utilizando las unidades `B`, `KB`, `MB`, `GB`, `TB` o `PB`. Para valores nulos, indefinidos, no finitos o menores/iguales a cero devuelve `"0 B"`. Cuando la unidad resultante es `B`, siempre muestra `0` decimales.

**Valor de retorno:** `string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `bytes` | `number \| null \| undefined` | *(obligatorio)* | Cantidad total de bytes a formatear. |
| `decimals` | `number` | `1` | Número de decimales a mostrar para unidades mayores que `B` (`KB` en adelante). |

#### Ejemplo práctico

```ts
import { formatBytes } from "@co-company/utils/number";

const fileSize = formatBytes(
    2_621_440, // 2.5 MiB expresados en bytes
    2, // Muestra 2 decimales -> "2.50 MB"
);
const emptySize = formatBytes(null); // -> "0 B"
```

---

### `formatCentsAmount(cents, options?)`

Convierte un monto expresado en centavos (entero) a formato monetario localizado mediante `Intl.NumberFormat`. Si el importe convertido es un número entero exacto, omite los decimales; en caso contrario, muestra siempre 2 decimales.

**Valor de retorno:** `string`

#### Parámetros y configuración

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `cents` | `number` | *(obligatorio)* | Monto en centavos (por ejemplo, `1999` equivale a `19.99`). |
| `options` | `{ readonly currency?: string; readonly locale?: string }` | `{}` | Configuración opcional de moneda e idioma regional. |
| `options.currency` | `string` | `"USD"` | Código de divisa ISO 4217 (ej. `"USD"`, `"EUR"`, `"COP"`). |
| `options.locale` | `string` | `"en-US"` | Etiqueta de configuración regional BCP 47 para `Intl.NumberFormat`. |

#### Ejemplo práctico

```ts
import { formatCentsAmount } from "@co-company/utils/number";

const priceExact = formatCentsAmount(
    5000, // 5000 centavos = 50.00 -> sin decimales ("$50")
    {
        currency: "USD", // Divisa dólar estadounidense
        locale: "en-US", // Formato regional estadounidense
    },
);

const priceCents = formatCentsAmount(
    14950, // 14950 centavos = 149.50 -> "149,50 €"
    {
        currency: "EUR", // Divisa euro
        locale: "es-ES", // Formato regional español
    },
);
```

---

### `formatTransferGb(gb)`

Formatea un volumen de transferencia en gigabytes (`GB`). Si el valor es mayor o igual a `1000`, lo convierte a terabytes (`TB`, usando base decimal `1000`, sin decimales si es entero o con 1 decimal en caso contrario). Si el valor no es finito o es `<= 0`, devuelve `"0 GB"`.

**Valor de retorno:** `string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `gb` | `number` | *(obligatorio)* | Cantidad de gigabytes de transferencia a formatear. |

#### Ejemplo práctico

```ts
import { formatTransferGb } from "@co-company/utils/number";

const small = formatTransferGb(250); // -> "250 GB"
const large = formatTransferGb(1500); // -> "1.5 TB"
const exactTb = formatTransferGb(2000); // -> "2 TB"
```

---

### `formatNumberCount(value, locale?)`

Formatea un contador numérico con separadores de miles según la configuración regional indicada. Si el valor no es finito (`NaN`, `Infinity`), devuelve `"0"`.

**Valor de retorno:** `string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `number` | *(obligatorio)* | Número a formatear. |
| `locale` | `string` | `"en-US"` | Configuración regional BCP 47 para `Intl.NumberFormat`. |

#### Ejemplo práctico

```ts
import { formatNumberCount } from "@co-company/utils/number";

const usCount = formatNumberCount(
    1_250_400, // Número a formatear
    "en-US", // Separador de miles por coma -> "1,250,400"
);

const esCount = formatNumberCount(
    1_250_400, // Número a formatear
    "es-ES", // Separador regional español -> "1.250.400"
);
```

---

### `parsePositiveInt(raw, fieldName, fallback)`

Analiza de forma estricta un valor desconocido (habitualmente proveniente de parámetros *query* o formularios) como un entero positivo seguro (`>= 1`). Si el valor es `undefined`, `null` o `""`, devuelve `fallback`. Si es inválido (negativo, cero, decimal, texto no numérico o mayor a `Number.MAX_SAFE_INTEGER`), lanza `AppError.badRequest` (HTTP 400).

**Valor de retorno:** `number`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `unknown` | *(obligatorio)* | Valor de entrada (`number`, `string`, `undefined`, `null` o `""`) a analizar. |
| `fieldName` | `string` | *(obligatorio)* | Nombre del campo usado en el mensaje de error cuando la validación falla. |
| `fallback` | `number` | *(obligatorio)* | Valor devuelto cuando `raw` es `undefined`, `null` o cadena vacía `""`. |

#### Ejemplo práctico

```ts
import { parsePositiveInt } from "@co-company/utils/number";

const page = parsePositiveInt(
    "3", // Cadena con dígitos positivos válidos -> 3
    "page", // Nombre del campo incluido en el mensaje de AppError si falla
    1, // Valor por defecto si el parámetro viene ausente o vacío
);

const limit = parsePositiveInt(
    undefined, // Valor ausente -> usa el fallback
    "limit", // Nombre del campo
    20, // Valor por defecto -> 20
);
```
