# `@co-company/utils/browser`

Utilidades seguras para el navegador orientadas a la descarga y visualización de archivos binarios (`Blob`) con limpieza automática de `Object URL` y compatibilidad total con entornos de renderizado en servidor (**SSR**), donde se ejecutan de forma segura sin lanzar errores (*no-op*).

## Importación

```ts
import { downloadBlob, openBlobDocument } from "@co-company/utils/browser";
```

---

## Funciones exportadas

### `downloadBlob(blob, filename?, revokeDelayMs?)`

Dispara la descarga directa de un `Blob` en el navegador creando dinámicamente un elemento `<a download>` con `rel="noopener noreferrer"` y revocando automáticamente la URL temporal (`URL.revokeObjectURL`) tras el tiempo configurado para evitar fugas de memoria. Si se invoca en SSR (sin `window`, `document` o `URL.createObjectURL`), no realiza ninguna acción.

**Valor de retorno:** `void`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `blob` | `Blob` | *(obligatorio)* | Contenido binario que se va a descargar como archivo en el equipo del usuario. |
| `filename` | `string` | `"document"` | Nombre de archivo sugerido para el atributo `download` del enlace generado. |
| `revokeDelayMs` | `number` | `15_000` | Tiempo en milisegundos que se espera antes de llamar a `URL.revokeObjectURL` para liberar memoria sin interrumpir la descarga iniciada. |

#### Ejemplo práctico

```ts
import { downloadBlob } from "@co-company/utils/browser";

// Generamos un archivo CSV en memoria usando Temporal para incluir la fecha en el nombre
const today = Temporal.Now.plainDateISO().toString(); // ej. "2026-12-24"
const csvContent = "id,cliente,total\n1,Acme Corp,1250.00\n";
const csvBlob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });

downloadBlob(
    csvBlob, // Blob con el contenido CSV generado en memoria
    `reporte-ventas-${today}.csv`, // Nombre sugerido con la fecha actual de Temporal
    20_000, // Espera 20 segundos antes de revocar el Object URL en memoria
);
```

---

### `openBlobDocument(blob, filename?, revokeDelayMs?)`

Abre un documento binario (PDF, imagen, etc.) en una nueva pestaña del navegador mediante `window.open(..., "_blank", "noopener,noreferrer")`. Si el navegador bloquea ventanas emergentes (*popups*) y `document` está disponible, recurre automáticamente a una descarga directa con el nombre indicado. Al finalizar el temporizador, revoca el `Object URL`. En SSR no realiza ninguna acción.

**Valor de retorno:** `void`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `blob` | `Blob` | *(obligatorio)* | Documento binario (`application/pdf`, `image/png`, etc.) que se desea previsualizar en una nueva pestaña. |
| `filename` | `string` | `"document"` | Nombre de archivo usado como respaldo si el navegador bloquea la apertura de la pestaña emergente y se ejecuta la descarga automática. |
| `revokeDelayMs` | `number` | `60_000` | Tiempo en milisegundos antes de revocar el `Object URL`, dando margen al visor de la nueva pestaña para terminar de cargar el recurso. |

#### Ejemplo práctico

```ts
import { openBlobDocument } from "@co-company/utils/browser";

async function previewInvoicePdf(invoiceId: string): Promise<void> {
    const response = await fetch(`/api/invoices/${invoiceId}/pdf`);
    const pdfBlob = await response.blob();
    const timestamp = Temporal.Now.plainDateISO().toString();

    openBlobDocument(
        pdfBlob, // Blob binario del PDF recibido desde el backend
        `factura-${invoiceId}-${timestamp}.pdf`, // Nombre de archivo de respaldo si el navegador bloquea popups
        90_000, // Mantiene el Object URL vivo durante 90 segundos mientras el visor PDF carga el documento
    );
}
```
