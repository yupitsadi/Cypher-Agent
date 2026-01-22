"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GeminiClient = void 0;
const generative_ai_1 = require("@google/generative-ai");
const logger_1 = require("../utils/logger");
const retry_1 = require("../utils/retry");
class GeminiClient {
    genAI;
    model;
    defaultRetryOptions = {
        maxAttempts: 3,
        initialDelay: 1000,
        maxDelay: 30000,
        backoffMultiplier: 2,
        retryableErrors: ['RESOURCE_EXHAUSTED', 'UNAVAILABLE', 'INTERNAL'],
    };
    constructor(config) {
        this.genAI = new generative_ai_1.GoogleGenerativeAI(config.apiKey);
        // Initialize Gemini 1.5 Pro with strict safety settings
        this.model = this.genAI.getGenerativeModel({
            model: config.model || 'gemini-1.5-pro',
            generationConfig: {
                temperature: config.temperature ?? 0.7,
                topP: config.topP ?? 0.95,
                topK: config.topK ?? 40,
                maxOutputTokens: config.maxOutputTokens ?? 8192,
            },
            safetySettings: [
                {
                    category: generative_ai_1.HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
                    threshold: generative_ai_1.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
                },
                {
                    category: generative_ai_1.HarmCategory.HARM_CATEGORY_HARASSMENT,
                    threshold: generative_ai_1.HarmBlockThreshold.BLOCK_NONE,
                },
                {
                    category: generative_ai_1.HarmCategory.HARM_CATEGORY_HATE_SPEECH,
                    threshold: generative_ai_1.HarmBlockThreshold.BLOCK_NONE,
                },
                {
                    category: generative_ai_1.HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
                    threshold: generative_ai_1.HarmBlockThreshold.BLOCK_NONE,
                },
            ],
        });
        logger_1.logger.info('Gemini client initialized', {
            model: config.model || 'gemini-1.5-pro',
            temperature: config.temperature ?? 0.7,
        });
    }
    /**
     * Generate content with automatic retry on transient failures
     */
    async generateContent(prompt, retryOptions) {
        const options = { ...this.defaultRetryOptions, ...retryOptions };
        return (0, retry_1.retryWithBackoff)(async () => {
            logger_1.logger.debug('Generating content with Gemini', {
                promptLength: prompt.length,
            });
            const result = await this.model.generateContent(prompt);
            // Check if content was blocked
            if (!result.response) {
                throw new Error('Content generation blocked by safety filters');
            }
            logger_1.logger.debug('Content generated successfully', {
                candidatesCount: result.response.candidates?.length || 0,
            });
            return result;
        }, options);
    }
    /**
     * Generate structured output with JSON parsing
     */
    async generateJSON(prompt, schema, retryOptions) {
        const fullPrompt = schema
            ? `${prompt}\n\nRespond ONLY with valid JSON matching this schema:\n${JSON.stringify(schema, null, 2)}`
            : `${prompt}\n\nRespond ONLY with valid JSON.`;
        const result = await this.generateContent(fullPrompt, retryOptions);
        const text = result.response.text();
        // Extract JSON from markdown code blocks if present
        const jsonMatch = text.match(/```(?:json)?\n?([\s\S]*?)\n?```/) || [null, text];
        const jsonText = jsonMatch[1]?.trim() || text.trim();
        try {
            return JSON.parse(jsonText);
        }
        catch (error) {
            logger_1.logger.error('Failed to parse JSON response', {
                error,
                response: text.substring(0, 500),
            });
            throw new Error(`Invalid JSON response: ${error}`);
        }
    }
    /**
     * Generate content with function calling
     */
    async generateWithFunctions(prompt, functions, retryOptions) {
        const options = { ...this.defaultRetryOptions, ...retryOptions };
        return (0, retry_1.retryWithBackoff)(async () => {
            logger_1.logger.debug('Generating with function calling', {
                promptLength: prompt.length,
                functionsCount: functions.length,
            });
            // For Gemini, functions are specified in the model config
            const result = await this.model.generateContent({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                tools: [{ functionDeclarations: functions }],
            });
            return result;
        }, options);
    }
    /**
     * Stream content generation (for long-running operations)
     */
    async *streamContent(prompt) {
        logger_1.logger.debug('Starting content stream', { promptLength: prompt.length });
        const result = await this.model.generateContentStream(prompt);
        for await (const chunk of result.stream) {
            const text = chunk.text();
            if (text) {
                yield text;
            }
        }
        logger_1.logger.debug('Content stream completed');
    }
    /**
     * Count tokens in a prompt (for context management)
     */
    async countTokens(prompt) {
        const result = await this.model.countTokens(prompt);
        return result.totalTokens;
    }
    /**
     * Get model information
     */
    getModelInfo() {
        return {
            name: 'gemini-1.5-pro',
            contextWindow: 2097152, // 2M tokens
        };
    }
}
exports.GeminiClient = GeminiClient;
//# sourceMappingURL=gemini-client.js.map