import { google } from "googleapis";
import { getSession } from "~/lib/session.server";

// Helper to convert image URL to Base64
async function fetchImageAsBase64(url: string): Promise<string | null> {
    try {
        const response = await fetch(url);
        if (!response.ok) {
            console.error(`Failed to fetch image: ${response.statusText}`);
            return null;
        }
        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const contentType = response.headers.get("content-type") || "image/jpeg";
        return `data:${contentType};base64,${buffer.toString("base64")}`;
    } catch (error) {
        console.error("Error converting image to base64:", error);
        return null;
    }
}

export const getGoogleDoc = async (request: Request, documentId: string) => {
    const session = await getSession(request.headers.get("Cookie"));
    const accessToken = session.get("accessToken");

    if (!accessToken) {
        throw new Error("Unauthorized: Please sign in");
    }

    const oauth2Client = new google.auth.OAuth2();
    oauth2Client.setCredentials({ access_token: accessToken });

    const docs = google.docs({ version: "v1", auth: oauth2Client });

    try {
        const res = await docs.documents.get({
            documentId,
        });

        const doc = res.data;

        // Process inline objects to convert images to Base64
        if (doc.inlineObjects) {
            console.log("Processing inline images...");
            const objectIds = Object.keys(doc.inlineObjects);

            await Promise.all(objectIds.map(async (key) => {
                const inlineObject = doc.inlineObjects![key];
                const embeddedObject = inlineObject.inlineObjectProperties?.embeddedObject;
                const imageProperties = embeddedObject?.imageProperties;

                if (imageProperties?.contentUri) {
                    const base64 = await fetchImageAsBase64(imageProperties.contentUri);
                    if (base64) {
                        imageProperties.contentUri = base64;
                    }
                }
            }));
            console.log(`Processed ${objectIds.length} inline objects.`);
        }

        return doc;
    } catch (error: any) {
        console.error("Failed to fetch from Google Docs API:", error.message);
        throw error;
    }
};
