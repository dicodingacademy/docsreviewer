// Gemini AI Provider
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import type { AIProviderConfig, AIProviderResponse, RawComment } from "./types";

const genAI = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || "",
});

const responseSchema: Schema = {
    type: Type.OBJECT,
    required: ["comments"],
    properties: {
        comments: {
            type: Type.ARRAY,
            description: "A list of comment objects.",
            items: {
                type: Type.OBJECT,
                required: ["text", "quote", "type"],
                properties: {
                    text: { type: Type.STRING, description: "The explanation or analysis of the issue." },
                    suggestion: { type: Type.STRING, description: "The specific HTML correction or improvement." },
                    quote: { type: Type.STRING },
                    occurrence: { type: Type.INTEGER },
                    type: {
                        type: Type.STRING,
                        enum: ["improvement", "typo", "praise", "other"]
                    },
                },
            },
        },
    },
};

export const isGeminiConfigured = (): boolean => {
    return !!process.env.GEMINI_API_KEY;
};

export const callGemini = async (
    config: AIProviderConfig,
    content: string
): Promise<AIProviderResponse> => {
    const result = await genAI.models.generateContent({
        model: config.model,
        config: {
            responseMimeType: 'application/json',
            responseSchema,
            systemInstruction: config.systemInstruction,
            maxOutputTokens: 20000,
        },
        contents: [{ role: 'user', parts: [{ text: content }] }],
    });

    // Safely extract text from candidates
    const responseText = result.candidates?.[0]?.content?.parts
        ?.map(part => part.text)
        .filter(Boolean)
        .join('') ?? '';

    // Track tokens
    const promptTokens = result.usageMetadata?.promptTokenCount || 0;
    const completionTokens = result.usageMetadata?.candidatesTokenCount || 0;

    if (!responseText) {
        return { comments: [], promptTokens, completionTokens };
    }

    // Parse response with fallback for truncated JSON
    let comments: RawComment[] = [];
    try {
        const parsed = JSON.parse(responseText);
        if (parsed.comments && Array.isArray(parsed.comments)) {
            comments = parsed.comments;
        }
    } catch (e) {
        console.warn('[Gemini] JSON parse failed, attempting to extract valid comments...');

        // Try to extract valid comment objects from truncated response
        try {
            // Find all complete comment objects using regex
            const commentMatches = responseText.matchAll(
                /\{"text"\s*:\s*"[^"]*"[^}]*"quote"\s*:\s*"[^"]*"[^}]*"type"\s*:\s*"[^"]*"[^}]*\}/g
            );

            for (const match of commentMatches) {
                try {
                    const parsed = JSON.parse(match[0]);
                    if (parsed.text && parsed.quote && parsed.type) {
                        comments.push(parsed as RawComment);
                    }
                } catch {
                    // Skip malformed object
                }
            }

            if (comments.length > 0) {
                console.log(`[Gemini] Recovered ${comments.length} comments from truncated response`);
            } else {
                console.error('[Gemini] Could not recover any comments from truncated response');
            }
        } catch (extractError) {
            console.error('[Gemini] Failed to extract comments:', extractError);
        }
    }

    return { comments, promptTokens, completionTokens };
};
