import type { Comment } from "~/types/docs";

// Mock AI Service
export const analyzeDocument = async (text: string): Promise<Comment[]> => {
    // Simulate network delay
    await new Promise((resolve) => setTimeout(resolve, 1500));

    // Mock response based on simple keywords in the text
    const comments: Comment[] = [];

    if (text.includes("Project Proposal")) {
        comments.push({
            id: crypto.randomUUID(),
            author: "AI Reviewer",
            text: "Great title! Consider adding a subtitle for more context.",
            quote: "Project Proposal",
            occurrence: 1,
            timestamp: new Date().toISOString(),
        });
    }

    if (text.includes("seamless editing experience")) {
        comments.push({
            id: crypto.randomUUID(),
            author: "AI Reviewer",
            text: "This is a strong value proposition.",
            quote: "seamless editing experience",
            occurrence: 1,
            timestamp: new Date().toISOString(),
        });
    }

    // Add a generic one
    comments.push({
        id: crypto.randomUUID(),
        author: "AI Reviewer",
        text: "Check for passive voice in this section.",
        quote: "The goal is to create",
        occurrence: 1,
        timestamp: new Date().toISOString(),
    });

    return comments;
};
