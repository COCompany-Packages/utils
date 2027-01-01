export type ChainNext<TInput, TOutput> = (input: TInput) => Promise<TOutput> | TOutput;

export type ChainHandler<TInput, TOutput> = (
    input: TInput,
    next: ChainNext<TInput, TOutput>,
) => Promise<TOutput> | TOutput;

/**
 * Composes an ordered list of Chain of Responsibility handlers with optional fallback.
 * Any handler can short-circuit by returning directly without calling `next(input)`.
 */
export function createChain<TInput, TOutput>(
    handlers: readonly ChainHandler<TInput, TOutput>[],
    fallback?: (input: TInput) => Promise<TOutput> | TOutput,
): (input: TInput) => Promise<TOutput> {
    return async (initialInput: TInput): Promise<TOutput> => {
        const dispatch = async (index: number, currentInput: TInput): Promise<TOutput> => {
            const handler = handlers[index];
            if (!handler) {
                if (fallback) {
                    return fallback(currentInput);
                }
                throw new Error("Chain of Responsibility reached end without a matching handler");
            }
            return handler(currentInput, (nextInput) => dispatch(index + 1, nextInput));
        };
        return dispatch(0, initialInput);
    };
}

export interface ChainHandlerRegistrationOptions {
    /**
     * Execution priority (lower numbers run earlier; ties preserve registration order).
     * Defaults to `0`.
     */
    readonly priority?: number | undefined;
}

export interface CreateChainRegistryOptions<TInput, TOutput> {
    readonly fallback?: ((input: TInput) => Promise<TOutput> | TOutput) | undefined;
    readonly allowOverwrite?: boolean | undefined;
}

export interface ChainRegistry<TInput, TOutput> {
    register(
        id: string,
        handler: ChainHandler<TInput, TOutput>,
        options?: ChainHandlerRegistrationOptions,
    ): ChainRegistry<TInput, TOutput>;
    unregister(id: string): boolean;
    has(id: string): boolean;
    keys(): readonly string[];
    execute(input: TInput): Promise<TOutput>;
    clear(): void;
}

/**
 * Dynamic, priority-ordered Chain of Responsibility registry so multiple files
 * can register or remove handlers independently.
 */
export function createChainRegistry<TInput, TOutput>(
    options: CreateChainRegistryOptions<TInput, TOutput> = {},
): ChainRegistry<TInput, TOutput> {
    const allowOverwrite = options.allowOverwrite ?? true;
    interface RegisteredChainEntry {
        readonly id: string;
        readonly handler: ChainHandler<TInput, TOutput>;
        readonly priority: number;
        readonly order: number;
    }

    const entries = new Map<string, RegisteredChainEntry>();
    let sequence = 0;

    const sortedHandlers = (): ChainHandler<TInput, TOutput>[] =>
        Array.from(entries.values())
            .sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.order - b.order))
            .map((entry) => entry.handler);

    const registry: ChainRegistry<TInput, TOutput> = {
        register(id, handler, regOptions = {}) {
            if (!allowOverwrite && entries.has(id)) {
                throw new Error(`Chain handler "${id}" is already registered`);
            }
            const rawPriority = regOptions.priority ?? 0;
            const priority = Number.isFinite(rawPriority) ? rawPriority : 0;
            sequence += 1;
            entries.set(id, { id, handler, priority, order: sequence });
            return registry;
        },
        unregister(id) {
            return entries.delete(id);
        },
        has(id) {
            return entries.has(id);
        },
        keys() {
            return Array.from(entries.values())
                .sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.order - b.order))
                .map((entry) => entry.id);
        },
        execute(input) {
            return createChain(sortedHandlers(), options.fallback)(input);
        },
        clear() {
            entries.clear();
        },
    };

    return registry;
}
