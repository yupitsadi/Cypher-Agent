import { ToolExecution, GuardrailResult } from '../types';
import { StateManager } from './state-manager';
export interface GuardrailConfig {
    opaUrl: string;
    maxRequestsPerMinute: number;
    enableTargetValidation: boolean;
    enableRateLimiting: boolean;
    enablePolicyChecks: boolean;
}
export declare class GuardrailMonitor {
    private stateManager;
    private config;
    constructor(stateManager: StateManager, config: GuardrailConfig);
    /**
     * Main guardrail validation - checks all rules before LLM/tool execution
     */
    validateExecution(sessionId: string, execution: ToolExecution): Promise<GuardrailResult>;
    /**
     * Validate target is in whitelist
     */
    private validateTarget;
    /**
     * Check rate limiting
     */
    private validateRateLimit;
    /**
     * Validate tool is appropriate for current mission phase
     */
    private validatePhaseProgression;
    /**
     * Validate session has required permissions for tool
     */
    private validatePermissions;
    /**
     * Query OPA for policy decision
     */
    private validateOPAPolicy;
    /**
     * Check if target is a private IP/localhost
     */
    private isPrivateIP;
}
//# sourceMappingURL=guardrail-monitor.d.ts.map