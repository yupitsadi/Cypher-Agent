"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlannerAgent = void 0;
const logger_1 = require("../utils/logger");
class PlannerAgent {
    gemini;
    constructor(gemini) {
        this.gemini = gemini;
    }
    /**
     * Create strategic plan based on mission objective
     */
    async createPlan(context) {
        logger_1.logger.info('Planner: Creating execution plan', {
            sessionId: context.sessionId,
            objective: context.missionObjective,
        });
        const prompt = this.buildPlanningPrompt(context);
        const schema = this.getPlanSchema();
        const plan = await this.gemini.generateJSON(prompt, schema);
        logger_1.logger.info('Planner: Plan created', {
            sessionId: context.sessionId,
            phasesCount: plan.phases.length,
            riskLevel: plan.riskLevel,
        });
        return {
            ...plan,
            sessionId: context.sessionId,
            createdAt: new Date(),
        };
    }
    buildPlanningPrompt(context) {
        return `You are a security testing AI agent creating an execution plan.

**Mission Objective**: ${context.missionObjective}

**Allowed Targets**: ${context.allowedTargets.join(', ')}

**Permissions**:
- Aggressive Scans: ${context.permissions.aggressiveScansAllowed ? 'YES' : 'NO'}
- Metasploit: ${context.permissions.metasploitApproved ? 'YES' : 'NO'}
- Custom Exploits: ${context.permissions.customExploitsAllowed ? 'YES' : 'NO'}

Create a phased execution plan following these security testing phases:
1. **Reconnaissance**: Passive information gathering
2. **Scanning**: Active scanning with nmap, nuclei
3. **Enumeration**: Detailed service enumeration
4. **Exploitation**: (Only if permitted) Attempt to exploit findings
5.** Post-Exploitation**: (Only if successful) Gather additional data
6. **Reporting**: Compile findings and generate report

For each phase, specify:
- Tools to use (nmap, nuclei, gobuster, etc.)
- Specific targets
- Expected outcomes
- Dependencies on previous phases

Estimate total duration in minutes and assess risk level (low/medium/high/critical).`;
    }
    getPlanSchema() {
        return {
            sessionId: 'string',
            phases: [
                {
                    name: 'string (reconnaissance|scanning|enumeration|exploitation|post-exploitation|reporting)',
                    description: 'string',
                    tools: ['string'],
                    targets: ['string'],
                    expectedOutcome: 'string',
                    dependencies: ['string'],
                },
            ],
            estimatedDuration: 'number',
            riskLevel: 'string (low|medium|high|critical)',
            createdAt: 'ISO date string',
        };
    }
}
exports.PlannerAgent = PlannerAgent;
//# sourceMappingURL=planner.js.map