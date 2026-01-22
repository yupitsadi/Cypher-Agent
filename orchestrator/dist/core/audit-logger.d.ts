import { AuditLog, Finding } from '../types';
export interface PostgresConfig {
    connectionString: string;
    max?: number;
    idleTimeoutMillis?: number;
    connectionTimeoutMillis?: number;
}
export declare class AuditLogger {
    private pool;
    constructor(config: PostgresConfig);
    logAction(log: AuditLog): Promise<bigint>;
    getSessionLogs(sessionId: string, limit?: number): Promise<AuditLog[]>;
    createSession(sessionId: string, missionObjective: string, allowedTargets: string[]): Promise<void>;
    updateSessionPhase(sessionId: string, phase: string): Promise<void>;
    completeSession(sessionId: string): Promise<void>;
    saveFinding(finding: Finding): Promise<bigint>;
    getSessionFindings(sessionId: string, excludeFalsePositives?: boolean): Promise<Finding[]>;
    markFalsePositive(findingId: string): Promise<void>;
    saveReport(sessionId: string, reportType: string, format: string, filePath: string, fileSize: number, findingsCount: number, metadata: Record<string, unknown>): Promise<bigint>;
    private rowToAuditLog;
    private rowToFinding;
    healthCheck(): Promise<boolean>;
    close(): Promise<void>;
}
//# sourceMappingURL=audit-logger.d.ts.map