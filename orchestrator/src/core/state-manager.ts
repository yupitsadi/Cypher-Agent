import Redis from 'ioredis';
import { SessionContext, AuditLog } from '../types';
import { logger } from '../utils/logger';

export interface RedisConfig {
    host: string;
    port: number;
    password?: string;
    db?: number;
    keyPrefix?: string;
}

export class StateManager {
    private redis: Redis;
    private readonly keyPrefix: string;
    private readonly sessionTTL = 3600; // 1 hour

    constructor(config: RedisConfig) {
        this.redis = new Redis({
            host: config.host,
            port: config.port,
            password: config.password,
            db: config.db || 0,
            retryStrategy: (times) => {
                const delay = Math.min(times * 50, 2000);
                return delay;
            },
            maxRetriesPerRequest: 3,
        });

        this.keyPrefix = config.keyPrefix || 'sentinel:';

        this.redis.on('connect', () => {
            logger.info('Redis connected');
        });

        this.redis.on('error', (error) => {
            logger.error('Redis error', { error });
        });
    }

    // ============================================================================
    // Session Management
    // ============================================================================

    async createSession(context: SessionContext): Promise<void> {
        const key = this.getKey('session', context.sessionId);
        await this.redis.setex(
            key,
            this.sessionTTL,
            JSON.stringify(context)
        );
        logger.info('Session created', { sessionId: context.sessionId });
    }

    async getSession(sessionId: string): Promise<SessionContext | null> {
        const key = this.getKey('session', sessionId);
        const data = await this.redis.get(key);

        if (!data) {
            return null;
        }

        return JSON.parse(data) as SessionContext;
    }

    async updateSession(
        sessionId: string,
        updates: Partial<SessionContext>
    ): Promise<void> {
        const key = this.getKey('session', sessionId);
        const existing = await this.getSession(sessionId);

        if (!existing) {
            throw new Error(`Session not found: ${sessionId}`);
        }

        const updated = { ...existing, ...updates };
        await this.redis.setex(key, this.sessionTTL, JSON.stringify(updated));
    }

    async deleteSession(sessionId: string): Promise<void> {
        const key = this.getKey('session', sessionId);
        await this.redis.del(key);
        logger.info('Session deleted', { sessionId });
    }

    async extendSession(sessionId: string, ttl?: number): Promise<void> {
        const key = this.getKey('session', sessionId);
        await this.redis.expire(key, ttl || this.sessionTTL);
    }

    // ============================================================================
    // Rate Limiting
    // ============================================================================

    async checkRateLimit(
        sessionId: string,
        limit: number,
        window: number
    ): Promise<{ allowed: boolean; remaining: number }> {
        const key = this.getKey('ratelimit', sessionId);
        const current = await this.redis.incr(key);

        if (current === 1) {
            await this.redis.expire(key, window);
        }

        const allowed = current <= limit;
        const remaining = Math.max(0, limit - current);

        if (!allowed) {
            logger.warn('Rate limit exceeded', { sessionId, current, limit });
        }

        return { allowed, remaining };
    }

    // ============================================================================
    // Recent Audit Logs Cache (for OPA policy decisions)
    // ============================================================================

    async addAuditLog(log: AuditLog): Promise<void> {
        const key = this.getKey('audit', log.sessionId);
        const logData = JSON.stringify(log);

        // Add to sorted set with timestamp as score
        await this.redis.zadd(key, log.timestamp.getTime(), logData);

        // Keep only last hour of logs
        const oneHourAgo = Date.now() - 3600000;
        await this.redis.zremrangebyscore(key, 0, oneHourAgo);

        // Set expiry
        await this.redis.expire(key, 3600);
    }

    async getRecentAuditLogs(
        sessionId: string,
        minutes: number = 5
    ): Promise<AuditLog[]> {
        const key = this.getKey('audit', sessionId);
        const since = Date.now() - minutes * 60000;

        const logs = await this.redis.zrangebyscore(key, since, '+inf');
        return logs.map((log) => JSON.parse(log) as AuditLog);
    }

    // ============================================================================
    // Caching
    // ============================================================================

    async set(
        category: string,
        id: string,
        value: any,
        ttl?: number
    ): Promise<void> {
        const key = this.getKey(category, id);
        const data = JSON.stringify(value);

        if (ttl) {
            await this.redis.setex(key, ttl, data);
        } else {
            await this.redis.set(key, data);
        }
    }

    async get<T>(category: string, id: string): Promise<T | null> {
        const key = this.getKey(category, id);
        const data = await this.redis.get(key);

        if (!data) {
            return null;
        }

        return JSON.parse(data) as T;
    }

    async del(category: string, id: string): Promise<void> {
        const key = this.getKey(category, id);
        await this.redis.del(key);
    }

    // ============================================================================
    // Pub/Sub for real-time updates
    // ============================================================================

    async publish(channel: string, message: any): Promise<void> {
        await this.redis.publish(channel, JSON.stringify(message));
    }

    subscribe(channel: string, callback: (message: any) => void): void {
        const subscriber = this.redis.duplicate();

        subscriber.subscribe(channel, (err) => {
            if (err) {
                logger.error('Failed to subscribe', { error: err, channel });
            }
        });

        subscriber.on('message', (ch, message) => {
            if (ch === channel) {
                try {
                    const data = JSON.parse(message);
                    callback(data);
                } catch (error) {
                    logger.error('Failed to parse message', { error, message });
                }
            }
        });
    }

    // ============================================================================
    // Utilities
    // ============================================================================

    private getKey(category: string, id: string): string {
        return `${this.keyPrefix}${category}:${id}`;
    }

    async healthCheck(): Promise<boolean> {
        try {
            await this.redis.ping();
            return true;
        } catch (error) {
            logger.error('Redis health check failed', { error });
            return false;
        }
    }

    async close(): Promise<void> {
        await this.redis.quit();
        logger.info('Redis connection closed');
    }
}
