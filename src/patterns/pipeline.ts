import type { AppError } from "../errors/index.js";
import { toFiniteNonNegativeInt } from "../internal/index.js";
import { generateUuid } from "../string/index.js";
import { ok, type Result } from "./result.js";

export interface PipelineContext {
    readonly correlationId: string;
    readonly startedAtMs: number;
    readonly metadata: Record<string, unknown>;
}

export type Stage<TInput, TOutput> = (
    input: TInput,
    context: PipelineContext,
) => Promise<TOutput> | TOutput;

export type StageInput<S> = S extends Stage<infer I, unknown> ? I : never;
export type StageOutput<S> = S extends Stage<unknown, infer O> ? O : never;

export type ResultStage<TInput, TOutput, E = AppError> = (
    input: TInput,
    context: PipelineContext,
) => Promise<Result<TOutput, E>> | Result<TOutput, E>;

export type PipelineStepStatus = "pending" | "running" | "completed" | "error" | "skipped";

export interface NamedPipelineStage<TInput = unknown, TOutput = unknown> {
    readonly id: string;
    readonly label: string;
    readonly description?: string | undefined;
    readonly skip?: ((input: TInput, context: PipelineContext) => boolean) | undefined;
    readonly run: Stage<TInput, TOutput>;
}

export interface PipelineStepSnapshot {
    readonly id: string;
    readonly label: string;
    readonly description?: string | undefined;
    readonly status: PipelineStepStatus;
    readonly durationMs: number | null;
    readonly error?: string | undefined;
    readonly output?: unknown;
}

export interface PipelineExecutionHooks {
    readonly onStepUpdate?: (snapshot: PipelineStepSnapshot, index: number) => void;
}

/**
 * Strongly-typed immutable sequential async/sync stage pipeline.
 */
export class Pipeline<TInput, TOutput = TInput> {
    private readonly stages: readonly Stage<unknown, unknown>[];

    private constructor(stages: readonly Stage<unknown, unknown>[]) {
        this.stages = stages;
    }

    static create<TInput>(): Pipeline<TInput, TInput> {
        return new Pipeline<TInput, TInput>([]);
    }

    pipe<TNext>(stage: Stage<TOutput, TNext>): Pipeline<TInput, TNext> {
        return new Pipeline<TInput, TNext>([
            ...this.stages,
            stage as Stage<unknown, unknown>,
        ]);
    }

    async execute(
        input: TInput,
        contextInit?: Partial<PipelineContext>,
    ): Promise<TOutput> {
        const context: PipelineContext = {
            correlationId: contextInit?.correlationId ?? generateUuid(),
            startedAtMs: contextInit?.startedAtMs ?? Temporal.Now.instant().epochMilliseconds,
            metadata: { ...(contextInit?.metadata ?? {}) },
        };

        let current: unknown = input;
        for (const stage of this.stages) {
            current = await stage(current, context);
        }
        return current as TOutput;
    }
}

/** Functional alias for creating a new typed `Pipeline`. */
export function createPipeline<TInput>(): Pipeline<TInput, TInput> {
    return Pipeline.create<TInput>();
}

/**
 * Executes named pipeline stages sequentially while reporting real-time status,
 * `Temporal`-based duration, skipped states, and errors via `hooks.onStepUpdate`.
 */
export async function executeObservablePipeline<TInput, TOutput = unknown>(
    stages: readonly NamedPipelineStage<unknown, unknown>[],
    input: TInput,
    options?: {
        readonly contextInit?: Partial<PipelineContext>;
        readonly hooks?: PipelineExecutionHooks;
        readonly startFromIndex?: number;
    },
): Promise<{
    readonly ok: boolean;
    readonly value?: TOutput;
    readonly error?: unknown;
    readonly failedIndex?: number;
    readonly steps: readonly PipelineStepSnapshot[];
}> {
    const context: PipelineContext = {
        correlationId: options?.contextInit?.correlationId ?? generateUuid(),
        startedAtMs: options?.contextInit?.startedAtMs ?? Temporal.Now.instant().epochMilliseconds,
        metadata: { ...(options?.contextInit?.metadata ?? {}) },
    };

    const startIdx = toFiniteNonNegativeInt(options?.startFromIndex, 0);
    const steps: PipelineStepSnapshot[] = stages.map((s) => ({
        id: s.id,
        label: s.label,
        ...(s.description !== undefined ? { description: s.description } : {}),
        status: "pending",
        durationMs: null,
    }));

    let current: unknown = input;
    for (let i = startIdx; i < stages.length; i += 1) {
        const stage = stages[i]!;
        if (stage.skip?.(current, context)) {
            const skipped: PipelineStepSnapshot = {
                ...steps[i]!,
                status: "skipped",
                durationMs: 0,
            };
            steps[i] = skipped;
            options?.hooks?.onStepUpdate?.(skipped, i);
            continue;
        }

        const stepStart = Temporal.Now.instant().epochMilliseconds;
        const running: PipelineStepSnapshot = {
            ...steps[i]!,
            status: "running",
            durationMs: 0,
        };
        steps[i] = running;
        options?.hooks?.onStepUpdate?.(running, i);

        try {
            current = await stage.run(current, context);
            const completed: PipelineStepSnapshot = {
                ...steps[i]!,
                status: "completed",
                durationMs: Math.max(0, Temporal.Now.instant().epochMilliseconds - stepStart),
                output: current,
            };
            steps[i] = completed;
            options?.hooks?.onStepUpdate?.(completed, i);
        } catch (error) {
            const failed: PipelineStepSnapshot = {
                ...steps[i]!,
                status: "error",
                durationMs: Math.max(0, Temporal.Now.instant().epochMilliseconds - stepStart),
                error: error instanceof Error ? error.message : String(error),
            };
            steps[i] = failed;
            options?.hooks?.onStepUpdate?.(failed, i);
            return { ok: false, error, failedIndex: i, steps };
        }
    }

    return { ok: true, value: current as TOutput, steps };
}

/**
 * Railway-oriented immutable pipeline short-circuiting on the first `err(...)`.
 */
export class ResultPipeline<TInput, TOutput = TInput, E = AppError> {
    private readonly stages: readonly ResultStage<unknown, unknown, E>[];

    private constructor(stages: readonly ResultStage<unknown, unknown, E>[]) {
        this.stages = stages;
    }

    static create<TInput, E = AppError>(): ResultPipeline<TInput, TInput, E> {
        return new ResultPipeline<TInput, TInput, E>([]);
    }

    pipe<TNext>(stage: ResultStage<TOutput, TNext, E>): ResultPipeline<TInput, TNext, E> {
        return new ResultPipeline<TInput, TNext, E>([
            ...this.stages,
            stage as ResultStage<unknown, unknown, E>,
        ]);
    }

    async execute(
        input: TInput,
        contextInit?: Partial<PipelineContext>,
    ): Promise<Result<TOutput, E>> {
        const context: PipelineContext = {
            correlationId: contextInit?.correlationId ?? generateUuid(),
            startedAtMs: contextInit?.startedAtMs ?? Temporal.Now.instant().epochMilliseconds,
            metadata: { ...(contextInit?.metadata ?? {}) },
        };

        let current: unknown = input;
        for (const stage of this.stages) {
            const outcome = await stage(current, context);
            if (!outcome.ok) {
                return outcome;
            }
            current = outcome.value;
        }

        return ok(current as TOutput);
    }
}

export function createResultPipeline<TInput, E = AppError>(): ResultPipeline<TInput, TInput, E> {
    return ResultPipeline.create<TInput, E>();
}

export type ParallelResults<T extends readonly Stage<never, unknown>[]> = {
    [K in keyof T]: StageOutput<T[K]>;
};

export async function runParallel<TInput, const TStages extends readonly Stage<TInput, unknown>[]>(
    input: TInput,
    stages: TStages,
    context?: PipelineContext,
): Promise<ParallelResults<TStages>> {
    const resolvedContext: PipelineContext = context ?? {
        correlationId: generateUuid(),
        startedAtMs: Temporal.Now.instant().epochMilliseconds,
        metadata: {},
    };
    const results = await Promise.all(stages.map((stage) => stage(input, resolvedContext)));
    return results as unknown as ParallelResults<TStages>;
}

export type Next = () => Promise<void>;
export type Middleware<TCtx> = (ctx: TCtx, next: Next) => Promise<void> | void;

export function compose<TCtx>(middlewares: readonly Middleware<TCtx>[]): Middleware<TCtx> {
    return async (ctx: TCtx, finalNext?: Next): Promise<void> => {
        let lastIndex = -1;

        async function dispatch(index: number): Promise<void> {
            if (index <= lastIndex) {
                throw new Error("next() called multiple times in middleware");
            }
            lastIndex = index;

            const fn = index === middlewares.length ? finalNext : middlewares[index];
            if (!fn) {
                return;
            }
            await fn(ctx, () => dispatch(index + 1));
        }

        await dispatch(0);
    };
}

export interface PipelineSpec<TInput = unknown, TOutput = unknown> {
    readonly input: TInput;
    readonly output: TOutput;
}

export type PipelineMap<T> = {
    readonly [K in keyof T]: PipelineSpec;
};

export interface CreatePipelineRegistryOptions {
    readonly allowOverwrite?: boolean | undefined;
}

export interface PipelineRegistry<TPipelines extends PipelineMap<TPipelines>> {
    register<K extends keyof TPipelines & string>(
        key: K,
        pipeline: Pipeline<TPipelines[K]["input"], TPipelines[K]["output"]>,
    ): PipelineRegistry<TPipelines>;
    get<K extends keyof TPipelines & string>(
        key: K,
    ): Pipeline<TPipelines[K]["input"], TPipelines[K]["output"]>;
    execute<K extends keyof TPipelines & string>(
        key: K,
        input: TPipelines[K]["input"],
        contextInit?: Partial<PipelineContext>,
    ): Promise<TPipelines[K]["output"]>;
    has<K extends keyof TPipelines & string>(key: K): boolean;
    keys(): readonly (keyof TPipelines & string)[];
    unregister<K extends keyof TPipelines & string>(key: K): boolean;
    clear(): void;
}

/**
 * Cross-file registry of named typed `Pipeline` instances so any module can execute
 * shared multi-stage workflows by key.
 */
export function createPipelineRegistry<TPipelines extends PipelineMap<TPipelines>>(
    options: CreatePipelineRegistryOptions = {},
): PipelineRegistry<TPipelines> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const pipelines = new Map<string, Pipeline<unknown, unknown>>();

    const registry: PipelineRegistry<TPipelines> = {
        register<K extends keyof TPipelines & string>(
            key: K,
            pipeline: Pipeline<TPipelines[K]["input"], TPipelines[K]["output"]>,
        ) {
            if (!allowOverwrite && pipelines.has(key)) {
                throw new Error(`Pipeline "${key}" is already registered`);
            }
            pipelines.set(key, pipeline as unknown as Pipeline<unknown, unknown>);
            return registry;
        },
        get<K extends keyof TPipelines & string>(
            key: K,
        ): Pipeline<TPipelines[K]["input"], TPipelines[K]["output"]> {
            const found = pipelines.get(key);
            if (!found) {
                throw new Error(`No pipeline registered for key "${key}"`);
            }
            return found as unknown as Pipeline<TPipelines[K]["input"], TPipelines[K]["output"]>;
        },
        execute<K extends keyof TPipelines & string>(
            key: K,
            input: TPipelines[K]["input"],
            contextInit?: Partial<PipelineContext>,
        ): Promise<TPipelines[K]["output"]> {
            return registry.get(key).execute(input, contextInit);
        },
        has<K extends keyof TPipelines & string>(key: K): boolean {
            return pipelines.has(key);
        },
        keys(): readonly (keyof TPipelines & string)[] {
            return Array.from(pipelines.keys()) as Array<keyof TPipelines & string>;
        },
        unregister<K extends keyof TPipelines & string>(key: K): boolean {
            return pipelines.delete(key);
        },
        clear(): void {
            pipelines.clear();
        },
    };

    return registry;
}
