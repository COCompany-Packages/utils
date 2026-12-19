export type NodeEnv = "development" | "test" | "staging" | "production";

const VALID_NODE_ENVS: ReadonlySet<string> = new Set([
    "development",
    "test",
    "staging",
    "production",
]);

export function normalizeOptional(raw: string | undefined): string | undefined {
    const trimmed = raw?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

export function normalizeBaseUrl(raw: string | undefined): string | undefined {
    const value = normalizeOptional(raw);
    return value ? value.replace(/\/+$/, "") : undefined;
}

export function parsePort(raw: string | undefined, fallback = 3000, name = "PORT"): number {
    if (raw === undefined || raw.trim() === "") {
        return fallback;
    }
    const parsed = Number(raw.trim());
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
        throw new Error(
            `Invalid ${name} environment variable: "${raw}". Expected an integer between 0 and 65535.`,
        );
    }
    return parsed;
}

export function parseOptionalPort(raw: string | undefined, name = "PORT"): number | undefined {
    if (raw === undefined || raw.trim() === "") {
        return undefined;
    }
    return parsePort(raw, 0, name);
}

export function parseNodeEnv(raw: string | undefined, fallback: NodeEnv = "development"): NodeEnv {
    const value = raw?.trim().toLowerCase() || fallback;
    if (!VALID_NODE_ENVS.has(value)) {
        throw new Error(
            `Invalid NODE_ENV: "${value}". Expected development, test, staging, or production.`,
        );
    }
    return value as NodeEnv;
}

export function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
    if (raw === undefined || raw.trim() === "") {
        return fallback;
    }
    const value = raw.trim().toLowerCase();
    if (value === "true" || value === "1" || value === "yes") {
        return true;
    }
    if (value === "false" || value === "0" || value === "no") {
        return false;
    }
    return fallback;
}

export function parseIntEnv(
    raw: string | undefined,
    name: string,
    options: { readonly fallback: number; readonly min?: number; readonly max?: number },
): number {
    if (raw === undefined || raw.trim() === "") {
        return options.fallback;
    }
    const parsed = Number(raw.trim());
    const min = options.min ?? Number.MIN_SAFE_INTEGER;
    const max = options.max ?? Number.MAX_SAFE_INTEGER;
    if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
        throw new Error(
            `Invalid ${name} environment variable: "${raw}". Expected an integer between ${min} and ${max}.`,
        );
    }
    return parsed;
}

export function parseEnumEnv<T extends string>(
    raw: string | undefined,
    name: string,
    allowed: readonly T[],
    fallback: T,
): T {
    if (raw === undefined || raw.trim() === "") {
        return fallback;
    }
    const normalized = raw.trim().toLowerCase();
    const match = allowed.find((item) => item.toLowerCase() === normalized);
    if (!match) {
        throw new Error(
            `Invalid ${name} environment variable: "${raw}". Expected one of: ${allowed.join(", ")}.`,
        );
    }
    return match;
}

export function parseCsvSet(raw: string | undefined): ReadonlySet<string> {
    if (!raw) {
        return new Set();
    }
    const items = raw
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    return new Set(items);
}

export interface ConfigStore<TKey extends string = string> {
    getEnv(key: TKey, fallback?: string): string;
    getObject<T extends object>(key: string, fallback: T): T;
    setObject<T extends object>(key: string, value: T): T;
}

export function createConfigStore<TKey extends string = string>(
    envSource: Readonly<Record<string, string | undefined>> = typeof process !== "undefined"
        ? process.env
        : {},
): ConfigStore<TKey> {
    const objects = new Map<string, object>();
    return {
        getEnv(key: TKey, fallback = ""): string {
            const value = envSource[key];
            return value !== undefined ? value : fallback;
        },
        getObject<T extends object>(key: string, fallback: T): T {
            const found = objects.get(key);
            return found !== undefined ? (found as T) : fallback;
        },
        setObject<T extends object>(key: string, value: T): T {
            objects.set(key, value);
            return value;
        },
    };
}
