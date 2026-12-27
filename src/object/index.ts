export function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return false;
    }
    const proto = Object.getPrototypeOf(value) as unknown;
    return proto === Object.prototype || proto === null;
}

/**
 * Safely coerces an unknown value to a plain object record (returns `{}` for primitives, null, and arrays).
 */
export function asRecord(value: unknown): Record<string, unknown> {
    return isPlainObject(value) ? value : {};
}

/**
 * Parses a JSON string or returns an existing plain object as a record; falls back to `{}`.
 */
export function parseJsonRecord(value: unknown): Record<string, unknown> {
    if (isPlainObject(value)) {
        return value;
    }
    if (typeof value !== "string" || value.trim().length === 0) {
        return {};
    }
    try {
        const parsed: unknown = JSON.parse(value);
        return isPlainObject(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

/**
 * Deterministic JSON canonicalizer (keys sorted lexicographically at every depth),
 * suitable for request fingerprinting and idempotency hashing.
 */
function serializeValue(value: unknown, seen: WeakSet<object>): string | undefined {
    if (typeof value === "bigint") {
        return JSON.stringify(value.toString());
    }
    if (value === null || typeof value !== "object") {
        return JSON.stringify(value);
    }
    if (seen.has(value)) {
        throw new TypeError("Converting circular structure to JSON");
    }
    seen.add(value);
    try {
        const toJson = (value as { toJSON?: unknown }).toJSON;
        if (typeof toJson === "function") {
            return serializeValue(toJson.call(value), seen);
        }
        if (Array.isArray(value)) {
            const items = value.map((item) => {
                const serialized = serializeValue(item, seen);
                return serialized === undefined ? "null" : serialized;
            });
            return `[${items.join(",")}]`;
        }
        const record = value as Record<string, unknown>;
        const keys = Object.keys(record).sort();
        const entries: string[] = [];
        for (const key of keys) {
            const serialized = serializeValue(record[key], seen);
            if (serialized === undefined) {
                continue;
            }
            entries.push(`${JSON.stringify(key)}:${serialized}`);
        }
        return `{${entries.join(",")}}`;
    } finally {
        seen.delete(value);
    }
}

export function stableSerialize(value: unknown): string {
    return serializeValue(value, new WeakSet<object>()) as string;
}
