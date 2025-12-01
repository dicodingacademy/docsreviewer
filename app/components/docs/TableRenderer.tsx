import type { Table, InlineObject } from "~/types/docs";
import { ParagraphRenderer } from "./ParagraphRenderer";

interface TableRendererProps {
    table: Table;
    inlineObjects?: { [key: string]: InlineObject };
}

export const TableRenderer = ({ table, inlineObjects }: TableRendererProps) => {
    return (
        <table className="w-full border-collapse border border-gray-300 mb-4 table-fixed">
            <tbody>
                {table.tableRows.map((row, rowIndex) => (
                    <tr
                        key={rowIndex}
                        style={{
                            minHeight: row.tableRowStyle?.minRowHeight?.magnitude
                                ? `${row.tableRowStyle.minRowHeight.magnitude}${row.tableRowStyle.minRowHeight.unit}`
                                : undefined
                        }}
                    >
                        {row.tableCells.map((cell, cellIndex) => {
                            const { tableCellStyle } = cell;
                            const style: React.CSSProperties = {
                                verticalAlign: "top",
                            };

                            if (tableCellStyle) {
                                if (tableCellStyle.backgroundColor?.color?.rgbColor) {
                                    const { red, green, blue } = tableCellStyle.backgroundColor.color.rgbColor;
                                    style.backgroundColor = `rgb(${(red || 0) * 255}, ${(green || 0) * 255}, ${(blue || 0) * 255})`;
                                }

                                // Padding
                                if (tableCellStyle.paddingTop) style.paddingTop = `${tableCellStyle.paddingTop.magnitude}${tableCellStyle.paddingTop.unit}`;
                                if (tableCellStyle.paddingBottom) style.paddingBottom = `${tableCellStyle.paddingBottom.magnitude}${tableCellStyle.paddingBottom.unit}`;
                                if (tableCellStyle.paddingLeft) style.paddingLeft = `${tableCellStyle.paddingLeft.magnitude}${tableCellStyle.paddingLeft.unit}`;
                                if (tableCellStyle.paddingRight) style.paddingRight = `${tableCellStyle.paddingRight.magnitude}${tableCellStyle.paddingRight.unit}`;

                                // Borders
                                const mapBorder = (border: any) => {
                                    if (!border || !border.width || border.width.magnitude === 0) return "none";
                                    const color = border.color?.color?.rgbColor;
                                    const colorStr = color ? `rgb(${(color.red || 0) * 255}, ${(color.green || 0) * 255}, ${(color.blue || 0) * 255})` : "black";
                                    return `${border.width.magnitude}${border.width.unit} solid ${colorStr}`;
                                };

                                if (tableCellStyle.borderTop) style.borderTop = mapBorder(tableCellStyle.borderTop);
                                if (tableCellStyle.borderBottom) style.borderBottom = mapBorder(tableCellStyle.borderBottom);
                                if (tableCellStyle.borderLeft) style.borderLeft = mapBorder(tableCellStyle.borderLeft);
                                if (tableCellStyle.borderRight) style.borderRight = mapBorder(tableCellStyle.borderRight);
                            }

                            return (
                                <td
                                    key={cellIndex}
                                    className="border border-gray-300 p-2"
                                    colSpan={tableCellStyle?.columnSpan}
                                    rowSpan={tableCellStyle?.rowSpan}
                                    style={style}
                                >
                                    {cell.content.map((cellElement, contentIndex) => (
                                        cellElement.paragraph ? (
                                            <ParagraphRenderer
                                                key={contentIndex}
                                                paragraph={cellElement.paragraph}
                                                inlineObjects={inlineObjects}
                                            />
                                        ) : null
                                    ))}
                                </td>
                            );
                        })}
                    </tr>
                ))}
            </tbody>
        </table>
    );
};
