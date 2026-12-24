# `@co-company/utils/documents`

Analizadores sin dependencias externas para previsualización y extracción de documentos de oficina: detección de tipo de vista previa (`pdf`, `docx`, `xlsx`, `csv`, `image`, `text`, `unsupported`), lector ZIP/OOXML seguro basado en Web `DecompressionStream("deflate-raw")` (con límites de seguridad de hasta 250 entradas y 15 MB descomprimidos por entrada), analizador de documentos Word (`.docx`), hojas de cálculo Excel (`.xlsx`) y archivos CSV/TSV.

> **Nota de entorno:** `parseDocxArrayBuffer` y `parseXlsxArrayBuffer` utilizan las APIs estándar `DecompressionStream("deflate-raw")` y `DOMParser` (disponibles en navegadores modernos o entornos con *polyfill* de `DOMParser`).

## Importación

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

---

## Tipos exportados

### `DocumentPreviewKind`

Clasificación de previsualización soportada: `"pdf" | "docx" | "xlsx" | "csv" | "image" | "text" | "unsupported"`.

### `DocxTextRun`, `DocxBlock`, `ParsedDocxDocument`

| Tipo / Propiedad | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `DocxTextRun.text` | `string` | *(obligatorio)* | Fragmento de texto extraído del *run* (`w:t`, tabulaciones y saltos de línea). |
| `DocxTextRun.bold` | `boolean` | *(obligatorio)* | Indica si el fragmento tiene formato negrita (`w:b`). |
| `DocxTextRun.italic` | `boolean` | *(obligatorio)* | Indica si el fragmento tiene formato cursiva (`w:i`). |
| `DocxTextRun.underline` | `boolean` | *(obligatorio)* | Indica si el fragmento está subrayado (`w:u`). |
| `DocxBlock` *(párrafo)* | `{ kind: "paragraph"; headingLevel: 1 \| 2 \| 3 \| null; isListItem: boolean; runs: readonly DocxTextRun[] }` | — | Representa un párrafo, título (niveles 1 a 3) o elemento de lista (`w:numPr`). |
| `DocxBlock` *(tabla)* | `{ kind: "table"; rows: readonly (readonly string[])[] }` | — | Representa una tabla extraída con sus filas y celdas de texto. |
| `ParsedDocxDocument.blocks` | `readonly DocxBlock[]` | *(obligatorio)* | Secuencia ordenada de párrafos y tablas del cuerpo del documento. |

### `ParsedSpreadsheetSheet`, `ParsedSpreadsheet`, `SpreadsheetParseOptions`

| Tipo / Propiedad | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `ParsedSpreadsheetSheet.name` | `string` | *(obligatorio)* | Nombre de la pestaña u hoja. |
| `ParsedSpreadsheetSheet.columns` | `readonly string[]` | *(obligatorio)* | Encabezados de columna estilo Excel (`"A"`, `"B"`, `"C"`, ...). |
| `ParsedSpreadsheetSheet.rows` | `readonly (readonly string[])[]` | *(obligatorio)* | Matriz rectangular de celdas normalizadas a cadenas. |
| `ParsedSpreadsheetSheet.totalRows` | `number` | *(obligatorio)* | Cantidad total de filas encontradas antes de truncar. |
| `ParsedSpreadsheetSheet.truncated` | `boolean` | *(obligatorio)* | `true` si el archivo superaba `maxRows` y fue recortado. |
| `ParsedSpreadsheet.sheets` | `readonly ParsedSpreadsheetSheet[]` | *(obligatorio)* | Lista de hojas analizadas del libro o archivo CSV. |
| `SpreadsheetParseOptions.maxRows` | `number` | `500` | Número máximo de filas extraídas por hoja. |
| `SpreadsheetParseOptions.maxCols` | `number` | `50` | Número máximo de columnas extraídas por hoja. |
| `SpreadsheetParseOptions.booleanLabels` | `readonly [string, string]` | `["TRUE", "FALSE"]` | Etiquetas textuales usadas en `.xlsx` para celdas booleanas (`[valorVerdadero, valorFalso]`). |
| `SpreadsheetParseOptions.defaultSheetPrefix` | `string` | `"Sheet"` | Prefijo usado al nombrar hojas sin atributo `name` (ej. `"Hoja 1"`). |

---

## Funciones exportadas

### `detectDocumentPreviewKind(filename, mimeType?)`

Clasifica un archivo en su categoría `DocumentPreviewKind` evaluando primero el tipo MIME (ignorando parámetros como `;charset=utf-8`) y la extensión del nombre de archivo.

**Valor de retorno:** `DocumentPreviewKind`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `filename` | `string` | *(obligatorio)* | Nombre del archivo (incluyendo su extensión, ej. `"reporte.xlsx"`). |
| `mimeType` | `string \| null` | `undefined` | Tipo MIME opcional reportado por el navegador o servidor. |

#### Ejemplo práctico

```ts
import { detectDocumentPreviewKind } from "@co-company/utils/documents";

detectDocumentPreviewKind("contrato.docx", undefined); // -> "docx"
detectDocumentPreviewKind("datos.csv", "text/csv; charset=utf-8"); // -> "csv"
detectDocumentPreviewKind("archivo.bin", "application/octet-stream"); // -> "unsupported"
```

---

### `excelColumnLetter(zeroBasedIndex)`

Convierte un índice de columna basado en cero (`0`, `1`, ..., `26`) a la nomenclatura alfabética de columnas de Excel (`"A"`, `"B"`, ..., `"AA"`).

**Valor de retorno:** `string`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `zeroBasedIndex` | `number` | *(obligatorio)* | Índice numérico de columna empezando en `0`. |

#### Ejemplo práctico

```ts
import { excelColumnLetter } from "@co-company/utils/documents";

excelColumnLetter(0); // -> "A"
excelColumnLetter(25); // -> "Z"
excelColumnLetter(26); // -> "AA"
```

---

### `extractZipEntries(buffer, filter?)`

Extrae entradas descomprimidas (método `0` sin compresión o método `8` *deflate-raw*) de un contenedor ZIP/OOXML (`.docx`, `.xlsx`) leyendo el directorio central sin librerías externas. Protege contra *zip bombs* limitando a 250 entradas y 15 MB descomprimidos por archivo. Lanza un `Error` si la estructura ZIP es inválida.

**Valor de retorno:** `Promise<Map<string, Uint8Array>>`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `buffer` | `ArrayBuffer` | *(obligatorio)* | Contenido binario completo del archivo ZIP/OOXML. |
| `filter` | `(entryName: string) => boolean` | `undefined` | Predicado opcional que filtra qué rutas internas del ZIP descomprimir para ahorrar memoria y CPU. |

#### Ejemplo práctico

```ts
import { extractZipEntries } from "@co-company/utils/documents";

async function readWordXml(file: File): Promise<string | null> {
    const buffer = await file.arrayBuffer();
    const entries = await extractZipEntries(
        buffer, // ArrayBuffer del archivo .docx
        (name) => name === "word/document.xml", // Solo extrae el XML principal del documento
    );
    const bytes = entries.get("word/document.xml");
    return bytes ? new TextDecoder("utf-8").decode(bytes) : null;
}
```

---

### `parseDocxArrayBuffer(buffer)`

Extrae y analiza `word/document.xml` de un archivo `.docx`, devolviendo los bloques estructurados (párrafos con niveles de encabezado 1-3, ítems de lista, *runs* con negrita/cursiva/subrayado e hipervínculos, y tablas). Lanza `Error` si no encuentra `word/document.xml` o si `DOMParser` no existe.

**Valor de retorno:** `Promise<ParsedDocxDocument>`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `buffer` | `ArrayBuffer` | *(obligatorio)* | Contenido binario de un archivo `.docx`. |

#### Ejemplo práctico

```ts
import { parseDocxArrayBuffer } from "@co-company/utils/documents";

async function previewDocx(docxBuffer: ArrayBuffer): Promise<void> {
    const parsed = await parseDocxArrayBuffer(docxBuffer); // Extrae párrafos y tablas del .docx
    const loadedAt = Temporal.Now.instant().toString();
    console.log(`[${loadedAt}] Bloques detectados:`, parsed.blocks.length);
}
```

---

### `parseXlsxArrayBuffer(buffer, options?)`

Analiza un libro Excel `.xlsx` leyendo `xl/workbook.xml`, relaciones, `xl/sharedStrings.xml` y todas las hojas en `xl/worksheets/*.xml`. Resuelve cadenas compartidas, cadenas en línea (`inlineStr`), booleanos y celdas numéricas respetando las coordenadas de columna (`A1`, `C4`, etc.). Lanza `Error` si no existen hojas legibles.

**Valor de retorno:** `Promise<ParsedSpreadsheet>`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `buffer` | `ArrayBuffer` | *(obligatorio)* | Contenido binario de un archivo `.xlsx` o `.xlsm`. |
| `options` | `SpreadsheetParseOptions` | `{}` | Límites de filas (`500`), columnas (`50`), etiquetas booleanas (`["TRUE", "FALSE"]`) y prefijo de hoja (`"Sheet"`). Ver tabla `SpreadsheetParseOptions`. |

#### Ejemplo práctico

```ts
import { parseXlsxArrayBuffer } from "@co-company/utils/documents";

async function previewExcel(xlsxBuffer: ArrayBuffer) {
    const workbook = await parseXlsxArrayBuffer(
        xlsxBuffer, // ArrayBuffer del libro Excel
        {
            maxRows: 200, // Limita la vista previa a 200 filas por hoja
            maxCols: 25, // Limita a 25 columnas por hoja
            booleanLabels: ["Sí", "No"], // Etiquetas en español para celdas booleanas
            defaultSheetPrefix: "Hoja", // Prefijo si una pestaña no tiene nombre explícito
        },
    );
    return workbook.sheets;
}
```

---

### `parseCsvText(text, sheetName?, options?)`

Analiza texto CSV o TSV detectando automáticamente el delimitador en la primera línea (prioridad: tabulador `\t`, punto y coma `;` si aparece más veces que `,`, o coma `,`), manejando correctamente comillas dobles escapadas (`""`) y saltos de línea `\r\n`/`\n` dentro de celdas entrecomilladas.

**Valor de retorno:** `ParsedSpreadsheet`

#### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `text` | `string` | *(obligatorio)* | Contenido textual del archivo CSV o TSV. |
| `sheetName` | `string` | `"Sheet 1"` | Nombre asignado a la única hoja generada dentro de `ParsedSpreadsheet.sheets`. |
| `options` | `Pick<SpreadsheetParseOptions, "maxRows" \| "maxCols">` | `{}` | Limita la cantidad de filas (`maxRows`, por defecto `500`) y columnas (`maxCols`, por defecto `50`). |

#### Ejemplo práctico

```ts
import { parseCsvText } from "@co-company/utils/documents";

const csv = 'Producto;Precio;Notas\n"Plan Pro";"49,90";"Incluye ""soporte 24/7"""\n';
const parsed = parseCsvText(
    csv, // Texto CSV con delimitador ";" detectado automáticamente
    "Catálogo", // Nombre de la hoja resultante
    {
        maxRows: 100, // Máximo 100 filas a incluir en la vista previa
        maxCols: 10, // Máximo 10 columnas
    },
);
// parsed.sheets[0].columns -> ["A", "B", "C"]
```
