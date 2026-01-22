import { Pool } from 'pg';
import { AuditLog, Finding } from '../types';
import { logger } from '../utils/logger';

export interface PostgresConfig {
    connectionString: string;
    max?: number;
    idleTimeoutMillis?: number;
    connectionTimeoutMillis?: number;
}

export class AuditLogger {
    private pool: Pool;

    constructor(config: PostgresConfig) {
        this.pool = new Pool({
            connectionString: config.connectionString,
            max: config.max || 20,
            idleTimeoutMillis: config.idleTimeoutMillis || 30000,
            connectionTimeoutMillis: config.connectionTimeoutMillis || 2000,
        });

        this.pool.on('error', (error) => {
            logger.error('PostgreSQL pool error', { error });
        });

        logger.info('PostgreSQL pool created');
    }

    // ============================================================================
    // Audit Logging
    // ============================================================================

    async logAction(log: AuditLog): Promise<bigint> {
        const client = await this.pool.connect();

        try {
            const result = await client.query(
                `INSERT INTO audit_logs 
         (session_id, timestamp, action_type, tool_name, target, args, result, status, error_message, duration_ms)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
                [
                    log.sessionId,
                    log.timestamp,
                    log.actionType,
                    log.toolName,
                    log.target,
                    log.args ? JSON.stringify(log.args) : null,
                    log.result ? JSON.stringify(log.result) : null,
                    log.status,
                    log.errorMessage,
                    log.durationMs,
                ]
            );

            return BigInt(result.rows[0].id);
        } finally {
            client.release();
        }
    }

    async getSessionLogs(
        sessionId: string,
        limit: number = 100
    ): Promise<AuditLog[]> {
        const client = await this.pool.connect();

        try {
            const result = await client.query(
                `SELECT * FROM audit_logs
         WHERE session_id = $1
         ORDER BY timestamp DESC
         LIMIT $2`,
                [sessionId, limit]
            );

            return result.rows.map(this.rowToAuditLog);
        } finally {
            client.release();
        }
    }

    // ============================================================================
    // Session Management
    // ============================================================================

    async createSession(
        sessionId: string,
        missionObjective: string,
        allowedTargets: string[]
    ): Promise<void> {
        const client = await this.pool.connect();

        try {
            await client.query(
                `INSERT INTO sessions (session_id, status, mission_objective, current_phase, allowed_targets, metadata)
         VALUES ($1, 'active', $2, 'reconnaissance', $3, '{}')`,
                [sessionId, missionObjective, JSON.stringify(allowedTargets)]
            );

            logger.info('Session created in database', { sessionId });
        } finally {
            client.release();
        }
    }

    async updateSessionPhase(
        sessionId: string,
        phase: string
    ): Promise<void> {
        const client = await this.pool.connect();

        try {
            await client.query(
                `UPDATE sessions SET current_phase = $1, updated_at = NOW()
         WHERE session_id = $2`,
                [phase, sessionId]
            );
        } finally {
            client.release();
        }
    }

    async completeSession(sessionId: string): Promise<void> {
        const client = await this.pool.connect();

        try {
            await client.query(
                `UPDATE sessions SET status = 'completed', updated_at = NOW()
         WHERE session_id = $1`,
                [sessionId]
            );

            logger.info('Session completed', { sessionId });
        } finally {
            client.release();
        }
    }

    // ============================================================================
    // Findings Management
    // ============================================================================

    async saveFinding(finding: Finding): Promise<bigint> {
        const client = await this.pool.connect();

        try {
            const result = await client.query(
                `INSERT INTO findings
         (session_id, discovered_at, tool_name, finding_type, severity, cvss_score, target, title, description, evidence, remediation, false_positive, validated)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id`,
                [
                    finding.sessionId,
                    finding.discoveredAt,
                    finding.toolName,
                    finding.findingType,
                    finding.severity,
                    finding.cvssScore,
                    finding.target,
                    finding.title,
                    finding.description,
                    JSON.stringify(finding.evidence),
                    finding.remediation,
                    finding.falsePositive,
                    finding.validated,
                ]
            );

            logger.info('Finding saved', {
                findingId: result.rows[0].id,
                severity: finding.severity,
                title: finding.title,
            });

            return BigInt(result.rows[0].id);
        } finally {
            client.release();
        }
    }

    async getSessionFindings(
        sessionId: string,
        excludeFalsePositives: boolean = true
    ): Promise<Finding[]> {
        const client = await this.pool.connect();

        try {
            const query = excludeFalsePositives
                ? `SELECT * FROM findings WHERE session_id = $1 AND false_positive = false ORDER BY discovered_at DESC`
                : `SELECT * FROM findings WHERE session_id = $1 ORDER BY discovered_at DESC`;

            const result = await client.query(query, [sessionId]);

            return result.rows.map(this.rowToFinding);
        } finally {
            client.release();
        }
    }

    async markFalsePositive(findingId: string): Promise<void> {
        const client = await this.pool.connect();

        try {
            await client.query(
                `UPDATE findings SET false_positive = true WHERE id = $1`,
                [findingId]
            );
        } finally {
            client.release();
        }
    }

    // ============================================================================
    // Reports
    // ============================================================================

    async saveReport(
        sessionId: string,
        reportType: string,
        format: string,
        filePath: string,
        fileSize: number,
        findingsCount: number,
        metadata: Record<string, unknown>
    ): Promise<bigint> {
        const client = await this.pool.connect();

        try {
            const result = await client.query(
                `INSERT INTO reports
         (session_id, report_type, format, file_path, file_size_bytes, findings_count, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
                [
                    sessionId,
                    reportType,
                    format,
                    filePath,
                    fileSize,
                    findingsCount,
                    JSON.stringify(metadata),
                ]
            );

            logger.info('Report saved', {
                reportId: result.rows[0].id,
                format,
                findingsCount,
            });

            return BigInt(result.rows[0].id);
        } finally {
            client.release();
        }
    }

    // ============================================================================
    // Utilities
    // ============================================================================

    private rowToAuditLog(row: any): AuditLog {
        return {
            sessionId: row.session_id,
            timestamp: row.timestamp,
            actionType: row.action_type,
            toolName: row.tool_name,
            target: row.target,
            args: row.args,
            result: row.result,
            status: row.status,
            errorMessage: row.error_message,
            durationMs: row.duration_ms,
        };
    }

    private rowToFinding(row: any): Finding {
        return {
            id: row.id.toString(),
            sessionId: row.session_id,
            discoveredAt: row.discovered_at,
            toolName: row.tool_name,
            findingType: row.finding_type,
            severity: row.severity,
            cvssScore: row.cvss_score,
            target: row.target,
            title: row.title,
            description: row.description,
            evidence: row.evidence,
            remediation: row.remediation,
            falsePositive: row.false_positive,
            validated: row.validated,
        };
    }

    async healthCheck(): Promise<boolean> {
        const client = await this.pool.connect();

        try {
            await client.query('SELECT 1');
            return true;
        } catch (error) {
            logger.error('PostgreSQL health check failed', { error });
            return false;
        } finally {
            client.release();
        }
    }

    async close(): Promise<void> {
        await this.pool.end();
        logger.info('PostgreSQL pool closed');
    }
}
