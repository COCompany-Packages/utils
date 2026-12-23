import { parsePositiveInt } from "../number/index.js";
import { toInstant } from "../temporal/index.js";

export type SortOrder = "asc" | "desc";

export interface PaginationParams {
    readonly page: number;
    readonly limit: number;
    readonly offset: number;
}

export interface PaginationMeta {
    readonly total: number;
    readonly page: number;
    readonly limit: number;
    readonly totalPages: number;
    readonly hasNext: boolean;
    readonly hasPrev: boolean;
    readonly nextCursor?: string | null;
}

export interface CursorPayload {
    readonly ts: string;
    readonly id: string;
}

export interface CursorPaginationOptions<T> {
    readonly cursor?: string | undefined;
    readonly updatedSince?: Temporal.Instant | string | undefined;
    readonly order?: SortOrder | undefined;
    readonly limit?: number | undefined;
    readonly defaultLimit?: number | undefined;
    readonly maxLimit?: number | undefined;
    readonly getTimestamp: (item: T) => Temporal.Instant | string;
    readonly getId: (item: T) => string;
}

export interface CursorPaginationResult<T> {
    readonly items: readonly T[];
    readonly pagination: PaginationMeta;
}

export interface PaginatedResult<T> {
    readonly items: readonly T[];
    readonly pagination: PaginationMeta;
}

export interface ParsePaginationOptions {
    readonly defaultLimit?: number;
    readonly maxLimit?: number;
}

export function parsePaginationQuery(
    query: Readonly<Record<string, unknown>>,
    options: ParsePaginationOptions = {},
): PaginationParams {
    const defaultLimit = options.defaultLimit ?? 20;
    const maxLimit = options.maxLimit ?? 100;

    const page = parsePositiveInt(query.page, "page", 1);
    const rawLimit = parsePositiveInt(query.limit, "limit", defaultLimit);
    const limit = Math.min(rawLimit, maxLimit);
    const offset = (page - 1) * limit;

    return { page, limit, offset };
}

export function buildPaginationMeta(total: number, page: number, limit: number): PaginationMeta {
    const safeTotal = Math.max(0, total);
    const totalPages = safeTotal === 0 ? 0 : Math.ceil(safeTotal / limit);
    return {
        total: safeTotal,
        page,
        limit,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1 && totalPages > 0,
    };
}

export function paginateArray<T>(
    items: readonly T[],
    pagination: PaginationParams,
): PaginatedResult<T> {
    const slice = items.slice(pagination.offset, pagination.offset + pagination.limit);
    return {
        items: slice,
        pagination: buildPaginationMeta(items.length, pagination.page, pagination.limit),
    };
}

/**
 * Case-insensitive multi-field substring search matcher.
 */
export function matchesSearch(
    search: string | null | undefined,
    fields: readonly (string | number | null | undefined)[],
): boolean {
    const needle = search?.trim().toLowerCase();
    if (!needle) {
        return true;
    }
    return fields.some((field) => {
        if (field === null || field === undefined) {
            return false;
        }
        return String(field).toLowerCase().includes(needle);
    });
}

function encodeBase64UrlIso(value: string): string {
    if (typeof Buffer !== "undefined") {
        return Buffer.from(value, "utf8").toString("base64url");
    }
    const bytes = new TextEncoder().encode(value);
    let binary = "";
    for (const byte of bytes) {
        binary += String.fromCharCode(byte);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64UrlIso(value: string): string {
    if (typeof Buffer !== "undefined") {
        return Buffer.from(value, "base64url").toString("utf8");
    }
    const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
}

/**
 * Encodes an opaque base64url cursor from a `Temporal.Instant` (or ISO string) and record ID.
 */
export function encodeCursor(timestamp: Temporal.Instant | string, id: string): string {
    const instant = typeof timestamp === "string" ? toInstant(timestamp) : timestamp;
    return encodeBase64UrlIso(JSON.stringify({ ts: instant.toString(), id }));
}

/**
 * Decodes an opaque cursor produced by `encodeCursor`, returning `null` if malformed.
 */
export function decodeCursor(cursor: string | undefined | null): CursorPayload | null {
    if (!cursor || cursor.trim() === "") {
        return null;
    }
    try {
        const parsed: unknown = JSON.parse(decodeBase64UrlIso(cursor.trim()));
        if (
            typeof parsed === "object" &&
            parsed !== null &&
            typeof (parsed as { ts?: unknown }).ts === "string" &&
            typeof (parsed as { id?: unknown }).id === "string"
        ) {
            toInstant((parsed as { ts: string }).ts);
            return {
                ts: (parsed as { ts: string }).ts,
                id: (parsed as { id: string }).id,
            };
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Performs deterministic cursor-based pagination with optional `updatedSince` incremental filtering
 * and ascending/descending ordering using `Temporal.Instant` precision.
 */
export function paginateWithCursor<T>(
    items: readonly T[],
    options: CursorPaginationOptions<T>,
): CursorPaginationResult<T> {
    const order: SortOrder = options.order ?? "desc";
    const defaultLimit = options.defaultLimit ?? 25;
    const maxLimit = options.maxLimit ?? 200;
    const limit = Math.min(Math.max(1, options.limit ?? defaultLimit), maxLimit);
    const updatedSinceMs =
        options.updatedSince !== undefined
            ? (typeof options.updatedSince === "string"
                  ? toInstant(options.updatedSince)
                  : options.updatedSince
              ).epochMilliseconds
            : null;
    const decodedCursor = decodeCursor(options.cursor);
    const cursorMs = decodedCursor ? toInstant(decodedCursor.ts).epochMilliseconds : null;

    const prepared = items
        .map((item) => {
            const rawTs = options.getTimestamp(item);
            const instant = typeof rawTs === "string" ? toInstant(rawTs) : rawTs;
            return {
                item,
                instant,
                tsMs: instant.epochMilliseconds,
                id: options.getId(item),
            };
        })
        .filter((entry) => updatedSinceMs === null || entry.tsMs >= updatedSinceMs)
        .sort((a, b) => {
            const cmp = a.tsMs !== b.tsMs ? a.tsMs - b.tsMs : a.id.localeCompare(b.id);
            return order === "asc" ? cmp : -cmp;
        });

    const total = prepared.length;
    const afterCursor =
        decodedCursor && cursorMs !== null
            ? prepared.filter((entry) => {
                  if (order === "asc") {
                      return (
                          entry.tsMs > cursorMs ||
                          (entry.tsMs === cursorMs && entry.id.localeCompare(decodedCursor.id) > 0)
                      );
                  }
                  return (
                      entry.tsMs < cursorMs ||
                      (entry.tsMs === cursorMs && entry.id.localeCompare(decodedCursor.id) < 0)
                  );
              })
            : prepared;

    const hasNext = afterCursor.length > limit;
    const pageEntries = afterCursor.slice(0, limit);
    const lastEntry = pageEntries[pageEntries.length - 1];
    const nextCursor = hasNext && lastEntry ? encodeCursor(lastEntry.instant, lastEntry.id) : null;

    return {
        items: pageEntries.map((entry) => entry.item),
        pagination: {
            total,
            page: 1,
            limit,
            totalPages: total === 0 ? 0 : Math.ceil(total / limit),
            hasNext,
            hasPrev: Boolean(decodedCursor),
            nextCursor,
        },
    };
}
