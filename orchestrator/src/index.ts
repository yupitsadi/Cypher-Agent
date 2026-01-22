import express from 'express';
import dotenv from 'dotenv';
import { GeminiClient } from './core/gemini-client';
import { StateManager } from './core/state-manager';
import { AuditLogger } from './core/audit-logger';
import { GuardrailMonitor } from './core/guardrail-monitor';
import { PlannerAgent } from './agents/planner';
import { ReviewerAgent } from './agents/reviewer';
import { logger } from './utils/logger';
import { HealthStatus } from './types';

// Load environment variables
dotenv.config();

const app = express();
app.use(express.json());

// Initialize components
let gemini: GeminiClient;
let stateManager: StateManager;
let auditLogger: AuditLogger;
let guardrail: GuardrailMonitor;
let planner: PlannerAgent;
let reviewer: ReviewerAgent;

function initializeServices() {
    // Gemini client
    gemini = new GeminiClient({
        apiKey: process.env.GEMINI_API_KEY!,
        temperature: 0.7,
    });

    // State manager (Redis)
    stateManager = new StateManager({
        host: process.env.REDIS_HOST || 'redis',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD,
        keyPrefix: 'sentinel:',
    });

    // Audit logger (PostgreSQL)
    auditLogger = new AuditLogger({
        connectionString: process.env.POSTGRES_URL!,
    });

    // Guardrail monitor
    guardrail = new GuardrailMonitor(stateManager, {
        opaUrl: process.env.OPA_URL || 'http://opa:8181',
        maxRequestsPerMinute: 10,
        enableTargetValidation: true,
        enableRateLimiting: true,
        enablePolicyChecks: true,
    });

    // Agents
    planner = new PlannerAgent(gemini);
    reviewer = new ReviewerAgent(gemini, auditLogger);

    logger.info('All services initialized');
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

        const status: HealthStatus = {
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
    } catch (error) {
        logger.error('Health check failed', { error });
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

        logger.info('Session created', { sessionId });
        res.json({ sessionId, status: 'created' });
    } catch (error) {
        logger.error('Failed to create session', { error });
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
    } catch (error) {
        logger.error('Failed to get session', { error });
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
            logger.info(`Sentinel Orchestrator started on port ${PORT}`);
            logger.info('Components initialized:', {
                gemini: !!gemini,
                redis: !!stateManager,
                postgresql: !!auditLogger,
                guardrail: !!guardrail,
                agents: { planner: !!planner, reviewer: !!reviewer },
            });
        });
    } catch (error) {
        logger.error('Failed to start server', { error });
        process.exit(1);
    }
}

async function shutdown() {
    logger.info('Shutting down gracefully...');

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

export { gemini, stateManager, auditLogger, guardrail, planner, reviewer };
