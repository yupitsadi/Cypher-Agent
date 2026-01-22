import { SessionContext, AuditLog } from '../types';
export interface RedisConfig {
    host: string;
    port: number;
    password?: string;
    db?: number;
    keyPrefix?: string;
}
export declare class StateManager {
    private redis;
    private readonly keyPrefix;
    private readonly sessionTTL;
    constructor(config: RedisConfig);
    createSession(context: SessionContext): Promise<void>;
    getSession(sessionId: string): Promise<SessionContext | null>;
    updateSession(sessionId: string, updates: Partial<SessionContext>): Promise<void>;
    deleteSession(sessionId: string): Promise<void>;
    extendSession(sessionId: string, ttl?: number): Promise<void>;
    checkRateLimit(sessionId: string, limit: number, window: number): Promise<{
        allowed: boolean;
        remaining: number;
    }>;
    addAuditLog(log: AuditLog): Promise<void>;
    getRecentAuditLogs(sessionId: string, minutes?: number): Promise<AuditLog[]>;
    set(category: string, id: string, value: any, ttl?: number): Promise<void>;
    get<T>(category: string, id: string): Promise<T | null>;
    del(category: string, id: string): Promise<void>;
    publish(channel: string, message: any): Promise<void>;
    subscribe(channel: string, callback: (message: any) => void): void;
    private getKey;
    healthCheck(): Promise<boolean>;
    close(): Promise<void>;
}
//# sourceMappingURL=state-manager.d.ts.map