import { redirect } from "react-router";
import { getAuthUrl } from "~/services/google-auth.server";

export const loader = async () => {
    return redirect(getAuthUrl());
};
