import { AppError } from "../errors/index.js";
import { toFiniteNonNegativeInt } from "../internal/index.js";

export function clamp(value: number, min: number, max: number): number {
    if (min > max) {
        throw new RangeError(`clamp: min (${min}) cannot exceed max (${max})`);
    }
    return Math.min(max, Math.max(min, value));
}

export function formatBytes(bytes: number | null | undefined, decimals = 1): string {
    if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) {
        return "0 B";
    }
    const units = ["B", "KB", "MB", "GB", "TB", "PB"] as const;
    const exponent = clamp(Math.floor(Math.log(bytes) / Math.log(1024)), 0, units.length - 1);
    const value = bytes / Math.pow(1024, exponent);
    const safeDecimals = toFiniteNonNegativeInt(decimals, 1);
    const precision = exponent === 0 && Number.isInteger(value) ? 0 : safeDecimals;
    return `${value.toFixed(precision)} ${units[exponent]}`;
}

export function formatCentsAmount(
    cents: number,
    options: { readonly currency?: string; readonly locale?: string } = {},
): string {
    const safeCents = Number.isFinite(cents) ? cents : 0;
    const amount = safeCents / 100;
    const locale = options.locale ?? "en-US";
    const currency = options.currency ?? "USD";
    return new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
    }).format(amount);
}

export function formatTransferGb(gb: number): string {
    if (!Number.isFinite(gb) || gb <= 0) {
        return "0 GB";
    }
    if (gb >= 1000) {
        const tb = gb / 1000;
        return `${tb % 1 === 0 ? tb.toFixed(0) : tb.toFixed(1)} TB`;
    }
    return `${gb} GB`;
}

export function formatNumberCount(value: number, locale = "en-US"): string {
    if (!Number.isFinite(value)) {
        return "0";
    }
    return new Intl.NumberFormat(locale).format(value);
}

/**
 * Strictly parses a positive safe integer from query/input values, throwing `AppError(400)` on invalid input.
 */
export function parsePositiveInt(
    raw: unknown,
    fieldName: string,
    fallback: number,
): number {
    if (raw === undefined || raw === null || raw === "") {
        return fallback;
    }
    if (typeof raw === "number") {
        if (Number.isSafeInteger(raw) && raw >= 1) {
            return raw;
        }
        throw AppError.badRequest(`Invalid ${fieldName}: expected a positive integer.`);
    }
    if (typeof raw !== "string") {
        throw AppError.badRequest(`Invalid ${fieldName}: expected a positive integer.`);
    }
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
        throw AppError.badRequest(`Invalid ${fieldName}: "${raw}". Expected a positive integer.`);
    }
    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
        throw AppError.badRequest(`Invalid ${fieldName}: "${raw}". Expected a positive integer.`);
    }
    return parsed;
}
