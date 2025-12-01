import React from "react";
import type { StructuralElement, List, InlineObject } from "~/types/docs";
import { ParagraphRenderer } from "./ParagraphRenderer";

interface ListRendererProps {
    items: StructuralElement[];
    lists?: { [key: string]: List };
    inlineObjects?: { [key: string]: InlineObject };
}

export const ListRenderer = ({ items, lists, inlineObjects }: ListRendererProps) => {
    if (items.length === 0) return null;

    // Helper to determine list tag and style
    const getListProperties = (listId: string, level: number) => {
        const list = lists?.[listId];
        const nestingLevel = list?.listProperties?.nestingLevels?.[level];
        const glyphType = nestingLevel?.glyphType || "DISC";
        const start = nestingLevel?.startNumber || 1;

        let Tag: "ul" | "ol" = "ul";
        let styleType = "disc";

        switch (glyphType) {
            case "DECIMAL":
            case "DECIMAL_PARENS":
            case "DECIMAL_PERIOD":
                Tag = "ol"; styleType = "decimal"; break;
            case "ALPHA":
            case "LOWER_ALPHA":
                Tag = "ol"; styleType = "lower-alpha"; break;
            case "UPPER_ALPHA":
                Tag = "ol"; styleType = "upper-alpha"; break;
            case "ROMAN":
            case "LOWER_ROMAN":
                Tag = "ol"; styleType = "lower-roman"; break;
            case "UPPER_ROMAN":
                Tag = "ol"; styleType = "upper-roman"; break;
            case "DISC": Tag = "ul"; styleType = "disc"; break;
            case "CIRCLE": Tag = "ul"; styleType = "circle"; break;
            case "SQUARE": Tag = "ul"; styleType = "square"; break;
            case "NONE": Tag = "ul"; styleType = "none"; break;
            default: Tag = "ul"; styleType = "disc";
        }

        return { Tag, styleType, start };
    };

    // Recursive function to build the tree
    const renderTree = (currentItems: StructuralElement[]) => {
        if (currentItems.length === 0) return null;

        const firstItem = currentItems[0];
        const bullet = firstItem.paragraph?.bullet;

        if (!bullet) return null; // Should not happen if grouped correctly

        const listId = bullet.listId;
        const level = bullet.nestingLevel || 0;
        const { Tag, styleType, start } = getListProperties(listId, level);

        const listChildren = [];
        let i = 0;

        while (i < currentItems.length) {
            const item = currentItems[i];
            const itemLevel = item.paragraph?.bullet?.nestingLevel || 0;

            if (itemLevel === level) {
                // This is an item at the current level
                const content = item.paragraph ? (
                    <ParagraphRenderer
                        paragraph={item.paragraph}
                        inlineObjects={inlineObjects}
                        lists={lists}
                        isListItem={true} // Flag to disable internal list styling
                    />
                ) : null;

                // Check for nested items (children)
                const subItems: StructuralElement[] = [];
                let j = i + 1;
                while (j < currentItems.length) {
                    const nextItem = currentItems[j];
                    const nextLevel = nextItem.paragraph?.bullet?.nestingLevel || 0;
                    if (nextLevel > level) {
                        subItems.push(nextItem);
                        j++;
                    } else {
                        break;
                    }
                }

                listChildren.push(
                    <li key={item.startIndex} style={{ listStyleType: styleType }}>
                        {content}
                        {subItems.length > 0 && renderTree(subItems)}
                    </li>
                );

                i = j; // Skip processed sub-items
            } else if (itemLevel < level) {
                // Should have been handled by parent
                i++;
            } else {
                // itemLevel > level but not caught in subItems loop?
                // This implies the list started with a deeper level item.
                const subItems: StructuralElement[] = [];
                let j = i;
                while (j < currentItems.length) {
                    const nextItem = currentItems[j];
                    const nextLevel = nextItem.paragraph?.bullet?.nestingLevel || 0;
                    if (nextLevel > level) {
                        subItems.push(nextItem);
                        j++;
                    } else {
                        break;
                    }
                }
                if (subItems.length > 0) {
                    listChildren.push(
                        <li key={`phantom-${i}`} style={{ listStyleType: "none" }}>
                            {renderTree(subItems)}
                        </li>
                    );
                    i = j;
                } else {
                    i++;
                }
            }
        }

        return (
            <Tag
                className={`pl-8 mb-0 list-outside space-y-1 ${level === 0 ? 'mb-4' : ''}`}
                start={Tag === 'ol' ? start : undefined}
            >
                {listChildren}
            </Tag>
        );
    }

    return renderTree(items);
};
