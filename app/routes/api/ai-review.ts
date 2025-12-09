import type { Route } from "./+types/ai-review";
import { analyzeDocument } from "~/services/ai-service.server";
import type { AIProvider } from "~/services/providers/types";
import type { ReviewContext, TargetAudience, TonePreference } from "~/types/review-context";

export const action = async ({ request }: Route.ActionArgs) => {
    const formData = await request.formData();
    const textContent = formData.get("textContent") as string;
    const agentId = formData.get("agentId") as any;
    const provider = (formData.get("provider") as AIProvider) || 'gemini';
    const model = formData.get("model") as string | undefined;

    // Extract context options
    const targetAudience = (formData.get("targetAudience") as TargetAudience) || 'general';
    const tonePreference = (formData.get("tonePreference") as TonePreference) || 'professional';
    const customInstructions = formData.get("customInstructions") as string | undefined;

    const context: ReviewContext = {
        targetAudience,
        tonePreference,
        customInstructions: customInstructions || undefined,
    };

    if (!textContent) {
        return { comments: [], tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 }, errors: [] };
    }

    try {
        const result = await analyzeDocument(textContent, agentId, provider, model, context);
        return {
            comments: result.comments,
            tokenUsage: result.tokenUsage,
            errors: result.errors
        };
    } catch (error) {
        console.error("AI Review Action Error:", error);
        return { error: "Failed to analyze document", tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 }, errors: [] };
    }
};
