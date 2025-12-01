import { redirect } from "react-router";
import type { Route } from "./+types/callback";
import { getTokens, getUserInfo } from "~/services/google-auth.server";
import { commitSession, getSession } from "~/lib/session.server";

export const loader = async ({ request }: Route.LoaderArgs) => {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");

    if (!code) {
        return redirect("/");
    }

    try {
        const tokens = await getTokens(code);
        const accessToken = tokens.access_token;

        if (!accessToken) {
            throw new Error("No access token received");
        }

        const userInfo = await getUserInfo(accessToken);

        const session = await getSession(request.headers.get("Cookie"));
        session.set("accessToken", accessToken);
        if (tokens.refresh_token) {
            session.set("refreshToken", tokens.refresh_token);
        }
        if (tokens.expiry_date) {
            session.set("expiresAt", tokens.expiry_date);
        }
        session.set("user", {
            id: userInfo.id as string,
            email: userInfo.email as string,
            name: userInfo.name as string,
            picture: userInfo.picture as string,
        });

        return redirect("/", {
            headers: {
                "Set-Cookie": await commitSession(session),
            },
        });
    } catch (error) {
        console.error("Auth callback error:", error);
        return redirect("/");
    }
};
