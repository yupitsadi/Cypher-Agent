import { RetryOptions } from '../types';
export declare function retryWithBackoff<T>(fn: () => Promise<T>, options: RetryOptions): Promise<T>;
export declare function sleep(ms: number): Promise<void>;
export declare class CircuitBreaker {
    private readonly threshold;
    private readonly timeout;
    private failures;
    private lastFailure;
    private state;
    constructor(threshold?: number, timeout?: number);
    execute<T>(fn: () => Promise<T>): Promise<T>;
    private onSuccess;
    private onFailure;
    private shouldAttemptReset;
    getState(): {
        state: string;
        failures: number;
        lastFailure: Date | null;
    };
}
//# sourceMappingURL=retry.d.ts.map