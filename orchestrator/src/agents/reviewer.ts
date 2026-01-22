import { Review, Finding, SessionContext } from '../types';
import { GeminiClient } from '../core/gemini-client';
import { AuditLogger } from '../core/audit-logger';
import { logger } from '../utils/logger';

export class ReviewerAgent {
    private gemini: GeminiClient;
    private auditLogger: AuditLogger;

    constructor(gemini: GeminiClient, auditLogger: AuditLogger) {
        this.gemini = gemini;
        this.auditLogger = auditLogger;
    }

    /**
     * Review findings and determine next steps
     */
    async reviewFindings(
        sessionId: string,
        context: SessionContext
    ): Promise<Review> {
        logger.info('Reviewer: Analyzing findings', { sessionId });

        const findings = await this.auditLogger.getSessionFindings(sessionId);
        const prompt = this.buildReviewPrompt(context, findings);

        const review = await this.gemini.generateJSON<Review>(prompt);

        logger.info('Reviewer: Review completed', {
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

    private buildReviewPrompt(context: SessionContext, findings: Finding[]): string {
        return `You are a security analyst reviewing scanning results.

**Session**: ${context.sessionId}
**Phase**: ${context.currentPhase}
**Objective**: ${context.missionObjective}

**Findings (${findings.length} total)**:
${findings
                .map(
                    (f, i) =>
                        `${i + 1}. [${f.severity.toUpperCase()}] ${f.title} on ${f.target}
   Tool: ${f.toolName}
   Description: ${f.description.substring(0, 200)}...`
                )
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
