import type { Comment } from "~/types/docs";
import { X, AlertTriangle, MessageSquare, FileText, LayoutList, Recycle, Scale, Lightbulb, Check, Circle, type LucideIcon } from "lucide-react";

interface CommentTooltipProps {
    comment: Comment | null;
    targetRect: DOMRect | null;
    containerRef: React.RefObject<HTMLElement | null>;
    onDismiss?: (commentId: string) => void;
    onAccept?: (comment: Comment) => void;
}

export const CommentTooltip = ({
    comment,
    targetRect,
    containerRef,
    onDismiss,
    onAccept
}: CommentTooltipProps) => {
    if (!comment || !targetRect || !containerRef.current) return null;

    // Viewport collision detection
    const tooltipWidth = 320;
    const tooltipHeight = 200;
    const padding = 16;
    const gap = 8;

    // Default: Position below the element
    let left = targetRect.left + (targetRect.width / 2) - (tooltipWidth / 2);
    let top = targetRect.bottom + gap;

    if (typeof window !== 'undefined') {
        const containerRect = containerRef.current.getBoundingClientRect();
        const viewportTop = containerRect.top + top;
        const viewportBottom = viewportTop + tooltipHeight;

        if (viewportBottom > window.innerHeight - padding) {
            top = targetRect.top - tooltipHeight - gap;
        }

        if (left < padding) {
            left = padding;
        } else if (left + tooltipWidth > containerRect.width - padding) {
            left = containerRect.width - tooltipWidth - padding;
        }
    }

    // Get type config
    const getTypeConfig = (type: string, author: string) => {
        const authorMatch = author?.match(/\(([A-Z]+)\)/);
        const agentId = authorMatch ? authorMatch[1].toLowerCase() : '';

        const configs: Record<string, { variant: string; Icon: LucideIcon; label: string }> = {
            typo: { variant: 'destructive', Icon: X, label: 'Typo' },
            eyd: { variant: 'destructive', Icon: FileText, label: 'EYD' },
            tone: { variant: 'secondary', Icon: MessageSquare, label: 'Tone' },
            fact: { variant: 'warning', Icon: AlertTriangle, label: 'Fact Check' },
            structure: { variant: 'secondary', Icon: LayoutList, label: 'Structure' },
            redundancy: { variant: 'warning', Icon: Recycle, label: 'Redundancy' },
            bias: { variant: 'secondary', Icon: Scale, label: 'Bias' },
        };

        if (configs[agentId]) return configs[agentId];

        switch (type) {
            case 'typo': return { variant: 'destructive', Icon: X, label: 'Typo' };
            case 'improvement': return { variant: 'default', Icon: Lightbulb, label: 'Suggestion' };
            case 'praise': return { variant: 'success', Icon: Check, label: 'Great!' };
            default: return { variant: 'secondary', Icon: Circle, label: 'Note' };
        }
    };

    const typeConfig = getTypeConfig(comment.type, comment.author);

    // shadcn-style badge variants
    const getBadgeClasses = (variant: string) => {
        switch (variant) {
            case 'destructive':
                return 'bg-destructive/10 text-destructive border-destructive/20';
            case 'warning':
                return 'bg-orange-100 text-orange-700 border-orange-200';
            case 'success':
                return 'bg-green-100 text-green-700 border-green-200';
            case 'secondary':
                return 'bg-secondary text-secondary-foreground border-border';
            default:
                return 'bg-primary/10 text-primary border-primary/20';
        }
    };

    return (
        <div
            className="absolute z-50 w-80 animate-in fade-in-0 slide-in-from-top-2 duration-200"
            style={{ left, top }}
            onMouseEnter={(e) => e.stopPropagation()}
        >
            {/* shadcn Card style */}
            <div className="rounded-lg border bg-card text-card-foreground shadow-md">
                {/* Header */}
                <div className="flex items-center justify-between p-4 pb-2">
                    <div className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${getBadgeClasses(typeConfig.variant)}`}>
                        <typeConfig.Icon className="w-3 h-3" />
                        {typeConfig.label}
                    </div>
                    <button
                        onClick={() => onDismiss?.(comment.id)}
                        className="rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                    >
                        <X className="h-4 w-4" />
                        <span className="sr-only">Close</span>
                    </button>
                </div>

                {/* Content */}
                <div className="p-4 pt-2 space-y-3">
                    {/* Explanation */}
                    <p
                        className="text-sm text-muted-foreground leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: comment.text }}
                    />

                    {/* Suggestion box */}
                    {comment.suggestion && (
                        <div className="rounded-md border bg-muted/50 p-3">
                            <p className="text-xs font-medium text-muted-foreground mb-1.5">
                                Suggested fix
                            </p>
                            <p
                                className="text-sm font-medium text-foreground"
                                dangerouslySetInnerHTML={{ __html: comment.suggestion }}
                            />
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-2 p-4 pt-0">
                    <button
                        onClick={() => onDismiss?.(comment.id)}
                        className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-9 px-4"
                    >
                        Dismiss
                    </button>
                    {comment.suggestion && (
                        <button
                            onClick={() => onAccept?.(comment)}
                            className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4"
                        >
                            Accept
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};
