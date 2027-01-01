> **Language:** **English** | [Español](./string.es.md) · [Package README](../../README.md)

# String Utilities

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

## Overview & When to Use

`@co-company/utils/string` provides zero-Node, browser- and SSR-safe string helpers for UUID validation/generation, Unicode-aware casing, URL-safe slug generation, HTML escaping, optional string normalization, and safe URI decoding.

Use this subpath when you want to:

- Validate or generate UUIDs consistently across browsers, SSR, edge runtimes, and Node.js.
- Format display names and headings (`capitalize`, `toTitleCase`) or create clean URL slugs (`slugify`).
- Neutralize special HTML characters before interpolating untrusted text into HTML (`escapeHtml`).
- Normalize unknown query/form inputs into trimmed non-empty optional strings (`asOptionalString`).
- Safely decode percent-encoded path or query segments without crashing on malformed input (`safeDecodeURIComponent`).

---

## API Reference

### Constants

| Constant | Type | Value | Description |
| :--- | :--- | :--- | :--- |
| `UUID_REGEX` | `RegExp` | `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i` | Case-insensitive regex matching canonical 8-4-4-4-12 hexadecimal UUID strings (any version/variant). |

### Functions

| Function | Signature | Default(s) | Return Type | Description |
| :--- | :--- | :--- | :--- | :--- |
| `isUuid` | `isUuid(value: unknown)` | — | `value is string` | Returns `true` if `value` is a string whose trimmed value matches `UUID_REGEX`. |
| `generateUuid` | `generateUuid()` | — | `string` | Generates an RFC 4122 UUIDv4 using `globalThis.crypto.randomUUID()`, falling back to `getRandomValues()` and finally `Math.random()`. |
| `capitalize` | `capitalize(text: string)` | — | `string` | Uppercases the first character and lowercases the rest (`text.charAt(0).toUpperCase() + text.slice(1).toLowerCase()`). Returns `text` unchanged if empty. |
| `toTitleCase` | `toTitleCase(text: string)` | — | `string` | Converts text to locale-aware Title Case using Unicode property escapes, preserving apostrophes (`'` and `’`) inside words. Returns `""` if empty. |
| `slugify` | `slugify(input: string, maxLength?: number)` | `maxLength = 80` | `string` | Normalizes accents (`NFD`), strips combining marks, lowercases, replaces non-`[a-z0-9]` runs with `-`, trims edge hyphens, truncates to `maxLength`, and removes any trailing `-` created by truncation. |
| `escapeHtml` | `escapeHtml(input: string)` | — | `string` | Escapes `&`, `<`, `>`, `"`, and `'` to `&amp;`, `&lt;`, `&gt;`, `&quot;`, and `&#39;`. |
| `asOptionalString` | `asOptionalString(value: unknown)` | — | `string \| undefined` | Returns a trimmed non-empty string if `typeof value === "string"` and `value.trim().length > 0`; otherwise returns `undefined`. |
| `safeDecodeURIComponent` | `safeDecodeURIComponent(value: string)` | — | `string` | Calls `decodeURIComponent(value)` inside `try/catch`, returning the raw `value` unchanged if a `URIError` (or any error) is thrown. |

### Behavior Notes & Edge Cases

- **`generateUuid()` fallback chain:**
  1. `globalThis.crypto.randomUUID()` when available (standard in modern browsers, Node.js, and edge runtimes).
  2. `globalThis.crypto.getRandomValues(new Uint8Array(16))` with UUIDv4 version (`0x40`) and RFC 4122 variant (`0x80`) bits applied.
  3. `Math.random()` fallback for legacy environments lacking Web Crypto (**not cryptographically secure**).
- **`toTitleCase()` apostrophe handling:** Uses `/(^|[^\p{L}\p{N}'’])(\p{L})/gu`, so contractions and names like `"don't"` or `"o’brien"` keep letters immediately after `'` / `’` lowercase (`"Don't"`, `"O’brien"`), while accented letters (`"café au lait"` → `"Café Au Lait"`) are handled properly via Unicode property escapes and `toLocaleLowerCase` / `toLocaleUpperCase`.
- **`slugify()` `maxLength` normalization:** Normalized to a finite non-negative integer via internal helper: `undefined` or non-finite values (`NaN`, `Infinity`, `-Infinity`) fall back to `80`; negative numbers become `0` (producing `""`); floats are floored.
- **`isUuid()` whitespace handling:** Calls `value.trim()` before matching `UUID_REGEX`. If you need to reject leading/trailing whitespace, test with `UUID_REGEX.test(value)` directly.
- **`asOptionalString()` non-strings:** Numbers, booleans, objects, arrays, `null`, `undefined`, and whitespace-only strings all return `undefined`.

---

## Examples

### Quick Start: Identifiers, Slugs & Display Text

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
console.log(isUuid(`  ${requestId}  `)); // true (trimmed before check)
console.log(isUuid("not-a-uuid")); // false

const articleTitle = "guía rápida: diseño & café";
const urlSlug = slugify(articleTitle, 20);
console.log(urlSlug); // "guia-rapida-diseno"

console.log(capitalize("pENDING")); // "Pending"
console.log(toTitleCase("MARÍA JOSÉ'S CAFÉ")); // "María José's Café"
```

### Safe HTML Rendering & Query Normalization

```ts
import {
    asOptionalString,
    escapeHtml,
    safeDecodeURIComponent,
} from "@co-company/utils/string";

export function buildWelcomeBanner(rawQuery: Record<string, unknown>): string {
    const rawName = asOptionalString(rawQuery["name"]);
    const decodedName = rawName ? safeDecodeURIComponent(rawName) : "Guest";
    const safeName = escapeHtml(decodedName);
    return `<p>Welcome, <strong>${safeName}</strong>!</p>`;
}

// Handles valid encoding, XSS payloads, and broken percent-encoding:
console.log(buildWelcomeBanner({ name: "Ana%20L%C3%B3pez" }));
// "<p>Welcome, <strong>Ana López</strong>!</p>"

console.log(buildWelcomeBanner({ name: '<script>alert("x")</script>' }));
// "<p>Welcome, <strong>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</strong>!</p>"

console.log(buildWelcomeBanner({ name: "100%_off" }));
// "<p>Welcome, <strong>100%_off</strong>!</p>" (does not throw URIError)

console.log(buildWelcomeBanner({ name: "   " }));
// "<p>Welcome, <strong>Guest</strong>!</p>"
```

### Validating Domain Input with `AppError` & `UUID_REGEX`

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
        throw AppError.validation("Category name is required.");
    }

    const rawParentId = asOptionalString(raw["parentId"]);
    if (rawParentId !== undefined && !isUuid(rawParentId)) {
        throw AppError.validation("parentId must be a valid UUID.", {
            field: "parentId",
            expectedPattern: UUID_REGEX.source,
        });
    }

    const requestedSlug = asOptionalString(raw["slug"]) ?? name;
    const slug = slugify(requestedSlug, 60);
    if (!slug) {
        throw AppError.validation("Could not derive a valid URL slug from the provided value.");
    }

    return {
        ...(rawParentId ? { parentId: rawParentId } : {}),
        name,
        slug,
    };
}
```

### SSR & Edge Runtime Notes

- All exports are pure functions (plus one stateless regex constant) with zero `node:*` imports.
- `generateUuid()` safely checks `typeof globalThis.crypto` before calling `randomUUID()` or `getRandomValues()`, avoiding `ReferenceError` during SSR or on older runtimes.
- `toTitleCase()` uses the runtime's default locale for `toLocaleLowerCase()` / `toLocaleUpperCase()`. If server and client locales differ during SSR hydration (e.g., Turkish `i` / `İ` casing rules), avoid relying on exact character-for-character casing matches across mismatched locales.
