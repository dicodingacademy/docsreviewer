import type { Comment } from "~/types/docs";

export const mockComments: Comment[] = [
    {
        id: "c1",
        author: "AI Reviewer",
        text: "Consider using a more engaging title.",
        quote: "Project Proposal: NextGen Docs",
        occurrence: 1,
        timestamp: "2024-05-25T09:00:00Z",
        type: "improvement",
    },
    {
        id: "c2",
        author: "Editor",
        text: "Is this color accessible?",
        quote: "NextGen Docs",
        occurrence: 1,
        timestamp: "2024-05-25T09:05:00Z",
        type: "other",
    },
    {
        id: "c3",
        author: "AI Reviewer",
        text: "This list item is a bit vague. Can you elaborate?",
        quote: "Advanced Formatting",
        occurrence: 1,
        timestamp: "2024-05-25T09:10:00Z",
        type: "improvement",
    },
    {
        id: "c4",
        author: "Project Manager",
        text: "Can we get a more specific date for this?",
        quote: "In Progress",
        occurrence: 1,
        timestamp: "2024-05-25T09:15:00Z",
        type: "other",
    },
];
