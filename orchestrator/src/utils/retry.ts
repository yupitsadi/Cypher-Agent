import { RetryOptions } from '../types';
import { logger } from './logger';

export async function retryWithBackoff<T>(
    fn: () => Promise<T>,
    options: RetryOptions
): Promise<T> {
    const {
        maxAttempts,
        initialDelay,
        maxDelay,
        backoffMultiplier,
        retryableErrors = [],
    } = options;

    let lastError: Error | undefined;
    let delay = initialDelay;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error as Error;

            // Check if error is retryable
            const isRetryable =
                retryableErrors.length === 0 ||
                retryableErrors.some((pattern) =>
                    lastError?.message.includes(pattern)
                );

            if (!isRetryable) {
                logger.warn('Non-retryable error encountered', {
                    error: lastError.message,
                    attempt,
                });
                throw lastError;
            }

            if (attempt >= maxAttempts) {
                logger.error('Max retry attempts reached', {
                    attempts: maxAttempts,
                    error: lastError.message,
                });
                throw lastError;
            }

            // Calculate next delay with jitter
            const jitter = Math.random() * 0.3 * delay; // ±30% jitter
            const nextDelay = Math.min(delay * backoffMultiplier + jitter, maxDelay);

            logger.warn('Retrying after delay', {
                attempt,
                maxAttempts,
                delay: Math.round(delay),
                error: lastError.message,
            });

            await sleep(delay);
            delay = nextDelay;
        }
    }

    throw lastError!;
}

export function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export class CircuitBreaker {
    private failures = 0;
    private lastFailure: Date | null = null;
    private state: 'closed' | 'open' | 'half-open' = 'closed';

    constructor(
        private readonly threshold: number = 5,
        private readonly timeout: number = 60000 // 1 minute
    ) { }

    async execute<T>(fn: () => Promise<T>): Promise<T> {
        if (this.state === 'open') {
            if (this.shouldAttemptReset()) {
                this.state = 'half-open';
                logger.info('Circuit breaker: transitioning to half-open');
            } else {
                throw new Error('Circuit breaker is open');
            }
        }

        try {
            const result = await fn();
            this.onSuccess();
            return result;
        } catch (error) {
            this.onFailure();
            throw error;
        }
    }

    private onSuccess(): void {
        this.failures = 0;
        this.state = 'closed';
        logger.debug('Circuit breaker: reset to closed');
    }

    private onFailure(): void {
        this.failures++;
        this.lastFailure = new Date();

        if (this.failures >= this.threshold) {
            this.state = 'open';
            logger.warn('Circuit breaker: opened', { failures: this.failures });
        }
    }

    private shouldAttemptReset(): boolean {
        if (!this.lastFailure) {
            return true;
        }

        const timeSinceLastFailure = Date.now() - this.lastFailure.getTime();
        return timeSinceLastFailure >= this.timeout;
    }

    getState(): { state: string; failures: number; lastFailure: Date | null } {
        return {
            state: this.state,
            failures: this.failures,
            lastFailure: this.lastFailure,
        };
    }
}
