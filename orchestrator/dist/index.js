"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.reviewer = exports.planner = exports.guardrail = exports.auditLogger = exports.stateManager = exports.gemini = void 0;
const express_1 = __importDefault(require("express"));
const dotenv_1 = __importDefault(require("dotenv"));
const gemini_client_1 = require("./core/gemini-client");
const state_manager_1 = require("./core/state-manager");
const audit_logger_1 = require("./core/audit-logger");
const guardrail_monitor_1 = require("./core/guardrail-monitor");
const planner_1 = require("./agents/planner");
const reviewer_1 = require("./agents/reviewer");
const logger_1 = require("./utils/logger");
// Load environment variables
dotenv_1.default.config();
const app = (0, express_1.default)();
app.use(express_1.default.json());
// Initialize components
let gemini;
let stateManager;
let auditLogger;
let guardrail;
let planner;
let reviewer;
function initializeServices() {
    // Gemini client
    exports.gemini = gemini = new gemini_client_1.GeminiClient({
        apiKey: process.env.GEMINI_API_KEY,
        temperature: 0.7,
    });
    // State manager (Redis)
    exports.stateManager = stateManager = new state_manager_1.StateManager({
        host: process.env.REDIS_HOST || 'redis',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD,
        keyPrefix: 'sentinel:',
    });
    // Audit logger (PostgreSQL)
    exports.auditLogger = auditLogger = new audit_logger_1.AuditLogger({
        connectionString: process.env.POSTGRES_URL,
    });
    // Guardrail monitor
    exports.guardrail = guardrail = new guardrail_monitor_1.GuardrailMonitor(stateManager, {
        opaUrl: process.env.OPA_URL || 'http://opa:8181',
        maxRequestsPerMinute: 10,
        enableTargetValidation: true,
        enableRateLimiting: true,
        enablePolicyChecks: true,
    });
    // Agents
    exports.planner = planner = new planner_1.PlannerAgent(gemini);
    exports.reviewer = reviewer = new reviewer_1.ReviewerAgent(gemini, auditLogger);
    logger_1.logger.info('All services initialized');
}
// ============================================================================
// Health Check Endpoint
// ============================================================================
app.get('/health', async (_req, res) => {
    try {
        const [redisHealthy, pgHealthy] = await Promise.all([
            stateManager?.healthCheck() ?? false,
            auditLogger?.healthCheck() ?? false,
        ]);
        const allHealthy = redisHealthy && pgHealthy;
        const status = {
            status: allHealthy ? 'healthy' : 'degraded',
            timestamp: new Date(),
            services: [
                {
                    name: 'redis',
                    status: redisHealthy ? 'healthy' : 'unhealthy',
                },
                {
                    name: 'postgresql',
                    status: pgHealthy ? 'healthy' : 'unhealthy',
                },
                {
                    name: 'gemini',
                    status: gemini ? 'healthy' : 'unhealthy',
                },
            ],
            uptime: process.uptime(),
        };
        res.status(allHealthy ? 200 : 503).json(status);
    }
    catch (error) {
        logger_1.logger.error('Health check failed', { error });
        res.status(503).json({
            status: 'unhealthy',
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});
// ============================================================================
// API Endpoints (Placeholder for Phase 1 Part 3)
// ============================================================================
app.post('/api/sessions', async (req, res) => {
    try {
        const { missionObjective, allowedTargets, permissions } = req.body;
        const sessionId = `session-${Date.now()}`;
        // Create session in Redis
        await stateManager.createSession({
            sessionId,
            missionObjective,
            currentPhase: 'reconnaissance',
            allowedTargets,
            startTime: new Date(),
            metadata: {},
            permissions: permissions || {
                aggressiveScansAllowed: false,
                metasploitApproved: false,
                customExploitsAllowed: false,
            },
        });
        // Create session in PostgreSQL
        await auditLogger.createSession(sessionId, missionObjective, allowedTargets);
        logger_1.logger.info('Session created', { sessionId });
        res.json({ sessionId, status: 'created' });
    }
    catch (error) {
        logger_1.logger.error('Failed to create session', { error });
        res.status(500).json({ error: 'Failed to create session' });
    }
});
app.get('/api/sessions/:sessionId', async (req, res) => {
    try {
        const { sessionId } = req.params;
        const session = await stateManager.getSession(sessionId);
        if (!session) {
            res.status(404).json({ error: 'Session not found' });
            return;
        }
        res.json(session);
    }
    catch (error) {
        logger_1.logger.error('Failed to get session', { error });
        res.status(500).json({ error: 'Failed to get session' });
    }
});
// ============================================================================
// Server Lifecycle
// ============================================================================
const PORT = process.env.PORT || 3000;
function startServer() {
    try {
        initializeServices();
        app.listen(PORT, () => {
            logger_1.logger.info(`Sentinel Orchestrator started on port ${PORT}`);
            logger_1.logger.info('Components initialized:', {
                gemini: !!gemini,
                redis: !!stateManager,
                postgresql: !!auditLogger,
                guardrail: !!guardrail,
                agents: { planner: !!planner, reviewer: !!reviewer },
            });
        });
    }
    catch (error) {
        logger_1.logger.error('Failed to start server', { error });
        process.exit(1);
    }
}
async function shutdown() {
    logger_1.logger.info('Shutting down gracefully...');
    await Promise.all([
        stateManager?.close(),
        auditLogger?.close(),
    ]);
    process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
// Start server
startServer();
//# sourceMappingURL=index.js.map