"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuditLogger = void 0;
const pg_1 = require("pg");
const logger_1 = require("../utils/logger");
class AuditLogger {
    pool;
    constructor(config) {
        this.pool = new pg_1.Pool({
            connectionString: config.connectionString,
            max: config.max || 20,
            idleTimeoutMillis: config.idleTimeoutMillis || 30000,
            connectionTimeoutMillis: config.connectionTimeoutMillis || 2000,
        });
        this.pool.on('error', (error) => {
            logger_1.logger.error('PostgreSQL pool error', { error });
        });
        logger_1.logger.info('PostgreSQL pool created');
    }
    // ============================================================================
    // Audit Logging
    // ============================================================================
    async logAction(log) {
        const client = await this.pool.connect();
        try {
            const result = await client.query(`INSERT INTO audit_logs 
         (session_id, timestamp, action_type, tool_name, target, args, result, status, error_message, duration_ms)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`, [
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
            ]);
            return BigInt(result.rows[0].id);
        }
        finally {
            client.release();
        }
    }
    async getSessionLogs(sessionId, limit = 100) {
        const client = await this.pool.connect();
        try {
            const result = await client.query(`SELECT * FROM audit_logs
         WHERE session_id = $1
         ORDER BY timestamp DESC
         LIMIT $2`, [sessionId, limit]);
            return result.rows.map(this.rowToAuditLog);
        }
        finally {
            client.release();
        }
    }
    // ============================================================================
    // Session Management
    // ============================================================================
    async createSession(sessionId, missionObjective, allowedTargets) {
        const client = await this.pool.connect();
        try {
            await client.query(`INSERT INTO sessions (session_id, status, mission_objective, current_phase, allowed_targets, metadata)
         VALUES ($1, 'active', $2, 'reconnaissance', $3, '{}')`, [sessionId, missionObjective, JSON.stringify(allowedTargets)]);
            logger_1.logger.info('Session created in database', { sessionId });
        }
        finally {
            client.release();
        }
    }
    async updateSessionPhase(sessionId, phase) {
        const client = await this.pool.connect();
        try {
            await client.query(`UPDATE sessions SET current_phase = $1, updated_at = NOW()
         WHERE session_id = $2`, [phase, sessionId]);
        }
        finally {
            client.release();
        }
    }
    async completeSession(sessionId) {
        const client = await this.pool.connect();
        try {
            await client.query(`UPDATE sessions SET status = 'completed', updated_at = NOW()
         WHERE session_id = $1`, [sessionId]);
            logger_1.logger.info('Session completed', { sessionId });
        }
        finally {
            client.release();
        }
    }
    // ============================================================================
    // Findings Management
    // ============================================================================
    async saveFinding(finding) {
        const client = await this.pool.connect();
        try {
            const result = await client.query(`INSERT INTO findings
         (session_id, discovered_at, tool_name, finding_type, severity, cvss_score, target, title, description, evidence, remediation, false_positive, validated)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id`, [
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
            ]);
            logger_1.logger.info('Finding saved', {
                findingId: result.rows[0].id,
                severity: finding.severity,
                title: finding.title,
            });
            return BigInt(result.rows[0].id);
        }
        finally {
            client.release();
        }
    }
    async getSessionFindings(sessionId, excludeFalsePositives = true) {
        const client = await this.pool.connect();
        try {
            const query = excludeFalsePositives
                ? `SELECT * FROM findings WHERE session_id = $1 AND false_positive = false ORDER BY discovered_at DESC`
                : `SELECT * FROM findings WHERE session_id = $1 ORDER BY discovered_at DESC`;
            const result = await client.query(query, [sessionId]);
            return result.rows.map(this.rowToFinding);
        }
        finally {
            client.release();
        }
    }
    async markFalsePositive(findingId) {
        const client = await this.pool.connect();
        try {
            await client.query(`UPDATE findings SET false_positive = true WHERE id = $1`, [findingId]);
        }
        finally {
            client.release();
        }
    }
    // ============================================================================
    // Reports
    // ============================================================================
    async saveReport(sessionId, reportType, format, filePath, fileSize, findingsCount, metadata) {
        const client = await this.pool.connect();
        try {
            const result = await client.query(`INSERT INTO reports
         (session_id, report_type, format, file_path, file_size_bytes, findings_count, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`, [
                sessionId,
                reportType,
                format,
                filePath,
                fileSize,
                findingsCount,
                JSON.stringify(metadata),
            ]);
            logger_1.logger.info('Report saved', {
                reportId: result.rows[0].id,
                format,
                findingsCount,
            });
            return BigInt(result.rows[0].id);
        }
        finally {
            client.release();
        }
    }
    // ============================================================================
    // Utilities
    // ============================================================================
    rowToAuditLog(row) {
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
    rowToFinding(row) {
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
    async healthCheck() {
        const client = await this.pool.connect();
        try {
            await client.query('SELECT 1');
            return true;
        }
        catch (error) {
            logger_1.logger.error('PostgreSQL health check failed', { error });
            return false;
        }
        finally {
            client.release();
        }
    }
    async close() {
        await this.pool.end();
        logger_1.logger.info('PostgreSQL pool closed');
    }
}
exports.AuditLogger = AuditLogger;
//# sourceMappingURL=audit-logger.js.map