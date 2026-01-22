import { GeminiClient } from '../core/gemini-client';
import { ExecutionPlan, SessionContext } from '../types';
export declare class PlannerAgent {
    private gemini;
    constructor(gemini: GeminiClient);
    /**
     * Create strategic plan based on mission objective
     */
    createPlan(context: SessionContext): Promise<ExecutionPlan>;
    private buildPlanningPrompt;
    private getPlanSchema;
}
//# sourceMappingURL=planner.d.ts.map