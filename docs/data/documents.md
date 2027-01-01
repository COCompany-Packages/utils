> **Language:** **English** | [Español](./documents.es.md) · [Package README](../../README.md)

# Documents (`@co-company/utils/documents`)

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

## Overview

The `@co-company/utils/documents` subpath provides zero-dependency parsers and helpers for inspecting common office and tabular documents directly in memory: preview kind detection, low-level ZIP/OOXML entry extraction, `.docx` structured parsing, `.xlsx` / `.xlsm` workbook parsing, and RFC 4180-style CSV/TSV parsing.

### When to use it

- **Client-side document viewers**: Classify uploaded or fetched files (`pdf`, `docx`, `xlsx`, `csv`, `image`, `text`, `unsupported`) and render structured previews without pulling in heavy third-party bundles.
- **Lightweight OOXML inspection**: Extract specific entries from `.docx` / `.xlsx` archives or parse text runs, headings, lists, tables, and worksheets with built-in size safety limits.
- **Tabular import previews**: Convert CSV, TSV, semicolon-delimited text, or Excel workbooks into normalized column-letter grids (`A`, `B`, ..., `AA`) with row/column caps and truncation flags.

> **Runtime & SSR notes:**
> - `detectDocumentPreviewKind`, `excelColumnLetter`, and `parseCsvText` are pure JavaScript and work in all environments (browsers, Node.js, SSR, workers).
> - `extractZipEntries` uses Web `DecompressionStream("deflate-raw")` for DEFLATE-compressed entries (method `8`); STORE entries (method `0`) do not require it. Built-in safety limits cap extraction at `250` ZIP entries and `15 MiB` uncompressed per entry.
> - `parseDocxArrayBuffer` and `parseXlsxArrayBuffer` require the Web `DOMParser` global (present natively in browsers; requires a DOM polyfill such as `linkedom` or `jsdom` if run on Node.js/SSR).

---

## Exported Symbols Summary

| Kind | Count | Symbols |
| --- | --- | --- |
| Types & Interfaces | 7 | `DocumentPreviewKind`, `DocxTextRun`, `DocxBlock`, `ParsedDocxDocument`, `ParsedSpreadsheetSheet`, `ParsedSpreadsheet`, `SpreadsheetParseOptions` |
| Functions | 6 | `detectDocumentPreviewKind`, `excelColumnLetter`, `extractZipEntries`, `parseDocxArrayBuffer`, `parseXlsxArrayBuffer`, `parseCsvText` |

---

## API Reference — Types & Interfaces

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

Normalized preview classification returned by `detectDocumentPreviewKind`.

### `DocxTextRun`

| Property | Type | Description |
| --- | --- | --- |
| `text` | `readonly string` | Text content of the run (tabs become 4 spaces `"    "`, `<w:br/>` becomes `"\n"`). |
| `bold` | `readonly boolean` | `true` when `<w:b>` is present and not disabled (`0`, `false`, `none`, `off`). |
| `italic` | `readonly boolean` | `true` when `<w:i>` is present and not disabled. |
| `underline` | `readonly boolean` | `true` when `<w:u>` is present and not disabled. |

### `DocxBlock`

Discriminated union of top-level blocks extracted from `word/document.xml`:

| Variant (`kind`) | Properties | Description |
| --- | --- | --- |
| `"paragraph"` | `headingLevel: 1 \| 2 \| 3 \| null`, `isListItem: boolean`, `runs: readonly DocxTextRun[]` | Non-empty paragraph. `isListItem` is `true` when `<w:numPr>` is present. |
| `"table"` | `rows: readonly (readonly string[])[]` | Table rows/cells whose paragraph text runs are joined and trimmed (`\n` between cell paragraphs). |

### `ParsedDocxDocument`

| Property | Type | Description |
| --- | --- | --- |
| `blocks` | `readonly DocxBlock[]` | Ordered list of parsed paragraph and table blocks. |

### `ParsedSpreadsheetSheet`

| Property | Type | Description |
| --- | --- | --- |
| `name` | `readonly string` | Worksheet name (from workbook XML, fallback prefix, or `sheetName` for CSV). |
| `columns` | `readonly string[]` | Generated Excel column headers (`"A"`, `"B"`, ..., `"Z"`, `"AA"`, ...). Minimum 1 column. |
| `rows` | `readonly (readonly string[])[]` | Normalized 2D string grid where every row has length `columns.length` (padded with `""`). |
| `totalRows` | `readonly number` | Total number of rows encountered before `maxRows` truncation. |
| `truncated` | `readonly boolean` | `true` when `totalRows > maxRows`. |

### `ParsedSpreadsheet`

| Property | Type | Description |
| --- | --- | --- |
| `sheets` | `readonly ParsedSpreadsheetSheet[]` | Ordered list of parsed sheets (`parseCsvText` always returns a single sheet). |

### `SpreadsheetParseOptions`

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `maxRows` | `readonly number \| undefined` | `500` | Maximum number of rows retained per sheet. |
| `maxCols` | `readonly number \| undefined` | `50` | Maximum number of columns retained per sheet. |
| `booleanLabels` | `readonly [string, string] \| undefined` | `["TRUE", "FALSE"]` | Labels used for XLSX boolean cells (`t="b"`): `[trueLabel, falseLabel]`. |
| `defaultSheetPrefix` | `readonly string \| undefined` | `"Sheet"` | Fallback prefix when naming unnamed XLSX sheets (e.g., `"Sheet 1"`). |

---

## API Reference — Functions

### `detectDocumentPreviewKind(filename, mimeType?)`

Classifies a file into a `DocumentPreviewKind` using its MIME type (parameters stripped after `;`) and filename extension.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `filename` | `string` | Required | File name or path. |
| `mimeType` | `string \| null \| undefined` | `undefined` | Optional HTTP/file MIME type (lowercased, parameters after `;` ignored). |

**Matching order:**

| Result | MIME Types | Extensions |
| --- | --- | --- |
| `"pdf"` | `application/pdf` | `.pdf` |
| `"docx"` | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | `.docx` |
| `"xlsx"` | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `application/vnd.ms-excel.sheet.macroenabled.12` | `.xlsx`, `.xlsm` |
| `"csv"` | `text/csv` | `.csv`, `.tsv` |
| `"image"` | `image/*` | `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.bmp` |
| `"text"` | `text/*`, `application/json` | `.txt`, `.json`, `.md`, `.log`, `.xml` |
| `"unsupported"` | Any other | Any other |

**Returns:** `DocumentPreviewKind`

**Thrown errors:** None.

---

### `excelColumnLetter(zeroBasedIndex)`

Converts a 0-based column index into its uppercase Excel column label.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `zeroBasedIndex` | `number` | Required | 0-based index (`0` -> `"A"`, `25` -> `"Z"`, `26` -> `"AA"`). Values `< 0` return `"A"`. |

**Returns:** `string`

**Thrown errors:** None.

---

### `extractZipEntries(buffer, filter?)`

Extracts selected entries from a ZIP/OOXML archive (`.docx` / `.xlsx`) without external dependencies.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `buffer` | `ArrayBuffer` | Required | Raw archive bytes. |
| `filter` | `(entryName: string) => boolean` | `undefined` | Optional predicate; when omitted, all supported entries (up to limits) are extracted. |

**Returns:** `Promise<Map<string, Uint8Array>>`

**Internal limits & behavior:**
- Searches up to `65_557` bytes from the end of `buffer` for the End of Central Directory (EOCD) signature (`0x06054b50`).
- Processes at most `250` central directory entries.
- Skips entries whose declared uncompressed size exceeds `15 * 1024 * 1024` bytes (15 MiB), entries with invalid local headers (`0x04034b50`), out-of-bounds slices, or unsupported compression methods.
- Supports compression method `0` (STORE) and method `8` (DEFLATE via Web `DecompressionStream("deflate-raw")`).

**Thrown errors:**
- `Error("Invalid ZIP/OOXML archive structure.")` — EOCD signature not found.
- `Error("Environment does not support Web DecompressionStream('deflate-raw').")` — required for method `8` entries when `DecompressionStream` is unavailable.
- `Error("Decompressed document exceeds maximum safe size limit.")` — inflated stream exceeds 15 MiB (zip-bomb protection).

---

### `parseDocxArrayBuffer(buffer)`

Parses a `.docx` archive's `word/document.xml` into structured paragraph and table blocks.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `buffer` | `ArrayBuffer` | Required | Raw `.docx` file bytes. |

**Returns:** `Promise<ParsedDocxDocument>`

**Behavior & formatting rules:**
- Extracts only `word/document.xml` via `extractZipEntries`.
- Reads top-level `<w:p>` (paragraphs, including nested `<w:hyperlink>` runs) and `<w:tbl>` (tables).
- Empty paragraphs (no non-empty runs) are omitted.
- Headings are detected from `<w:pStyle>` (`title`, `heading1`, `ttulo1` -> `1`; `heading2`, `ttulo2` -> `2`; `heading*`, `subtitle` -> `3`; otherwise `null`).
- List items are flagged when `<w:pPr>` contains `<w:numPr>`.
- Inside runs (`<w:r>`): `<w:t>` appends text, `<w:tab>` appends `"    "`, `<w:br>` appends `"\n"`.

**Thrown errors:**
- Any error thrown by `extractZipEntries`.
- `Error("Readable content (word/document.xml) not found in DOCX archive.")`
- `Error("DOMParser is not available in this runtime environment.")`
- `Error("Malformed XML content in document archive.")`

---

### `parseXlsxArrayBuffer(buffer, options?)`

Parses an `.xlsx` / `.xlsm` OOXML workbook into normalized spreadsheet sheets.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `buffer` | `ArrayBuffer` | Required | Raw `.xlsx` or `.xlsm` file bytes. |
| `options` | `SpreadsheetParseOptions` | `{}` | Optional `maxRows` (`500`), `maxCols` (`50`), `booleanLabels` (`["TRUE", "FALSE"]`), `defaultSheetPrefix` (`"Sheet"`). |

**Returns:** `Promise<ParsedSpreadsheet>`

**Behavior:**
- Extracts `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`, `xl/sharedStrings.xml`, and `xl/worksheets/*.xml`.
- Resolves worksheet target paths from relationship IDs (`r:id` or OOXML relationships namespace) with relative-path normalization, falling back to `xl/worksheets/sheet${i + 1}.xml`.
- If `xl/workbook.xml` yields no sheets, falls back to iterating all `xl/worksheets/*.xml` entries named `${defaultSheetPrefix} ${idx}`.
- Supported cell types: shared strings (`t="s"`), inline strings (`t="inlineStr"`), booleans (`t="b"` mapped via `booleanLabels`), and raw `<v>` text for numbers/general values.
- Columns are generated via `excelColumnLetter` (minimum `1` column), rows are padded with `""`.

**Thrown errors:**
- Any error thrown by `extractZipEntries`.
- `Error("DOMParser is not available in this runtime environment.")`
- `Error("Malformed XML content in document archive.")`
- `Error("No readable worksheets found in XLSX archive.")`

---

### `parseCsvText(text, sheetName?, options?)`

Parses delimited text (CSV, TSV, or semicolon-separated) into a single-sheet `ParsedSpreadsheet`.

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `text` | `string` | Required | Raw text content (leading UTF-8 BOM `\uFEFF` is stripped automatically). |
| `sheetName` | `string` | `"Sheet 1"` | Name assigned to the single returned sheet. |
| `options` | `Pick<SpreadsheetParseOptions, "maxRows" \| "maxCols">` | `{}` | Optional `maxRows` (`500`) and `maxCols` (`50`). |

**Returns:** `ParsedSpreadsheet` (always contains exactly 1 sheet in `sheets`).

**Behavior:**
- Auto-detects delimiter from the first line: `"\t"` if present, else `";"` if there are more `;` than `,`, else `","`.
- Supports quoted fields, escaped quotes (`""`), embedded delimiters/newlines inside quotes, and both CRLF and LF line endings.
- Skips completely empty rows (rows where every cell has length `0`).
- Pads rows with `""` up to `Math.min(maxCols, maxRowLen)` (minimum `1` column) and sets `totalRows` and `truncated`.

**Thrown errors:** None.

---

## Examples

### 1. Quick start: detect preview kind and route to the right parser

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
                booleanLabels: ["Yes", "No"],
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

### 2. Parsing CSV/TSV with BOM, quoted commas, and custom truncation limits

```ts
import { parseCsvText, excelColumnLetter } from "@co-company/utils/documents";

const exportedAt = Temporal.Now.plainDateISO().toString();
const rawSemicolonCsv = `\uFEFFName;Note;ExportedAt
"Doe, Jane";"Line 1
Line 2";${exportedAt}
"Smith ""Jr""";Active;${exportedAt}`;

const parsed = parseCsvText(rawSemicolonCsv, "Contacts", {
    maxRows: 100,
    maxCols: 10,
});

const sheet = parsed.sheets[0]!;
// sheet.columns -> ["A", "B", "C"]
// sheet.rows[1] -> ["Doe, Jane", "Line 1\nLine 2", "2026-12-31"]
// sheet.truncated -> false

const headerLabel = excelColumnLetter(26); // "AA"
```

### 3. Selective ZIP inspection and error handling for corrupt uploads

```ts
import {
    extractZipEntries,
    parseXlsxArrayBuffer,
} from "@co-company/utils/documents";

async function inspectWorkbookSafely(buffer: ArrayBuffer) {
    try {
        // Inspect only metadata XML entries before parsing the full workbook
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
        const message = error instanceof Error ? error.message : "Unknown document error";
        // Possible messages include:
        // - "Invalid ZIP/OOXML archive structure."
        // - "Decompressed document exceeds maximum safe size limit."
        // - "No readable worksheets found in XLSX archive."
        // - "Malformed XML content in document archive."
        return { ok: false as const, message };
    }
}
```
