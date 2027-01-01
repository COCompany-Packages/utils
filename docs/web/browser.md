> **Language:** **English** | [Español](./browser.es.md) · [Package README](../../README.md)

# Browser Blob Utilities (`@co-company/utils/browser`)

SSR-safe helpers for downloading binary `Blob` payloads and opening documents (PDFs, images, exports) in a new browser tab with automatic popup-blocker fallback and delayed Object URL revocation.

```ts
import { downloadBlob, openBlobDocument } from "@co-company/utils/browser";
```

---

## Overview & When to Use It

Handling client-side binary files returned by authenticated `fetch` calls requires repetitive boilerplate: creating an Object URL, triggering a download or popup, guarding against popup blockers, preventing reverse-tabnabbing with `noopener noreferrer`, cleaning up DOM nodes, and calling `URL.revokeObjectURL()` only *after* the browser has had time to consume the URL.

`@co-company/utils/browser` packages both workflows into two small, SSR-safe functions that silently no-op when `window`, `document`, or `URL.createObjectURL` is unavailable.

### When to Use It

- **Authenticated file downloads:** Save PDFs, CSVs, XLSX workbooks, or ZIP archives fetched with `Authorization` headers.
- **Inline document previews:** Open a generated report or invoice in a new tab via `openBlobDocument` while still guaranteeing a download fallback if the browser blocks the popup.
- **Universal / SSR apps:** Call from shared frontend code without wrapping every call site in `typeof window !== "undefined"` checks.

### When Not to Use It

- For **public unauthenticated URLs** with proper `Content-Disposition` headers, a standard `<a href="..." download>` link avoids buffering the entire file into memory.
- For **Node.js server file persistence**, use filesystem helpers rather than browser Object URLs.

---

## API Reference

### Summary

| Export | Kind | Purpose |
| :--- | :--- | :--- |
| `downloadBlob` | `function` | Triggers a browser file download for a `Blob` and schedules `URL.revokeObjectURL`. |
| `openBlobDocument` | `function` | Opens a `Blob` in a new tab (`noopener,noreferrer`), falling back to download if popups are blocked. |

---

### Functions

#### `downloadBlob(blob, filename?, revokeDelayMs?)`

```ts
function downloadBlob(
    blob: Blob,
    filename = "document",
    revokeDelayMs = 15_000,
): void
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `blob` | `Blob` | — | Binary payload to download. |
| `filename` | `string` | `"document"` | Suggested filename assigned to the temporary `<a download>` element. |
| `revokeDelayMs` | `number` | `15_000` | Delay in milliseconds before calling `URL.revokeObjectURL(objectUrl)`. |

- **Returns:** `void`
- **Throws:** Never due to missing browser globals (no-ops during SSR).
- **Behavior:**
  1. Returns early if `typeof window === "undefined"`, `typeof document === "undefined"`, `typeof URL === "undefined"`, or `typeof URL.createObjectURL !== "function"`.
  2. Creates an Object URL with `URL.createObjectURL(blob)`.
  3. Creates an `<a>` element with `href = objectUrl`, `download = filename`, and `rel = "noopener noreferrer"`.
  4. Appends it to `document.body`, calls `link.click()`, and removes it immediately.
  5. Schedules `URL.revokeObjectURL(objectUrl)` after `revokeDelayMs` ms so browsers finish reading the download stream before revocation.

#### `openBlobDocument(blob, filename?, revokeDelayMs?)`

```ts
function openBlobDocument(
    blob: Blob,
    filename = "document",
    revokeDelayMs = 60_000,
): void
```

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `blob` | `Blob` | — | Binary document (e.g., `application/pdf`, `image/png`) to open in a new tab. |
| `filename` | `string` | `"document"` | Suggested download filename used if the browser blocks the popup. |
| `revokeDelayMs` | `number` | `60_000` | Delay in milliseconds before calling `URL.revokeObjectURL(objectUrl)` (longer default gives the new tab time to render). |

- **Returns:** `void`
- **Throws:** Never due to missing browser globals (no-ops during SSR).
- **Behavior:**
  1. Returns early if `typeof window === "undefined"`, `typeof URL === "undefined"`, or `typeof URL.createObjectURL !== "function"`.
  2. Creates an Object URL with `URL.createObjectURL(blob)`.
  3. Calls `window.open(objectUrl, "_blank", "noopener,noreferrer")`.
  4. If `!popup && typeof document !== "undefined"` (e.g., popup blocker denied the window), falls back to creating a temporary `<a download rel="noopener noreferrer">` element, appending it to `document.body`, clicking it, and removing it.
  5. Schedules `URL.revokeObjectURL(objectUrl)` after `revokeDelayMs` ms.

---

## Examples

### 1. Quick Start — Downloading a Generated CSV Report

```ts
import { downloadBlob } from "@co-company/utils/browser";

export function exportSalesCsv(rows: readonly { id: string; total: number }[]): void {
    const header = "id,total";
    const lines = rows.map((row) => `${row.id},${row.total.toFixed(2)}`);
    const csv = [header, ...lines].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const today = Temporal.Now.plainDateISO().toString();

    downloadBlob(blob, `sales-report-${today}.csv`);
}
```

### 2. Opening an Authenticated PDF with Popup-Blocker Fallback

```ts
import { openBlobDocument } from "@co-company/utils/browser";
import { fetchWithRetry } from "@co-company/utils/http";

export async function previewInvoicePdf(invoiceId: string, token: string): Promise<void> {
    const response = await fetchWithRetry(
        `/api/invoices/${encodeURIComponent(invoiceId)}/pdf`,
        {
            headers: { Authorization: `Bearer ${token}` },
        },
        {
            timeoutMs: 10_000,
            maxRetries: 1,
            shouldRetryResponse: (res) => res.status === 503,
        },
    );

    if (!response.ok) {
        throw new Error(`Unable to load PDF (HTTP ${response.status})`);
    }

    const pdfBlob = await response.blob();
    const stampedDate = Temporal.Now.plainDateISO().toString();

    // Opens in a new tab; downloads automatically if the browser blocks popups.
    openBlobDocument(pdfBlob, `invoice-${invoiceId}-${stampedDate}.pdf`);
}
```

### 3. Large Files — Custom Revocation Delay & Error Handling

```ts
import { downloadBlob } from "@co-company/utils/browser";

export async function downloadArchive(archiveUrl: string, archiveName: string): Promise<void> {
    const res = await fetch(archiveUrl);
    if (!res.ok) {
        throw new Error(`Archive download failed with HTTP ${res.status}`);
    }

    const blob = await res.blob();
    const timestamp = Temporal.Now.plainDateISO().toString();

    // Extend revocation window to 2 minutes for very large binary payloads
    downloadBlob(blob, `${archiveName}-${timestamp}.zip`, 120_000);
}
```

---

## Runtime & SSR Notes

- Both functions are safe no-ops during SSR (Node.js, Angular SSR, Next.js server components) because they guard `window`, `document` (for DOM fallback/download), and `URL.createObjectURL`.
- Call `openBlobDocument` directly inside a user gesture handler (e.g., button `(click)`) whenever possible so browsers allow the new tab to open without invoking the download fallback.
- Because `URL.revokeObjectURL` runs inside `setTimeout`, calling these functions with very large blobs holds the blob in memory until `revokeDelayMs` elapses.
