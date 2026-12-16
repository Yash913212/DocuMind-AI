// Next embeds this public setting in both the workspace and the readiness route.
export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:9000").replace(/\/+$/, "");
