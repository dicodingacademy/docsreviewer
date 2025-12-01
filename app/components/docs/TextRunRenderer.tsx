import type { TextRun, TextStyle } from "~/types/docs";

interface TextRunRendererProps {
    textRun: TextRun;
}

export const TextRunRenderer = ({ textRun }: TextRunRendererProps) => {
    const { content, textStyle } = textRun;

    if (!content) return null;

    const style: React.CSSProperties = {};

    if (textStyle) {
        if (textStyle.bold) style.fontWeight = "bold";
        if (textStyle.italic) style.fontStyle = "italic";
        if (textStyle.underline) style.textDecoration = "underline";
        if (textStyle.strikethrough) style.textDecoration = (style.textDecoration || "") + " line-through";

        if (textStyle.fontSize) {
            style.fontSize = `${textStyle.fontSize.magnitude}${textStyle.fontSize.unit.toLowerCase()}`;
        }

        if (textStyle.foregroundColor?.color?.rgbColor) {
            const { red = 0, green = 0, blue = 0 } = textStyle.foregroundColor.color.rgbColor;
            style.color = `rgb(${red * 255}, ${green * 255}, ${blue * 255})`;
        }

        if (textStyle.backgroundColor?.color?.rgbColor) {
            const { red = 0, green = 0, blue = 0 } = textStyle.backgroundColor.color.rgbColor;
            style.backgroundColor = `rgb(${red * 255}, ${green * 255}, ${blue * 255})`;
        }

        if (textStyle.weightedFontFamily) {
            style.fontFamily = textStyle.weightedFontFamily.fontFamily;
            style.fontWeight = textStyle.weightedFontFamily.weight;
        }
    }

    // Remove vertical tab characters (\u000b) which appear as unknown boxes
    const cleanContent = content.replace(/\u000b/g, "");

    return <span style={style}>{cleanContent}</span>;
};
