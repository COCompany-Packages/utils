import { isPlainObject } from "../object/index.js";

export type BaseErrorCode =
    | "BAD_REQUEST"
    | "VALIDATION_ERROR"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "CONFLICT"
    | "UNPROCESSABLE_ENTITY"
    | "PAYLOAD_TOO_LARGE"
    | "TOO_MANY_REQUESTS"
    | "SERVICE_UNAVAILABLE"
    | "INTERNAL_ERROR"
    | (string & {});

export interface AppErrorOptions {
    readonly details?: unknown;
    readonly cause?: unknown;
}

/**
 * Unified HTTP-aware application error combining the API (`code`, `details`, factories)
 * and Media Server (`statusCode`, clean Error semantics) implementations.
 */
export class AppError<TCode extends string = BaseErrorCode> extends Error {
    public readonly code: TCode;
    public readonly statusCode: number;
    public readonly details?: unknown;

    constructor(
        code: TCode,
        message: string,
        statusCode = 400,
        optionsOrDetails?: AppErrorOptions | unknown,
    ) {
        const isOptions =
            isPlainObject(optionsOrDetails) &&
            (Object.hasOwn(optionsOrDetails, "cause") || Object.hasOwn(optionsOrDetails, "details")) &&
            Object.keys(optionsOrDetails).every((k) => k === "cause" || k === "details");

        const cause = isOptions ? (optionsOrDetails as AppErrorOptions).cause : undefined;
        const details = isOptions
            ? (optionsOrDetails as AppErrorOptions).details
            : optionsOrDetails;

        super(message, cause !== undefined ? { cause } : undefined);
        this.name = "AppError";
        this.code = code;
        this.statusCode = statusCode;
        if (details !== undefined) {
            this.details = details;
        }
    }

    static badRequest(message: string, details?: unknown): AppError<"BAD_REQUEST"> {
        return new AppError("BAD_REQUEST", message, 400, { details });
    }

    static validation(message: string, details?: unknown): AppError<"VALIDATION_ERROR"> {
        return new AppError("VALIDATION_ERROR", message, 400, { details });
    }

    static unauthorized(message = "Authentication required"): AppError<"UNAUTHORIZED"> {
        return new AppError("UNAUTHORIZED", message, 401);
    }

    static forbidden(message = "Forbidden"): AppError<"FORBIDDEN"> {
        return new AppError("FORBIDDEN", message, 403);
    }

    static notFound(message = "Resource not found"): AppError<"NOT_FOUND"> {
        return new AppError("NOT_FOUND", message, 404);
    }

    static conflict(message: string, details?: unknown): AppError<"CONFLICT"> {
        return new AppError("CONFLICT", message, 409, { details });
    }

    static unprocessable(message: string, details?: unknown): AppError<"UNPROCESSABLE_ENTITY"> {
        return new AppError("UNPROCESSABLE_ENTITY", message, 422, { details });
    }

    static payloadTooLarge(message = "Payload too large"): AppError<"PAYLOAD_TOO_LARGE"> {
        return new AppError("PAYLOAD_TOO_LARGE", message, 413);
    }

    static tooManyRequests(message = "Too many requests"): AppError<"TOO_MANY_REQUESTS"> {
        return new AppError("TOO_MANY_REQUESTS", message, 429);
    }

    static serviceUnavailable(message = "Service unavailable"): AppError<"SERVICE_UNAVAILABLE"> {
        return new AppError("SERVICE_UNAVAILABLE", message, 503);
    }

    static internal(message = "Internal server error", cause?: unknown): AppError<"INTERNAL_ERROR"> {
        return new AppError("INTERNAL_ERROR", message, 500, { cause });
    }
}

export function isAppError(value: unknown): value is AppError {
    return value instanceof AppError;
}
