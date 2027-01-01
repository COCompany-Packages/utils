> **Language:** **English** | [Español](./color.es.md) · [Package README](../../README.md)

# Color & URL Sanitization Utilities (`@co-company/utils/color`)

Isomorphic helpers for validating and normalizing CSS hex colors, computing WCAG 2.1 accessible foreground colors, and sanitizing HTTP/HTTPS or allowlisted relative URLs.

```ts
import {
    sanitizeHexColor,
    getAccessibleOnColor,
    sanitizeHttpUrl,
} from "@co-company/utils/color";
```

> These utilities are also re-exported from the root `@co-company/utils` entrypoint. Import from `@co-company/utils/color` for minimal bundle size.

## Overview & When to Use

Use `@co-company/utils/color` whenever dynamic branding colors, theme tokens, or user-supplied links enter your application:

- **`sanitizeHexColor`** validates `#RGB` and `#RRGGBB` strings (rejecting named colors, CSS functions, and malformed input) and normalizes them to uppercase `#RRGGBB`.
- **`getAccessibleOnColor`** selects between a dark and light foreground color using the WCAG 2.1 relative luminance and contrast ratio formulas — ideal for badges, avatars, dynamic buttons, and customizable theme swatches.
- **`sanitizeHttpUrl`** prevents `javascript:`, `data:`, `vbscript:`, and other dangerous URI schemes by allowing only `http:`/`https:` URLs or explicitly allowlisted relative path patterns.

All three functions are pure, dependency-free, and safe in browsers, SSR, edge runtimes, and Node.js (`>=26.0.0`).

## API Reference

### Summary

| Symbol | Kind | Signature | Description |
| :--- | :--- | :--- | :--- |
| `sanitizeHexColor` | Function | `(raw: string \| null \| undefined) => string \| null` | Validates and expands `#RGB` / `#RRGGBB` hex colors to uppercase `#RRGGBB`. |
| `getAccessibleOnColor` | Function | `(hex: string, options?: { readonly darkColor?: string; readonly lightColor?: string }) => string` | Picks the higher-contrast foreground color (WCAG 2.1) for text over `hex`. |
| `sanitizeHttpUrl` | Function | `(raw: string \| null \| undefined, allowedRelativePatterns?: readonly RegExp[]) => string \| null` | Validates an `http:`/`https:` URL or allowlisted relative path; blocks unsafe schemes. |

---

### `sanitizeHexColor(raw)`

```ts
function sanitizeHexColor(raw: string | null | undefined): string | null;
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| null \| undefined` | — | Candidate hex color string (leading/trailing whitespace is trimmed). |

- **Returns:** Uppercase `#RRGGBB` string if valid; otherwise `null`.
- **Throws:** Never.
- **Validation rule:** Matches `/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i` after trimming.
  - 3-digit shorthand `#RGB` is expanded to `#RRGGBB` (e.g. `"#0f6"` → `"#00FF66"`).
  - 6-digit `#RRGGBB` is uppercased (e.g. `"  #a1b2c3  "` → `"#A1B2C3"`).
  - Named colors (e.g. `"red"`), alpha hex strings (`#RGBA`, `#RRGGBBAA`), RGB/HSL strings, and missing `#` prefixes return `null`.

---

### `getAccessibleOnColor(hex, options?)`

```ts
function getAccessibleOnColor(
    hex: string,
    options?: { readonly darkColor?: string; readonly lightColor?: string },
): string;
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `hex` | `string` | — | Background hex color (`#RGB` or `#RRGGBB`). |
| `options` | `{ readonly darkColor?: string; readonly lightColor?: string }` | `{}` | Optional custom dark and light candidate foreground colors. |
| `options.darkColor` | `string` | `"#1D1D1B"` | Foreground color returned when darker text achieves higher or equal contrast. |
| `options.lightColor` | `string` | `"#F6F6F6"` | Foreground color returned when lighter text achieves higher contrast (or when `hex` is invalid). |

- **Returns:** `string` — either `options.darkColor` (default `"#1D1D1B"`) or `options.lightColor` (default `"#F6F6F6"`), returned verbatim as provided (not uppercased or expanded).
- **Throws:** Never.
- **Algorithm & edge cases:**
  - Parses sRGB channels and linearizes each via `channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4)`.
  - Computes WCAG 2.1 relative luminance: `0.2126 * r + 0.7152 * g + 0.0722 * b`.
  - Computes contrast ratio between two luminances: `(lighter + 0.05) / (darker + 0.05)`.
  - Compares `contrastRatio(bg, dark) >= contrastRatio(bg, light)` — on an exact tie, `darkColor` wins.
  - If `hex` fails `sanitizeHexColor`, returns `lightColor`.
  - If either `darkColor` or `lightColor` fails `sanitizeHexColor`, falls back to the threshold check `bgLuminance > 0.179 ? darkColor : lightColor`.

---

### `sanitizeHttpUrl(raw, allowedRelativePatterns?)`

```ts
function sanitizeHttpUrl(
    raw: string | null | undefined,
    allowedRelativePatterns?: readonly RegExp[],
): string | null;
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| null \| undefined` | — | Candidate URL string (leading/trailing whitespace is trimmed). |
| `allowedRelativePatterns` | `readonly RegExp[]` | `[]` | Optional list of regex patterns for safe relative paths (checked before `new URL()`). |

- **Returns:**
  - If `trimmed` matches any regex in `allowedRelativePatterns`, returns `trimmed` as-is.
  - Otherwise, if `new URL(trimmed)` succeeds and `parsed.protocol` is `"http:"` or `"https:"`, returns `parsed.toString()` (normalized by the WHATWG `URL` parser).
  - Returns `null` for non-strings, empty/whitespace strings, malformed URLs, or disallowed protocols (`javascript:`, `data:`, `file:`, `ftp:`, etc.).
- **Throws:** Never (URL parse errors are caught internally).
- **Pattern safety tip:** Avoid the stateful `/g` or `/y` flags on regexes passed in `allowedRelativePatterns`, and anchor patterns with `^` and `$` (e.g. `/^\/api\/uploads\/[a-zA-Z0-9._-]+$/`) so query strings or path segments cannot smuggle unexpected prefixes.

## Examples

### Quick Start: Sanitizing Colors and URLs

```ts
import {
    sanitizeHexColor,
    getAccessibleOnColor,
    sanitizeHttpUrl,
} from "@co-company/utils/color";

// Normalize and validate hex colors
const primary = sanitizeHexColor("#0f6"); // "#00FF66"
const invalid = sanitizeHexColor("red"); // null
const alphaRejected = sanitizeHexColor("#00ff6680"); // null

// Pick an accessible foreground color (defaults: #1D1D1B / #F6F6F6)
const onWhite = getAccessibleOnColor("#FFFFFF"); // "#1D1D1B"
const onBrand = getAccessibleOnColor("#0F6B57"); // "#F6F6F6"

// Sanitize external and relative URLs
const safeExternal = sanitizeHttpUrl("https://cocompany.tech/logo.png");
// "https://cocompany.tech/logo.png"

const blockedXss = sanitizeHttpUrl("javascript:alert(1)"); // null
const blockedData = sanitizeHttpUrl("data:text/html,<script>alert(1)</script>"); // null

const safeUpload = sanitizeHttpUrl("/api/uploads/avatar.png", [
    /^\/api\/uploads\/[a-zA-Z0-9._/-]+$/,
]);
// "/api/uploads/avatar.png"
```

### Custom Options: WCAG 2.1 Contrast with Brand Palette Tokens

```ts
import { getAccessibleOnColor, sanitizeHexColor } from "@co-company/utils/color";

interface BadgeTheme {
    readonly background: string;
    readonly foreground: string;
}

function resolveBadgeTheme(rawBackground: string | null | undefined): BadgeTheme {
    const fallbackBg = "#1F2937";
    const background = sanitizeHexColor(rawBackground) ?? fallbackBg;

    // Supply custom pure black / pure white candidates instead of defaults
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

### Low-Contrast Custom Candidate Behavior

```ts
import { getAccessibleOnColor } from "@co-company/utils/color";

// Unlike a simple luminance threshold, getAccessibleOnColor compares ACTUAL WCAG contrast ratios.
// Against #808080, #FFFFFF offers better contrast than a dim #555555 darkColor.
const textColor = getAccessibleOnColor("#808080", {
    darkColor: "#555555",
    lightColor: "#FFFFFF",
});
console.log(textColor); // "#FFFFFF"
```

### Cross-File Usage: Safe Tenant Branding & Redirect Sanitizer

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
    const primaryColor = sanitizeHexColor(typeof raw["primaryColor"] === "string" ? raw["primaryColor"] : null) ?? "#0F6B57";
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

## Runtime & SSR Notes

- Zero external dependencies and zero DOM calls — safe in SSR (Angular Universal / Node.js) when generating inline styles (`background-color`, `color`) or validating URLs before rendering `<a href>` / `<img src>`.
- `sanitizeHttpUrl` relies only on the standard WHATWG `URL` constructor available in all modern browsers and Node.js (`>=26.0.0`).
- `getAccessibleOnColor` performs exact WCAG 2.1 math in pure arithmetic, producing identical contrast results on server and client.
