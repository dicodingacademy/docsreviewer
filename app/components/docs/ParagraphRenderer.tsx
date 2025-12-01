import React from "react";
import type { Paragraph, InlineObject, List } from "~/types/docs";
import { TextRunRenderer } from "./TextRunRenderer";
import { ImageRenderer } from "./ImageRenderer";
import { RichLinkRenderer } from "./RichLinkRenderer";

interface ParagraphRendererProps {
    paragraph: Paragraph;
    inlineObjects?: { [key: string]: InlineObject };
    lists?: { [key: string]: List };
    isListItem?: boolean;
}

export const ParagraphRenderer = ({ paragraph, inlineObjects, lists, isListItem }: ParagraphRendererProps) => {
    const { elements, paragraphStyle, bullet } = paragraph;

    const { namedStyleType, alignment, indentStart, indentFirstLine, spaceAbove, spaceBelow, direction } = paragraphStyle;

    let Tag: React.ElementType = "p";
    const style: React.CSSProperties = {
        position: "relative",
    };

    // Map named styles to HTML tags
    switch (namedStyleType) {
        case "TITLE":
            Tag = "h1";
            style.fontSize = "26pt";
            style.paddingBottom = "6pt";
            break;
        case "SUBTITLE":
            Tag = "p";
            style.fontSize = "15pt";
            style.paddingBottom = "6pt";
            style.color = "#666";
            break;
        case "HEADING_1":
            Tag = "h1";
            style.fontSize = "20pt";
            style.paddingBottom = "6pt";
            style.paddingTop = "24pt";
            break;
        case "HEADING_2":
            Tag = "h2";
            style.fontSize = "16pt";
            style.paddingBottom = "6pt";
            style.paddingTop = "18pt";
            break;
        case "HEADING_3":
            Tag = "h3";
            style.fontSize = "14pt";
            style.paddingBottom = "4pt";
            style.paddingTop = "14pt";
            break;
        case "HEADING_4":
            Tag = "h4";
            style.fontSize = "12pt";
            style.paddingBottom = "4pt";
            style.paddingTop = "12pt";
            break;
        case "HEADING_5":
            Tag = "h5";
            style.fontSize = "11pt";
            style.paddingBottom = "4pt";
            style.paddingTop = "11pt";
            break;
        case "HEADING_6":
            Tag = "h6";
            style.fontSize = "10pt";
            style.paddingBottom = "4pt";
            style.paddingTop = "10pt";
            style.fontStyle = "italic";
            break;
        default:
            Tag = "p";
            style.fontSize = "11pt"; // Default Google Docs font size
            style.lineHeight = "1.5";
    }

    // Apply alignment
    if (alignment) {
        style.textAlign = alignment.toLowerCase() as any;
        if (alignment === "JUSTIFIED") style.textAlign = "justify";
    }

    // Apply indentation (skip for list items to let HTML list structure handle it)
    if (!isListItem) {
        if (indentStart) {
            style.paddingLeft = `${indentStart.magnitude}${indentStart.unit}`;
        }
        if (indentFirstLine) {
            style.textIndent = `${indentFirstLine.magnitude}${indentFirstLine.unit}`;
        }
    }

    // Apply spacing (skip for list items to avoid double spacing or gaps)
    if (!isListItem) {
        if (spaceAbove) {
            style.marginTop = `${spaceAbove.magnitude}${spaceAbove.unit}`;
        }
        if (spaceBelow) {
            style.marginBottom = `${spaceBelow.magnitude}${spaceBelow.unit}`;
        }
    } else {
        style.margin = 0;
    }

    // Direction
    if (direction === "RIGHT_TO_LEFT") {
        style.direction = "rtl";
    }

    // Handle lists
    if (bullet && lists && !isListItem) {
        style.display = "list-item";

        const list = lists[bullet.listId];
        const level = bullet.nestingLevel || 0;
        const nestingLevel = list?.listProperties?.nestingLevels?.[level];

        if (nestingLevel) {
            // Map glyphType to list-style-type
            // Common types: DECIMAL, ALPHA, UPPER_ALPHA, ROMAN, UPPER_ROMAN, DISC, CIRCLE, SQUARE
            const glyphType = nestingLevel.glyphType;

            switch (glyphType) {
                case "DECIMAL": style.listStyleType = "decimal"; break;
                case "ALPHA": style.listStyleType = "lower-alpha"; break;
                case "UPPER_ALPHA": style.listStyleType = "upper-alpha"; break;
                case "ROMAN": style.listStyleType = "lower-roman"; break;
                case "UPPER_ROMAN": style.listStyleType = "upper-roman"; break;
                case "DISC": style.listStyleType = "disc"; break;
                case "CIRCLE": style.listStyleType = "circle"; break;
                case "SQUARE": style.listStyleType = "square"; break;
                case "NONE": style.listStyleType = "none"; break;
                default: style.listStyleType = "disc";
            }

            // Override padding/margin if needed based on list properties
            // Google Docs uses indentStart for the text start, and indentFirstLine for the bullet position relative to text start.
            // list-item display handles bullet placement automatically but we might need to adjust padding-left.
            // If indentStart is set, we already applied it as paddingLeft.
            // We might need to ensure list-style-position is 'outside' (default) or 'inside'.
            // Using 'inside' ensures the bullet is visible even if the container has no padding/margin.
            style.listStylePosition = "inside";

            // Fallback indentation if not provided by paragraph style
            if (!indentStart && level > 0) {
                style.paddingLeft = `${level * 36}pt`;
            }

        } else {
            style.listStyleType = "disc";
            if (!indentStart && level > 0) {
                style.paddingLeft = `${level * 36}pt`;
            }
        }
    }

    return (
        <Tag style={style} className="min-h-[1em]">
            {elements.map((element, index) => {
                if (element.textRun) {
                    return <TextRunRenderer key={index} textRun={element.textRun} />;
                }
                if (element.inlineObjectElement) {
                    return (
                        <ImageRenderer
                            key={index}
                            inlineObjectId={element.inlineObjectElement.inlineObjectId}
                            inlineObjects={inlineObjects}
                        />
                    );
                }
                if (element.richLink) {
                    return (
                        <RichLinkRenderer
                            key={index}
                            richLink={element.richLink}
                        />
                    );
                }
                return null;
            })}
        </Tag>
    );
};
