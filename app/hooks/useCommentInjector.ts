import { useEffect, useState, useCallback } from "react";
import type { Comment } from "~/types/docs";

interface NodeMapItem {
    node: Node;
    index: number; // Offset within the node
}

export const useCommentInjector = (
    rootRef: React.RefObject<HTMLElement | null>,
    containerRef: React.RefObject<HTMLElement | null>,
    comments: Comment[]
) => {
    const [activeComment, setActiveComment] = useState<Comment | null>(null);
    const [activeRect, setActiveRect] = useState<DOMRect | null>(null);

    // Helper to create a virtual text map
    const createVirtualTextMap = (root: HTMLElement) => {
        const nodeMap: NodeMapItem[] = [];
        let fullText = "";

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
        let currentNode = walker.nextNode();

        while (currentNode) {
            const textContent = currentNode.textContent || "";
            for (let i = 0; i < textContent.length; i++) {
                nodeMap.push({ node: currentNode, index: i });
            }
            fullText += textContent;
            currentNode = walker.nextNode();
        }

        return { nodeMap, fullText };
    };

    // Helper to find range for a quote with occurrence
    const findRange = (
        fullText: string,
        nodeMap: NodeMapItem[],
        quote: string,
        occurrence: number
    ): Range | null => {
        let searchIndex = 0;
        let foundIndex = -1;

        for (let i = 0; i < occurrence; i++) {
            foundIndex = fullText.indexOf(quote, searchIndex);
            if (foundIndex === -1) return null; // Not found enough times
            searchIndex = foundIndex + 1;
        }

        if (foundIndex === -1) return null;

        const startIndex = foundIndex;
        const endIndex = foundIndex + quote.length;

        // Map back to DOM nodes
        const startItem = nodeMap[startIndex];
        const endItem = nodeMap[endIndex - 1]; // Inclusive of last char

        if (!startItem || !endItem) return null;

        const range = document.createRange();
        range.setStart(startItem.node, startItem.index);
        range.setEnd(endItem.node, endItem.index + 1);

        return range;
    };

    // Helper to highlight a range safely
    const highlightRange = (range: Range, comment: Comment) => {
        const highlightId = `comment-${comment.id}`;

        const getHighlightColor = (comment: Comment) => {
            // Extract agent ID from author (e.g., "AI (TYPO)" -> "typo")
            const authorMatch = comment.author?.match(/\(([A-Z]+)\)/);
            const agentId = authorMatch ? authorMatch[1].toLowerCase() : '';

            // Agent-specific colors
            switch (agentId) {
                case 'typo': return 'bg-red-200/50 border-red-500';
                case 'tone': return 'bg-purple-200/50 border-purple-500';
                case 'fact': return 'bg-orange-200/50 border-orange-500';
                case 'eyd': return 'bg-cyan-200/50 border-cyan-500';
                case 'structure': return 'bg-indigo-200/50 border-indigo-500';
                case 'redundancy': return 'bg-amber-200/50 border-amber-500';
                case 'bias': return 'bg-pink-200/50 border-pink-500';
                default:
                    // Fallback to type-based coloring
                    switch (comment.type) {
                        case 'improvement': return 'bg-blue-200/50 border-blue-500';
                        case 'typo': return 'bg-red-200/50 border-red-500';
                        case 'praise': return 'bg-green-200/50 border-green-500';
                        default: return 'bg-yellow-200/50 border-yellow-500';
                    }
            }
        };

        const highlightClass = `comment-highlight ${getHighlightColor(comment)} border-b-2 cursor-pointer transition-colors hover:bg-opacity-70`;

        // Check if range is simple (same text node)
        if (range.startContainer === range.endContainer && range.startContainer.nodeType === Node.TEXT_NODE) {
            const span = document.createElement("span");
            span.className = highlightClass;
            span.dataset.commentId = comment.id;

            try {
                range.surroundContents(span);
                attachEvents(span, comment);
            } catch (e) {
                console.error("Failed to surround contents:", e);
            }
        } else {
            // Complex range (spanning multiple nodes)
            const content = range.extractContents();
            const fragment = document.createDocumentFragment();

            const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, null);
            let currentNode = walker.nextNode();

            // If no text nodes found by walker, try the content itself if it's a text node
            if (!currentNode && content.textContent) {
                const span = document.createElement("span");
                span.className = highlightClass;
                span.dataset.commentId = comment.id;
                span.textContent = content.textContent;
                attachEvents(span, comment);
                fragment.appendChild(span);
            } else {
                while (currentNode) {
                    const span = document.createElement("span");
                    span.className = highlightClass;
                    span.dataset.commentId = comment.id;
                    span.textContent = currentNode.textContent;
                    attachEvents(span, comment);

                    const parent = currentNode.parentNode;
                    if (parent) {
                        parent.replaceChild(span, currentNode);
                    }
                    currentNode = walker.nextNode();
                }
                fragment.appendChild(content); // Append the rest of the structure
            }

            range.insertNode(fragment);
        }
    };

    const attachEvents = (element: HTMLElement, comment: Comment) => {
        element.onmouseenter = (e) => {
            setActiveComment(comment);

            if (containerRef.current) {
                const targetRect = (e.target as HTMLElement).getBoundingClientRect();
                const containerRect = containerRef.current.getBoundingClientRect();

                // Calculate relative position
                const relativeRect = new DOMRect(
                    targetRect.left - containerRect.left,
                    targetRect.top - containerRect.top,
                    targetRect.width,
                    targetRect.height
                );
                setActiveRect(relativeRect);
            }
        };
        element.onmouseleave = () => {
            setActiveComment(null);
            setActiveRect(null);
        };
    };

    // Main injection logic
    const injectComments = useCallback(() => {
        if (!rootRef.current || comments.length === 0) return;

        comments.forEach(comment => {
            // Re-calculate map every time because DOM changes
            const { nodeMap, fullText } = createVirtualTextMap(rootRef.current!);

            const range = findRange(fullText, nodeMap, comment.quote, comment.occurrence);
            if (range) {
                highlightRange(range, comment);
            } else {
                console.warn(`Could not find quote: "${comment.quote}" (occurrence ${comment.occurrence})`);
            }
        });
    }, [rootRef, comments]);

    // Effect to trigger injection on mount/update
    useEffect(() => {
        if (rootRef.current) {
            // Small delay to ensure DOM is rendered
            setTimeout(() => {
                injectComments();
            }, 100);
        }
    }, [injectComments]);

    return { activeComment, activeRect, injectComments };
};
