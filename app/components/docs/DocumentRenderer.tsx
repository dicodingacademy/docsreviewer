import { forwardRef } from "react";
import type { GoogleDocsDocument, StructuralElement } from "~/types/docs";
import { ParagraphRenderer } from "./ParagraphRenderer";
import { TableRenderer } from "./TableRenderer";
import { ListRenderer } from "./ListRenderer";
import { RichLinkRenderer } from "./RichLinkRenderer";

interface DocumentRendererProps {
    document: GoogleDocsDocument;
}

export const DocumentRenderer = forwardRef<HTMLDivElement, DocumentRendererProps>(({ document }, ref) => {
    const { title, body, documentStyle, inlineObjects, lists } = document;

    // Default styles (A4-ish)
    const containerStyle: React.CSSProperties = {
        width: "210mm",
        minHeight: "297mm",
        padding: "20mm",
        backgroundColor: "white",
    };

    if (documentStyle) {
        if (documentStyle.pageSize) {
            if (documentStyle.pageSize.width) containerStyle.width = `${documentStyle.pageSize.width.magnitude}${documentStyle.pageSize.width.unit}`;
            if (documentStyle.pageSize.height) containerStyle.minHeight = `${documentStyle.pageSize.height.magnitude}${documentStyle.pageSize.height.unit}`;
        }
        if (documentStyle.marginTop) containerStyle.paddingTop = `${documentStyle.marginTop.magnitude}${documentStyle.marginTop.unit}`;
        if (documentStyle.marginBottom) containerStyle.paddingBottom = `${documentStyle.marginBottom.magnitude}${documentStyle.marginBottom.unit}`;
        if (documentStyle.marginLeft) containerStyle.paddingLeft = `${documentStyle.marginLeft.magnitude}${documentStyle.marginLeft.unit}`;
        if (documentStyle.marginRight) containerStyle.paddingRight = `${documentStyle.marginRight.magnitude}${documentStyle.marginRight.unit}`;
    }

    // Group list items
    const renderContent = () => {
        const renderedElements: React.ReactNode[] = [];
        let listGroup: StructuralElement[] = [];

        const flushListGroup = () => {
            if (listGroup.length > 0) {
                renderedElements.push(
                    <ListRenderer
                        key={`list-${renderedElements.length}`}
                        items={[...listGroup]}
                        lists={lists}
                        inlineObjects={inlineObjects}
                    />
                );
                listGroup = [];
            }
        };

        body.content.forEach((element, index) => {
            if (element.paragraph?.bullet) {
                listGroup.push(element);
            } else {
                flushListGroup();

                if (element.paragraph) {
                    renderedElements.push(
                        <ParagraphRenderer
                            key={index}
                            paragraph={element.paragraph}
                            inlineObjects={inlineObjects}
                            lists={lists}
                        />
                    );
                } else if (element.table) {
                    renderedElements.push(
                        <TableRenderer
                            key={index}
                            table={element.table}
                            inlineObjects={inlineObjects}
                        />
                    );
                } else if (element.sectionBreak) {
                    renderedElements.push(
                        <hr key={index} className="my-4 border-t border-gray-200 border-dashed print:hidden" />
                    );
                } else if (element.richLink) {
                    renderedElements.push(
                        <RichLinkRenderer
                            key={index}
                            richLink={element.richLink}
                        />
                    );
                }
            }
        });

        flushListGroup(); // Flush any remaining list items
        return renderedElements;
    };

    return (
        <div className="flex flex-col items-center min-h-screen overflow-auto">
            <div
                ref={ref}
                className="text-black"
                style={containerStyle}
            >
                {renderContent()}
            </div>
        </div>
    );
});


DocumentRenderer.displayName = "DocumentRenderer";
