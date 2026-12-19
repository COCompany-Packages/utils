import { generateUuid } from "../string/index.js";

export interface DomainEvent<TPayload = unknown> {
    readonly eventId: string;
    readonly eventName: string;
    readonly version: number;
    readonly payload: TPayload;
    readonly occurredAt: string;
    readonly correlationId?: string;
    readonly tenantId?: string;
}

export abstract class BaseEvent<TPayload = unknown> implements DomainEvent<TPayload> {
    public readonly eventId: string;
    public abstract readonly eventName: string;
    public readonly version: number;
    public readonly payload: TPayload;
    public readonly occurredAt: string;
    public readonly correlationId?: string;
    public readonly tenantId?: string;

    constructor(
        payload: TPayload,
        meta?: {
            readonly version?: number;
            readonly correlationId?: string;
            readonly tenantId?: string;
            readonly occurredAt?: string;
        },
    ) {
        this.eventId = generateUuid();
        this.version = meta?.version ?? 1;
        this.payload = payload;
        this.occurredAt = meta?.occurredAt ?? Temporal.Now.instant().toString();
        if (meta?.correlationId !== undefined) this.correlationId = meta.correlationId;
        if (meta?.tenantId !== undefined) this.tenantId = meta.tenantId;
    }
}

export type EventHandler<TPayload = unknown> = (
    event: DomainEvent<TPayload>,
) => Promise<void> | void;

export interface IEventBus {
    publish<T>(event: DomainEvent<T>): Promise<void>;
    subscribe<T>(eventName: string, handler: EventHandler<T>): void;
    unsubscribe<T>(eventName: string, handler: EventHandler<T>): void;
}

export interface InMemoryEventBusOptions {
    readonly onError?: (error: unknown, event: DomainEvent) => void;
}

/**
 * Isomorphic in-memory pub/sub event bus executing handlers concurrently
 * with per-handler error isolation.
 */
export class InMemoryEventBus implements IEventBus {
    private readonly handlers = new Map<string, Set<EventHandler>>();
    private readonly onError?: (error: unknown, event: DomainEvent) => void;

    constructor(options: InMemoryEventBusOptions = {}) {
        if (options.onError) {
            this.onError = options.onError;
        }
    }

    async publish<T>(event: DomainEvent<T>): Promise<void> {
        const listeners = this.handlers.get(event.eventName);
        if (!listeners || listeners.size === 0) {
            return;
        }

        await Promise.allSettled(
            Array.from(listeners).map(async (handler) => {
                try {
                    await (handler as EventHandler<T>)(event);
                } catch (error) {
                    this.onError?.(error, event);
                }
            }),
        );
    }

    subscribe<T>(eventName: string, handler: EventHandler<T>): void {
        let set = this.handlers.get(eventName);
        if (!set) {
            set = new Set();
            this.handlers.set(eventName, set);
        }
        set.add(handler as EventHandler);
    }

    unsubscribe<T>(eventName: string, handler: EventHandler<T>): void {
        const set = this.handlers.get(eventName);
        if (!set) return;
        set.delete(handler as EventHandler);
        if (set.size === 0) {
            this.handlers.delete(eventName);
        }
    }
}
