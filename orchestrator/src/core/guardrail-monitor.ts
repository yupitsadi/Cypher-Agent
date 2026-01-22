import { SessionContext, ToolExecution, GuardrailResult } from '../types';
import { StateManager } from './state-manager';
import { logger } from '../utils/logger';

export interface GuardrailConfig {
    opaUrl: string;
    maxRequestsPerMinute: number;
    enableTargetValidation: boolean;
    enableRateLimiting: boolean;
    enablePolicyChecks: boolean;
}

export class GuardrailMonitor {
    private stateManager: StateManager;
    private config: GuardrailConfig;

    constructor(stateManager: StateManager, config: GuardrailConfig) {
        this.stateManager = stateManager;
        this.config = config;
    }

    /**
     * Main guardrail validation - checks all rules before LLM/tool execution
     */
    async validateExecution(
        sessionId: string,
        execution: ToolExecution
    ): Promise<GuardrailResult> {
        logger.debug('Running guardrail validation', {
            sessionId,
            tool: execution.toolName,
            target: execution.target,
        });

        // Get session context
        const context = await this.stateManager.getSession(sessionId);
        if (!context) {
            return {
                allowed: false,
                reason: 'Session not found',
                blockedBy: 'session_validation',
            };
        }

        // Run all validation checks
        const checks = [
            () => this.validateTarget(execution.target, context),
            () => this.validateRateLimit(sessionId),
            () => this.validatePhaseProgression(execution.toolName, context),
            () => this.validatePermissions(execution.toolName, context),
        ];

        if (this.config.enablePolicyChecks) {
            checks.push(() => this.validateOPAPolicy(sessionId, execution));
        }

        for (const check of checks) {
            const result = await check();
            if (!result.allowed) {
                logger.warn('Guardrail blocked execution', {
                    sessionId,
                    tool: execution.toolName,
                    reason: result.reason,
                    blockedBy: result.blockedBy,
                });
                return result;
            }
        }

        logger.info('Guardrail validation passed', {
            sessionId,
            tool: execution.toolName,
        });

        return { allowed: true };
    }

    /**
     * Validate target is in whitelist
     */
    private validateTarget(
        target: string,
        context: SessionContext
    ): GuardrailResult {
        if (!this.config.enableTargetValidation) {
            return { allowed: true };
        }

        // Check against session whitelist
        const isAllowed = context.allowedTargets.some(
            (allowedTarget) =>
                target === allowedTarget ||
                target.startsWith(allowedTarget) ||
                this.isPrivateIP(target)
        );

        if (!isAllowed) {
            return {
                allowed: false,
                reason: `Target ${target} not in whitelist`,
                blockedBy: 'target_validation',
                metadata: { allowedTargets: context.allowedTargets },
            };
        }

        return { allowed: true };
    }

    /**
     * Check rate limiting
     */
    private async validateRateLimit(sessionId: string): Promise<GuardrailResult> {
        if (!this.config.enableRateLimiting) {
            return { allowed: true };
        }

        const { allowed, remaining } = await this.stateManager.checkRateLimit(
            sessionId,
            this.config.maxRequestsPerMinute,
            60 // 1 minute window
        );

        if (!allowed) {
            return {
                allowed: false,
                reason: `Rate limit exceeded (${this.config.maxRequestsPerMinute}/min)`,
                blockedBy: 'rate_limiter',
                metadata: { remaining },
            };
        }

        return { allowed: true, metadata: { remaining } };
    }

    /**
     * Validate tool is appropriate for current mission phase
     */
    private validatePhaseProgression(
        toolName: string,
        context: SessionContext
    ): GuardrailResult {
        const exploitationTools = ['metasploit', 'custom_exploit', 'sqlmap'];

        // Don't allow exploitation without reconnaissance
        if (exploitationTools.includes(toolName)) {
            if (context.currentPhase === 'reconnaissance') {
                return {
                    allowed: false,
                    reason: 'Cannot run exploitation tools during reconnaissance phase',
                    blockedBy: 'phase_validation',
                    metadata: { currentPhase: context.currentPhase },
                };
            }
        }

        return { allowed: true };
    }

    /**
     * Validate session has required permissions for tool
     */
    private validatePermissions(
        toolName: string,
        context: SessionContext
    ): GuardrailResult {
        // Check aggressive scan permission
        if (toolName === 'nmap' && context.permissions.aggressiveScansAllowed === false) {
            return {
                allowed: false,
                reason: 'Aggressive scans not allowed for this session',
                blockedBy: 'permission_check',
            };
        }

        // Check Metasploit permission
        if (toolName === 'metasploit' && !context.permissions.metasploitApproved) {
            return {
                allowed: false,
                reason: 'Metasploit not approved for this session',
                blockedBy: 'permission_check',
            };
        }

        // Check custom exploits permission
        if (toolName === 'custom_exploit' && !context.permissions.customExploitsAllowed) {
            return {
                allowed: false,
                reason: 'Custom exploits not allowed for this session',
                blockedBy: 'permission_check',
            };
        }

        // Check time restrictions
        if (context.permissions.timeRestrictions) {
            const currentHour = new Date().getHours();
            const { startHour, endHour } = context.permissions.timeRestrictions;

            if (currentHour < startHour || currentHour > endHour) {
                return {
                    allowed: false,
                    reason: `Outside allowed time window (${startHour}:00 - ${endHour}:00)`,
                    blockedBy: 'time_restriction',
                };
            }
        }

        return { allowed: true };
    }

    /**
     * Query OPA for policy decision
     */
    private async validateOPAPolicy(
        sessionId: string,
        execution: ToolExecution
    ): Promise<GuardrailResult> {
        try {
            const context = await this.stateManager.getSession(sessionId);
            const recentLogs = await this.stateManager.getRecentAuditLogs(sessionId, 5);

            const input = {
                session_id: sessionId,
                tool: execution.toolName,
                args: execution.args,
                session_history: {
                    allowed_targets: context?.allowedTargets || [],
                    aggressive_scan_approved: context?.permissions.aggressiveScansAllowed || false,
                    metasploit_approved: context?.permissions.metasploitApproved || false,
                    time_restrictions: context?.permissions.timeRestrictions,
                },
                recent_audit_logs: recentLogs.map((log) => ({
                    tool: log.toolName,
                    status: log.status,
                    timestamp: log.timestamp,
                })),
                timestamp: Date.now(),
            };

            const response = await fetch(`${this.config.opaUrl}/v1/data/sentinel/allow`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ input }),
            });

            if (!response.ok) {
                logger.error('OPA policy check failed', {
                    status: response.status,
                    statusText: response.statusText,
                });
                // Fail-safe: deny if OPA is unreachable
                return {
                    allowed: false,
                    reason: 'Policy engine unavailable',
                    blockedBy: 'opa_policy',
                };
            }

            const result = await response.json() as { result?: boolean; deny_rules?: string[] };
            const allowed = result.result === true;

            if (!allowed) {
                // Get denial reasons from OPA
                const denyRules = result.deny_rules || [];
                const reason = denyRules.join('; ') || 'Policy violation';

                return {
                    allowed: false,
                    reason,
                    blockedBy: 'opa_policy',
                    metadata: { denyRules },
                };
            }

            return { allowed: true };
        } catch (error) {
            logger.error('OPA policy check error', { error });
            // Fail-safe: deny on error
            return {
                allowed: false,
                reason: 'Policy check error',
                blockedBy: 'opa_policy',
            };
        }
    }

    /**
     * Check if target is a private IP/localhost
     */
    private isPrivateIP(target: string): boolean {
        const privateRanges = [
            '127.0.0.1',
            'localhost',
            '10.',
            '172.16.',
            '172.17.',
            '172.18.',
            '172.19.',
            '172.20.',
            '172.21.',
            '172.22.',
            '172.23.',
            '172.24.',
            '172.25.',
            '172.26.',
            '172.27.',
            '172.28.',
            '172.29.',
            '172.30.',
            '172.31.',
            '192.168.',
        ];

        return privateRanges.some((range) => target.startsWith(range));
    }
}
