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
    const onceWrappers = new Map<
        keyof TEvents,
        Map<TypedEventListener<unknown>, Set<TypedEventListener<unknown>>>
    >();

    const removeOnceMapping = (
        event: keyof TEvents,
        original: TypedEventListener<unknown>,
        wrapped: TypedEventListener<unknown>,
    ): void => {
        const byOriginal = onceWrappers.get(event);
        if (!byOriginal) return;
        const set = byOriginal.get(original);
        if (!set) return;
        set.delete(wrapped);
        if (set.size === 0) {
            byOriginal.delete(original);
        }
        if (byOriginal.size === 0) {
            onceWrappers.delete(event);
        }
    };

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
            const original = listener as TypedEventListener<unknown>;
            const wrapped: TypedEventListener<TEvents[K]> = (payload) => {
                emitter.off(event, wrapped);
                removeOnceMapping(event, original, wrapped as TypedEventListener<unknown>);
                return listener(payload);
            };
            let byOriginal = onceWrappers.get(event);
            if (!byOriginal) {
                byOriginal = new Map();
                onceWrappers.set(event, byOriginal);
            }
            let set = byOriginal.get(original);
            if (!set) {
                set = new Set();
                byOriginal.set(original, set);
            }
            set.add(wrapped as TypedEventListener<unknown>);
            return emitter.on(event, wrapped);
        },
        off<K extends keyof TEvents>(event: K, listener: TypedEventListener<TEvents[K]>): void {
            const listeners = registry.get(event);
            const target = listener as TypedEventListener<unknown>;
            if (listeners) {
                listeners.delete(target);
            }
            const byOriginal = onceWrappers.get(event);
            const mapped = byOriginal?.get(target);
            if (mapped) {
                for (const wrapped of mapped) {
                    listeners?.delete(wrapped);
                }
                byOriginal?.delete(target);
                if (byOriginal && byOriginal.size === 0) {
                    onceWrappers.delete(event);
                }
            }
            if (listeners && listeners.size === 0) {
                registry.delete(event);
            }
        },
        emit<K extends keyof TEvents>(event: K, payload: TEvents[K]): void {
            const listeners = registry.get(event);
            if (!listeners) return;
            for (const listener of Array.from(listeners)) {
                try {
                    const result = listener(payload);
                    if (
                        result !== null &&
                        typeof result === "object" &&
                        typeof (result as PromiseLike<unknown>).then === "function"
                    ) {
                        Promise.resolve(result).catch((error) => {
                            options.onError?.(error, String(event));
                        });
                    }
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
            onceWrappers.clear();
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

export type EventBusChannelMap<T> = {
    readonly [K in keyof T]: EventMap;
};

export interface EventBusRegistry<TBuses extends EventBusChannelMap<TBuses>> {
    register<K extends keyof TBuses & string>(
        key: K,
        emitter?: TypedEventEmitter<TBuses[K]>,
    ): TypedEventEmitter<TBuses[K]>;
    get<K extends keyof TBuses & string>(key: K): TypedEventEmitter<TBuses[K]>;
    has<K extends keyof TBuses & string>(key: K): boolean;
    keys(): readonly (keyof TBuses & string)[];
    unregister<K extends keyof TBuses & string>(key: K): boolean;
    clear(): void;
}

/**
 * Cross-file registry of named typed Pub/Sub event emitters (e.g. `"auth"`, `"billing"`, `"ui"`).
 */
export function createEventBusRegistry<TBuses extends EventBusChannelMap<TBuses>>(
    defaultOptions: CreateEventEmitterOptions = {},
): EventBusRegistry<TBuses> {
    const buses = new Map<string, TypedEventEmitter<EventMap>>();

    const getOrCreate = <K extends keyof TBuses & string>(
        key: K,
    ): TypedEventEmitter<TBuses[K]> => {
        let existing = buses.get(key);
        if (!existing) {
            existing = createEventEmitter<EventMap>(defaultOptions);
            buses.set(key, existing);
        }
        return existing as unknown as TypedEventEmitter<TBuses[K]>;
    };

    return {
        register<K extends keyof TBuses & string>(
            key: K,
            emitter?: TypedEventEmitter<TBuses[K]>,
        ): TypedEventEmitter<TBuses[K]> {
            const instance = emitter ?? createEventEmitter<TBuses[K]>(defaultOptions);
            buses.set(key, instance as unknown as TypedEventEmitter<EventMap>);
            return instance;
        },
        get: getOrCreate,
        has<K extends keyof TBuses & string>(key: K): boolean {
            return buses.has(key);
        },
        keys(): readonly (keyof TBuses & string)[] {
            return Array.from(buses.keys()) as Array<keyof TBuses & string>;
        },
        unregister<K extends keyof TBuses & string>(key: K): boolean {
            const existing = buses.get(key);
            if (!existing) return false;
            existing.clear();
            return buses.delete(key);
        },
        clear(): void {
            for (const bus of buses.values()) {
                bus.clear();
            }
            buses.clear();
        },
    };
}
