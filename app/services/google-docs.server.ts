import { google } from "googleapis";
import { getSession } from "~/lib/session.server";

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
        return res.data;
    } catch (error: any) {
        console.error("Failed to fetch from Google Docs API:", error.message);
        throw error;
    }
};
