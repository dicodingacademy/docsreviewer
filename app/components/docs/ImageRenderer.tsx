import type { InlineObject } from "~/types/docs";

interface ImageRendererProps {
    inlineObjectId: string;
    inlineObjects?: { [key: string]: InlineObject };
}

export const ImageRenderer = ({ inlineObjectId, inlineObjects }: ImageRendererProps) => {
    const inlineObject = inlineObjects?.[inlineObjectId];
    const embeddedObject = inlineObject?.inlineObjectProperties?.embeddedObject;
    const imageProperties = embeddedObject?.imageProperties;
    const size = embeddedObject?.size;

    if (!imageProperties?.contentUri) return null;

    const style: React.CSSProperties = {};
    if (size) {
        if (size.width?.magnitude) style.width = `${size.width.magnitude}${size.width.unit}`;
        if (size.height?.magnitude) style.height = `${size.height.magnitude}${size.height.unit}`;
    }

    return (
        <img
            src={imageProperties.contentUri}
            alt="Embedded Object"
            style={style}
            className="inline-block max-w-full"
        />
    );
};
