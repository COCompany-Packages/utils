import { decodeBase64Utf8, toFiniteNonNegative, toFiniteNonNegativeInt } from "../internal/index.js";
import { asOptionalString } from "../string/index.js";

const BEARER_RE = /^Bearer\s+(.+)$/i;
const BASIC_RE = /^Basic\s+(.+)$/i;

export interface BasicAuthCredentials {
    readonly username: string;
    readonly password: string;
}

export function extractBearerToken(authHeader: string | undefined | null): string | undefined {
    if (typeof authHeader !== "string") {
        return undefined;
    }
    const match = BEARER_RE.exec(authHeader.trim());
    if (!match?.[1]) {
        return undefined;
    }
    const token = match[1].trim();
    return token.length > 0 ? token : undefined;
}

export function parseBasicAuth(authHeader: string | undefined | null): BasicAuthCredentials | undefined {
    if (typeof authHeader !== "string") {
        return undefined;
    }
    const match = BASIC_RE.exec(authHeader.trim());
    if (!match?.[1]) {
        return undefined;
    }
    try {
        const decoded = decodeBase64Utf8(match[1].trim());
        const colonIdx = decoded.indexOf(":");
        if (colonIdx === -1) {
            return undefined;
        }
        return {
            username: decoded.slice(0, colonIdx),
            password: decoded.slice(colonIdx + 1),
        };
    } catch {
        return undefined;
    }
}

export function parseSafeQueryParams(rawQuery: unknown): URLSearchParams {
    if (typeof rawQuery !== "string") {
        return new URLSearchParams();
    }
    const clean = rawQuery.trim().replace(/^\?/, "");
    if (clean === "") {
        return new URLSearchParams();
    }
    return new URLSearchParams(clean);
}

export function getQueryParamInsensitive(
    params: URLSearchParams,
    candidateNames: readonly string[],
): string | undefined {
    const entries = Array.from(params.entries());
    for (const candidate of candidateNames) {
        const lowerCandidate = candidate.toLowerCase();
        for (const [paramKey, paramValue] of entries) {
            if (paramKey.toLowerCase() === lowerCandidate) {
                const normalized = asOptionalString(paramValue);
                if (normalized !== undefined) {
                    return normalized;
                }
            }
        }
    }
    return undefined;
}

/**
 * Extracts unique query parameter key names without exposing sensitive parameter values.
 */
export function toSafeQueryKeys(rawQuery: unknown): string[] {
    const params = parseSafeQueryParams(rawQuery);
    return Array.from(
        new Set(
            Array.from(params.keys()).map((key) => {
                const eqIdx = key.indexOf("=");
                return eqIdx === -1 ? key : key.slice(0, eqIdx);
            }),
        ),
    );
}

export function isLoopbackIp(ip: string | undefined | null): boolean {
    if (!ip) {
        return false;
    }
    const clean = ip.trim().toLowerCase();
    return (
        clean === "127.0.0.1" ||
        clean === "::1" ||
        clean === "::ffff:127.0.0.1" ||
        clean === "localhost"
    );
}

export interface HeaderReadableRequest {
    readonly ip?: string | undefined;
    readonly headers?: Readonly<Record<string, string | string[] | undefined>>;
    header?(name: string): string | undefined;
}

function lookupHeaderInsensitive(
    headers: Readonly<Record<string, string | string[] | undefined>> | undefined,
    name: string,
): string | string[] | undefined {
    if (!headers) {
        return undefined;
    }
    const lower = name.toLowerCase();
    if (Object.hasOwn(headers, lower)) {
        return headers[lower];
    }
    for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === lower) {
            return headers[key];
        }
    }
    return undefined;
}

function readHeaderValue(req: HeaderReadableRequest, name: string): string | undefined {
    if (typeof req.header === "function") {
        return asOptionalString(req.header(name));
    }
    const raw = lookupHeaderInsensitive(req.headers, name);
    if (typeof raw === "string") {
        return asOptionalString(raw);
    }
    if (Array.isArray(raw)) {
        return asOptionalString(raw[0]);
    }
    return undefined;
}

/**
 * Extracts the originating client IP in priority order:
 * explicit override -> `x-real-ip` -> first `x-forwarded-for` hop -> `req.ip`.
 */
export function extractClientIp(
    req: HeaderReadableRequest,
    explicitIp?: string,
): string | undefined {
    const override = asOptionalString(explicitIp);
    if (override) {
        return override;
    }
    const realIp = readHeaderValue(req, "x-real-ip");
    if (realIp) {
        return realIp;
    }
    const forwarded = readHeaderValue(req, "x-forwarded-for");
    if (forwarded) {
        return asOptionalString(forwarded.split(",")[0]);
    }
    return asOptionalString(req.ip);
}

export interface FetchWithRetryOptions {
    readonly timeoutMs?: number;
    readonly maxRetries?: number;
    readonly retryDelayMs?: number;
    readonly fetchImpl?: typeof fetch;
    readonly shouldRetryResponse?: (response: Response) => boolean;
}

/**
 * Executes `fetch` with per-attempt `AbortSignal.timeout` and configurable retry backoff.
 */
export async function fetchWithRetry(
    url: string | URL,
    init: RequestInit = {},
    options: FetchWithRetryOptions = {},
): Promise<Response> {
    const rawTimeout = options.timeoutMs;
    const timeoutMs =
        rawTimeout !== undefined && Number.isFinite(rawTimeout) && rawTimeout > 0
            ? rawTimeout
            : 5000;
    const maxRetries = toFiniteNonNegativeInt(options.maxRetries, 1);
    const retryDelayMs = toFiniteNonNegative(options.retryDelayMs, 150);
    const fetchImpl = options.fetchImpl ?? fetch;

    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        try {
            const timeoutSignal = AbortSignal.timeout(timeoutMs);
            const signal = init.signal
                ? AbortSignal.any([init.signal, timeoutSignal])
                : timeoutSignal;
            const response = await fetchImpl(url, { ...init, signal });
            if (
                attempt < maxRetries &&
                !init.signal?.aborted &&
                options.shouldRetryResponse &&
                options.shouldRetryResponse(response)
            ) {
                await response.body?.cancel().catch(() => undefined);
                await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (attempt + 1)));
                continue;
            }
            return response;
        } catch (error) {
            if (init.signal?.aborted) {
                throw error;
            }
            lastError = error;
            if (attempt < maxRetries) {
                await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (attempt + 1)));
            }
        }
    }
    throw lastError;
}
