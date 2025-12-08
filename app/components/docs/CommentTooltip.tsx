import type { Comment } from "~/types/docs";

interface CommentTooltipProps {
    comment: Comment | null;
    targetRect: DOMRect | null;
    containerRef: React.RefObject<HTMLElement | null>;
}

export const CommentTooltip = ({ comment, targetRect, containerRef }: CommentTooltipProps) => {
    if (!comment || !targetRect || !containerRef.current) return null;

    // Viewport collision detection
    const tooltipWidth = 320;
    const tooltipHeight = 200; // Approximate max height
    const padding = 20;
    const gap = 10;

    // Default: Position below the element
    let left = targetRect.left + (targetRect.width / 2) - (tooltipWidth / 2);
    let top = targetRect.bottom + gap;

    // Viewport-aware flip logic
    // We need to check if the absolute position would render outside the viewport
    // But since we are absolute, we need to calculate the viewport relative position
    if (typeof window !== 'undefined') {
        const containerRect = containerRef.current.getBoundingClientRect();

        // Calculate where the tooltip would be in the viewport
        const viewportTop = containerRect.top + top;
        const viewportBottom = viewportTop + tooltipHeight;

        const spaceBelow = window.innerHeight - viewportBottom;
        const spaceAbove = containerRect.top + targetRect.top; // Space above the element in viewport

        // If hits bottom of viewport, flip to top
        if (viewportBottom > window.innerHeight - padding) {
            top = targetRect.top - tooltipHeight - gap;
        }

        // Horizontal clamping (relative to container)
        if (left < padding) {
            left = padding;
        } else if (left + tooltipWidth > containerRect.width - padding) {
            left = containerRect.width - tooltipWidth - padding;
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
            className="absolute z-50 bg-white border border-gray-200 shadow-xl rounded-xl p-4 w-80 text-sm pointer-events-none transition-all duration-200"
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
            <div className="space-y-3">
                <div
                    className="text-gray-700 prose prose-sm max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0 leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: comment.text }}
                />

                {comment.suggestion && (
                    <div className="bg-green-50 border border-green-100 rounded-lg p-2.5 mt-2">
                        <div className="text-[10px] uppercase font-bold text-green-700 mb-1 tracking-wide">Suggested Change</div>
                        <div
                            className="text-gray-800 text-sm font-medium"
                            dangerouslySetInnerHTML={{ __html: comment.suggestion }}
                        />
                    </div>
                )}
            </div>
        </div>
    );
};
