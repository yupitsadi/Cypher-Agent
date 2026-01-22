"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReviewerAgent = void 0;
const logger_1 = require("../utils/logger");
class ReviewerAgent {
    gemini;
    auditLogger;
    constructor(gemini, auditLogger) {
        this.gemini = gemini;
        this.auditLogger = auditLogger;
    }
    /**
     * Review findings and determine next steps
     */
    async reviewFindings(sessionId, context) {
        logger_1.logger.info('Reviewer: Analyzing findings', { sessionId });
        const findings = await this.auditLogger.getSessionFindings(sessionId);
        const prompt = this.buildReviewPrompt(context, findings);
        const review = await this.gemini.generateJSON(prompt);
        logger_1.logger.info('Reviewer: Review completed', {
            sessionId,
            findingsCount: findings.length,
            riskScore: review.riskScore,
            missionComplete: review.missionComplete,
        });
        return {
            ...review,
            sessionId,
            findings,
            timestamp: new Date(),
        };
    }
    buildReviewPrompt(context, findings) {
        return `You are a security analyst reviewing scanning results.

**Session**: ${context.sessionId}
**Phase**: ${context.currentPhase}
**Objective**: ${context.missionObjective}

**Findings (${findings.length} total)**:
${findings
            .map((f, i) => `${i + 1}. [${f.severity.toUpperCase()}] ${f.title} on ${f.target}
   Tool: ${f.toolName}
   Description: ${f.description.substring(0, 200)}...`)
            .join('\n\n')}

Analyze these findings and provide:
1. **Risk Score** (0-100): Overall risk assessment
2. **Key Findings**: Top 3-5 most critical discoveries
3. **Next Steps**: Recommended actions (continue scanning, exploit vulnerabilities, or conclude)
4. **Mission Complete**: Boolean - should we stop here?

Consider:
- Severity distribution
- Exploitability
- Business impact
- Whether objectives are met`;
    }
}
exports.ReviewerAgent = ReviewerAgent;
//# sourceMappingURL=reviewer.js.map