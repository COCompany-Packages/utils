import { AppError, isAppError } from "../errors/index.js";
import { parsePaginationQuery, type PaginationParams, type ParsePaginationOptions } from "../pagination/index.js";

/**
 * Framework-agnostic HTTP exception payload compatible with NestJS `HttpException` responses.
 */
export interface NestHttpErrorBody {
    readonly statusCode: number;
    readonly error: string;
    readonly message: string;
    readonly details?: unknown;
    readonly correlationId?: string;
}

/**
 * Maps an `AppError` (or unknown error) to a structured HTTP payload suitable for
 * NestJS `ExceptionFilter` implementations without coupling to `@nestjs/common` at runtime.
 */
export function mapAppErrorToNestResponse(
    error: unknown,
    options: { readonly correlationId?: string; readonly exposeUnknown?: boolean } = {},
): NestHttpErrorBody {
    if (isAppError(error)) {
        return {
            statusCode: error.statusCode,
            error: error.code,
            message: error.message,
            ...(error.details !== undefined ? { details: error.details } : {}),
            ...(options.correlationId ? { correlationId: options.correlationId } : {}),
        };
    }

    const message =
        options.exposeUnknown && error instanceof Error && error.message
            ? error.message
            : "Internal server error";

    return {
        statusCode: 500,
        error: "INTERNAL_ERROR",
        message,
        ...(options.correlationId ? { correlationId: options.correlationId } : {}),
    };
}

/**
 * Structural NestJS `PipeTransform`-compatible pagination parser.
 */
export class PaginationQueryPipe {
    private readonly options: ParsePaginationOptions;

    constructor(options: ParsePaginationOptions = {}) {
        this.options = options;
    }

    transform(value: unknown): PaginationParams {
        if (typeof value !== "object" || value === null || Array.isArray(value)) {
            throw AppError.badRequest("Query parameters must be a plain object.");
        }
        return parsePaginationQuery(value as Record<string, unknown>, this.options);
    }
}
