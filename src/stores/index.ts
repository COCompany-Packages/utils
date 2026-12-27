import { assertValidTtlSeconds, toFinitePositiveInt } from "../internal/index.js";
import type {
    CacheClient,
    IdempotencyRecord,
    IIdempotencyStore,
    IRateLimitStore,
    RateLimitResult,
} from "../types/index.js";

const DEFAULT_MAX_ENTRIES = 10_000;

export interface InMemoryStoreOptions {
    /** Maximum number of live entries retained before evicting oldest keys. Default: 10000. */
    readonly maxEntries?: number;
}

function pruneExpiredAndEnforceCapacity<T>(
    map: Map<string, T>,
    isExpired: (value: T, nowMs: number) => boolean,
    nowMs: number,
    maxEntries: number,
    incomingKey: string,
): void {
    if (map.has(incomingKey) || map.size < maxEntries) {
        return;
    }
    for (const [k, v] of map) {
        if (isExpired(v, nowMs)) {
            map.delete(k);
        }
    }
    while (map.size >= maxEntries) {
        const oldestKey = map.keys().next().value;
        if (oldestKey === undefined) break;
        map.delete(oldestKey);
    }
}

/**
 * In-memory JSON-serialized TTL cache implementing `CacheClient`.
 */
export class InMemoryCacheClient implements CacheClient {
    private readonly entries = new Map<string, { readonly value: string; readonly expiresAtMs: number | null }>();
    private readonly maxEntries: number;

    constructor(options: InMemoryStoreOptions = {}) {
        this.maxEntries = toFinitePositiveInt(options.maxEntries, DEFAULT_MAX_ENTRIES);
    }

    async initialize(): Promise<void> {
        // no-op
    }

    private isEntryLive(key: string, nowMs: number): boolean {
        const entry = this.entries.get(key);
        if (!entry) return false;
        if (entry.expiresAtMs !== null && nowMs >= entry.expiresAtMs) {
            this.entries.delete(key);
            return false;
        }
        return true;
    }

    private writeEntry<T>(key: string, data: T, ttlSeconds: number | undefined, nowMs: number): T {
        if (data === undefined) {
            throw new TypeError("Cache value cannot be undefined.");
        }
        assertValidTtlSeconds(ttlSeconds, "ttlSeconds");
        const serialized = JSON.stringify(data);
        if (serialized === undefined) {
            throw new TypeError("Cache value must be JSON-serializable.");
        }
        pruneExpiredAndEnforceCapacity(
            this.entries,
            (entry, now) => entry.expiresAtMs !== null && now >= entry.expiresAtMs,
            nowMs,
            this.maxEntries,
            key,
        );
        const expiresAtMs = ttlSeconds !== undefined ? nowMs + ttlSeconds * 1000 : null;
        this.entries.set(key, { value: serialized, expiresAtMs });
        return data;
    }

    async setData<T>(key: string, data: T, ttlSeconds?: number): Promise<T> {
        const nowMs = Temporal.Now.instant().epochMilliseconds;
        return this.writeEntry(key, data, ttlSeconds, nowMs);
    }

    async getData<T>(key: string): Promise<T | null> {
        const nowMs = Temporal.Now.instant().epochMilliseconds;
        if (!this.isEntryLive(key, nowMs)) return null;
        return JSON.parse(this.entries.get(key)!.value) as T;
    }

    async updateData<T>(key: string, data: T, ttlSeconds?: number): Promise<T> {
        const nowMs = Temporal.Now.instant().epochMilliseconds;
        if (!this.isEntryLive(key, nowMs)) {
            throw new Error(`Cannot update: key "${key}" does not exist`);
        }
        return this.writeEntry(key, data, ttlSeconds, nowMs);
    }

    async deleteKey(key: string): Promise<boolean> {
        return this.entries.delete(key);
    }

    async existKey(key: string): Promise<boolean> {
        return this.isEntryLive(key, Temporal.Now.instant().epochMilliseconds);
    }

    async close(): Promise<void> {
        this.entries.clear();
    }
}

/**
 * In-memory fixed-window rate-limit store.
 */
export class InMemoryRateLimitStore implements IRateLimitStore {
    private readonly buckets = new Map<string, { count: number; resetAtMs: number }>();
    private readonly maxEntries: number;

    constructor(options: InMemoryStoreOptions = {}) {
        this.maxEntries = toFinitePositiveInt(options.maxEntries, DEFAULT_MAX_ENTRIES);
    }

    async consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
        if (!Number.isFinite(limit) || limit < 0) {
            throw new RangeError("Invalid limit: expected a finite non-negative number.");
        }
        if (!Number.isFinite(windowSeconds) || windowSeconds <= 0) {
            throw new RangeError("Invalid windowSeconds: expected a finite positive number.");
        }
        const now = Temporal.Now.instant().epochMilliseconds;
        let bucket = this.buckets.get(key);
        if (!bucket || now >= bucket.resetAtMs) {
            pruneExpiredAndEnforceCapacity(
                this.buckets,
                (b, currentNow) => currentNow >= b.resetAtMs,
                now,
                this.maxEntries,
                key,
            );
            bucket = { count: 0, resetAtMs: now + windowSeconds * 1000 };
            this.buckets.set(key, bucket);
        }
        bucket.count += 1;
        const allowed = bucket.count <= limit;
        return {
            allowed,
            count: bucket.count,
            limit,
            remaining: Math.max(0, limit - bucket.count),
            resetAtMs: bucket.resetAtMs,
        };
    }

    clear(): void {
        this.buckets.clear();
    }
}

/**
 * In-memory TTL-expiring idempotency store.
 */
export class InMemoryIdempotencyStore implements IIdempotencyStore {
    private readonly records = new Map<string, IdempotencyRecord>();
    private readonly maxEntries: number;

    constructor(options: InMemoryStoreOptions = {}) {
        this.maxEntries = toFinitePositiveInt(options.maxEntries, DEFAULT_MAX_ENTRIES);
    }

    private getLiveSync<T>(key: string, nowMs: number): IdempotencyRecord<T> | null {
        const record = this.records.get(key);
        if (!record) return null;
        if (nowMs >= record.expiresAtMs) {
            this.records.delete(key);
            return null;
        }
        return record as IdempotencyRecord<T>;
    }

    private normalizeRecord<T>(
        record: IdempotencyRecord<T>,
        ttlSeconds: number | undefined,
        nowMs: number,
    ): IdempotencyRecord<T> {
        assertValidTtlSeconds(ttlSeconds, "ttlSeconds");
        const expiresAtMs = ttlSeconds !== undefined ? nowMs + ttlSeconds * 1000 : record.expiresAtMs;
        if (!Number.isFinite(expiresAtMs)) {
            throw new RangeError("Invalid expiresAtMs: expected a finite timestamp.");
        }
        return ttlSeconds !== undefined ? { ...record, expiresAtMs } : record;
    }

    async get<T = unknown>(key: string): Promise<IdempotencyRecord<T> | null> {
        return this.getLiveSync<T>(key, Temporal.Now.instant().epochMilliseconds);
    }

    async createIfNotExists(record: IdempotencyRecord, ttlSeconds?: number): Promise<boolean> {
        const nowMs = Temporal.Now.instant().epochMilliseconds;
        const normalized = this.normalizeRecord(record, ttlSeconds, nowMs);
        // Synchronous check-and-set guarantees atomicity across concurrent callers.
        if (this.getLiveSync(normalized.key, nowMs)) {
            return false;
        }
        pruneExpiredAndEnforceCapacity(
            this.records,
            (r, currentNow) => currentNow >= r.expiresAtMs,
            nowMs,
            this.maxEntries,
            normalized.key,
        );
        this.records.set(normalized.key, normalized);
        return true;
    }

    async update<T = unknown>(record: IdempotencyRecord<T>, ttlSeconds?: number): Promise<void> {
        const nowMs = Temporal.Now.instant().epochMilliseconds;
        const normalized = this.normalizeRecord(record, ttlSeconds, nowMs);
        pruneExpiredAndEnforceCapacity(
            this.records,
            (r, currentNow) => currentNow >= r.expiresAtMs,
            nowMs,
            this.maxEntries,
            normalized.key,
        );
        this.records.set(normalized.key, normalized);
    }

    async delete(key: string): Promise<void> {
        this.records.delete(key);
    }

    clear(): void {
        this.records.clear();
    }
}
