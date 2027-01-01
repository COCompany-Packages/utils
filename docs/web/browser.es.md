> **Idioma:** [English](./browser.md) | **Español** · [README del paquete](../../README.es.md)

# Utilidades de Blob en Navegador (`@co-company/utils/browser`)

Utilidades compatibles con SSR para descargar cargas binarias `Blob` y abrir documentos (PDFs, imágenes, exportaciones) en una nueva pestaña del navegador con respaldo automático ante bloqueo de ventanas emergentes y revocación diferida de Object URL.

```ts
import { downloadBlob, openBlobDocument } from "@co-company/utils/browser";
```

---

## Resumen y cuándo utilizarlo

Gestionar archivos binarios obtenidos mediante `fetch` autenticado suele implicar código repetitivo: crear un Object URL, disparar la descarga o nueva pestaña, manejar bloqueadores de popups, proteger frente a *reverse tabnabbing* con `noopener noreferrer`, limpiar nodos del DOM y llamar a `URL.revokeObjectURL()` solo *después* de que el navegador haya procesado la URL.

`@co-company/utils/browser` encapsula ambos flujos en dos funciones pequeñas y seguras para SSR que no hacen nada cuando `window`, `document` o `URL.createObjectURL` no están disponibles.

### Cuándo utilizarlo

- **Descargas de archivos autenticadas:** Guardar PDFs, CSVs, libros XLSX o archivos ZIP descargados con cabeceras `Authorization`.
- **Vistas previas en pestaña nueva:** Abrir un informe o factura generada con `openBlobDocument`, garantizando la descarga automática si el navegador bloquea la ventana emergente.
- **Aplicaciones universales / SSR:** Invocar desde código frontend compartido sin envolver cada llamada en comprobaciones `typeof window !== "undefined"`.

### Cuándo no utilizarlo

- Para **URLs públicas sin autenticación** con cabeceras `Content-Disposition` adecuadas, un enlace `<a href="..." download>` estándar evita cargar todo el archivo en memoria.
- Para **persistencia de archivos en servidor Node.js**, usa utilidades de sistema de archivos en lugar de Object URLs del navegador.

---

## Referencia de API

### Resumen

| Exportación | Tipo | Propósito |
| :--- | :--- | :--- |
| `downloadBlob` | `function` | Dispara la descarga de un `Blob` en el navegador y programa `URL.revokeObjectURL`. |
| `openBlobDocument` | `function` | Abre un `Blob` en una pestaña nueva (`noopener,noreferrer`), recurriendo a descarga si se bloquean los popups. |

---

### Funciones

#### `downloadBlob(blob, filename?, revokeDelayMs?)`

```ts
function downloadBlob(
    blob: Blob,
    filename = "document",
    revokeDelayMs = 15_000,
): void
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `blob` | `Blob` | — | Carga binaria que se va a descargar. |
| `filename` | `string` | `"document"` | Nombre de archivo sugerido asignado al elemento temporal `<a download>`. |
| `revokeDelayMs` | `number` | `15_000` | Retardo en milisegundos antes de llamar a `URL.revokeObjectURL(objectUrl)`. |

- **Retorna:** `void`
- **Lanza:** Nunca por ausencia de globales del navegador (no-op en SSR).
- **Comportamiento:**
  1. Sale de inmediato si `typeof window === "undefined"`, `typeof document === "undefined"`, `typeof URL === "undefined"` o `typeof URL.createObjectURL !== "function"`.
  2. Crea un Object URL con `URL.createObjectURL(blob)`.
  3. Crea un elemento `<a>` con `href = objectUrl`, `download = filename` y `rel = "noopener noreferrer"`.
  4. Lo añade a `document.body`, ejecuta `link.click()` y lo elimina inmediatamente.
  5. Programa `URL.revokeObjectURL(objectUrl)` tras `revokeDelayMs` ms para permitir que el navegador termine de leer el flujo antes de revocar la URL.

#### `openBlobDocument(blob, filename?, revokeDelayMs?)`

```ts
function openBlobDocument(
    blob: Blob,
    filename = "document",
    revokeDelayMs = 60_000,
): void
```

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `blob` | `Blob` | — | Documento binario (ej. `application/pdf`, `image/png`) a abrir en una pestaña nueva. |
| `filename` | `string` | `"document"` | Nombre de descarga sugerido usado si el navegador bloquea la ventana emergente. |
| `revokeDelayMs` | `number` | `60_000` | Retardo en milisegundos antes de llamar a `URL.revokeObjectURL(objectUrl)` (valor por defecto más amplio para dar tiempo de renderizado a la nueva pestaña). |

- **Retorna:** `void`
- **Lanza:** Nunca por ausencia de globales del navegador (no-op en SSR).
- **Comportamiento:**
  1. Sale de inmediato si `typeof window === "undefined"`, `typeof URL === "undefined"` o `typeof URL.createObjectURL !== "function"`.
  2. Crea un Object URL con `URL.createObjectURL(blob)`.
  3. Llama a `window.open(objectUrl, "_blank", "noopener,noreferrer")`.
  4. Si `!popup && typeof document !== "undefined"` (por ejemplo, bloqueador de popups activo), recurre a crear un elemento temporal `<a download rel="noopener noreferrer">`, añadirlo a `document.body`, ejecutar `link.click()` y eliminarlo.
  5. Programa `URL.revokeObjectURL(objectUrl)` tras `revokeDelayMs` ms.

---

## Ejemplos

### 1. Inicio rápido — Descargar un informe CSV generado en el cliente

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

### 2. Abrir un PDF autenticado con respaldo ante bloqueador de popups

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

    // Abre en pestaña nueva; descarga automáticamente si el navegador bloquea el popup.
    openBlobDocument(pdfBlob, `invoice-${invoiceId}-${stampedDate}.pdf`);
}
```

### 3. Archivos grandes — Retardo de revocación personalizado y manejo de errores

```ts
import { downloadBlob } from "@co-company/utils/browser";

export async function downloadArchive(archiveUrl: string, archiveName: string): Promise<void> {
    const res = await fetch(archiveUrl);
    if (!res.ok) {
        throw new Error(`Archive download failed with HTTP ${res.status}`);
    }

    const blob = await res.blob();
    const timestamp = Temporal.Now.plainDateISO().toString();

    // Amplía la ventana de revocación a 2 minutos para archivos binarios muy pesados
    downloadBlob(blob, `${archiveName}-${timestamp}.zip`, 120_000);
}
```

---

## Notas de entorno y SSR

- Ambas funciones son no-op seguras durante SSR (Node.js, Angular SSR, Server Components de Next.js) porque comprueban `window`, `document` (para descarga/fallback en DOM) y `URL.createObjectURL`.
- Invoca `openBlobDocument` directamente dentro de un evento de usuario (ej. `(click)` de un botón) siempre que sea posible para que el navegador permita abrir la pestaña nueva sin recurrir al fallback de descarga.
- Como `URL.revokeObjectURL` se ejecuta dentro de `setTimeout`, usar estas funciones con blobs muy grandes los mantiene en memoria hasta que transcurra `revokeDelayMs`.
