import type { AppError } from "../errors/index.js";
import { ok, type Result } from "../result/index.js";
import { generateUuid } from "../string/index.js";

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

export type ParallelResults<T extends readonly Stage<never, unknown>[]> = {
    [K in keyof T]: StageOutput<T[K]>;
};

/**
 * Runs a tuple of stages concurrently preserving exact tuple return types.
 */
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

/**
 * Koa-style onion middleware composer with double-`next()` guard.
 */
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
