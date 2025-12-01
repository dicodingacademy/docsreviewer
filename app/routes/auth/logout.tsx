import { redirect } from "react-router";
import type { Route } from "./+types/logout";
import { destroySession, getSession } from "~/lib/session.server";

export const action = async ({ request }: Route.ActionArgs) => {
    const session = await getSession(request.headers.get("Cookie"));
    return redirect("/", {
        headers: {
            "Set-Cookie": await destroySession(session),
        },
    });
};

export const loader = async () => {
    return redirect("/");
};
