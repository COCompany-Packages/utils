import {
    compareCodeUnits,
    decodeBase64UrlUtf8,
    encodeBase64UrlUtf8,
    toFiniteNonNegativeInt,
    toFinitePositiveInt,
} from "../internal/index.js";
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
    const safeTotal = toFiniteNonNegativeInt(total, 0);
    const safeLimit = toFinitePositiveInt(limit, 1);
    const safePage = toFinitePositiveInt(page, 1);
    const totalPages = safeTotal === 0 ? 0 : Math.ceil(safeTotal / safeLimit);
    return {
        total: safeTotal,
        page: safePage,
        limit: safeLimit,
        totalPages,
        hasNext: safePage < totalPages,
        hasPrev: safePage > 1 && totalPages > 0,
    };
}

export function paginateArray<T>(
    items: readonly T[],
    pagination: PaginationParams,
): PaginatedResult<T> {
    const safeOffset = toFiniteNonNegativeInt(pagination.offset, 0);
    const safeLimit = toFinitePositiveInt(pagination.limit, 1);
    const slice = items.slice(safeOffset, safeOffset + safeLimit);
    return {
        items: slice,
        pagination: buildPaginationMeta(items.length, pagination.page, safeLimit),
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

/**
 * Encodes an opaque base64url cursor from a `Temporal.Instant` (or ISO string) and record ID.
 */
export function encodeCursor(timestamp: Temporal.Instant | string, id: string): string {
    const instant = typeof timestamp === "string" ? toInstant(timestamp) : timestamp;
    return encodeBase64UrlUtf8(JSON.stringify({ ts: instant.toString(), id }));
}

/**
 * Decodes an opaque cursor produced by `encodeCursor`, returning `null` if malformed.
 */
export function decodeCursor(cursor: string | undefined | null): CursorPayload | null {
    if (!cursor || cursor.trim() === "") {
        return null;
    }
    try {
        const parsed: unknown = JSON.parse(decodeBase64UrlUtf8(cursor.trim()));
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
 * and ascending/descending ordering using `Temporal.Instant` nanosecond precision.
 */
export function paginateWithCursor<T>(
    items: readonly T[],
    options: CursorPaginationOptions<T>,
): CursorPaginationResult<T> {
    const order: SortOrder = options.order ?? "desc";
    const defaultLimit = toFinitePositiveInt(options.defaultLimit, 25);
    const maxLimit = toFinitePositiveInt(options.maxLimit, 200);
    const requestedLimit = toFinitePositiveInt(options.limit, defaultLimit);
    const limit = Math.min(requestedLimit, maxLimit);
    const updatedSinceInstant =
        options.updatedSince !== undefined
            ? typeof options.updatedSince === "string"
                ? toInstant(options.updatedSince)
                : options.updatedSince
            : null;
    const decodedCursor = decodeCursor(options.cursor);
    const cursorInstant = decodedCursor ? toInstant(decodedCursor.ts) : null;

    const prepared = items
        .map((item) => {
            const rawTs = options.getTimestamp(item);
            const instant = typeof rawTs === "string" ? toInstant(rawTs) : rawTs;
            return {
                item,
                instant,
                id: options.getId(item),
            };
        })
        .filter(
            (entry) =>
                updatedSinceInstant === null ||
                Temporal.Instant.compare(entry.instant, updatedSinceInstant) >= 0,
        )
        .sort((a, b) => {
            const tsCmp = Temporal.Instant.compare(a.instant, b.instant);
            const cmp = tsCmp !== 0 ? tsCmp : compareCodeUnits(a.id, b.id);
            return order === "asc" ? cmp : -cmp;
        });

    const total = prepared.length;
    const afterCursor =
        decodedCursor && cursorInstant !== null
            ? prepared.filter((entry) => {
                  const tsCmp = Temporal.Instant.compare(entry.instant, cursorInstant);
                  const idCmp = compareCodeUnits(entry.id, decodedCursor.id);
                  if (order === "asc") {
                      return tsCmp > 0 || (tsCmp === 0 && idCmp > 0);
                  }
                  return tsCmp < 0 || (tsCmp === 0 && idCmp < 0);
              })
            : prepared;

    const hasNext = afterCursor.length > limit;
    const hasPrev = decodedCursor !== null && afterCursor.length < prepared.length;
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
            hasPrev,
            nextCursor,
        },
    };
}
