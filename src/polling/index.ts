export type PollOutcome = "active" | "waiting" | "live" | "stop";

export interface AdaptivePollerOptions {
    /** Interval while waiting for readiness or recovery (ms). Default: 5000. */
    readonly waitingIntervalMs?: number;
    /** Relaxed interval while active/live (ms). Default: 35000. */
    readonly activeIntervalMs?: number;
    /** Alias for `activeIntervalMs` for backwards compatibility. */
    readonly liveIntervalMs?: number;
    /** Base delay for exponential error backoff (ms). Default: 5000. */
    readonly errorBaseIntervalMs?: number;
    /** Maximum error backoff delay (ms). Default: 60000. */
    readonly maxBackoffMs?: number;
    /** Optional browser `Document` for automatic `visibilitychange` pause/resume. */
    readonly doc?: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener"> | null;
    /** Lightweight poll callback returning the next desired state. */
    readonly onTick: () => Promise<PollOutcome>;
    /** Notifies observers of the next scheduled delay in seconds (or null when paused/stopped). */
    readonly onNextDelayChange?: (seconds: number | null) => void;
}

/**
 * Low-power adaptive polling state machine with exponential error backoff,
 * in-flight deduplication, and optional Page Visibility API pause/resume.
 */
export class AdaptivePoller {
    private readonly waitingIntervalMs: number;
    private readonly activeIntervalMs: number;
    private readonly errorBaseIntervalMs: number;
    private readonly maxBackoffMs: number;
    private readonly doc: Pick<
        Document,
        "visibilityState" | "addEventListener" | "removeEventListener"
    > | null;
    private readonly onTick: () => Promise<PollOutcome>;
    private readonly onNextDelayChange?: (seconds: number | null) => void;

    private timer: ReturnType<typeof setTimeout> | null = null;
    private active = false;
    private destroyed = false;
    private inFlight = false;
    private activeTickGen: number | null = null;
    private generation = 0;
    private rerunRequested = false;
    private consecutiveErrors = 0;
    private listeningVisibility = false;

    private readonly handleVisibilityChange = (): void => {
        if (!this.active || this.destroyed) return;
        if (this.isHidden()) {
            this.clearTimer();
            this.onNextDelayChange?.(null);
            return;
        }
        this.triggerNow();
    };

    constructor(options: AdaptivePollerOptions) {
        this.waitingIntervalMs = options.waitingIntervalMs ?? 5_000;
        this.activeIntervalMs = options.activeIntervalMs ?? options.liveIntervalMs ?? 35_000;
        this.errorBaseIntervalMs = options.errorBaseIntervalMs ?? 5_000;
        this.maxBackoffMs = options.maxBackoffMs ?? 60_000;
        this.doc = options.doc ?? null;
        this.onTick = options.onTick;
        if (options.onNextDelayChange) {
            this.onNextDelayChange = options.onNextDelayChange;
        }
    }

    get isRunning(): boolean {
        return this.active && !this.destroyed;
    }

    start(immediate = true, initialState: Exclude<PollOutcome, "stop"> = "waiting"): void {
        if (this.destroyed) return;
        this.generation += 1;
        this.active = true;
        this.rerunRequested = false;
        this.consecutiveErrors = 0;
        this.clearTimer();
        this.attachVisibilityListener();

        if (this.isHidden()) {
            this.onNextDelayChange?.(null);
            return;
        }

        if (immediate) {
            if (this.inFlight) {
                this.rerunRequested = true;
            } else {
                void this.runTick();
            }
        } else {
            const delay =
                initialState === "active" || initialState === "live"
                    ? this.activeIntervalMs
                    : this.waitingIntervalMs;
            this.schedule(delay);
        }
    }

    triggerNow(): void {
        if (this.destroyed) return;
        this.active = true;
        this.consecutiveErrors = 0;
        this.attachVisibilityListener();
        this.clearTimer();

        if (this.inFlight) {
            this.rerunRequested = true;
            return;
        }

        void this.runTick();
    }

    switchToWaiting(immediate = true): void {
        if (this.destroyed) return;
        if (!this.active) {
            this.start(immediate, "waiting");
            return;
        }
        this.clearTimer();
        if (this.isHidden()) return;
        if (immediate) {
            this.triggerNow();
        } else {
            this.schedule(this.waitingIntervalMs);
        }
    }

    stop(): void {
        this.generation += 1;
        this.active = false;
        this.rerunRequested = false;
        this.consecutiveErrors = 0;
        this.clearTimer();
        this.detachVisibilityListener();
        this.onNextDelayChange?.(null);
    }

    destroy(): void {
        this.destroyed = true;
        this.stop();
    }

    private async runTick(): Promise<void> {
        if (!this.active || this.destroyed || this.isHidden()) return;
        if (this.inFlight) return;

        const gen = this.generation;
        this.clearTimer();
        this.inFlight = true;
        this.activeTickGen = gen;
        this.rerunRequested = false;

        try {
            const outcome = await this.onTick();
            if (gen !== this.generation || !this.active || this.destroyed) return;

            this.consecutiveErrors = 0;

            if (outcome === "stop") {
                this.stop();
                return;
            }

            if (this.isHidden()) {
                this.onNextDelayChange?.(null);
                return;
            }

            if (this.rerunRequested) {
                return;
            }

            const nextDelay =
                outcome === "active" || outcome === "live"
                    ? this.activeIntervalMs
                    : this.waitingIntervalMs;
            this.schedule(nextDelay);
        } catch {
            if (gen !== this.generation || !this.active || this.destroyed) return;

            this.consecutiveErrors += 1;
            if (this.rerunRequested || this.isHidden()) {
                return;
            }
            const backoffMs = Math.min(
                this.maxBackoffMs,
                this.errorBaseIntervalMs * Math.pow(2, this.consecutiveErrors - 1),
            );
            this.schedule(backoffMs);
        } finally {
            if (this.activeTickGen === gen) {
                this.inFlight = false;
                this.activeTickGen = null;
            }
            if (
                this.rerunRequested &&
                !this.inFlight &&
                this.active &&
                !this.destroyed &&
                !this.isHidden()
            ) {
                this.rerunRequested = false;
                void this.runTick();
            }
        }
    }

    private schedule(delayMs: number): void {
        this.clearTimer();
        if (!this.active || this.destroyed || this.isHidden()) return;
        this.onNextDelayChange?.(Math.max(1, Math.round(delayMs / 1000)));
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.runTick();
        }, delayMs);
    }

    private clearTimer(): void {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
    }

    private isHidden(): boolean {
        return this.doc?.visibilityState === "hidden";
    }

    private attachVisibilityListener(): void {
        if (!this.doc || this.listeningVisibility) return;
        this.doc.addEventListener("visibilitychange", this.handleVisibilityChange);
        this.listeningVisibility = true;
    }

    private detachVisibilityListener(): void {
        if (!this.doc || !this.listeningVisibility) return;
        this.doc.removeEventListener("visibilitychange", this.handleVisibilityChange);
        this.listeningVisibility = false;
    }
}
