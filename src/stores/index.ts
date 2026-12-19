import type {
    CacheClient,
    IdempotencyRecord,
    IIdempotencyStore,
    IRateLimitStore,
    RateLimitResult,
} from "../types/index.js";

/**
 * In-memory JSON-serialized TTL cache implementing `CacheClient`.
 */
export class InMemoryCacheClient implements CacheClient {
    private readonly entries = new Map<string, { readonly value: string; readonly expiresAtMs: number | null }>();

    async initialize(): Promise<void> {
        // no-op
    }

    async setData<T>(key: string, data: T, ttlSeconds?: number): Promise<T> {
        const expiresAtMs =
            ttlSeconds !== undefined
                ? Temporal.Now.instant().epochMilliseconds + ttlSeconds * 1000
                : null;
        this.entries.set(key, { value: JSON.stringify(data), expiresAtMs });
        return data;
    }

    async getData<T>(key: string): Promise<T | null> {
        const entry = this.entries.get(key);
        if (!entry) return null;
        if (entry.expiresAtMs !== null && Temporal.Now.instant().epochMilliseconds >= entry.expiresAtMs) {
            this.entries.delete(key);
            return null;
        }
        return JSON.parse(entry.value) as T;
    }

    async updateData<T>(key: string, data: T, ttlSeconds?: number): Promise<T> {
        const exists = await this.existKey(key);
        if (!exists) {
            throw new Error(`Cannot update: key "${key}" does not exist`);
        }
        return this.setData(key, data, ttlSeconds);
    }

    async deleteKey(key: string): Promise<boolean> {
        return this.entries.delete(key);
    }

    async existKey(key: string): Promise<boolean> {
        const entry = this.entries.get(key);
        if (!entry) return false;
        if (entry.expiresAtMs !== null && Temporal.Now.instant().epochMilliseconds >= entry.expiresAtMs) {
            this.entries.delete(key);
            return false;
        }
        return true;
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

    async consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
        const now = Temporal.Now.instant().epochMilliseconds;
        let bucket = this.buckets.get(key);
        if (!bucket || now >= bucket.resetAtMs) {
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

    async get<T = unknown>(key: string): Promise<IdempotencyRecord<T> | null> {
        const record = this.records.get(key);
        if (!record) return null;
        if (Temporal.Now.instant().epochMilliseconds >= record.expiresAtMs) {
            this.records.delete(key);
            return null;
        }
        return record as IdempotencyRecord<T>;
    }

    async createIfNotExists(record: IdempotencyRecord): Promise<boolean> {
        const existing = await this.get(record.key);
        if (existing) {
            return false;
        }
        this.records.set(record.key, record);
        return true;
    }

    async update<T = unknown>(record: IdempotencyRecord<T>): Promise<void> {
        this.records.set(record.key, record);
    }

    async delete(key: string): Promise<void> {
        this.records.delete(key);
    }

    clear(): void {
        this.records.clear();
    }
}
