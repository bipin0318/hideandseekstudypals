import { exportFirebaseBackup, prepareRestore } from "./firebase-backup.mjs";
import { documentStore } from "./firebase-store.mjs";
import { firebaseFiles } from "./firebase-files.mjs";
import { activeReference } from "./firebase-config.mjs";
import { createFirebasePortal } from "./firebase-portal.mjs";
const json = (value, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
export function createFirebaseRuntime({ firestore, bucket, transfers, origin }) {
  origin = new URL(origin).origin;
  // Each transaction gets its own request state, so concurrent logins cannot share identity.
  async function transaction(request, action) {
    const body = request.method === "GET" ? null : new Uint8Array(await request.arrayBuffer());
    let previous;
    try {
      const result = await firestore.runTransaction(
        async (tx) => {
          if (previous) await previous.finish(false);
          const active = await tx.get(activeReference(firestore));
          if (!active.exists)
            throw Object.assign(Error("The Firebase school has not been initialized yet."), {
              status: 503,
            });
          let files;
          const store = documentStore(firestore, tx, active.data().generation, {
            overflow: {
              read: (key) => files.overflow.read(key),
              write: (text) => files.overflow.write(text),
            },
          });
          files = firebaseFiles(store, bucket, transfers);
          previous = files;
          const fresh = new Request(request.url, {
            method: request.method,
            headers: request.headers,
            ...(body ? { body } : {}),
          });
          const portal = createFirebasePortal({ DB: store, BUCKET: files }, fresh.headers);
          const output = await action({ store, files, portal, request: fresh });
          if (output.commit !== false && request.method !== "GET") await store.flush();
          if (output.activate)
            tx.set(activeReference(firestore), {
              generation: output.activate,
              changed: new Date().toISOString(),
            });
          return output;
        },
        request.method === "GET" ? { readOnly: true } : { maxAttempts: 3 },
      );
      await previous?.finish(result.commit !== false);
      return result.response;
    } catch (error) {
      await previous?.finish(error.status ? false : null);
      console.error("Firebase request failed:", error.code || error.status || "unavailable");
      return json(
        {
          error: error.status
            ? error.message
            : "The school service is unavailable. Please try again before making another change.",
        },
        error.status || 503,
      );
    }
  }
  async function prepare(request) {
    return transaction(request, async ({ store, portal, request }) => {
      const user = await portal.requireUser(),
        body = await request.json();
      if (
        !["/api/files", "/api/records", "/api/backup"].includes(body.path) ||
        body.method !== "POST" ||
        !Number.isInteger(body.size) ||
        body.size < 1 ||
        body.size > (body.path === "/api/backup" ? 150 : 60) * 1024 * 1024 ||
        !/^application\/json|^multipart\/form-data;/.test(body.contentType)
      )
        return { response: json({ error: "Invalid upload request" }, 400), commit: false };
      if (body.path === "/api/backup" && user.role !== "admin")
        return { response: json({ error: "Administrator access required" }, 403), commit: false };
      const outstanding = (
        await store.rows("transfers", [{ field: "user_id", op: "=", value: user.id }])
      ).filter((r) => !r.used && r.expires > Date.now());
      if (outstanding.length >= 3)
        return {
          response: json({ error: "Finish the current uploads before starting another." }, 429),
          commit: false,
        };
      const id = crypto.randomUUID(),
        keys = [],
        urls = [];
      for (let part = 0; part < Math.ceil(body.size / (16 * 1024 * 1024)); part++) {
        const key = "transfers/" + id + "-" + part;
        const { data, error } = await transfers.createSignedUploadUrl(key);
        if (error) throw Error("Could not prepare private upload.");
        keys.push(key);
        urls.push(data.signedUrl);
      }
      await store.insert("transfers", {
        id,
        user_id: user.id,
        object_keys: keys,
        ...Object.fromEntries(["path", "method", "contentType", "size"].map((k) => [k, body[k]])),
        expires: Date.now() + 15 * 60000,
        cleanupAfter: Date.now() + 3 * 3600000,
        used: false,
      });
      return { response: json({ id, urls, partSize: 16 * 1024 * 1024 }) };
    });
  }
  async function consume(request) {
    let restored;
    const response = await transaction(request, async ({ store, portal, request }) => {
      const user = await portal.requireUser(),
        { id } = await request.json(),
        ticket = typeof id === "string" ? await store.get("transfers", id) : null;
      if (!ticket || ticket.user_id !== user.id || ticket.used || ticket.expires < Date.now())
        return {
          response: json({ error: "Upload expired or unavailable. Please try again." }, 403),
          commit: false,
        };
      const parts = [];
      for (const key of ticket.object_keys) {
        const { data, error } = await transfers.download(key);
        if (error) throw Error("Upload did not finish.");
        parts.push(data);
      }
      const data = new Blob(parts);
      if (data.size !== ticket.size)
        return {
          response: json({ error: "Upload size does not match. Try again." }, 400),
          commit: false,
        };
      await store.update("transfers", { used: true }, [{ field: "id", op: "=", value: id }]);
      const headers = new Headers(request.headers);
      headers.delete("content-length");
      headers.set("content-type", ticket.contentType);
      restored = new Request(origin + ticket.path, {
        method: ticket.method,
        headers,
        body: await data.arrayBuffer(),
      });
      return { response: json({ ok: true }) };
    });
    return response.ok ? dispatch(restored) : response;
  }
  async function dispatch(request) {
    if (new URL(request.url).pathname === "/api/backup" && request.method === "POST") {
      const text = await request.text();
      const copy = () =>
        new Request(request.url, { method: "POST", headers: request.headers, body: "{}" });
      const permission = await transaction(copy(), async ({ portal }) => {
        const user = await portal.requireUser();
        if (user.role !== "admin")
          throw Object.assign(Error("Administrator access required"), { status: 403 });
        return { response: json({ ok: true }), commit: false };
      });
      if (!permission.ok) return permission;
      let generation;
      try {
        generation = await prepareRestore(firestore, bucket, transfers, text);
      } catch (e) {
        return json(
          { error: "Restore stopped. Existing data was not replaced. " + e.message },
          400,
        );
      }
      return transaction(copy(), async ({ portal }) => {
        const user = await portal.requireUser();
        if (user.role !== "admin")
          throw Object.assign(Error("Administrator access required"), { status: 403 });
        return {
          activate: generation,
          response: new Response("{}", {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "no-store",
              "Set-Cookie": "school_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Strict; Secure",
            },
          }),
        };
      });
    }
    return transaction(request, async ({ portal, store, files, request }) => {
      if (new URL(request.url).pathname === "/api/backup" && request.method === "GET") {
        const user = await portal.requireUser();
        if (user.role !== "admin")
          throw Object.assign(Error("Administrator access required"), { status: 403 });
        return { response: json(await exportFirebaseBackup(store, files)), commit: false };
      }
      const pathname = new URL(request.url).pathname;
      const handler = portal.routes[pathname]?.[request.method];
      if (!handler) return { response: json({ error: "Not found" }, 404), commit: false };
      const response = await handler(request);
      return {
        response,
        commit:
          response.ok ||
          (["/api/auth/login", "/api/auth/password"].includes(pathname) && response.status < 500),
      };
    });
  }
  async function deliver(response) {
    if (!response.ok) return response;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length < 3 * 1024 * 1024)
      return new Response(bytes, { status: response.status, headers: response.headers });
    const urls = [];
    for (let offset = 0; offset < bytes.length; offset += 16 * 1024 * 1024) {
      const key = "responses/" + Date.now() + "-" + crypto.randomUUID();
      const { error } = await transfers.upload(
        key,
        bytes.slice(offset, offset + 16 * 1024 * 1024),
        { contentType: "application/octet-stream" },
      );
      if (error)
        return json({ error: "The download could not be prepared. Please try again." }, 503);
      const { data, error: signError } = await transfers.createSignedUrl(key, 300);
      if (signError) throw Error("Private download unavailable");
      urls.push(data.signedUrl);
    }
    return new Response(
      JSON.stringify({
        urls,
        status: response.status,
        headers: [...response.headers].filter(([name]) => name !== "set-cookie"),
      }),
      {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "X-Study-Pals-Transfer": "1",
        },
      },
    );
  }
  return async (request) => {
    try {
      const path = new URL(request.url).pathname;
      if (!["GET", "POST", "DELETE"].includes(request.method))
        return json({ error: "Method not allowed" }, 405);
      if (request.method !== "GET" && request.headers.get("origin") !== origin)
        return json({ error: "This request must come from the school portal." }, 403);
      if (path === "/api/transfers/prepare" && request.method === "POST") return prepare(request);
      const response =
        path === "/api/transfers/finish" && request.method === "POST"
          ? await consume(request)
          : await dispatch(request);
      return await deliver(response);
    } catch (error) {
      console.error("Cloud transport failed:", error.code || "unavailable");
      return json({ error: "The school service is unavailable. Please try again." }, 503);
    }
  };
}
