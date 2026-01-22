import { Review, SessionContext } from '../types';
import { GeminiClient } from '../core/gemini-client';
import { AuditLogger } from '../core/audit-logger';
export declare class ReviewerAgent {
    private gemini;
    private auditLogger;
    constructor(gemini: GeminiClient, auditLogger: AuditLogger);
    /**
     * Review findings and determine next steps
     */
    reviewFindings(sessionId: string, context: SessionContext): Promise<Review>;
    private buildReviewPrompt;
}
//# sourceMappingURL=reviewer.d.ts.map