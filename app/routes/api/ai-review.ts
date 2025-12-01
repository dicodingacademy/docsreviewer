import type { Route } from "./+types/ai-review";
import { analyzeDocument } from "~/services/ai-service.server";

export const action = async ({ request }: Route.ActionArgs) => {
    const formData = await request.formData();
    const textContent = formData.get("textContent") as string;

    if (!textContent) {
        return { comments: [] };
    }

    try {
        const comments = await analyzeDocument(textContent);
        return { comments };
    } catch (error) {
        console.error("AI Review Action Error:", error);
        return { error: "Failed to analyze document" };
    }
};
