import { firebaseDatabase } from "../../cloud/firebase-config.mjs";
import { storageClient } from "../../cloud/database.mjs";
import { createFirebaseRuntime } from "../../cloud/firebase-runtime.mjs";
let runtime;
export default async function handler(request, context) {
  try {
    if (
      request.method === "GET" &&
      new URL(request.url).pathname === "/api/portal" &&
      !/(?:^|;\s*)school_session=/.test(request.headers.get("cookie") || "")
    )
      return Response.json({ user: null }, { headers: { "Cache-Control": "no-store" } });
    const origin = new URL(process.env.APP_ORIGIN || process.env.URL).origin;
    if (!runtime) {
      const client = storageClient();
      runtime = createFirebaseRuntime({
        firestore: firebaseDatabase(),
        bucket: client.storage.from(process.env.STORAGE_BUCKET || "school-files"),
        transfers: client.storage.from("school-transfers"),
        origin,
      });
    }
    const headers = new Headers(request.headers);
    headers.set("cf-connecting-ip", context.ip || "unknown");
    return await runtime(new Request(request, { headers }));
  } catch (e) {
    console.error("Firebase configuration error:", e.code || "setup");
    return Response.json(
      { error: "The school connection is not configured. Please contact the administrator." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
export const config = { path: "/api/*" };
