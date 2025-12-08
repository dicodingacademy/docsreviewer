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

        const getHighlightStyle = (comment: Comment) => {
            // Extract agent ID from author (e.g., "AI (TYPO)" -> "typo")
            const authorMatch = comment.author?.match(/\(([A-Z]+)\)/);
            const agentId = authorMatch ? authorMatch[1].toLowerCase() : '';

            // Subtle background highlights by agent/type
            switch (agentId) {
                case 'typo': return 'bg-red-100/70 border-b border-red-400';
                case 'eyd': return 'bg-red-100/60 border-b border-red-300';
                case 'tone': return 'bg-purple-100/70 border-b border-purple-400';
                case 'fact': return 'bg-orange-100/70 border-b border-orange-400';
                case 'structure': return 'bg-indigo-100/70 border-b border-indigo-400';
                case 'redundancy': return 'bg-amber-100/70 border-b border-amber-400';
                case 'bias': return 'bg-pink-100/70 border-b border-pink-400';
                default:
                    switch (comment.type) {
                        case 'typo': return 'bg-red-100/70 border-b border-red-400';
                        case 'improvement': return 'bg-blue-100/70 border-b border-blue-400';
                        case 'praise': return 'bg-green-100/70 border-b border-green-400';
                        default: return 'bg-yellow-100/70 border-b border-yellow-400';
                    }
            }
        };

        const highlightStyle = getHighlightStyle(comment);
        const highlightClass = `comment-highlight ${highlightStyle} rounded-sm cursor-pointer`;

        // Use a single wrapper span approach for consistent event handling
        try {
            // Try the simple approach first (same text node)
            if (range.startContainer === range.endContainer && range.startContainer.nodeType === Node.TEXT_NODE) {
                const span = document.createElement("span");
                span.className = highlightClass;
                span.dataset.commentId = comment.id;
                range.surroundContents(span);
                attachEvents(span, comment);
            } else {
                // Complex range - extract and wrap in a single span
                const content = range.extractContents();
                const wrapper = document.createElement("span");
                wrapper.className = highlightClass;
                wrapper.dataset.commentId = comment.id;

                // Append all content to the wrapper
                wrapper.appendChild(content);

                // Attach events to the wrapper (this ensures hover works on the entire highlighted area)
                attachEvents(wrapper, comment);

                // Insert the wrapper back into the document
                range.insertNode(wrapper);
            }
        } catch (e) {
            console.error("Failed to highlight range:", e);
        }
    };

    const attachEvents = (element: HTMLElement, comment: Comment) => {
        element.addEventListener('mouseenter', (e) => {
            // Stop propagation to prevent parent highlights from interfering
            e.stopPropagation();

            setActiveComment(comment);

            if (containerRef.current) {
                // Use currentTarget instead of target to get the correct element
                const targetRect = (e.currentTarget as HTMLElement).getBoundingClientRect();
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
        });

        element.addEventListener('mouseleave', (e) => {
            // Check if we're leaving to another highlight (nested case)
            const relatedTarget = e.relatedTarget as HTMLElement | null;

            // If moving to another comment-highlight, don't clear (let the other mouseenter handle it)
            if (relatedTarget?.closest?.('.comment-highlight')) {
                return;
            }

            setActiveComment(null);
            setActiveRect(null);
        });
    };

    // Helper to strip HTML tags from quote (AI sometimes includes them)
    const stripHtmlTags = (text: string): string => {
        return text
            .replace(/<[^>]*>/g, '') // Remove all HTML tags
            .replace(/&lt;/g, '<')   // Decode common entities
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .replace(/\s+/g, ' ')    // Normalize whitespace
            .trim();
    };

    // Main injection logic
    const injectComments = useCallback(() => {
        if (!rootRef.current || comments.length === 0) return;

        comments.forEach(comment => {
            // Re-calculate map every time because DOM changes
            const { nodeMap, fullText } = createVirtualTextMap(rootRef.current!);

            // Strip HTML tags from quote before searching
            const cleanQuote = stripHtmlTags(comment.quote);

            const range = findRange(fullText, nodeMap, cleanQuote, comment.occurrence);
            if (range) {
                highlightRange(range, comment);
            } else {
                console.warn(`Could not find quote: "${cleanQuote}" (original: "${comment.quote}") (occurrence ${comment.occurrence})`);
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
