import { parsePositiveInt } from "../number/index.js";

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
