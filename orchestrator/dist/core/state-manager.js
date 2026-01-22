"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StateManager = void 0;
const ioredis_1 = __importDefault(require("ioredis"));
const logger_1 = require("../utils/logger");
class StateManager {
    redis;
    keyPrefix;
    sessionTTL = 3600; // 1 hour
    constructor(config) {
        this.redis = new ioredis_1.default({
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
            logger_1.logger.info('Redis connected');
        });
        this.redis.on('error', (error) => {
            logger_1.logger.error('Redis error', { error });
        });
    }
    // ============================================================================
    // Session Management
    // ============================================================================
    async createSession(context) {
        const key = this.getKey('session', context.sessionId);
        await this.redis.setex(key, this.sessionTTL, JSON.stringify(context));
        logger_1.logger.info('Session created', { sessionId: context.sessionId });
    }
    async getSession(sessionId) {
        const key = this.getKey('session', sessionId);
        const data = await this.redis.get(key);
        if (!data) {
            return null;
        }
        return JSON.parse(data);
    }
    async updateSession(sessionId, updates) {
        const key = this.getKey('session', sessionId);
        const existing = await this.getSession(sessionId);
        if (!existing) {
            throw new Error(`Session not found: ${sessionId}`);
        }
        const updated = { ...existing, ...updates };
        await this.redis.setex(key, this.sessionTTL, JSON.stringify(updated));
    }
    async deleteSession(sessionId) {
        const key = this.getKey('session', sessionId);
        await this.redis.del(key);
        logger_1.logger.info('Session deleted', { sessionId });
    }
    async extendSession(sessionId, ttl) {
        const key = this.getKey('session', sessionId);
        await this.redis.expire(key, ttl || this.sessionTTL);
    }
    // ============================================================================
    // Rate Limiting
    // ============================================================================
    async checkRateLimit(sessionId, limit, window) {
        const key = this.getKey('ratelimit', sessionId);
        const current = await this.redis.incr(key);
        if (current === 1) {
            await this.redis.expire(key, window);
        }
        const allowed = current <= limit;
        const remaining = Math.max(0, limit - current);
        if (!allowed) {
            logger_1.logger.warn('Rate limit exceeded', { sessionId, current, limit });
        }
        return { allowed, remaining };
    }
    // ============================================================================
    // Recent Audit Logs Cache (for OPA policy decisions)
    // ============================================================================
    async addAuditLog(log) {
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
    async getRecentAuditLogs(sessionId, minutes = 5) {
        const key = this.getKey('audit', sessionId);
        const since = Date.now() - minutes * 60000;
        const logs = await this.redis.zrangebyscore(key, since, '+inf');
        return logs.map((log) => JSON.parse(log));
    }
    // ============================================================================
    // Caching
    // ============================================================================
    async set(category, id, value, ttl) {
        const key = this.getKey(category, id);
        const data = JSON.stringify(value);
        if (ttl) {
            await this.redis.setex(key, ttl, data);
        }
        else {
            await this.redis.set(key, data);
        }
    }
    async get(category, id) {
        const key = this.getKey(category, id);
        const data = await this.redis.get(key);
        if (!data) {
            return null;
        }
        return JSON.parse(data);
    }
    async del(category, id) {
        const key = this.getKey(category, id);
        await this.redis.del(key);
    }
    // ============================================================================
    // Pub/Sub for real-time updates
    // ============================================================================
    async publish(channel, message) {
        await this.redis.publish(channel, JSON.stringify(message));
    }
    subscribe(channel, callback) {
        const subscriber = this.redis.duplicate();
        subscriber.subscribe(channel, (err) => {
            if (err) {
                logger_1.logger.error('Failed to subscribe', { error: err, channel });
            }
        });
        subscriber.on('message', (ch, message) => {
            if (ch === channel) {
                try {
                    const data = JSON.parse(message);
                    callback(data);
                }
                catch (error) {
                    logger_1.logger.error('Failed to parse message', { error, message });
                }
            }
        });
    }
    // ============================================================================
    // Utilities
    // ============================================================================
    getKey(category, id) {
        return `${this.keyPrefix}${category}:${id}`;
    }
    async healthCheck() {
        try {
            await this.redis.ping();
            return true;
        }
        catch (error) {
            logger_1.logger.error('Redis health check failed', { error });
            return false;
        }
    }
    async close() {
        await this.redis.quit();
        logger_1.logger.info('Redis connection closed');
    }
}
exports.StateManager = StateManager;
//# sourceMappingURL=state-manager.js.map