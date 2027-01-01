> **Language:** **English** | [Español](./number.es.md) · [Package README](../../README.md)

# Number & Formatting Utilities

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

## Overview & When to Use

`@co-company/utils/number` provides safe numeric clamping, human-readable formatters for byte sizes, minor-unit currency amounts, bandwidth transfer quotas, and localized counts, plus strict query/input parsing for positive safe integers.

Use this subpath when you want to:

- Bound numeric values safely within `[min, max]` ranges (`clamp`).
- Display file sizes (`formatBytes`), transfer quotas (`formatTransferGb`), cent-based prices (`formatCentsAmount`), or counters (`formatNumberCount`) without manual `NaN`/`Infinity` guards.
- Parse untrusted pagination or limit parameters from query strings and fail fast with `AppError(400)` (`parsePositiveInt`).

---

## API Reference

### Functions

| Function | Signature | Default(s) | Return Type | Throws | Description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `clamp` | `clamp(value: number, min: number, max: number)` | — | `number` | `RangeError` if `min > max` | Clamps `value` to the inclusive range `[min, max]` via `Math.min(max, Math.max(min, value))`. |
| `formatBytes` | `formatBytes(bytes: number \| null \| undefined, decimals?: number)` | `decimals = 1` | `string` | — | Formats binary byte sizes using base `1024` and units `B`, `KB`, `MB`, `GB`, `TB`, `PB`. Returns `"0 B"` for `null`, `undefined`, non-finite, or `<= 0`. |
| `formatCentsAmount` | `formatCentsAmount(cents: number, options?: { readonly currency?: string; readonly locale?: string })` | `options = {}` (`currency = "USD"`, `locale = "en-US"`) | `string` | `RangeError` (from `Intl.NumberFormat` if invalid currency/locale) | Converts integer/numeric cents to major units (`cents / 100`) and formats via `Intl.NumberFormat` with `0` fraction digits for whole amounts and `2` otherwise. |
| `formatTransferGb` | `formatTransferGb(gb: number)` | — | `string` | — | Formats transfer amounts in GB (below `1000`) or decimal TB (`gb / 1000`, `>= 1000`). Returns `"0 GB"` for non-finite or `<= 0`. |
| `formatNumberCount` | `formatNumberCount(value: number, locale?: string)` | `locale = "en-US"` | `string` | `RangeError` (from `Intl.NumberFormat` if invalid locale) | Formats finite numbers using `new Intl.NumberFormat(locale).format(value)`. Returns `"0"` for non-finite values. |
| `parsePositiveInt` | `parsePositiveInt(raw: unknown, fieldName: string, fallback: number)` | — | `number` | `AppError<"BAD_REQUEST">` (status `400`) | Returns `fallback` for `undefined`, `null`, or `""`; otherwise strictly validates a positive safe integer (`>= 1`). |

### Behavior Notes & Edge Cases

- **`clamp(value, min, max)`:**
  - Throws `RangeError(\`clamp: min (${min}) cannot exceed max (${max})\`)` when `min > max`.
- **`formatBytes(bytes, decimals)`:**
  - Uses binary powers of `1024` (`1024` bytes → `"1.0 KB"` with default `decimals = 1`, `1024` with `decimals = 0` → `"1 KB"`).
  - Exponents above `PB` (`1024^5`) are clamped to `PB`.
  - `decimals` is normalized to a finite non-negative integer (invalid/non-finite falls back to `1`, negative becomes `0`, floats are floored).
  - For byte-level integer values (`exponent === 0 && Number.isInteger(value)`), precision is forced to `0` (e.g., `formatBytes(512, 2)` → `"512 B"`).
- **`formatCentsAmount(cents, options)`:**
  - Non-finite `cents` (`NaN`, `Infinity`, `-Infinity`) are treated as `0`.
  - Uses `minimumFractionDigits: amount % 1 === 0 ? 0 : 2` and `maximumFractionDigits: 2`, so `1500` formats as `"$15"` and `1550` formats as `"$15.50"` in `"en-US"` / `"USD"`.
- **`formatTransferGb(gb)`:**
  - Uses decimal `1000` (not `1024`): `1000` → `"1 TB"`, `1500` → `"1.5 TB"`, `250` → `"250 GB"`.
  - Non-finite or `<= 0` returns `"0 GB"`.
- **`parsePositiveInt(raw, fieldName, fallback)`:**
  - Returns `fallback` only when `raw === undefined || raw === null || raw === ""` (whitespace-only strings like `"   "` are **not** treated as empty and throw `AppError(400)`).
  - For `number` inputs: must satisfy `Number.isSafeInteger(raw) && raw >= 1`; otherwise throws `AppError.badRequest(\`Invalid ${fieldName}: expected a positive integer.\`)`.
  - For non-string, non-number inputs (booleans, objects, arrays): throws the same message.
  - For `string` inputs: trims whitespace, requires exact `/^\d+$/` digits (rejects `"+1"`, `"-1"`, `"1.5"`, `"1e3"`, `"10px"`), parses with `Number(trimmed)`, and checks `Number.isSafeInteger(parsed) && parsed >= 1`; otherwise throws `AppError.badRequest(\`Invalid ${fieldName}: "${raw}". Expected a positive integer.\`)`.

---

## Examples

### Quick Start: Formatting Metrics & Prices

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

### Strict Query Parsing with Error Handling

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

### Building a Storage & Billing Usage Summary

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

export function formatUsageSummary(snapshot: UsageSnapshot, locale = "en-US") {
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

### Handling `clamp` Range Errors & SSR Locale Consistency

- Always ensure `min <= max` when deriving bounds dynamically, or guard `clamp` when user-supplied bounds may be inverted (it throws `RangeError`).
- `formatCentsAmount` and `formatNumberCount` delegate to `Intl.NumberFormat`. During SSR, pass an explicit `locale` (such as `"en-US"` or `"es-CO"`) so server-rendered HTML matches client hydration regardless of host OS locale settings.
