export interface Command<TResult = void> {
    readonly name?: string | undefined;
    execute(): Promise<TResult> | TResult;
    undo?(): Promise<void> | void;
}

export interface CommandInvoker {
    execute<TResult>(command: Command<TResult>): Promise<TResult>;
    undo(): Promise<boolean>;
    redo(): Promise<boolean>;
    readonly canUndo: boolean;
    readonly canRedo: boolean;
    readonly historySize: number;
    clear(): void;
}

export interface CreateCommandInvokerOptions {
    /** Maximum undoable commands kept in history (default: 100). */
    readonly maxHistory?: number;
}

/**
 * Functional Command Invoker with bounded undo/redo stacks.
 */
export function createCommandInvoker(
    options: CreateCommandInvokerOptions = {},
): CommandInvoker {
    const maxHistory = Math.max(1, options.maxHistory ?? 100);
    const undoStack: Command<unknown>[] = [];
    const redoStack: Command<unknown>[] = [];

    return {
        async execute<TResult>(command: Command<TResult>): Promise<TResult> {
            const result = await command.execute();
            if (typeof command.undo === "function") {
                undoStack.push(command as Command<unknown>);
                if (undoStack.length > maxHistory) {
                    undoStack.shift();
                }
                redoStack.length = 0;
            }
            return result;
        },
        async undo(): Promise<boolean> {
            const cmd = undoStack.pop();
            if (!cmd || typeof cmd.undo !== "function") {
                return false;
            }
            await cmd.undo();
            redoStack.push(cmd);
            return true;
        },
        async redo(): Promise<boolean> {
            const cmd = redoStack.pop();
            if (!cmd) {
                return false;
            }
            await cmd.execute();
            undoStack.push(cmd);
            return true;
        },
        get canUndo(): boolean {
            return undoStack.length > 0;
        },
        get canRedo(): boolean {
            return redoStack.length > 0;
        },
        get historySize(): number {
            return undoStack.length;
        },
        clear(): void {
            undoStack.length = 0;
            redoStack.length = 0;
        },
    };
}
