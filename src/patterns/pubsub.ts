import { generateUuid } from "../string/index.js";
import type { Unsubscribe } from "./observer.js";

export type EventMap = Record<string, unknown>;
export type TypedEventListener<TPayload> = (payload: TPayload) => void | Promise<void>;

export interface TypedEventEmitter<TEvents extends EventMap> {
    on<K extends keyof TEvents>(event: K, listener: TypedEventListener<TEvents[K]>): Unsubscribe;
    once<K extends keyof TEvents>(event: K, listener: TypedEventListener<TEvents[K]>): Unsubscribe;
    off<K extends keyof TEvents>(event: K, listener: TypedEventListener<TEvents[K]>): void;
    emit<K extends keyof TEvents>(event: K, payload: TEvents[K]): void;
    emitAsync<K extends keyof TEvents>(event: K, payload: TEvents[K]): Promise<void>;
    listenerCount<K extends keyof TEvents>(event: K): number;
    clear(): void;
}

export interface CreateEventEmitterOptions {
    readonly onError?: (error: unknown, eventName: string) => void;
}

/**
 * Functional strongly-typed Pub/Sub Event Emitter with sync/async dispatch and error isolation.
 */
export function createEventEmitter<TEvents extends EventMap>(
    options: CreateEventEmitterOptions = {},
): TypedEventEmitter<TEvents> {
    const registry = new Map<keyof TEvents, Set<TypedEventListener<unknown>>>();

    const emitter: TypedEventEmitter<TEvents> = {
        on<K extends keyof TEvents>(
            event: K,
            listener: TypedEventListener<TEvents[K]>,
        ): Unsubscribe {
            let listeners = registry.get(event);
            if (!listeners) {
                listeners = new Set();
                registry.set(event, listeners);
            }
            listeners.add(listener as TypedEventListener<unknown>);
            return () => emitter.off(event, listener);
        },
        once<K extends keyof TEvents>(
            event: K,
            listener: TypedEventListener<TEvents[K]>,
        ): Unsubscribe {
            const wrapped: TypedEventListener<TEvents[K]> = (payload) => {
                emitter.off(event, wrapped);
                return listener(payload);
            };
            return emitter.on(event, wrapped);
        },
        off<K extends keyof TEvents>(event: K, listener: TypedEventListener<TEvents[K]>): void {
            const listeners = registry.get(event);
            if (!listeners) return;
            listeners.delete(listener as TypedEventListener<unknown>);
            if (listeners.size === 0) {
                registry.delete(event);
            }
        },
        emit<K extends keyof TEvents>(event: K, payload: TEvents[K]): void {
            const listeners = registry.get(event);
            if (!listeners) return;
            for (const listener of Array.from(listeners)) {
                try {
                    void listener(payload);
                } catch (error) {
                    options.onError?.(error, String(event));
                }
            }
        },
        async emitAsync<K extends keyof TEvents>(event: K, payload: TEvents[K]): Promise<void> {
            const listeners = registry.get(event);
            if (!listeners) return;
            await Promise.allSettled(
                Array.from(listeners).map(async (listener) => {
                    try {
                        await listener(payload);
                    } catch (error) {
                        options.onError?.(error, String(event));
                    }
                }),
            );
        },
        listenerCount<K extends keyof TEvents>(event: K): number {
            return registry.get(event)?.size ?? 0;
        },
        clear(): void {
            registry.clear();
        },
    };

    return emitter;
}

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
