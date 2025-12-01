import type { Comment } from "~/types/docs";

interface CommentTooltipProps {
    comment: Comment | null;
    position: { x: number; y: number } | null;
}

export const CommentTooltip = ({ comment, position }: CommentTooltipProps) => {
    if (!comment || !position) return null;

    // Viewport collision detection
    const tooltipWidth = 320; // Increased width for better readability
    const tooltipHeight = 200; // Approximate max height
    const padding = 20;

    // Center the tooltip horizontally relative to the target element
    let left = position.x - (tooltipWidth / 2);
    let top = position.y + 10; // Reduced offset for closer feel

    // Check left edge
    if (left < padding) {
        left = padding;
    }

    // Check right edge
    if (typeof window !== 'undefined') {
        if (left + tooltipWidth > window.innerWidth - padding) {
            left = window.innerWidth - tooltipWidth - padding;
        }

        // Check bottom edge
        if (top + tooltipHeight > window.innerHeight - padding) {
            top = position.y - tooltipHeight - 10; // Flip to top with reduced offset
        }
    }

    const getTypeColor = (type: string) => {
        switch (type) {
            case 'improvement': return 'bg-blue-50 border-blue-200 text-blue-800';
            case 'typo': return 'bg-red-50 border-red-200 text-red-800';
            case 'praise': return 'bg-green-50 border-green-200 text-green-800';
            default: return 'bg-gray-50 border-gray-200 text-gray-800';
        }
    };

    const getTypeLabel = (type: string) => {
        return type.charAt(0).toUpperCase() + type.slice(1);
    };

    return (
        <div
            className="fixed z-50 bg-white border border-gray-200 shadow-xl rounded-xl p-4 w-80 text-sm pointer-events-none transition-all duration-200"
            style={{
                left,
                top,
            }}
        >
            <div className="flex justify-between items-start mb-3">
                <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900">{comment.author}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${getTypeColor(comment.type)}`}>
                        {getTypeLabel(comment.type)}
                    </span>
                </div>
                <span className="text-xs text-gray-400">
                    {new Date(comment.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
            </div>
            <div
                className="text-gray-700 prose prose-sm max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0"
                dangerouslySetInnerHTML={{ __html: comment.text }}
            />
        </div>
    );
};
