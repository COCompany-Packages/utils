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
