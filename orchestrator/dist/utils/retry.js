"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CircuitBreaker = void 0;
exports.retryWithBackoff = retryWithBackoff;
exports.sleep = sleep;
const logger_1 = require("./logger");
async function retryWithBackoff(fn, options) {
    const { maxAttempts, initialDelay, maxDelay, backoffMultiplier, retryableErrors = [], } = options;
    let lastError;
    let delay = initialDelay;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await fn();
        }
        catch (error) {
            lastError = error;
            // Check if error is retryable
            const isRetryable = retryableErrors.length === 0 ||
                retryableErrors.some((pattern) => lastError?.message.includes(pattern));
            if (!isRetryable) {
                logger_1.logger.warn('Non-retryable error encountered', {
                    error: lastError.message,
                    attempt,
                });
                throw lastError;
            }
            if (attempt >= maxAttempts) {
                logger_1.logger.error('Max retry attempts reached', {
                    attempts: maxAttempts,
                    error: lastError.message,
                });
                throw lastError;
            }
            // Calculate next delay with jitter
            const jitter = Math.random() * 0.3 * delay; // ±30% jitter
            const nextDelay = Math.min(delay * backoffMultiplier + jitter, maxDelay);
            logger_1.logger.warn('Retrying after delay', {
                attempt,
                maxAttempts,
                delay: Math.round(delay),
                error: lastError.message,
            });
            await sleep(delay);
            delay = nextDelay;
        }
    }
    throw lastError;
}
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
class CircuitBreaker {
    threshold;
    timeout;
    failures = 0;
    lastFailure = null;
    state = 'closed';
    constructor(threshold = 5, timeout = 60000 // 1 minute
    ) {
        this.threshold = threshold;
        this.timeout = timeout;
    }
    async execute(fn) {
        if (this.state === 'open') {
            if (this.shouldAttemptReset()) {
                this.state = 'half-open';
                logger_1.logger.info('Circuit breaker: transitioning to half-open');
            }
            else {
                throw new Error('Circuit breaker is open');
            }
        }
        try {
            const result = await fn();
            this.onSuccess();
            return result;
        }
        catch (error) {
            this.onFailure();
            throw error;
        }
    }
    onSuccess() {
        this.failures = 0;
        this.state = 'closed';
        logger_1.logger.debug('Circuit breaker: reset to closed');
    }
    onFailure() {
        this.failures++;
        this.lastFailure = new Date();
        if (this.failures >= this.threshold) {
            this.state = 'open';
            logger_1.logger.warn('Circuit breaker: opened', { failures: this.failures });
        }
    }
    shouldAttemptReset() {
        if (!this.lastFailure) {
            return true;
        }
        const timeSinceLastFailure = Date.now() - this.lastFailure.getTime();
        return timeSinceLastFailure >= this.timeout;
    }
    getState() {
        return {
            state: this.state,
            failures: this.failures,
            lastFailure: this.lastFailure,
        };
    }
}
exports.CircuitBreaker = CircuitBreaker;
//# sourceMappingURL=retry.js.map