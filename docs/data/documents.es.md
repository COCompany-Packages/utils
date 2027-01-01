> **Idioma:** [English](./documents.md) | **Español** · [README del paquete](../../README.es.md)

# Documentos (`@co-company/utils/documents`)

```ts
import {
    detectDocumentPreviewKind,
    excelColumnLetter,
    extractZipEntries,
    parseDocxArrayBuffer,
    parseXlsxArrayBuffer,
    parseCsvText,
    type DocumentPreviewKind,
    type DocxTextRun,
    type DocxBlock,
    type ParsedDocxDocument,
    type ParsedSpreadsheetSheet,
    type ParsedSpreadsheet,
    type SpreadsheetParseOptions,
} from "@co-company/utils/documents";
```

## Descripción general

El subpaquete `@co-company/utils/documents` provee analizadores y utilidades sin dependencias externas para inspeccionar documentos ofimáticos y tabulares en memoria: detección del tipo de vista previa, extracción selectiva de entradas ZIP/OOXML, parseo estructurado de `.docx`, lectura de libros `.xlsx` / `.xlsm` y parseo CSV/TSV compatible con RFC 4180.

### Cuándo usarlo

- **Visores de documentos en el cliente**: Clasificar archivos (`pdf`, `docx`, `xlsx`, `csv`, `image`, `text`, `unsupported`) y renderizar vistas previas estructuradas sin añadir dependencias pesadas.
- **Inspección ligera de OOXML**: Extraer entradas específicas de archivos `.docx` / `.xlsx` o leer párrafos, encabezados, listas, tablas y hojas con límites de tamaño seguros.
- **Vistas previas tabulares**: Convertir CSV, TSV, texto separado por punto y coma o libros de Excel en cuadrículas normalizadas con letras de columna (`A`, `B`, ..., `AA`), límites de filas/columnas y bandera de truncamiento.

> **Notas de entorno y SSR:**
> - `detectDocumentPreviewKind`, `excelColumnLetter` y `parseCsvText` son JavaScript puro y funcionan en cualquier entorno (navegador, Node.js, SSR, workers).
> - `extractZipEntries` usa `DecompressionStream("deflate-raw")` de la Web API para entradas comprimidas con DEFLATE (método `8`); las entradas sin compresión (método `0`) no lo requieren. Los límites internos restringen la extracción a `250` entradas ZIP y `15 MiB` descomprimidos por entrada.
> - `parseDocxArrayBuffer` y `parseXlsxArrayBuffer` requieren el global `DOMParser` (nativo en navegadores; en Node.js/SSR requiere un polyfill DOM como `linkedom` o `jsdom`).

---

## Resumen de símbolos exportados

| Tipo | Cantidad | Símbolos |
| --- | --- | --- |
| Tipos e interfaces | 7 | `DocumentPreviewKind`, `DocxTextRun`, `DocxBlock`, `ParsedDocxDocument`, `ParsedSpreadsheetSheet`, `ParsedSpreadsheet`, `SpreadsheetParseOptions` |
| Funciones | 6 | `detectDocumentPreviewKind`, `excelColumnLetter`, `extractZipEntries`, `parseDocxArrayBuffer`, `parseXlsxArrayBuffer`, `parseCsvText` |

---

## Referencia de API — Tipos e interfaces

### `DocumentPreviewKind`

```ts
export type DocumentPreviewKind =
    | "pdf"
    | "docx"
    | "xlsx"
    | "csv"
    | "image"
    | "text"
    | "unsupported";
```

Clasificación normalizada devuelta por `detectDocumentPreviewKind`.

### `DocxTextRun`

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `text` | `readonly string` | Contenido de texto del fragmento (las tabulaciones pasan a 4 espacios `"    "`, `<w:br/>` a `"\n"`). |
| `bold` | `readonly boolean` | `true` cuando `<w:b>` está presente y no deshabilitado (`0`, `false`, `none`, `off`). |
| `italic` | `readonly boolean` | `true` cuando `<w:i>` está presente y no deshabilitado. |
| `underline` | `readonly boolean` | `true` cuando `<w:u>` está presente y no deshabilitado. |

### `DocxBlock`

Unión discriminada de bloques de nivel superior extraídos de `word/document.xml`:

| Variante (`kind`) | Propiedades | Descripción |
| --- | --- | --- |
| `"paragraph"` | `headingLevel: 1 \| 2 \| 3 \| null`, `isListItem: boolean`, `runs: readonly DocxTextRun[]` | Párrafo no vacío. `isListItem` es `true` cuando existe `<w:numPr>`. |
| `"table"` | `rows: readonly (readonly string[])[]` | Filas y celdas de tabla cuyos párrafos internos se concatenan con `\n` y se recortan con `trim()`. |

### `ParsedDocxDocument`

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `blocks` | `readonly DocxBlock[]` | Lista ordenada de párrafos y tablas parseados. |

### `ParsedSpreadsheetSheet`

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `name` | `readonly string` | Nombre de la hoja (del XML del libro, prefijo por defecto o `sheetName` en CSV). |
| `columns` | `readonly string[]` | Etiquetas de columna estilo Excel (`"A"`, `"B"`, ..., `"Z"`, `"AA"`, ...). Mínimo 1 columna. |
| `rows` | `readonly (readonly string[])[]` | Matriz 2D normalizada donde cada fila tiene longitud `columns.length` (rellenada con `""`). |
| `totalRows` | `readonly number` | Total de filas detectadas antes de aplicar `maxRows`. |
| `truncated` | `readonly boolean` | `true` cuando `totalRows > maxRows`. |

### `ParsedSpreadsheet`

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `sheets` | `readonly ParsedSpreadsheetSheet[]` | Lista ordenada de hojas (`parseCsvText` siempre devuelve exactamente una hoja). |

### `SpreadsheetParseOptions`

| Propiedad | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `maxRows` | `readonly number \| undefined` | `500` | Máximo de filas conservadas por hoja. |
| `maxCols` | `readonly number \| undefined` | `50` | Máximo de columnas conservadas por hoja. |
| `booleanLabels` | `readonly [string, string] \| undefined` | `["TRUE", "FALSE"]` | Etiquetas para celdas booleanas en XLSX (`t="b"`): `[etiquetaTrue, etiquetaFalse]`. |
| `defaultSheetPrefix` | `readonly string \| undefined` | `"Sheet"` | Prefijo usado cuando una hoja XLSX no tiene nombre (p. ej., `"Sheet 1"`). |

---

## Referencia de API — Funciones

### `detectDocumentPreviewKind(filename, mimeType?)`

Clasifica un archivo en un `DocumentPreviewKind` usando su tipo MIME (ignorando parámetros tras `;`) y la extensión del nombre de archivo.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `filename` | `string` | Requerido | Nombre o ruta del archivo. |
| `mimeType` | `string \| null \| undefined` | `undefined` | Tipo MIME opcional (convertido a minúsculas, sin parámetros tras `;`). |

**Orden de coincidencia:**

| Resultado | Tipos MIME | Extensiones |
| --- | --- | --- |
| `"pdf"` | `application/pdf` | `.pdf` |
| `"docx"` | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | `.docx` |
| `"xlsx"` | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `application/vnd.ms-excel.sheet.macroenabled.12` | `.xlsx`, `.xlsm` |
| `"csv"` | `text/csv` | `.csv`, `.tsv` |
| `"image"` | `image/*` | `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.bmp` |
| `"text"` | `text/*`, `application/json` | `.txt`, `.json`, `.md`, `.log`, `.xml` |
| `"unsupported"` | Cualquier otro | Cualquier otra |

**Retorna:** `DocumentPreviewKind`

**Errores lanzados:** Ninguno.

---

### `excelColumnLetter(zeroBasedIndex)`

Convierte un índice de columna basado en 0 en su etiqueta alfabética de Excel en mayúsculas.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `zeroBasedIndex` | `number` | Requerido | Índice basado en 0 (`0` -> `"A"`, `25` -> `"Z"`, `26` -> `"AA"`). Valores `< 0` devuelven `"A"`. |

**Retorna:** `string`

**Errores lanzados:** Ninguno.

---

### `extractZipEntries(buffer, filter?)`

Extrae entradas seleccionadas de un contenedor ZIP/OOXML (`.docx` / `.xlsx`) sin dependencias externas.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `buffer` | `ArrayBuffer` | Requerido | Bytes sin procesar del archivo ZIP/OOXML. |
| `filter` | `(entryName: string) => boolean` | `undefined` | Predicado opcional; si se omite, extrae todas las entradas soportadas dentro de los límites. |

**Retorna:** `Promise<Map<string, Uint8Array>>`

**Límites internos y comportamiento:**
- Busca la firma End of Central Directory (`0x06054b50`) en los últimos `65_557` bytes del `buffer`.
- Procesa como máximo `250` entradas del directorio central.
- Omite entradas cuyo tamaño descomprimido declarado supere `15 * 1024 * 1024` bytes (15 MiB), encabezados locales inválidos (`0x04034b50`), rangos fuera de límites o métodos de compresión no soportados.
- Soporta compresión método `0` (STORE) y método `8` (DEFLATE mediante `DecompressionStream("deflate-raw")`).

**Errores lanzados:**
- `Error("Invalid ZIP/OOXML archive structure.")` — no se encontró la firma EOCD.
- `Error("Environment does not support Web DecompressionStream('deflate-raw').")` — necesario para entradas método `8` cuando `DecompressionStream` no está disponible.
- `Error("Decompressed document exceeds maximum safe size limit.")` — el flujo descomprimido superó los 15 MiB (protección contra bombas ZIP).

---

### `parseDocxArrayBuffer(buffer)`

Parsea `word/document.xml` dentro de un archivo `.docx` en bloques estructurados de párrafos y tablas.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `buffer` | `ArrayBuffer` | Requerido | Bytes del archivo `.docx`. |

**Retorna:** `Promise<ParsedDocxDocument>`

**Comportamiento y reglas de formato:**
- Extrae únicamente `word/document.xml` con `extractZipEntries`.
- Lee elementos `<w:p>` (párrafos, incluyendo `<w:hyperlink>` anidados) y `<w:tbl>` (tablas).
- Omite párrafos vacíos (sin fragmentos con texto).
- Detecta encabezados desde `<w:pStyle>` (`title`, `heading1`, `ttulo1` -> `1`; `heading2`, `ttulo2` -> `2`; `heading*`, `subtitle` -> `3`; en otro caso `null`).
- Marca `isListItem = true` cuando `<w:pPr>` contiene `<w:numPr>`.
- Dentro de cada fragmento (`<w:r>`): `<w:t>` añade texto, `<w:tab>` añade `"    "`, `<w:br>` añade `"\n"`.

**Errores lanzados:**
- Cualquier error propagado por `extractZipEntries`.
- `Error("Readable content (word/document.xml) not found in DOCX archive.")`
- `Error("DOMParser is not available in this runtime environment.")`
- `Error("Malformed XML content in document archive.")`

---

### `parseXlsxArrayBuffer(buffer, options?)`

Parsea un libro OOXML `.xlsx` / `.xlsm` en hojas de cálculo normalizadas.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `buffer` | `ArrayBuffer` | Requerido | Bytes del archivo `.xlsx` o `.xlsm`. |
| `options` | `SpreadsheetParseOptions` | `{}` | Opciones `maxRows` (`500`), `maxCols` (`50`), `booleanLabels` (`["TRUE", "FALSE"]`), `defaultSheetPrefix` (`"Sheet"`). |

**Retorna:** `Promise<ParsedSpreadsheet>`

**Comportamiento:**
- Extrae `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`, `xl/sharedStrings.xml` y `xl/worksheets/*.xml`.
- Resuelve las rutas de las hojas a partir de sus IDs de relación (`r:id` o espacio de nombres de relaciones OOXML), normalizando rutas relativas y usando `xl/worksheets/sheet${i + 1}.xml` como fallback.
- Si `xl/workbook.xml` no produce hojas, recorre todas las entradas `xl/worksheets/*.xml` nombrándolas `${defaultSheetPrefix} ${idx}`.
- Tipos de celda soportados: cadenas compartidas (`t="s"`), cadenas en línea (`t="inlineStr"`), booleanos (`t="b"` con `booleanLabels`) y valor crudo `<v>`.
- Genera encabezados mediante `excelColumnLetter` (mínimo `1` columna) y rellena celdas faltantes con `""`.

**Errores lanzados:**
- Cualquier error propagado por `extractZipEntries`.
- `Error("DOMParser is not available in this runtime environment.")`
- `Error("Malformed XML content in document archive.")`
- `Error("No readable worksheets found in XLSX archive.")`

---

### `parseCsvText(text, sheetName?, options?)`

Parsea texto delimitado (CSV, TSV o separado por punto y coma) en un `ParsedSpreadsheet` de una sola hoja.

| Parámetro | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `text` | `string` | Requerido | Texto de entrada (elimina automáticamente el BOM UTF-8 `\uFEFF` inicial). |
| `sheetName` | `string` | `"Sheet 1"` | Nombre asignado a la única hoja resultante. |
| `options` | `Pick<SpreadsheetParseOptions, "maxRows" \| "maxCols">` | `{}` | Opciones `maxRows` (`500`) y `maxCols` (`50`). |

**Retorna:** `ParsedSpreadsheet` (siempre contiene exactamente 1 hoja en `sheets`).

**Comportamiento:**
- Detecta automáticamente el delimitador en la primera línea: `"\t"` si está presente, si no `";"` cuando hay más `;` que `,`, o `","` en caso contrario.
- Soporta campos entre comillas, comillas escapadas (`""`), delimitadores y saltos de línea dentro de comillas, y finales CRLF o LF.
- Omite filas completamente vacías (donde todas las celdas tienen longitud `0`).
- Rellena las filas con `""` hasta `Math.min(maxCols, maxRowLen)` (mínimo `1` columna) y calcula `totalRows` y `truncated`.

**Errores lanzados:** Ninguno.

---

## Ejemplos

### 1. Inicio rápido: detectar el tipo y delegar al analizador adecuado

```ts
import {
    detectDocumentPreviewKind,
    parseDocxArrayBuffer,
    parseXlsxArrayBuffer,
    parseCsvText,
} from "@co-company/utils/documents";

async function loadPreview(file: File) {
    const kind = detectDocumentPreviewKind(file.name, file.type);

    switch (kind) {
        case "docx": {
            const doc = await parseDocxArrayBuffer(await file.arrayBuffer());
            return { kind, blocks: doc.blocks };
        }
        case "xlsx": {
            const sheetBook = await parseXlsxArrayBuffer(await file.arrayBuffer(), {
                maxRows: 200,
                maxCols: 25,
                booleanLabels: ["Sí", "No"],
            });
            return { kind, sheets: sheetBook.sheets };
        }
        case "csv": {
            const text = await file.text();
            const sheetBook = parseCsvText(text, file.name, { maxRows: 500, maxCols: 50 });
            return { kind, sheets: sheetBook.sheets };
        }
        default:
            return { kind };
    }
}
```

### 2. CSV/TSV con BOM, saltos entre comillas y límites personalizados

```ts
import { parseCsvText, excelColumnLetter } from "@co-company/utils/documents";

const exportedAt = Temporal.Now.plainDateISO().toString();
const rawSemicolonCsv = `\uFEFFNombre;Nota;FechaExportacion
"Pérez, Ana";"Línea 1
Línea 2";${exportedAt}
"López ""Jr""";Activo;${exportedAt}`;

const parsed = parseCsvText(rawSemicolonCsv, "Contactos", {
    maxRows: 100,
    maxCols: 10,
});

const sheet = parsed.sheets[0]!;
// sheet.columns -> ["A", "B", "C"]
// sheet.rows[1] -> ["Pérez, Ana", "Línea 1\nLínea 2", "2026-12-31"]
// sheet.truncated -> false

const headerLabel = excelColumnLetter(26); // "AA"
```

### 3. Inspección selectiva de ZIP y manejo de errores ante archivos corruptos

```ts
import {
    extractZipEntries,
    parseXlsxArrayBuffer,
} from "@co-company/utils/documents";

async function inspectWorkbookSafely(buffer: ArrayBuffer) {
    try {
        // Inspeccionar primero solo metadatos XML antes de parsear el libro completo
        const entries = await extractZipEntries(
            buffer,
            (name) => name === "docProps/core.xml" || name.startsWith("xl/worksheets/"),
        );
        const worksheetCount = [...entries.keys()].filter((k) =>
            k.startsWith("xl/worksheets/"),
        ).length;

        const workbook = await parseXlsxArrayBuffer(buffer, {
            defaultSheetPrefix: "Hoja",
            booleanLabels: ["Sí", "No"],
        });

        return { ok: true as const, worksheetCount, workbook };
    } catch (error) {
        const message = error instanceof Error ? error.message : "Error desconocido de documento";
        // Mensajes posibles:
        // - "Invalid ZIP/OOXML archive structure."
        // - "Decompressed document exceeds maximum safe size limit."
        // - "No readable worksheets found in XLSX archive."
        // - "Malformed XML content in document archive."
        return { ok: false as const, message };
    }
}
```
