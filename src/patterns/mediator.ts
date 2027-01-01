import { generateUuid } from "../string/index.js";
import type { Unsubscribe } from "./observer.js";
import { createEventEmitter, type TypedEventListener } from "./pubsub.js";

export interface MediatorRequestSpec<TReq = unknown, TRes = unknown> {
    readonly request: TReq;
    readonly response: TRes;
}

export type MediatorRequestMap<T> = {
    readonly [K in keyof T]: MediatorRequestSpec;
};

export type MediatorEventMap<T> = {
    readonly [K in keyof T]: unknown;
};

export interface MediatorContext {
    readonly key: string;
    readonly correlationId: string;
    readonly timestamp: Temporal.Instant;
    readonly metadata: Record<string, unknown>;
}

export interface MediatorSendOptions {
    readonly correlationId?: string | undefined;
    readonly metadata?: Record<string, unknown> | undefined;
}

export type MediatorHandler<TReq, TRes> = (
    request: TReq,
    context: MediatorContext,
) => Promise<TRes> | TRes;

export type MediatorMiddleware = (
    context: MediatorContext,
    request: unknown,
    next: () => Promise<unknown>,
) => Promise<unknown>;

export interface CreateMediatorOptions {
    /**
     * When `false`, registering a duplicate request handler throws an error.
     * Defaults to `false` to prevent accidental cross-file handler collisions.
     */
    readonly allowOverwrite?: boolean | undefined;
    /** Optional error handler for isolated notification/event listener failures. */
    readonly onEventError?: ((error: unknown, eventName: string) => void) | undefined;
}

export interface Mediator<
    TRequests extends MediatorRequestMap<TRequests>,
    TEvents extends MediatorEventMap<TEvents> = Record<string, never>,
> {
    register<K extends keyof TRequests & string>(
        key: K,
        handler: MediatorHandler<TRequests[K]["request"], TRequests[K]["response"]>,
    ): Unsubscribe;
    unregister<K extends keyof TRequests & string>(key: K): boolean;
    has<K extends keyof TRequests & string>(key: K): boolean;
    keys(): readonly (keyof TRequests & string)[];
    use(middleware: MediatorMiddleware): Unsubscribe;
    send<K extends keyof TRequests & string>(
        key: K,
        request: TRequests[K]["request"],
        options?: MediatorSendOptions,
    ): Promise<TRequests[K]["response"]>;
    on<K extends keyof TEvents & string>(
        event: K,
        listener: TypedEventListener<TEvents[K]>,
    ): Unsubscribe;
    once<K extends keyof TEvents & string>(
        event: K,
        listener: TypedEventListener<TEvents[K]>,
    ): Unsubscribe;
    off<K extends keyof TEvents & string>(
        event: K,
        listener: TypedEventListener<TEvents[K]>,
    ): void;
    publish<K extends keyof TEvents & string>(event: K, payload: TEvents[K]): Promise<void>;
    listenerCount<K extends keyof TEvents & string>(event: K): number;
    clear(): void;
}

/**
 * Strongly-typed Mediator coordinating decoupled 1-to-1 request/response handlers,
 * 1-to-N domain notifications, and composable request middleware across files.
 */
export function createMediator<
    TRequests extends MediatorRequestMap<TRequests>,
    TEvents extends MediatorEventMap<TEvents> = Record<string, never>,
>(options: CreateMediatorOptions = {}): Mediator<TRequests, TEvents> {
    const allowOverwrite = options.allowOverwrite ?? false;
    const handlers = new Map<string, MediatorHandler<unknown, unknown>>();
    const middlewares: MediatorMiddleware[] = [];
    const emitter = createEventEmitter<Record<string, unknown>>(
        options.onEventError ? { onError: options.onEventError } : {},
    );

    const mediator: Mediator<TRequests, TEvents> = {
        register<K extends keyof TRequests & string>(
            key: K,
            handler: MediatorHandler<TRequests[K]["request"], TRequests[K]["response"]>,
        ): Unsubscribe {
            if (!allowOverwrite && handlers.has(key)) {
                throw new Error(`Mediator handler already registered for request "${key}"`);
            }
            const wrapped = handler as MediatorHandler<unknown, unknown>;
            handlers.set(key, wrapped);
            return () => {
                if (handlers.get(key) === wrapped) {
                    handlers.delete(key);
                }
            };
        },
        unregister<K extends keyof TRequests & string>(key: K): boolean {
            return handlers.delete(key);
        },
        has<K extends keyof TRequests & string>(key: K): boolean {
            return handlers.has(key);
        },
        keys(): readonly (keyof TRequests & string)[] {
            return Array.from(handlers.keys()) as Array<keyof TRequests & string>;
        },
        use(middleware: MediatorMiddleware): Unsubscribe {
            middlewares.push(middleware);
            return () => {
                const idx = middlewares.indexOf(middleware);
                if (idx >= 0) {
                    middlewares.splice(idx, 1);
                }
            };
        },
        async send<K extends keyof TRequests & string>(
            key: K,
            request: TRequests[K]["request"],
            sendOptions: MediatorSendOptions = {},
        ): Promise<TRequests[K]["response"]> {
            const handler = handlers.get(key);
            if (!handler) {
                throw new Error(`No mediator handler registered for request "${key}"`);
            }
            const context: MediatorContext = {
                key,
                correlationId: sendOptions.correlationId ?? generateUuid(),
                timestamp: Temporal.Now.instant(),
                metadata: { ...(sendOptions.metadata ?? {}) },
            };

            const snapshot = [...middlewares];
            let lastIndex = -1;
            const dispatch = async (index: number): Promise<unknown> => {
                if (index <= lastIndex) {
                    throw new Error("Mediator middleware called next() multiple times");
                }
                lastIndex = index;
                const mw = snapshot[index];
                if (!mw) {
                    return handler(request, context);
                }
                return mw(context, request, () => dispatch(index + 1));
            };

            return (await dispatch(0)) as TRequests[K]["response"];
        },
        on<K extends keyof TEvents & string>(
            event: K,
            listener: TypedEventListener<TEvents[K]>,
        ): Unsubscribe {
            return emitter.on(event, listener as TypedEventListener<unknown>);
        },
        once<K extends keyof TEvents & string>(
            event: K,
            listener: TypedEventListener<TEvents[K]>,
        ): Unsubscribe {
            return emitter.once(event, listener as TypedEventListener<unknown>);
        },
        off<K extends keyof TEvents & string>(
            event: K,
            listener: TypedEventListener<TEvents[K]>,
        ): void {
            emitter.off(event, listener as TypedEventListener<unknown>);
        },
        async publish<K extends keyof TEvents & string>(
            event: K,
            payload: TEvents[K],
        ): Promise<void> {
            await emitter.emitAsync(event, payload);
        },
        listenerCount<K extends keyof TEvents & string>(event: K): number {
            return emitter.listenerCount(event);
        },
        clear(): void {
            handlers.clear();
            middlewares.length = 0;
            emitter.clear();
        },
    };

    return mediator;
}
