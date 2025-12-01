import type { Comment } from "~/types/docs";

interface CommentTooltipProps {
    comment: Comment | null;
    position: { x: number; y: number } | null;
}

export const CommentTooltip = ({ comment, position }: CommentTooltipProps) => {
    if (!comment || !position) return null;

    return (
        <div
            className="fixed z-50 bg-white border border-gray-200 shadow-xl rounded-lg p-4 w-64 text-sm pointer-events-none transition-opacity duration-200"
            style={{
                left: position.x,
                top: position.y + 20, // Offset slightly below cursor
            }}
        >
            <div className="flex justify-between items-center mb-2">
                <span className="font-bold text-gray-800">{comment.author}</span>
                <span className="text-xs text-gray-500">
                    {new Date(comment.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
            </div>
            <p className="text-gray-700">{comment.text}</p>
        </div>
    );
};
