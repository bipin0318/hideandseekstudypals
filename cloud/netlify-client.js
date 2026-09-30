// Netlify transport: large bodies travel directly to private storage, not through
// a Function's small request/response envelope. Session cookies stay on this site.
(() => {
  async function direct(url, options = {}) {
    return fetch(url, { ...options, credentials: "same-origin", cache: "no-store" });
  }
  async function fail(response) {
    let message = "The request could not be completed.";
    try {
      message = (await response.json()).error || message;
    } catch {}
    throw Error(message);
  }
  async function request(url, options = {}) {
    let response;
    if (options.body) {
      const encoded = new Request(new URL(url, location.origin), {
        method: options.method || "POST",
        headers: options.headers,
        body: options.body,
      });
      const payload = await encoded.blob();
      if (payload.size > 2 * 1024 * 1024) {
        const prepared = await direct("/api/transfers/prepare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            path: new URL(url, location.origin).pathname,
            method: options.method || "POST",
            contentType: encoded.headers.get("content-type"),
            size: payload.size,
          }),
        });
        if (!prepared.ok) return prepared;
        const ticket = await prepared.json();
        for (let i = 0; i < ticket.urls.length; i++) {
          const upload = await fetch(ticket.urls[i], {
            method: "PUT",
            headers: { "Content-Type": "application/octet-stream" },
            body: payload.slice(i * ticket.partSize, (i + 1) * ticket.partSize),
            credentials: "omit",
          });
          if (!upload.ok) throw Error("The file upload failed. Please try again.");
        }
        response = await direct("/api/transfers/finish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: ticket.id }),
        });
      } else response = await direct(url, options);
    } else response = await direct(url, options);
    if (response.headers.get("X-Study-Pals-Transfer") === "1") {
      const download = await response.json();
      const parts = [];
      for (const url of download.urls) {
        const data = await fetch(url, { credentials: "omit", cache: "no-store" });
        if (!data.ok) throw Error("The private download expired. Open it again to retry.");
        parts.push(await data.blob());
      }
      return new Response(new Blob(parts), { status: download.status, headers: download.headers });
    }
    return response;
  }
  window.StudyPalsData = {
    mode: "cloud",
    request,
    async exportBackup() {
      const response = await request("/api/backup");
      if (!response.ok) await fail(response);
      return response.text();
    },
    async restoreBackup(text) {
      const response = await request("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: text,
      });
      if (!response.ok) await fail(response);
    },
  };
})();
