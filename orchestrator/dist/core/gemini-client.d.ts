import { GenerateContentResult } from '@google/generative-ai';
import { RetryOptions } from '../types';
export interface GeminiConfig {
    apiKey: string;
    model?: string;
    temperature?: number;
    topP?: number;
    topK?: number;
    maxOutputTokens?: number;
}
export declare class GeminiClient {
    private genAI;
    private model;
    private readonly defaultRetryOptions;
    constructor(config: GeminiConfig);
    /**
     * Generate content with automatic retry on transient failures
     */
    generateContent(prompt: string, retryOptions?: Partial<RetryOptions>): Promise<GenerateContentResult>;
    /**
     * Generate structured output with JSON parsing
     */
    generateJSON<T>(prompt: string, schema?: object, retryOptions?: Partial<RetryOptions>): Promise<T>;
    /**
     * Generate content with function calling
     */
    generateWithFunctions(prompt: string, functions: any[], retryOptions?: Partial<RetryOptions>): Promise<GenerateContentResult>;
    /**
     * Stream content generation (for long-running operations)
     */
    streamContent(prompt: string): AsyncGenerator<string, void, unknown>;
    /**
     * Count tokens in a prompt (for context management)
     */
    countTokens(prompt: string): Promise<number>;
    /**
     * Get model information
     */
    getModelInfo(): {
        name: string;
        contextWindow: number;
    };
}
//# sourceMappingURL=gemini-client.d.ts.map