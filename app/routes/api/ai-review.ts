import type { Route } from "./+types/ai-review";
import { analyzeDocument } from "~/services/ai-service.server";

export const action = async ({ request }: Route.ActionArgs) => {
    const formData = await request.formData();
    const textContent = formData.get("textContent") as string;
    const agentId = formData.get("agentId") as any;

    if (!textContent) {
        return { comments: [], tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 }, errors: [] };
    }

    try {
        const result = await analyzeDocument(textContent, agentId);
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
