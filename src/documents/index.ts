export type DocumentPreviewKind =
    | "pdf"
    | "docx"
    | "xlsx"
    | "csv"
    | "image"
    | "text"
    | "unsupported";

export interface DocxTextRun {
    readonly text: string;
    readonly bold: boolean;
    readonly italic: boolean;
    readonly underline: boolean;
}

export type DocxBlock =
    | {
          readonly kind: "paragraph";
          readonly headingLevel: 1 | 2 | 3 | null;
          readonly isListItem: boolean;
          readonly runs: readonly DocxTextRun[];
      }
    | {
          readonly kind: "table";
          readonly rows: readonly (readonly string[])[];
      };

export interface ParsedDocxDocument {
    readonly blocks: readonly DocxBlock[];
}

export interface ParsedSpreadsheetSheet {
    readonly name: string;
    readonly columns: readonly string[];
    readonly rows: readonly (readonly string[])[];
    readonly totalRows: number;
    readonly truncated: boolean;
}

export interface ParsedSpreadsheet {
    readonly sheets: readonly ParsedSpreadsheetSheet[];
}

export interface SpreadsheetParseOptions {
    readonly maxRows?: number;
    readonly maxCols?: number;
    readonly booleanLabels?: readonly [string, string];
    readonly defaultSheetPrefix?: string;
}

const MAX_ZIP_ENTRIES = 250;
const MAX_ENTRY_UNCOMPRESSED_BYTES = 15 * 1024 * 1024;
const DEFAULT_MAX_SHEET_ROWS = 500;
const DEFAULT_MAX_SHEET_COLS = 50;

export function detectDocumentPreviewKind(
    filename: string,
    mimeType?: string | null,
): DocumentPreviewKind {
    const lowerName = (filename || "").toLowerCase();
    const lowerMime = (mimeType || "").toLowerCase().split(";")[0]?.trim() ?? "";

    if (lowerMime === "application/pdf" || lowerName.endsWith(".pdf")) {
        return "pdf";
    }
    if (
        lowerMime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        lowerName.endsWith(".docx")
    ) {
        return "docx";
    }
    if (
        lowerMime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        lowerMime === "application/vnd.ms-excel.sheet.macroenabled.12" ||
        lowerName.endsWith(".xlsx") ||
        lowerName.endsWith(".xlsm")
    ) {
        return "xlsx";
    }
    if (lowerMime === "text/csv" || lowerName.endsWith(".csv") || lowerName.endsWith(".tsv")) {
        return "csv";
    }
    if (lowerMime.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(lowerName)) {
        return "image";
    }
    if (
        lowerMime.startsWith("text/") ||
        lowerMime === "application/json" ||
        /\.(txt|json|md|log|xml)$/i.test(lowerName)
    ) {
        return "text";
    }
    return "unsupported";
}

export function excelColumnLetter(zeroBasedIndex: number): string {
    let n = zeroBasedIndex + 1;
    let letters = "";
    while (n > 0) {
        const rem = (n - 1) % 26;
        letters = String.fromCharCode(65 + rem) + letters;
        n = Math.floor((n - 1) / 26);
    }
    return letters || "A";
}

function columnLettersToIndex(letters: string): number {
    let idx = 0;
    for (let i = 0; i < letters.length; i += 1) {
        idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return Math.max(0, idx - 1);
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
    if (typeof DecompressionStream === "undefined") {
        throw new Error("Environment does not support Web DecompressionStream('deflate-raw').");
    }
    const stream = new DecompressionStream("deflate-raw");
    const writer = stream.writable.getWriter();
    const copy = new Uint8Array(compressed.byteLength);
    copy.set(compressed);
    const writePromise = (async (): Promise<void> => {
        try {
            await writer.write(copy);
            await writer.close();
        } catch {
            // Errors are surfaced by reader.read() or silenced after cancellation.
        }
    })();

    const reader = stream.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
        for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) {
                total += value.byteLength;
                if (total > MAX_ENTRY_UNCOMPRESSED_BYTES) {
                    await reader.cancel().catch(() => undefined);
                    throw new Error("Decompressed document exceeds maximum safe size limit.");
                }
                chunks.push(value);
            }
        }
    } finally {
        await reader.cancel().catch(() => undefined);
        await writePromise;
    }

    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return out;
}

/**
 * Extracts selected entries from a ZIP/OOXML container (`.docx` / `.xlsx`) without external dependencies.
 */
export async function extractZipEntries(
    buffer: ArrayBuffer,
    filter?: (entryName: string) => boolean,
): Promise<Map<string, Uint8Array>> {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    const decoder = new TextDecoder("utf-8");

    const minOffset = Math.max(0, bytes.length - 65_557);
    let eocdOffset = -1;
    for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
        if (view.getUint32(i, true) === 0x06054b50) {
            eocdOffset = i;
            break;
        }
    }
    if (eocdOffset < 0) {
        throw new Error("Invalid ZIP/OOXML archive structure.");
    }

    const totalEntries = Math.min(view.getUint16(eocdOffset + 10, true), MAX_ZIP_ENTRIES);
    const centralDirOffset = view.getUint32(eocdOffset + 16, true);
    const result = new Map<string, Uint8Array>();

    let ptr = centralDirOffset;
    for (let idx = 0; idx < totalEntries; idx += 1) {
        if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) {
            break;
        }
        const compressionMethod = view.getUint16(ptr + 10, true);
        const compressedSize = view.getUint32(ptr + 20, true);
        const uncompressedSize = view.getUint32(ptr + 24, true);
        const nameLen = view.getUint16(ptr + 28, true);
        const extraLen = view.getUint16(ptr + 30, true);
        const commentLen = view.getUint16(ptr + 32, true);
        const localHeaderOffset = view.getUint32(ptr + 42, true);

        const entryName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
        ptr += 46 + nameLen + extraLen + commentLen;

        if (filter && !filter(entryName)) continue;
        if (uncompressedSize > MAX_ENTRY_UNCOMPRESSED_BYTES) continue;
        if (
            localHeaderOffset + 30 > bytes.length ||
            view.getUint32(localHeaderOffset, true) !== 0x04034b50
        ) {
            continue;
        }

        const localNameLen = view.getUint16(localHeaderOffset + 26, true);
        const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        const dataEnd = dataStart + compressedSize;
        if (dataEnd > bytes.length) continue;

        const rawSlice = bytes.subarray(dataStart, dataEnd);
        if (compressionMethod === 0) {
            result.set(entryName, new Uint8Array(rawSlice));
        } else if (compressionMethod === 8) {
            result.set(entryName, await inflateRawBytes(rawSlice));
        }
    }

    return result;
}

function parseXmlDocument(xmlText: string): Document {
    if (typeof DOMParser === "undefined") {
        throw new Error("DOMParser is not available in this runtime environment.");
    }
    const doc = new DOMParser().parseFromString(xmlText, "application/xml");
    if (
        doc.getElementsByTagName("parsererror").length > 0 ||
        doc.documentElement?.localName === "parsererror"
    ) {
        throw new Error("Malformed XML content in document archive.");
    }
    return doc;
}

function isWordFormattingEnabled(rPr: Element | null, localName: string): boolean {
    if (!rPr) return false;
    const el = findDirectChildByLocalName(rPr, localName);
    if (!el) return false;
    const rawVal = el.getAttribute("w:val") ?? el.getAttribute("val");
    if (rawVal === null || rawVal.trim() === "") return true;
    const normalized = rawVal.trim().toLowerCase();
    return normalized !== "0" && normalized !== "false" && normalized !== "none" && normalized !== "off";
}

function resolveZipRelativePath(baseDir: string, target: string): string {
    const raw = target.trim().replace(/\\/g, "/");
    const isAbsolute = raw.startsWith("/");
    const parts = (isAbsolute ? raw : `${baseDir}/${raw}`).split("/");
    const resolved: string[] = [];
    for (const part of parts) {
        if (!part || part === ".") continue;
        if (part === "..") {
            resolved.pop();
        } else {
            resolved.push(part);
        }
    }
    return resolved.join("/");
}

function findDirectChildByLocalName(parent: Element, localName: string): Element | null {
    for (let i = 0; i < parent.children.length; i += 1) {
        const child = parent.children.item(i);
        if (child && child.localName === localName) return child;
    }
    return null;
}

function findDirectChildrenByLocalName(parent: Element, localName: string): Element[] {
    const out: Element[] = [];
    for (let i = 0; i < parent.children.length; i += 1) {
        const child = parent.children.item(i);
        if (child && child.localName === localName) out.push(child);
    }
    return out;
}

function extractParagraphRuns(pEl: Element): DocxTextRun[] {
    const runs: DocxTextRun[] = [];
    for (let i = 0; i < pEl.children.length; i += 1) {
        const child = pEl.children.item(i);
        if (!child) continue;

        if (child.localName === "hyperlink") {
            runs.push(...extractParagraphRuns(child));
            continue;
        }
        if (child.localName !== "r") continue;

        const rPr = findDirectChildByLocalName(child, "rPr");
        const bold = isWordFormattingEnabled(rPr, "b");
        const italic = isWordFormattingEnabled(rPr, "i");
        const underline = isWordFormattingEnabled(rPr, "u");

        let text = "";
        for (let j = 0; j < child.children.length; j += 1) {
            const node = child.children.item(j);
            if (!node) continue;
            if (node.localName === "t") {
                text += node.textContent ?? "";
            } else if (node.localName === "tab") {
                text += "    ";
            } else if (node.localName === "br") {
                text += "\n";
            }
        }

        if (text.length > 0) {
            runs.push({ text, bold, italic, underline });
        }
    }
    return runs;
}

function detectDocxHeading(pEl: Element): 1 | 2 | 3 | null {
    const pPr = findDirectChildByLocalName(pEl, "pPr");
    if (!pPr) return null;
    const pStyle = findDirectChildByLocalName(pPr, "pStyle");
    const styleVal = (
        pStyle?.getAttribute("w:val") ??
        pStyle?.getAttribute("val") ??
        ""
    ).toLowerCase();
    if (styleVal.includes("title") || styleVal === "heading1" || styleVal === "ttulo1") return 1;
    if (styleVal === "heading2" || styleVal === "ttulo2") return 2;
    if (styleVal.startsWith("heading") || styleVal.includes("subtitle")) return 3;
    return null;
}

export async function parseDocxArrayBuffer(buffer: ArrayBuffer): Promise<ParsedDocxDocument> {
    const entries = await extractZipEntries(buffer, (name) => name === "word/document.xml");
    const docBytes = entries.get("word/document.xml");
    if (!docBytes) {
        throw new Error("Readable content (word/document.xml) not found in DOCX archive.");
    }

    const xml = parseXmlDocument(new TextDecoder("utf-8").decode(docBytes));
    const bodies = xml.getElementsByTagNameNS("*", "body");
    const body = bodies.item(0) ?? xml.documentElement;
    const blocks: DocxBlock[] = [];

    for (let i = 0; i < body.children.length; i += 1) {
        const el = body.children.item(i);
        if (!el) continue;

        if (el.localName === "p") {
            const runs = extractParagraphRuns(el);
            if (runs.length === 0) continue;
            const pPr = findDirectChildByLocalName(el, "pPr");
            const isListItem = !!(pPr && findDirectChildByLocalName(pPr, "numPr"));
            blocks.push({
                kind: "paragraph",
                headingLevel: detectDocxHeading(el),
                isListItem,
                runs,
            });
        } else if (el.localName === "tbl") {
            const trNodes = findDirectChildrenByLocalName(el, "tr");
            const rows = trNodes.map((tr) =>
                findDirectChildrenByLocalName(tr, "tc").map((tc) =>
                    findDirectChildrenByLocalName(tc, "p")
                        .map((p) =>
                            extractParagraphRuns(p)
                                .map((r) => r.text)
                                .join(""),
                        )
                        .join("\n")
                        .trim(),
                ),
            );
            if (rows.length > 0) {
                blocks.push({ kind: "table", rows });
            }
        }
    }

    return { blocks };
}

function parseSharedStrings(xmlText: string): string[] {
    const xml = parseXmlDocument(xmlText);
    const siNodes = xml.getElementsByTagNameNS("*", "si");
    const values: string[] = [];
    for (let i = 0; i < siNodes.length; i += 1) {
        const si = siNodes.item(i);
        if (!si) continue;
        const tNodes = si.getElementsByTagNameNS("*", "t");
        let text = "";
        for (let j = 0; j < tNodes.length; j += 1) {
            text += tNodes.item(j)?.textContent ?? "";
        }
        values.push(text);
    }
    return values;
}

function parseWorksheet(
    name: string,
    xmlText: string,
    sharedStrings: readonly string[],
    options: SpreadsheetParseOptions,
): ParsedSpreadsheetSheet {
    const maxRows = options.maxRows ?? DEFAULT_MAX_SHEET_ROWS;
    const maxCols = options.maxCols ?? DEFAULT_MAX_SHEET_COLS;
    const [trueLabel, falseLabel] = options.booleanLabels ?? ["TRUE", "FALSE"];

    const xml = parseXmlDocument(xmlText);
    const rowNodes = xml.getElementsByTagNameNS("*", "row");
    const rawRows: string[][] = [];
    let maxCol = 0;

    const totalRows = rowNodes.length;
    const limit = Math.min(totalRows, maxRows);

    for (let r = 0; r < limit; r += 1) {
        const rowEl = rowNodes.item(r);
        if (!rowEl) continue;
        const cells = findDirectChildrenByLocalName(rowEl, "c");
        const rowValues: string[] = [];

        for (const cell of cells) {
            const ref = cell.getAttribute("r") ?? "";
            const colMatch = /^([A-Z]+)/i.exec(ref);
            const colIdx = colMatch?.[1]
                ? columnLettersToIndex(colMatch[1].toUpperCase())
                : rowValues.length;
            if (colIdx >= maxCols) continue;

            const cellType = cell.getAttribute("t") ?? "";
            let value: string;
            if (cellType === "s") {
                const vText = findDirectChildByLocalName(cell, "v")?.textContent ?? "";
                const idx = Number.parseInt(vText, 10);
                value =
                    Number.isFinite(idx) && sharedStrings[idx] !== undefined
                        ? sharedStrings[idx]!
                        : "";
            } else if (cellType === "inlineStr") {
                const isEl = findDirectChildByLocalName(cell, "is");
                value = isEl?.textContent ?? "";
            } else if (cellType === "b") {
                const vText = findDirectChildByLocalName(cell, "v")?.textContent ?? "";
                value = vText === "1" ? trueLabel : falseLabel;
            } else {
                value = findDirectChildByLocalName(cell, "v")?.textContent ?? "";
            }

            while (rowValues.length < colIdx) {
                rowValues.push("");
            }
            rowValues[colIdx] = value;
            maxCol = Math.max(maxCol, colIdx + 1);
        }

        rawRows.push(rowValues);
    }

    const colCount = Math.max(1, maxCol);
    const columns = Array.from({ length: colCount }, (_, i) => excelColumnLetter(i));
    const normalizedRows = rawRows.map((row) =>
        Array.from({ length: colCount }, (_, i) => row[i] ?? ""),
    );

    return {
        name,
        columns,
        rows: normalizedRows,
        totalRows,
        truncated: totalRows > maxRows,
    };
}

export async function parseXlsxArrayBuffer(
    buffer: ArrayBuffer,
    options: SpreadsheetParseOptions = {},
): Promise<ParsedSpreadsheet> {
    const sheetPrefix = options.defaultSheetPrefix ?? "Sheet";
    const entries = await extractZipEntries(
        buffer,
        (name) =>
            name === "xl/workbook.xml" ||
            name === "xl/_rels/workbook.xml.rels" ||
            name === "xl/sharedStrings.xml" ||
            (name.startsWith("xl/worksheets/") && name.endsWith(".xml")),
    );

    const decoder = new TextDecoder("utf-8");
    const sharedBytes = entries.get("xl/sharedStrings.xml");
    const sharedStrings = sharedBytes ? parseSharedStrings(decoder.decode(sharedBytes)) : [];

    const relTargetById = new Map<string, string>();
    const relsBytes = entries.get("xl/_rels/workbook.xml.rels");
    if (relsBytes) {
        const relsXml = parseXmlDocument(decoder.decode(relsBytes));
        const relNodes = relsXml.getElementsByTagNameNS("*", "Relationship");
        for (let i = 0; i < relNodes.length; i += 1) {
            const rel = relNodes.item(i);
            const id = rel?.getAttribute("Id");
            const target = rel?.getAttribute("Target");
            if (id && target) {
                relTargetById.set(id, resolveZipRelativePath("xl", target));
            }
        }
    }

    const sheets: ParsedSpreadsheetSheet[] = [];
    const wbBytes = entries.get("xl/workbook.xml");
    if (wbBytes) {
        const wbXml = parseXmlDocument(decoder.decode(wbBytes));
        const sheetNodes = wbXml.getElementsByTagNameNS("*", "sheet");
        for (let i = 0; i < sheetNodes.length; i += 1) {
            const sheetEl = sheetNodes.item(i);
            if (!sheetEl) continue;
            const name = sheetEl.getAttribute("name") || `${sheetPrefix} ${i + 1}`;
            const rId =
                sheetEl.getAttribute("r:id") ??
                sheetEl.getAttributeNS(
                    "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
                    "id",
                ) ??
                "";
            const targetPath = relTargetById.get(rId) ?? `xl/worksheets/sheet${i + 1}.xml`;
            const sheetBytes = entries.get(targetPath);
            if (sheetBytes) {
                sheets.push(
                    parseWorksheet(name, decoder.decode(sheetBytes), sharedStrings, options),
                );
            }
        }
    }

    if (sheets.length === 0) {
        let idx = 1;
        for (const [entryName, data] of entries) {
            if (entryName.startsWith("xl/worksheets/") && entryName.endsWith(".xml")) {
                sheets.push(
                    parseWorksheet(
                        `${sheetPrefix} ${idx}`,
                        decoder.decode(data),
                        sharedStrings,
                        options,
                    ),
                );
                idx += 1;
            }
        }
    }

    if (sheets.length === 0) {
        throw new Error("No readable worksheets found in XLSX archive.");
    }

    return { sheets };
}

export function parseCsvText(
    text: string,
    sheetName = "Sheet 1",
    options: Pick<SpreadsheetParseOptions, "maxRows" | "maxCols"> = {},
): ParsedSpreadsheet {
    const maxRows = options.maxRows ?? DEFAULT_MAX_SHEET_ROWS;
    const maxCols = options.maxCols ?? DEFAULT_MAX_SHEET_COLS;
    const cleanText = text.startsWith("\uFEFF") ? text.slice(1) : text;

    const firstLine = cleanText.split(/\r?\n/, 1)[0] ?? "";
    const delimiter = firstLine.includes("\t")
        ? "\t"
        : (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0)
          ? ";"
          : ",";

    const rows: string[][] = [];
    let row: string[] = [];
    let cell = "";
    let inQuotes = false;

    for (let i = 0; i < cleanText.length; i += 1) {
        const ch = cleanText[i];
        if (inQuotes) {
            if (ch === '"' && cleanText[i + 1] === '"') {
                cell += '"';
                i += 1;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                cell += ch;
            }
            continue;
        }

        if (ch === '"') {
            inQuotes = true;
        } else if (ch === delimiter) {
            row.push(cell);
            cell = "";
        } else if (ch === "\r" || ch === "\n") {
            if (ch === "\r" && cleanText[i + 1] === "\n") i += 1;
            row.push(cell);
            if (row.some((v) => v.length > 0)) {
                rows.push(row);
            }
            row = [];
            cell = "";
        } else {
            cell += ch;
        }
    }
    if (cell.length > 0 || row.length > 0) {
        row.push(cell);
        if (row.some((v) => v.length > 0)) {
            rows.push(row);
        }
    }

    const totalRows = rows.length;
    const sliced = rows.slice(0, maxRows);
    let maxRowLen = 1;
    for (let i = 0; i < sliced.length; i += 1) {
        const len = sliced[i]!.length;
        if (len > maxRowLen) {
            maxRowLen = len;
        }
    }
    const colCount = Math.min(maxCols, maxRowLen);
    const columns = Array.from({ length: colCount }, (_, i) => excelColumnLetter(i));
    const normalized = sliced.map((r) => Array.from({ length: colCount }, (_, i) => r[i] ?? ""));

    return {
        sheets: [
            {
                name: sheetName,
                columns,
                rows: normalized,
                totalRows,
                truncated: totalRows > maxRows,
            },
        ],
    };
}
