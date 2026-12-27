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

/**
 * Extracts the normalized `scheme://host[:port]` origin from a URL string,
 * or returns `null` when the input is empty or not a valid URL.
 */
export function toOrigin(raw: string | undefined | null): string | null {
    const trimmed = raw?.trim();
    if (!trimmed) {
        return null;
    }
    try {
        const parsed = new URL(trimmed);
        return parsed.origin === "null" ? null : parsed.origin;
    } catch {
        return null;
    }
}

/**
 * Returns `true` if a URL, origin, or host value points to a wildcard, loopback,
 * local-only, or RFC 2606 reserved test domain (`localhost`, `127.0.0.0/8`, `::1`,
 * `::ffff:127.0.0.0/8`, `0.0.0.0`, `*.local`, `*.test`, `example.com`, `example.org`,
 * `example.net`, and subdomains).
 * Useful for fail-fast production environment validation.
 */
export function isLocalOrExampleHost(raw: string | undefined | null): boolean {
    const trimmed = raw?.trim().toLowerCase();
    if (!trimmed) {
        return false;
    }
    if (trimmed === "*") {
        return true;
    }
    let hostname: string;
    if (trimmed.includes("://")) {
        try {
            hostname = new URL(trimmed).hostname.toLowerCase();
        } catch {
            hostname = trimmed;
        }
    } else {
        const hostPart = trimmed.split("/", 1)[0] ?? trimmed;
        if (hostPart.startsWith("[")) {
            const closeIdx = hostPart.indexOf("]");
            hostname = closeIdx > 0 ? hostPart.slice(1, closeIdx) : hostPart.slice(1);
        } else {
            const colonCount = (hostPart.match(/:/g) ?? []).length;
            hostname = colonCount === 1 ? (hostPart.split(":", 1)[0] ?? hostPart) : hostPart;
        }
    }
    hostname = hostname.replace(/^\[|\]$/g, "").replace(/\.+$/, "");

    const isIpv4Loopback = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
    if (isIpv4Loopback) {
        const octets = isIpv4Loopback.slice(1).map(Number);
        if (octets.every((o) => o >= 0 && o <= 255)) {
            return true;
        }
    }
    const isIpv4MappedLoopback =
        /^::ffff:127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
    if (isIpv4MappedLoopback) {
        const octets = isIpv4MappedLoopback.slice(1).map(Number);
        if (octets.every((o) => o >= 0 && o <= 255)) {
            return true;
        }
    }
    // WHATWG URL normalizes ::ffff:127.x.y.z into hex form ::ffff:7fxx:yyzz
    if (/^::ffff:7f[0-9a-f]{2}:[0-9a-f]{1,4}$/.test(hostname)) {
        return true;
    }

    return (
        hostname === "localhost" ||
        hostname === "0.0.0.0" ||
        hostname === "::1" ||
        hostname === "::" ||
        hostname === "0:0:0:0:0:0:0:1" ||
        hostname.endsWith(".localhost") ||
        hostname.endsWith(".local") ||
        hostname.endsWith(".test") ||
        hostname === "example.com" ||
        hostname.endsWith(".example.com") ||
        hostname === "example.org" ||
        hostname.endsWith(".example.org") ||
        hostname === "example.net" ||
        hostname.endsWith(".example.net")
    );
}

export interface DeriveOriginsOptions {
    /** When `true`, preserves an explicit `"*"` wildcard entry (e.g. non-production environments). */
    readonly allowWildcard?: boolean;
}

/**
 * Derives a deduplicated list of HTTP origins from one or more service URLs plus an optional CSV list.
 */
export function deriveAllowedOrigins(
    urls: readonly (string | undefined | null)[],
    extraCsv?: string,
    options: DeriveOriginsOptions = {},
): string[] {
    const allowWildcard = options.allowWildcard ?? false;
    if (allowWildcard && extraCsv?.trim() === "*") {
        return ["*"];
    }

    const derived = new Set<string>();
    for (const url of urls) {
        const origin = toOrigin(url);
        if (origin) {
            derived.add(origin);
        }
    }
    for (const item of parseCsvSet(extraCsv)) {
        if (item === "*") {
            if (allowWildcard) {
                return ["*"];
            }
            continue;
        }
        const origin = toOrigin(item);
        if (origin) {
            derived.add(origin);
        }
    }
    return Array.from(derived);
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
