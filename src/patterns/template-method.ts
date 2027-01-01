export interface TemplateMethodHooks<TInput, TPrepared, TRaw, TOutput> {
    /** Optional pre-processing or normalization step transforming `TInput` into `TPrepared`. */
    readonly prepare?: ((input: TInput) => Promise<TPrepared> | TPrepared) | undefined;
    /** Optional validation guard executed before `execute`; throw to abort. */
    readonly validate?: ((prepared: TPrepared) => Promise<void> | void) | undefined;
    /** Core customizable algorithm step. */
    readonly execute: (prepared: TPrepared) => Promise<TRaw> | TRaw;
    /** Optional post-processing step transforming `TRaw` into `TOutput`. */
    readonly format?: ((raw: TRaw, prepared: TPrepared) => Promise<TOutput> | TOutput) | undefined;
    /** Optional error recovery hook; return a fallback `TOutput` or rethrow. */
    readonly onError?: ((error: unknown, input: TInput) => Promise<TOutput> | TOutput) | undefined;
    /** Optional cleanup hook executed in `finally` regardless of outcome. */
    readonly after?: ((input: TInput) => Promise<void> | void) | undefined;
}

export interface RunnableTemplate<TInput, TOutput> {
    run(input: TInput): Promise<TOutput>;
}

export interface TemplateMethod<TInput, TPrepared, TRaw, TOutput>
    extends RunnableTemplate<TInput, TOutput> {
    extend(
        overrides: Partial<TemplateMethodHooks<TInput, TPrepared, TRaw, TOutput>>,
    ): TemplateMethod<TInput, TPrepared, TRaw, TOutput>;
}

/**
 * Functional Template Method defining an invariant lifecycle skeleton
 * (`prepare -> validate -> execute -> format`, with `onError` and `after`)
 * that callers can specialize via `.extend(overrides)` without class inheritance.
 */
export function createTemplateMethod<
    TInput,
    TOutput = TInput,
    TPrepared = TInput,
    TRaw = TOutput,
>(
    hooks: TemplateMethodHooks<TInput, TPrepared, TRaw, TOutput>,
): TemplateMethod<TInput, TPrepared, TRaw, TOutput> {
    return {
        async run(input: TInput): Promise<TOutput> {
            try {
                const prepared = hooks.prepare
                    ? await hooks.prepare(input)
                    : (input as unknown as TPrepared);
                if (hooks.validate) {
                    await hooks.validate(prepared);
                }
                const raw = await hooks.execute(prepared);
                return hooks.format
                    ? await hooks.format(raw, prepared)
                    : (raw as unknown as TOutput);
            } catch (error) {
                if (hooks.onError) {
                    return await hooks.onError(error, input);
                }
                throw error;
            } finally {
                if (hooks.after) {
                    await hooks.after(input);
                }
            }
        },
        extend(overrides) {
            return createTemplateMethod<TInput, TOutput, TPrepared, TRaw>({
                ...hooks,
                ...overrides,
            });
        },
    };
}

export interface CreateTemplateRegistryOptions {
    readonly allowOverwrite?: boolean | undefined;
}

export interface TemplateRegistry<TKey extends string, TInput, TOutput> {
    register(
        key: TKey,
        template: RunnableTemplate<TInput, TOutput>,
    ): TemplateRegistry<TKey, TInput, TOutput>;
    unregister(key: TKey): boolean;
    has(key: string): key is TKey;
    keys(): readonly TKey[];
    resolve(key: TKey): RunnableTemplate<TInput, TOutput>;
    run(key: TKey, input: TInput): Promise<TOutput>;
    clear(): void;
}

/**
 * Cross-file registry of named Template Method workflows sharing a common `(TInput) => Promise<TOutput>` contract.
 */
export function createTemplateRegistry<TKey extends string, TInput, TOutput>(
    initial: Partial<Record<TKey, RunnableTemplate<TInput, TOutput>>> = {},
    options: CreateTemplateRegistryOptions = {},
): TemplateRegistry<TKey, TInput, TOutput> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const templates = new Map<TKey, RunnableTemplate<TInput, TOutput>>();

    for (const [key, tpl] of Object.entries(initial) as Array<
        [TKey, RunnableTemplate<TInput, TOutput> | undefined]
    >) {
        if (tpl) {
            templates.set(key, tpl);
        }
    }

    const registry: TemplateRegistry<TKey, TInput, TOutput> = {
        register(key, template) {
            if (!allowOverwrite && templates.has(key)) {
                throw new Error(`Template method "${key}" is already registered`);
            }
            templates.set(key, template);
            return registry;
        },
        unregister(key) {
            return templates.delete(key);
        },
        has(key): key is TKey {
            return templates.has(key as TKey);
        },
        keys() {
            return Array.from(templates.keys());
        },
        resolve(key) {
            const found = templates.get(key);
            if (!found) {
                throw new Error(`No template method registered for key "${key}"`);
            }
            return found;
        },
        run(key, input) {
            return registry.resolve(key).run(input);
        },
        clear() {
            templates.clear();
        },
    };

    return registry;
}
