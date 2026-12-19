export type UUID = string;

export type ISODateString = string;

export type TimeFormat = "12h" | "24h";

export interface DataResponse<T> {
    readonly data: T;
}

export interface MessageResponse {
    readonly message: string;
}

export interface ErrorResponse {
    readonly error: string;
    readonly message: string;
    readonly details?: unknown;
    readonly correlationId?: string;
}

export interface ServiceHealthStatus {
    readonly status: "ok" | "unreachable";
    readonly latencyMs: number;
}

// ─── Cache Contract ──────────────────────────────────────────────────

export interface CacheClient {
    initialize(): Promise<void>;
    setData<T>(key: string, data: T, ttlSeconds?: number): Promise<T>;
    getData<T>(key: string): Promise<T | null>;
    updateData<T>(key: string, data: T, ttlSeconds?: number): Promise<T>;
    deleteKey(key: string): Promise<boolean>;
    existKey(key: string): Promise<boolean>;
    close(): Promise<void>;
}

// ─── Database Contracts ──────────────────────────────────────────────

export type QueryResultRow = Record<string, unknown>;

export interface DbQueryResult<T extends QueryResultRow = QueryResultRow> {
    readonly rows: readonly T[];
    readonly rowCount: number;
}

export interface IQueryExecutor {
    query<T extends QueryResultRow = QueryResultRow>(
        sql: string,
        params?: readonly unknown[],
    ): Promise<DbQueryResult<T>>;
}

export interface IDatabaseClient extends IQueryExecutor {
    initialize(): Promise<void>;
    transaction<T>(work: (tx: IQueryExecutor) => Promise<T>): Promise<T>;
    healthCheck(): Promise<boolean>;
    close(): Promise<void>;
}

export interface IUnitOfWork<TRepos> {
    execute<T>(work: (repos: TRepos) => Promise<T>): Promise<T>;
}

// ─── Storage Contracts ───────────────────────────────────────────────

export interface SaveFileInput<TCategory extends string = string> {
    readonly category: TCategory;
    readonly originalName: string;
    readonly mimeType: string;
    readonly buffer: Uint8Array;
}

export interface StoredFileResult {
    readonly storageKey: string;
    readonly sizeBytes: number;
    readonly sha256: string;
    readonly publicUrl: string | null;
}

export interface IFileStorage<TCategory extends string = string> {
    save(input: SaveFileInput<TCategory>): Promise<StoredFileResult>;
    read(storageKey: string): Promise<Uint8Array | null>;
    exists(storageKey: string): Promise<boolean>;
    delete(storageKey: string): Promise<boolean>;
    extractStorageKeyFromPublicUrl(url: string): string | null;
}

// ─── Rate Limit Contracts ────────────────────────────────────────────

export interface RateLimitResult {
    readonly allowed: boolean;
    readonly count: number;
    readonly limit: number;
    readonly remaining: number;
    readonly resetAtMs: number;
}

export interface IRateLimitStore {
    consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>;
}

// ─── Idempotency Contracts ───────────────────────────────────────────

export type IdempotencyRecordStatus = "processing" | "completed" | "failed";

export interface IdempotencyRecord<TResponse = unknown> {
    readonly key: string;
    readonly requestHash: string;
    readonly status: IdempotencyRecordStatus;
    readonly statusCode?: number;
    readonly responseBody?: TResponse;
    readonly createdAtMs: number;
    readonly expiresAtMs: number;
}

export interface IIdempotencyStore {
    get<T = unknown>(key: string): Promise<IdempotencyRecord<T> | null>;
    createIfNotExists(record: IdempotencyRecord, ttlSeconds?: number): Promise<boolean>;
    update<T = unknown>(record: IdempotencyRecord<T>, ttlSeconds?: number): Promise<void>;
    delete(key: string): Promise<void>;
}

// ─── Email Contracts ─────────────────────────────────────────────────

export interface EmailAttachment {
    readonly filename: string;
    readonly contentType: string;
    readonly content?: Uint8Array;
    readonly storageKey?: string;
}

export interface EmailMessage {
    readonly to: string | readonly string[];
    readonly subject: string;
    readonly text?: string;
    readonly html?: string;
    readonly cc?: string | readonly string[];
    readonly bcc?: string | readonly string[];
    readonly replyTo?: string;
    readonly attachments?: readonly EmailAttachment[];
}

export interface IEmailService {
    send(message: EmailMessage): Promise<void>;
}
