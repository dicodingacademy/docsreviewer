import type { RichLink } from "~/types/docs";

interface RichLinkRendererProps {
    richLink: RichLink;
}

export const RichLinkRenderer = ({ richLink }: RichLinkRendererProps) => {
    const { richLinkProperties } = richLink;

    if (!richLinkProperties) return null;

    const { title, uri, mimeType } = richLinkProperties;

    // Determine icon based on mimeType
    let icon = "📄"; // Default document icon
    if (mimeType === "application/vnd.google-apps.spreadsheet" || mimeType === "application/vnd.google-apps.ritz") {
        icon = "📊"; // Spreadsheet
    } else if (mimeType === "application/vnd.google-apps.document") {
        icon = "📝"; // Doc
    } else if (mimeType === "application/vnd.google-apps.presentation") {
        icon = "📽️"; // Slide
    }

    return (
        <a
            href={uri}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2 py-0.5 mx-1 border border-gray-300 rounded-full hover:bg-gray-100 transition-colors no-underline align-middle bg-white"
            style={{ verticalAlign: "middle" }}
            title={uri}
        >
            <span className="text-base leading-none">{icon}</span>
            <span className="font-medium text-gray-900 text-sm leading-none">{title || "Untitled Link"}</span>
        </a>
    );
};
