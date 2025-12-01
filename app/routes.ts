import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
    index("routes/docs.tsx"),
    route("auth/google", "routes/auth/google.tsx"),
    route("auth/google/callback", "routes/auth/google/callback.tsx"),
    route("auth/logout", "routes/auth/logout.tsx"),
    route("api/ai-review", "routes/api/ai-review.ts"),
] satisfies RouteConfig;




