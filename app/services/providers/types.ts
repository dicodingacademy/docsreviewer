// AI Provider Types

export type AIProvider = 'gemini' | 'openai';

// Available models per provider
export const PROVIDER_MODELS: Record<AIProvider, { id: string; name: string }[]> = {
    gemini: [
        { id: 'gemini-3-pro', name: 'Gemini 3 Pro' },
        { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro' },
        { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
        { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash Lite' },
    ],
    openai: [
        { id: 'gpt-4o-mini', name: 'GPT-4o Mini' },
        { id: 'gpt-4o', name: 'GPT-4o' },
        { id: 'gpt-4-turbo', name: 'GPT-4 Turbo' },
        { id: 'openai/gpt-oss-120b', name: 'GPT OSS 120B' },
    ],
};

export interface AIProviderConfig {
    model: string;
    systemInstruction: string;
}

export interface AIProviderResponse {
    comments: RawComment[];
    promptTokens: number;
    completionTokens: number;
}

export interface RawComment {
    text: string;
    suggestion?: string;
    quote: string;
    occurrence?: number;
    type: 'improvement' | 'typo' | 'praise' | 'other';
}

// JSON Schema for structured output (shared between providers)
export const COMMENT_SCHEMA = {
    type: 'object',
    required: ['comments'],
    properties: {
        comments: {
            type: 'array',
            description: 'A list of comment objects.',
            items: {
                type: 'object',
                required: ['text', 'quote', 'type'],
                properties: {
                    text: { type: 'string', description: 'The explanation or analysis of the issue.' },
                    suggestion: { type: 'string', description: 'The specific HTML correction or improvement.' },
                    quote: { type: 'string', description: 'The exact text from the document being commented on.' },
                    occurrence: { type: 'integer', description: 'Which occurrence of the quote (1-indexed).' },
                    type: {
                        type: 'string',
                        enum: ['improvement', 'typo', 'praise', 'other'],
                        description: 'The type of comment.'
                    },
                },
            },
        },
    },
} as const;
