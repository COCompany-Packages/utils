import type { Unsubscribe } from "./observer.js";

export interface StateTransitionConfig<TState extends string, TContext> {
    readonly target: TState;
    readonly guard?: (context: Readonly<TContext>) => boolean;
    readonly action?: (context: TContext) => TContext | void;
}

export type TransitionTarget<TState extends string, TContext> =
    | TState
    | StateTransitionConfig<TState, TContext>;

export interface StateMachineConfig<
    TState extends string,
    TEvent extends string,
    TContext extends Record<string, unknown> = Record<string, unknown>,
> {
    readonly initial: TState;
    readonly context?: TContext;
    readonly transitions: Readonly<
        Record<TState, Partial<Record<TEvent, TransitionTarget<TState, TContext>>>>
    >;
}

export interface StateTransitionRecord<TState extends string, TEvent extends string> {
    readonly from: TState;
    readonly to: TState;
    readonly event: TEvent;
    readonly timestamp: Temporal.Instant;
}

export interface StateMachine<
    TState extends string,
    TEvent extends string,
    TContext extends Record<string, unknown> = Record<string, unknown>,
> {
    readonly state: TState;
    readonly context: Readonly<TContext>;
    readonly history: readonly StateTransitionRecord<TState, TEvent>[];
    can(event: TEvent): boolean;
    send(event: TEvent): { readonly changed: boolean; readonly state: TState; readonly context: Readonly<TContext> };
    subscribe(listener: (record: StateTransitionRecord<TState, TEvent>, context: Readonly<TContext>) => void): Unsubscribe;
    reset(): void;
}

/**
 * Strongly-typed functional Finite State Machine with guards, context actions,
 * `Temporal.Instant` transition history, and subscriptions.
 */
export function createStateMachine<
    TState extends string,
    TEvent extends string,
    TContext extends Record<string, unknown> = Record<string, unknown>,
>(
    config: StateMachineConfig<TState, TEvent, TContext>,
): StateMachine<TState, TEvent, TContext> {
    let currentState: TState = config.initial;
    let currentContext: TContext = { ...(config.context ?? ({} as TContext)) };
    const records: StateTransitionRecord<TState, TEvent>[] = [];
    const listeners = new Set<
        (record: StateTransitionRecord<TState, TEvent>, context: Readonly<TContext>) => void
    >();

    const resolveTransition = (event: TEvent): StateTransitionConfig<TState, TContext> | null => {
        if (!Object.hasOwn(config.transitions, currentState)) {
            return null;
        }
        const stateMap = config.transitions[currentState];
        if (!stateMap || !Object.hasOwn(stateMap, event)) {
            return null;
        }
        const raw = stateMap[event];
        if (!raw) {
            return null;
        }
        return typeof raw === "string"
            ? { target: raw as TState }
            : (raw as StateTransitionConfig<TState, TContext>);
    };

    return {
        get state(): TState {
            return currentState;
        },
        get context(): Readonly<TContext> {
            return currentContext;
        },
        get history(): readonly StateTransitionRecord<TState, TEvent>[] {
            return records;
        },
        can(event: TEvent): boolean {
            const transition = resolveTransition(event);
            if (!transition) return false;
            return transition.guard ? transition.guard(currentContext) : true;
        },
        send(event: TEvent) {
            const transition = resolveTransition(event);
            if (!transition || (transition.guard && !transition.guard(currentContext))) {
                return { changed: false, state: currentState, context: currentContext };
            }
            const from = currentState;
            const to = transition.target;
            if (transition.action) {
                const nextCtx = transition.action({ ...currentContext });
                if (nextCtx !== undefined) {
                    currentContext = nextCtx;
                }
            }
            currentState = to;
            const record: StateTransitionRecord<TState, TEvent> = {
                from,
                to,
                event,
                timestamp: Temporal.Now.instant(),
            };
            records.push(record);
            for (const listener of Array.from(listeners)) {
                listener(record, currentContext);
            }
            return { changed: true, state: currentState, context: currentContext };
        },
        subscribe(listener): Unsubscribe {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        reset(): void {
            currentState = config.initial;
            currentContext = { ...(config.context ?? ({} as TContext)) };
            records.length = 0;
        },
    };
}

export interface StateMachineSpec<
    TState extends string = string,
    TEvent extends string = string,
    TContext extends Record<string, unknown> = Record<string, unknown>,
> {
    readonly state: TState;
    readonly event: TEvent;
    readonly context: TContext;
}

export type StateMachineMap<T> = {
    readonly [K in keyof T]: StateMachineSpec;
};

export interface CreateStateMachineRegistryOptions {
    readonly allowOverwrite?: boolean | undefined;
}

export interface StateMachineRegistry<TMachines extends StateMachineMap<TMachines>> {
    register<K extends keyof TMachines & string>(
        key: K,
        config: StateMachineConfig<
            TMachines[K]["state"],
            TMachines[K]["event"],
            TMachines[K]["context"]
        >,
    ): StateMachineRegistry<TMachines>;
    create<K extends keyof TMachines & string>(
        key: K,
        overrides?: {
            readonly initial?: TMachines[K]["state"] | undefined;
            readonly context?: Partial<TMachines[K]["context"]> | undefined;
        },
    ): StateMachine<TMachines[K]["state"], TMachines[K]["event"], TMachines[K]["context"]>;
    has<K extends keyof TMachines & string>(key: K): boolean;
    keys(): readonly (keyof TMachines & string)[];
    unregister<K extends keyof TMachines & string>(key: K): boolean;
    clear(): void;
}

/**
 * Cross-file registry of reusable `StateMachineConfig` blueprints so any module
 * can instantiate independent state machines for entities (orders, tickets, jobs).
 */
export function createStateMachineRegistry<
    TMachines extends StateMachineMap<TMachines>,
>(
    options: CreateStateMachineRegistryOptions = {},
): StateMachineRegistry<TMachines> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const blueprints = new Map<string, StateMachineConfig<string, string, Record<string, unknown>>>();

    const registry: StateMachineRegistry<TMachines> = {
        register<K extends keyof TMachines & string>(
            key: K,
            config: StateMachineConfig<
                TMachines[K]["state"],
                TMachines[K]["event"],
                TMachines[K]["context"]
            >,
        ) {
            if (!allowOverwrite && blueprints.has(key)) {
                throw new Error(`State machine "${key}" is already registered`);
            }
            blueprints.set(
                key,
                config as unknown as StateMachineConfig<string, string, Record<string, unknown>>,
            );
            return registry;
        },
        create<K extends keyof TMachines & string>(
            key: K,
            overrides?: {
                readonly initial?: TMachines[K]["state"] | undefined;
                readonly context?: Partial<TMachines[K]["context"]> | undefined;
            },
        ) {
            const config = blueprints.get(key);
            if (!config) {
                throw new Error(`No state machine blueprint registered for key "${key}"`);
            }
            const mergedConfig: StateMachineConfig<string, string, Record<string, unknown>> = {
                ...config,
                initial: overrides?.initial ?? config.initial,
                context: {
                    ...(config.context ?? {}),
                    ...(overrides?.context ?? {}),
                },
            };
            return createStateMachine(mergedConfig) as unknown as StateMachine<
                TMachines[K]["state"],
                TMachines[K]["event"],
                TMachines[K]["context"]
            >;
        },
        has<K extends keyof TMachines & string>(key: K): boolean {
            return blueprints.has(key);
        },
        keys(): readonly (keyof TMachines & string)[] {
            return Array.from(blueprints.keys()) as Array<keyof TMachines & string>;
        },
        unregister<K extends keyof TMachines & string>(key: K): boolean {
            return blueprints.delete(key);
        },
        clear(): void {
            blueprints.clear();
        },
    };

    return registry;
}
