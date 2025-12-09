// OpenAI Provider
import OpenAI from "openai";
import type { AIProviderConfig, AIProviderResponse, RawComment, COMMENT_SCHEMA } from "./types";

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY || "",
});

export const isOpenAIConfigured = (): boolean => {
    return true;
};

export const callOpenAI = async (
    config: AIProviderConfig,
    content: string
): Promise<AIProviderResponse> => {
    const response = await openai.chat.completions.create({
        model: config.model,
        max_tokens: 20000,
        messages: [
            { role: "system", content: config.systemInstruction },
            { role: "user", content: content }
        ],
        response_format: {
            type: "json_schema",
            json_schema: {
                name: "document_comments",
                strict: true,
                schema: {
                    type: "object",
                    required: ["comments"],
                    additionalProperties: false,
                    properties: {
                        comments: {
                            type: "array",
                            items: {
                                type: "object",
                                required: ["text", "quote", "type"],
                                additionalProperties: false,
                                properties: {
                                    text: { type: "string" },
                                    suggestion: { type: ["string", "null"] },
                                    quote: { type: "string" },
                                    occurrence: { type: ["integer", "null"] },
                                    type: { type: "string", enum: ["improvement", "typo", "praise", "other"] },
                                },
                            },
                        },
                    },
                },
            },
        }
    });

    // Extract tokens
    const promptTokens = response.usage?.prompt_tokens || 0;
    const completionTokens = response.usage?.completion_tokens || 0;

    // Parse response
    const responseText = response.choices[0]?.message?.content || "";

    let comments: RawComment[] = [];
    try {
        const parsed = JSON.parse(responseText);
        if (parsed.comments && Array.isArray(parsed.comments)) {
            comments = parsed.comments.map((c: any) => ({
                text: c.text,
                suggestion: c.suggestion || undefined,
                quote: c.quote,
                occurrence: c.occurrence || undefined,
                type: c.type,
            }));
        }
    } catch (e) {
        console.error('[OpenAI] Failed to parse response:', e);
    }

    return { comments, promptTokens, completionTokens };
};
