// Type definitions for Sentinel-MCP Orchestrator

export interface SessionContext {
    sessionId: string;
    missionObjective: string;
    currentPhase: MissionPhase;
    allowedTargets: string[];
    startTime: Date;
    metadata: Record<string, unknown>;
    permissions: SessionPermissions;
}

export interface SessionPermissions {
    aggressiveScansAllowed: boolean;
    metasploitApproved: boolean;
    customExploitsAllowed: boolean;
    timeRestrictions?: TimeRestriction;
}

export interface TimeRestriction {
    startHour: number;
    endHour: number;
}

export type MissionPhase =
    | 'reconnaissance'
    | 'scanning'
    | 'enumeration'
    | 'exploitation'
    | 'post-exploitation'
    | 'reporting';

export interface ExecutionPlan {
    sessionId: string;
    phases: PlanPhase[];
    estimatedDuration: number;
    riskLevel: RiskLevel;
    createdAt: Date;
}

export interface PlanPhase {
    name: MissionPhase;
    description: string;
    tools: string[];
    targets: string[];
    expectedOutcome: string;
    dependencies: string[];
}

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface ToolExecution {
    toolName: string;
    target: string;
    args: Record<string, unknown>;
    sessionId: string;
    timestamp: Date;
}

export interface ToolResult {
    toolName: string;
    target: string;
    status: 'success' | 'error' | 'blocked';
    output?: string;
    findings?: Finding[];
    error?: string;
    duration: number;
}

export interface Finding {
    id: string;
    sessionId: string;
    discoveredAt: Date;
    toolName: string;
    findingType: string;
    severity: Severity;
    cvssScore?: number;
    target: string;
    title: string;
    description: string;
    evidence: Record<string, unknown>;
    remediation?: string;
    falsePositive: boolean;
    validated: boolean;
}

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export interface Review {
    sessionId: string;
    phase: MissionPhase;
    findings: Finding[];
    riskScore: number;
    keyFindings: string[];
    nextSteps: string[];
    missionComplete: boolean;
    timestamp: Date;
}

export interface GuardrailResult {
    allowed: boolean;
    reason?: string;
    blockedBy?: string;
    metadata?: Record<string, unknown>;
}

export interface RetryOptions {
    maxAttempts: number;
    initialDelay: number;
    maxDelay: number;
    backoffMultiplier: number;
    retryableErrors?: string[];
}

export interface CircuitBreakerState {
    state: 'closed' | 'open' | 'half-open';
    failures: number;
    lastFailure?: Date;
    nextAttempt?: Date;
}

export interface AuditLog {
    sessionId: string;
    timestamp: Date;
    actionType: string;
    toolName?: string;
    target?: string;
    args?: Record<string, unknown>;
    result?: Record<string, unknown>;
    status: 'success' | 'error' | 'blocked' | 'pending';
    errorMessage?: string;
    durationMs?: number;
}

export interface HealthStatus {
    status: 'healthy' | 'degraded' | 'unhealthy';
    timestamp: Date;
    services: ServiceHealth[];
    uptime: number;
}

export interface ServiceHealth {
    name: string;
    status: 'healthy' | 'unhealthy';
    latency?: number;
    error?: string;
}
